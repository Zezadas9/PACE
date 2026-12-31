/**
 * A conta: os dados de alguém, guardados sem os podermos ler.
 *
 * O telemóvel cifra tudo antes de enviar, com uma chave que sai do código da
 * conta. O código nunca chega aqui. O que se guarda é um bloco que este
 * servidor não sabe abrir, a marca da versão, e um resumo da senha de acesso.
 *
 * Não há palavra-passe, e o email é opcional. Sem ele não há recuperação: quem
 * perder o código perde a conta. É o preço de não sabermos de quem é. Quem quiser
 * poder recuperá-la liga um email; ver `recuperar.ts`.
 *
 * Usa o KV do lembrete, com prefixos próprios. Um armazenamento novo pedia mais
 * um passo de configuração a quem publica, por nada.
 *
 * O KV demora até um minuto a espalhar o que se escreve. Por isso a versão é uma
 * marca única e não um número: dois telemóveis que guardem quase ao mesmo tempo
 * ficam com marcas diferentes, e o que ficou para trás dá por isso.
 */

import { clientIp, fail, json } from './http';
import { readJson, writeJson, type KvStore } from './kv';
import { overDailyLimit, sha256 } from './uso';

export interface ContaEnv {
  PUSH?: KvStore;
  /** As licenças: uma conta apagada deixa de apontar para a assinatura. */
  LICENCAS?: KvStore;
}

/** Que assinatura paga esta conta. Vive ao pé das licenças; ver `licenca.ts`. */
export const SUBSCRIPTION_OF = 'assinatura-da-conta:';

/** O selo prova quem é. É pequeno, para se confirmar sem ler os dados todos. */
const SEAL = 'selo:';
const DATA = 'conta:';

/** O código da conta, cifrado, pelo resumo do email. Ver `recuperar.ts`. */
export const RECOVERY = 'recuperar:';
/** Que email tem esta conta: o resumo, e uma pista para a pessoa. */
export const EMAIL_OF = 'email-da-conta:';

/** Esquece o email de uma conta, dos dois lados. */
export async function forgetEmail(store: KvStore, id: string): Promise<void> {
  const linked = await readJson<{ hash: string }>(store, EMAIL_OF + id);
  if (!linked) return;
  await store.delete(RECOVERY + linked.hash);
  await store.delete(EMAIL_OF + id);
}

export const MAX_DATA_CHARS = 8 * 1024 * 1024;
/** Contas novas por dia, por rede. Chega para uma casa e trava um script. */
export const MAX_NEW_PER_DAY = 10;

interface Stored {
  version: string;
  updatedAt: string;
  data: string;
}

const ID = /^[0-9a-f]{32}$/;
const TOKEN = /^[0-9a-f]{64}$/;

export interface Credentials {
  id: string;
  token: string;
}

export function readCredentials(value: unknown): Credentials | null {
  if (!value || typeof value !== 'object') return null;
  const { id, token } = value as Record<string, unknown>;
  if (typeof id !== 'string' || typeof token !== 'string') return null;
  return ID.test(id) && TOKEN.test(token) ? { id, token } : null;
}

/** `missing`: não existe. `denied`: existe, e a senha não é aquela. */
export async function checkAccount(
  store: KvStore,
  credentials: Credentials,
): Promise<'ok' | 'missing' | 'denied'> {
  const seal = await store.get(SEAL + credentials.id);
  if (!seal) return 'missing';
  return seal === await sha256(credentials.token) ? 'ok' : 'denied';
}

export async function handleConta(
  request: Request,
  url: URL,
  env: ContaEnv,
  cors: Record<string, string>,
  now = new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  const store = env.PUSH;
  if (!store) return fail('not_configured', 503, cors);

  const raw = await request.text();
  if (raw.length > MAX_DATA_CHARS + 1024) return fail('payload_too_large', 413, cors);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return fail('invalid_json', 400, cors);
  }

  const credentials = readCredentials(body);
  if (!credentials) return fail('invalid_request', 400, cors);

  const access = await checkAccount(store, credentials);
  if (access === 'denied') return fail('denied', 403, cors);
  const { id, token } = credentials;

  switch (url.pathname) {
    case '/api/conta/ler': {
      const stored = access === 'ok' ? await readJson<Stored>(store, DATA + id) : null;
      // Um código próprio: `not_found` é o que diz um servidor antigo, que nem
      // sabe o que é uma conta.
      if (!stored) return fail('no_account', 404, cors);
      // Quem só quer saber se há novidades não descarrega os dados outra vez.
      const known = body.known === stored.version;
      return json({
        version: stored.version,
        updatedAt: stored.updatedAt,
        data: known ? null : stored.data,
      }, 200, cors);
    }

    case '/api/conta/guardar': {
      const { data, base } = body;
      if (typeof data !== 'string' || data === '' || data.length > MAX_DATA_CHARS) {
        return fail('invalid_request', 400, cors);
      }
      if (base !== null && typeof base !== 'string') return fail('invalid_request', 400, cors);

      const stored = access === 'ok' ? await readJson<Stored>(store, DATA + id) : null;
      // Outro telemóvel guardou entretanto: escrever agora apagava o que ele
      // escreveu. Quem pede lê primeiro, junta, e volta.
      if ((stored?.version ?? null) !== base) return fail('conflict', 409, cors);

      if (access === 'missing') {
        const limited = await overDailyLimit(
          store, `nova:${clientIp(request)}`, MAX_NEW_PER_DAY, now,
        );
        if (limited) return fail('rate_limited', 429, cors);
      }

      const next: Stored = { version: crypto.randomUUID(), updatedAt: now.toISOString(), data };
      await writeJson(store, DATA + id, next);
      if (access === 'missing') await store.put(SEAL + id, await sha256(token));
      return json({ version: next.version, updatedAt: next.updatedAt }, 200, cors);
    }

    case '/api/conta/apagar': {
      await forgetEmail(store, id);
      await store.delete(DATA + id);
      await store.delete(SEAL + id);
      await env.LICENCAS?.delete(SUBSCRIPTION_OF + id);
      return json({ ok: true }, 200, cors);
    }

    default:
      return fail('not_found', 404, cors);
  }
}
