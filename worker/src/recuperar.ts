/**
 * Recuperar a conta pelo email.
 *
 * É opcional, e tem um preço que a aplicação diz antes de alguém o ligar. Sem
 * isto, o código da conta nunca chega ao servidor. Com isto, fica cá uma cópia
 * dele, cifrada, para se poder devolver a quem mostrar que tem aquele email.
 *
 * O que protege essa cópia:
 *
 * - A chave que a abre sai de duas coisas: um segredo do Worker, que não está no
 *   KV, e o email, que não fica guardado em lado nenhum. Fica só um resumo dele,
 *   e uma pista ("j•••@gmail.com") para a pessoa saber qual foi.
 * - Só se liga um email que se provou ter, com um código enviado para lá. Assim
 *   ninguém liga o de outra pessoa, e um engano a escrever dá-se por ele logo.
 *
 * Os códigos enviados não se guardam. O pedido devolve um bilhete assinado, e a
 * assinatura só bate certo com o código que foi no email. O KV demora até um
 * minuto a espalhar o que se escreve, e contar tentativas nele não segurava nada;
 * por isso o código tem oito símbolos em trinta e dois, e vale meia hora.
 */

import {
  checkAccount, EMAIL_OF, forgetEmail, readCredentials, RECOVERY, type ContaEnv,
} from './conta';
import { emailConfigured, readEmail, sendEmail, type CorreioEnv } from './correio';
import { clientIp, fail, json } from './http';
import { readJson, writeJson, type KvStore } from './kv';
import { languageOf, type Language } from './linguas';
import { sameSecret } from './token';
import { overDailyLimit } from './uso';

export interface RecuperarEnv extends ContaEnv, CorreioEnv {
  /** Fecha as cópias dos códigos. Mudá-lo deixa sem recuperação quem já a ligou. */
  RECOVERY_SECRET?: string;
}

export function recoveryConfigured(env: RecuperarEnv): boolean {
  return Boolean(env.PUSH && env.RECOVERY_SECRET?.trim() && emailConfigured(env));
}

const TICKET_MINUTES = 30;
const MAX_BODY = 4096;

/** Pedidos de código por dia: por rede, por email, e ao todo. */
export const CODES_PER_NETWORK = 15;
export const CODES_PER_EMAIL = 6;
export const CODES_PER_DAY = 250;
/** Quantas vezes por dia uma rede pode tentar um código. */
export const TRIES_PER_NETWORK = 40;

/** As mesmas letras do código da conta, sem as que se confundem. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ACCOUNT_CODE = /^PACE(-[0-9A-HJKMNP-TV-Z]{5}){4}$/;

interface Kept {
  id: string;
  sealed: string;
}

type Purpose = 'ligar' | 'recuperar';

interface Ticket {
  p: Purpose;
  /** O resumo do email. */
  e: string;
  /** A conta, quando é para ligar um email. */
  a: string | null;
  x: number;
  n: string;
}

/* --- Cifrar e assinar -------------------------------------------------------------- */

const encoder = new TextEncoder();

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function mac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

const emailHash = (secret: string, email: string): Promise<string> => mac(secret, `email|${email}`);

async function boxKey(secret: string, email: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('pace-recuperar-1'), info: encoder.encode(email) },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

async function sealCode(secret: string, email: string, code: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, await boxKey(secret, email), encoder.encode(code),
  ));
  return `${toBase64(iv)}.${toBase64(sealed)}`;
}

async function openCode(secret: string, email: string, kept: string): Promise<string | null> {
  const [iv = '', sealed = ''] = kept.split('.');
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) }, await boxKey(secret, email), fromBase64(sealed),
    ));
  } catch {
    return null;
  }
}

/** "7K2Q-M9XW" */
function newMailCode(): string {
  const symbols = [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => ALPHABET[byte % 32]).join('');
  return `${symbols.slice(0, 4)}-${symbols.slice(4)}`;
}

/** Aceita-o como a pessoa o escrever: sem traço, em minúsculas, O por 0. */
function readMailCode(typed: unknown): string | null {
  if (typeof typed !== 'string' || typed.length > 40) return null;
  const symbols = typed.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return symbols.length === 8 ? symbols : null;
}

const signTicket = (secret: string, payload: string, code: string): Promise<string> =>
  mac(secret, `bilhete|${payload}|${code.replace('-', '')}`);

async function newTicket(secret: string, ticket: Ticket, code: string): Promise<string> {
  const payload = btoa(JSON.stringify(ticket));
  return `${payload}.${await signTicket(secret, payload, code)}`;
}

/** Null se não for este o código, ou se o bilhete já não valer. */
async function readTicket(
  secret: string, value: unknown, typed: unknown, purpose: Purpose, email: string, now: Date,
): Promise<Ticket | null> {
  const code = readMailCode(typed);
  if (!code || typeof value !== 'string') return null;
  const [payload = '', signature = ''] = value.split('.');
  if (!sameSecret(signature, await signTicket(secret, payload, code))) return null;
  // A assinatura bate certo: isto foi escrito aqui.
  const ticket = JSON.parse(atob(payload)) as Ticket;
  const valid = ticket.p === purpose && ticket.x > now.getTime() && ticket.e === await emailHash(secret, email);
  return valid ? ticket : null;
}

/* --- O email ------------------------------------------------------------------------- */

const TEXTS: Record<Language, Record<Purpose, { subject: string; intro: string }> & { valid: string; ignore: string }> = {
  pt: {
    ligar: { subject: 'O teu código da PACE', intro: 'Escreve este código na PACE para ligares este email à tua conta:' },
    recuperar: { subject: 'Recuperar a tua conta PACE', intro: 'Escreve este código na PACE para voltares a entrar na tua conta:' },
    valid: 'Vale durante 30 minutos.',
    ignore: 'Se não foste tu que pediste, ignora este email. Sem o código, ninguém entra. Não o digas a ninguém.',
  },
  en: {
    ligar: { subject: 'Your PACE code', intro: 'Enter this code in PACE to link this email to your account:' },
    recuperar: { subject: 'Recover your PACE account', intro: 'Enter this code in PACE to get back into your account:' },
    valid: 'It works for 30 minutes.',
    ignore: 'If you didn’t ask for this, ignore this email. Without the code, nobody gets in. Don’t share it with anyone.',
  },
  es: {
    ligar: { subject: 'Tu código de PACE', intro: 'Escribe este código en PACE para vincular este correo a tu cuenta:' },
    recuperar: { subject: 'Recuperar tu cuenta PACE', intro: 'Escribe este código en PACE para volver a entrar en tu cuenta:' },
    valid: 'Vale durante 30 minutos.',
    ignore: 'Si no lo has pedido tú, ignora este correo. Sin el código, nadie entra. No se lo digas a nadie.',
  },
  fr: {
    ligar: { subject: 'Ton code PACE', intro: 'Saisis ce code dans PACE pour lier cet e-mail à ton compte :' },
    recuperar: { subject: 'Récupérer ton compte PACE', intro: 'Saisis ce code dans PACE pour revenir dans ton compte :' },
    valid: 'Il est valable 30 minutes.',
    ignore: 'Si tu n’as rien demandé, ignore cet e-mail. Sans le code, personne n’entre. Ne le donne à personne.',
  },
};

function mailCode(
  env: RecuperarEnv, to: string, code: string, purpose: Purpose, language: Language, fetcher: typeof fetch,
): Promise<boolean> {
  const texts = TEXTS[language];
  return sendEmail(env, {
    to, subject: texts[purpose].subject, strong: code,
    lines: [texts[purpose].intro, code, texts.valid, texts.ignore],
  }, fetcher);
}

/** O bastante para a pessoa se lembrar de qual foi, e mais nada. */
export const hintOf = (email: string): string => email.replace(/^(.)[^@]*/, '$1•••');

/* --- Os pedidos ------------------------------------------------------------------------ */

/**
 * `/api/conta/email/…`, de quem está na conta: estado, pedir, confirmar, tirar.
 * `/api/conta/recuperar/…`, de quem a perdeu: pedir, abrir.
 */
export async function handleRecuperar(
  request: Request,
  url: URL,
  env: RecuperarEnv,
  cors: Record<string, string>,
  later: (work: Promise<unknown>) => void = () => {},
  now = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  const store = env.PUSH;
  const secret = env.RECOVERY_SECRET?.trim();
  if (!store || !secret || !recoveryConfigured(env)) return fail('not_configured', 503, cors);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('payload_too_large', 413, cors);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return fail('invalid_json', 400, cors);
  }
  if (!body || typeof body !== 'object') return fail('invalid_request', 400, cors);

  const email = readEmail(body.email);
  const language = languageOf(body.language);
  const ip = clientIp(request);

  const tooMany = async (hash: string): Promise<boolean> =>
    await overDailyLimit(store, `codigo-rede:${ip}`, CODES_PER_NETWORK, now)
    || await overDailyLimit(store, `codigo-email:${hash}`, CODES_PER_EMAIL, now)
    || await overDailyLimit(store, 'codigos', CODES_PER_DAY, now);
  const triedTooMuch = (): Promise<boolean> => overDailyLimit(store, `tentar:${ip}`, TRIES_PER_NETWORK, now);

  const ticketFor = async (purpose: Purpose, hash: string, account: string | null, code: string): Promise<string> =>
    newTicket(secret, {
      p: purpose, e: hash, a: account, x: now.getTime() + TICKET_MINUTES * 60_000, n: crypto.randomUUID(),
    }, code);

  if (url.pathname.startsWith('/api/conta/recuperar/')) {
    if (!email) return fail('invalid_email', 400, cors);
    const hash = await emailHash(secret, email);

    if (url.pathname === '/api/conta/recuperar/pedir') {
      if (await tooMany(hash)) return fail('daily_limit', 429, cors);
      const code = newMailCode();
      // A resposta é a mesma, e demora o mesmo, haja conta ou não: senão isto
      // dizia a qualquer pessoa quem usa a PACE.
      later((async () => {
        if (await store.get(RECOVERY + hash)) await mailCode(env, email, code, 'recuperar', language, fetcher);
      })());
      return json({ ticket: await ticketFor('recuperar', hash, null, code) }, 200, cors);
    }

    if (url.pathname === '/api/conta/recuperar/abrir') {
      if (await triedTooMuch()) return fail('daily_limit', 429, cors);
      const ticket = await readTicket(secret, body.ticket, body.code, 'recuperar', email, now);
      if (!ticket) return fail('wrong_code', 403, cors);
      const kept = await readJson<Kept>(store, RECOVERY + hash);
      const account = kept ? await openCode(secret, email, kept.sealed) : null;
      return account ? json({ account }, 200, cors) : fail('no_account', 404, cors);
    }
    return fail('not_found', 404, cors);
  }

  const credentials = readCredentials(body);
  if (!credentials) return fail('invalid_request', 400, cors);
  const access = await checkAccount(store, credentials);
  if (access === 'denied') return fail('denied', 403, cors);
  if (access === 'missing') return fail('no_account', 404, cors);
  const { id } = credentials;

  switch (url.pathname) {
    case '/api/conta/email/estado': {
      const linked = await readJson<{ hint: string }>(store, EMAIL_OF + id);
      return json({ email: linked?.hint ?? null }, 200, cors);
    }

    case '/api/conta/email/pedir': {
      if (!email) return fail('invalid_email', 400, cors);
      const hash = await emailHash(secret, email);
      if (await tooMany(hash)) return fail('daily_limit', 429, cors);
      const code = newMailCode();
      if (!await mailCode(env, email, code, 'ligar', language, fetcher)) return fail('not_sent', 502, cors);
      return json({ ticket: await ticketFor('ligar', hash, id, code) }, 200, cors);
    }

    case '/api/conta/email/confirmar': {
      if (!email) return fail('invalid_email', 400, cors);
      if (typeof body.account !== 'string' || !ACCOUNT_CODE.test(body.account)) {
        return fail('invalid_request', 400, cors);
      }
      if (await triedTooMuch()) return fail('daily_limit', 429, cors);
      const ticket = await readTicket(secret, body.ticket, body.code, 'ligar', email, now);
      if (!ticket || ticket.a !== id) return fail('wrong_code', 403, cors);

      // Um email abre uma conta só. Trocá-la aqui tirava a recuperação à outra
      // sem ninguém dar por isso.
      const taken = await readJson<Kept>(store, RECOVERY + ticket.e);
      if (taken && taken.id !== id && await store.get(EMAIL_OF + taken.id)) {
        return fail('email_in_use', 409, cors);
      }

      const previous = await readJson<{ hash: string }>(store, EMAIL_OF + id);
      if (previous && previous.hash !== ticket.e) await store.delete(RECOVERY + previous.hash);
      const hint = hintOf(email);
      await writeJson(store, RECOVERY + ticket.e, {
        id, sealed: await sealCode(secret, email, body.account),
      } satisfies Kept);
      await writeJson(store, EMAIL_OF + id, { hash: ticket.e, hint });
      return json({ email: hint }, 200, cors);
    }

    case '/api/conta/email/tirar': {
      await forgetEmail(store as KvStore, id);
      return json({ ok: true }, 200, cors);
    }

    default:
      return fail('not_found', 404, cors);
  }
}
