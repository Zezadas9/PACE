/**
 * PACE — quem tem a premium, e até quando.
 *
 * A versão normal é grátis e não passa por aqui. A premium é a IA, que custa
 * dinheiro a cada pergunta: uma semana de experiência, depois uma assinatura
 * por mês. Quem vende é o Stripe (ver `stripe.ts`): trata do IVA e das
 * facturas, e é na página dele que o cartão é escrito.
 *
 * O que este ficheiro faz:
 *
 * 1. **Começa a experiência.** Na primeira vez que um aparelho aparece, fica
 *    registada a data. Sete dias, contados aqui e não no telemóvel, porque uma
 *    data guardada no telemóvel muda-se num instante.
 * 2. **Emite o cartão de licença.** Um texto curto e assinado (ver `token.ts`)
 *    que a aplicação guarda e mostra de cada vez que fala com o servidor.
 * 3. **Abre o pagamento** e lembra-se dele. Quando a pessoa volta, pergunta ao
 *    Stripe em que ficou.
 * 4. **Pergunta pela assinatura** de vez em quando, para saber se foi renovada
 *    ou cancelada.
 * 5. **Liga-a à conta PACE**, para ir com a pessoa para outro telemóvel.
 * 6. **Diz quantas perguntas** cada um tem. Quem as conta é o `uso.ts`.
 *
 * Não há webhooks, de propósito. Só interessa saber se alguém pagou quando esse
 * alguém abre a aplicação, e nessa altura pergunta-se. Um aviso que se perdesse
 * deixava sem a premium quem pagou, e era mais um segredo para configurar.
 */

import { checkAccount, readCredentials, SUBSCRIPTION_OF } from './conta';
import { fail, json } from './http';
import { readJson, writeJson, type KvStore } from './kv';
import { Stripe, type Subscription } from './stripe';
import { expiryFor, readLicence, sameSecret, signLicence, type Licence } from './token';
import {
  PREMIUM_PER_MONTH, questionsLeft, TRIAL_QUESTIONS, type Questions, type Quota,
} from './uso';

export interface LicencaEnv {
  LICENCAS?: KvStore;
  /** Onde vivem as contas: serve para confirmar de quem é a assinatura. */
  PUSH?: KvStore;
  /** Assina os cartões de licença. Um secret; sem ele não há pagamentos. */
  LICENCE_SECRET?: string;
  /** Dá acesso permanente a quem o souber. Um secret, nunca no bundle. */
  ACCESS_CODE?: string;
  STRIPE_SECRET_KEY?: string;
  /** O preço que se cobra (`price_…`). É público. */
  STRIPE_PRICE_ID?: string;
  /** Para onde o pagamento volta. */
  APP_URL?: string;
}

/** A semana de experiência, contada no servidor. */
export const TRIAL_DAYS = 7;

/** De quanto em quanto tempo se volta a perguntar por uma assinatura. */
const RECHECK_HOURS = 12;

const MAX_BODY = 8192;

const deviceShape = /^[A-Za-z0-9_-]{16,64}$/;

interface DeviceRecord extends Partial<Subscription> {
  /** Data (UTC) em que a experiência começou neste aparelho. */
  trialStart: string;
  /** Acesso permanente, dado por um código de acesso. */
  lifetime?: boolean;
  /** Um pagamento que se abriu e ainda não se sabe em que ficou. */
  checkout?: string;
  /** Quando se perguntou pela assinatura a última vez. */
  checkedAt?: string;
}

/** O estado que a aplicação recebe, e que decide o que ela mostra. */
export type LicenceState = 'trial' | 'paid' | 'lifetime' | 'free' | 'unmanaged';

const day = (now: Date): string => now.toISOString().slice(0, 10);
const time = (value: string | null | undefined): number => (value ? new Date(value).getTime() : 0);

/**
 * Estados do Stripe que dão acesso.
 *
 * `past_due` também, porque um pagamento que falhou pode ser um cartão que
 * expirou: tirar o acesso no mesmo dia seria castigar um esquecimento. O Stripe
 * volta a tentar uns dias, e é ele que desiste.
 */
const OPEN_STATUS = ['trialing', 'active', 'past_due'];
/** Daqui já não se volta: não vale a pena continuar a perguntar. */
const FINAL_STATUS = ['canceled', 'incomplete_expired'];

/**
 * So se cobra quando ha mesmo onde pagar.
 *
 * Isto exige a loja inteira, e nao so a maquinaria das licencas. Sem esta
 * exigencia, ter a chave de assinatura e o armazenamento bastava para a
 * contagem comecar — e, sete dias depois, a IA fechava-se a pessoas que nao
 * tinham como pagar, porque a loja ainda nao existia. Enquanto faltar uma
 * destas quatro coisas, toda a gente tem tudo.
 */
export function paymentsConfigured(env: LicencaEnv): boolean {
  return Boolean(
    env.LICENCAS
    && env.LICENCE_SECRET?.trim()
    && env.STRIPE_SECRET_KEY?.trim()
    && env.STRIPE_PRICE_ID?.trim(),
  );
}

const stripeOf = (env: LicencaEnv, fetcher: typeof fetch): Stripe =>
  new Stripe(env.STRIPE_SECRET_KEY?.trim() ?? '', fetcher);

/* --- O cartão -------------------------------------------------------------------- */

interface Card {
  state: LicenceState;
  card?: string;
  /** Quando acaba: a experiência, ou uma assinatura cancelada. */
  endsAt?: string | null;
  renewsAt?: string | null;
  /** Se há uma assinatura que a pessoa possa gerir. */
  canManage?: boolean;
  /** As perguntas à IA que ainda tem. */
  questions?: Questions;
}

/** Quem cancela fica com o que pagou até ao fim: é o `endsAt` que fecha a porta. */
function subscriptionOpen(record: DeviceRecord, now: Date): boolean {
  if (!record.subscription || !OPEN_STATUS.includes(record.status ?? '')) return false;
  return !record.endsAt || time(record.endsAt) > now.getTime();
}

async function issue(
  device: string,
  kind: Licence['kind'],
  env: LicencaEnv,
  now: Date,
  /** Nenhum cartão dura mais do que o direito que o deu. */
  until: string | null = null,
  renews: string | null = null,
): Promise<string> {
  const longest = expiryFor(kind, now);
  const exp = until ? Math.min(longest, Math.floor(time(until) / 1000)) : longest;
  return signLicence({ device, kind, exp, renews }, env.LICENCE_SECRET as string);
}

/**
 * O cartão que este aparelho merece agora.
 *
 * Por ordem: acesso permanente, assinatura, experiência, e por fim a normal, que
 * não precisa de cartão nenhum.
 */
async function cardFor(device: string, record: DeviceRecord, env: LicencaEnv, now: Date): Promise<Card> {
  if (record.lifetime) return { state: 'lifetime', card: await issue(device, 'lifetime', env, now) };

  if (subscriptionOpen(record, now)) {
    const { endsAt = null, renewsAt = null } = record;
    return {
      state: 'paid',
      card: await issue(device, 'paid', env, now, endsAt, renewsAt),
      endsAt,
      renewsAt,
      canManage: true,
    };
  }

  const trialEnd = new Date(`${record.trialStart}T00:00:00.000Z`);
  trialEnd.setUTCDate(trialEnd.getUTCDate() + TRIAL_DAYS);
  const endsAt = trialEnd.toISOString();
  return trialEnd.getTime() > now.getTime()
    ? { state: 'trial', card: await issue(device, 'trial', env, now, endsAt), endsAt }
    : { state: 'free', endsAt };
}

/**
 * De que saco saem as perguntas.
 *
 * As da premium contam por assinatura, e não por telemóvel: dois telemóveis com
 * a mesma conta gastam do mesmo saco.
 */
function quotaOf(device: string, kind: Licence['kind'], record: DeviceRecord | null, now: Date): Quota {
  return kind === 'trial'
    ? { key: `perguntas:experiencia:${device}`, limit: TRIAL_QUESTIONS }
    : {
      key: `perguntas:${day(now).slice(0, 7)}:${record?.subscription ?? device}`,
      limit: PREMIUM_PER_MONTH,
    };
}

async function withQuestions(
  device: string, record: DeviceRecord, env: LicencaEnv, now: Date,
): Promise<Card> {
  const card = await cardFor(device, record, env, now);
  if (card.state !== 'trial' && card.state !== 'paid' && card.state !== 'lifetime') return card;
  const quota = quotaOf(device, card.state, record, now);
  return { ...card, questions: await questionsLeft(env.LICENCAS as KvStore, quota) };
}

/* --- Pôr em dia com o Stripe ------------------------------------------------------ */

/** Em que ficou o pagamento que se abriu. O endereço vem quando ainda está aberto. */
async function settleCheckout(
  record: DeviceRecord, stripe: Stripe, now: Date,
): Promise<{ record: DeviceRecord; url: string | null }> {
  if (!record.checkout) return { record, url: null };
  const session = await stripe.session(record.checkout);
  if (session === 'failed') return { record, url: null };
  if (session !== 'missing' && session.status === 'open') return { record, url: session.url };

  const { checkout: _done, ...rest } = record;
  const bought = session !== 'missing' && session.status === 'complete' ? session.subscription : null;
  return { record: bought ? { ...rest, ...bought, checkedAt: now.toISOString() } : rest, url: null };
}

function stale(record: DeviceRecord, now: Date): boolean {
  if (!record.subscription || FINAL_STATUS.includes(record.status ?? '')) return false;
  const checked = time(record.checkedAt);
  if (now.getTime() - checked > RECHECK_HOURS * 3600 * 1000) return true;
  // Passou o dia de cobrar ou de acabar desde a última vez.
  const turn = time(record.renewsAt ?? record.endsAt);
  return turn > checked && turn <= now.getTime();
}

/** Sem resposta do Stripe fica o que já se sabia: ninguém perde a premium por isso. */
async function refresh(record: DeviceRecord, stripe: Stripe, now: Date): Promise<DeviceRecord> {
  if (!record.subscription || !stale(record, now)) return record;
  const found = await stripe.subscription(record.subscription);
  if (found === 'failed') return record;
  if (found === 'missing') return { trialStart: record.trialStart, checkout: record.checkout };
  return { ...record, ...found, checkedAt: now.toISOString() };
}

/**
 * A assinatura e a conta, uma para a outra.
 *
 * Quem paga num telemóvel com conta deixa lá escrito qual é a assinatura. Quem
 * entra nessa conta noutro telemóvel encontra-a.
 */
async function shareWithAccount(
  record: DeviceRecord, account: string, stripe: Stripe, store: KvStore, now: Date,
): Promise<DeviceRecord> {
  const key = SUBSCRIPTION_OF + account;
  const known = await store.get(key);
  if (subscriptionOpen(record, now)) {
    if (known !== record.subscription) await store.put(key, record.subscription as string);
    return record;
  }
  if (!known || known === record.subscription) return record;
  const found = await stripe.subscription(known);
  if (typeof found === 'string') return record;
  const joined = { ...record, ...found, checkedAt: now.toISOString() };
  return subscriptionOpen(joined, now) ? joined : record;
}

async function verifiedAccount(value: unknown, env: LicencaEnv): Promise<string | null> {
  const credentials = readCredentials(value);
  if (!credentials || !env.PUSH) return null;
  return await checkAccount(env.PUSH, credentials) === 'ok' ? credentials.id : null;
}

/* --- Os pedidos ------------------------------------------------------------------ */

interface Visit {
  body: Record<string, unknown>;
  device: string;
  record: DeviceRecord;
  save(next: DeviceRecord): Promise<void>;
}

/** O que todos os pedidos têm em comum: um aparelho, e o que se sabe dele. */
async function open(
  request: Request, env: LicencaEnv, cors: Record<string, string>, now: Date,
): Promise<Visit | Response> {
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('payload_too_large', 413, cors);
  let body: Record<string, unknown> | null;
  try {
    body = JSON.parse(raw) as Record<string, unknown> | null;
  } catch {
    return fail('invalid_json', 400, cors);
  }

  const device = typeof body?.device === 'string' ? body.device : '';
  if (!body || !deviceShape.test(device)) return fail('invalid_request', 400, cors);

  const store = env.LICENCAS as KvStore;
  const key = `dispositivo:${device}`;
  const save = (next: DeviceRecord): Promise<void> => writeJson(store, key, next);
  let record = await readJson<DeviceRecord>(store, key);
  if (!record) {
    record = { trialStart: day(now) };
    await save(record);
  }
  return { body, device, record, save };
}

/** Põe o aparelho em dia: o pagamento aberto, a assinatura, e a conta. */
async function settle(
  { body, record, save }: Visit, env: LicencaEnv, now: Date, stripe: Stripe,
): Promise<{ record: DeviceRecord; url: string | null }> {
  if (record.lifetime) return { record, url: null };
  const checkout = await settleCheckout(record, stripe, now);
  let next = await refresh(checkout.record, stripe, now);
  const account = await verifiedAccount(body.account, env);
  if (account) next = await shareWithAccount(next, account, stripe, env.LICENCAS as KvStore, now);
  if (next !== record) await save(next);
  return { record: next, url: checkout.url };
}

export async function handleLicenca(
  request: Request,
  url: URL,
  env: LicencaEnv,
  cors: Record<string, string>,
  now: Date = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  // Sem pagamentos configurados a aplicação não é cobrada a ninguém. É o que
  // mantém a IA aberta a toda a gente enquanto a loja não existir.
  if (!paymentsConfigured(env)) return json({ state: 'unmanaged' satisfies LicenceState }, 200, cors);
  const visit = await open(request, env, cors, now);
  if (visit instanceof Response) return visit;
  const { body, device } = visit;

  if (url.pathname === '/api/licenca/codigo') {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const access = env.ACCESS_CODE?.trim();
    if (!code || !access || !sameSecret(code, access)) return fail('invalid_code', 400, cors);
    const record = { ...visit.record, lifetime: true };
    await visit.save(record);
    return json(await withQuestions(device, record, env, now), 200, cors);
  }

  if (url.pathname === '/api/licenca') {
    const { record } = await settle(visit, env, now, stripeOf(env, fetcher));
    return json({ ...await withQuestions(device, record, env, now), canBuy: true }, 200, cors);
  }

  return fail('not_found', 404, cors);
}

/* --- Pagar e gerir --------------------------------------------------------------- */

const appUrl = (env: LicencaEnv): string =>
  `${(env.APP_URL ?? '').trim().replace(/\/+$/, '')}/#/assinatura`;

/**
 * Abre o pagamento, ou devolve o que já estava aberto.
 *
 * Nunca há dois pagamentos por acabar no mesmo telemóvel, e quem já paga não
 * consegue pagar outra vez.
 */
export async function handleCheckout(
  request: Request,
  url: URL,
  env: LicencaEnv,
  cors: Record<string, string>,
  now: Date = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (!paymentsConfigured(env)) return fail('not_configured', 503, cors);
  const visit = await open(request, env, cors, now);
  if (visit instanceof Response) return visit;

  const stripe = stripeOf(env, fetcher);
  const { record, url: pending } = await settle(visit, env, now, stripe);
  if (record.lifetime || subscriptionOpen(record, now)) return fail('already_paid', 409, cors);
  if (pending) return json({ url: pending }, 200, cors);
  // Há um pagamento por esclarecer e o Stripe não respondeu: pode já estar pago.
  if (record.checkout) return fail('upstream_error', 502, cors);

  /*
   * No ecrã principal do iPhone, o Stripe abre por cima da aplicação e não
   * partilha nada com ela: voltar para a PACE ali dentro mostrava uma aplicação
   * vazia a quem acabou de pagar. Aí volta-se a uma página daqui, que diz para
   * fechar. No browser volta-se à aplicação, que está no mesmo sítio.
   */
  const installed = visit.body.standalone === true;
  const session = await stripe.startCheckout({
    price: env.STRIPE_PRICE_ID?.trim() ?? '',
    device: visit.device,
    successUrl: installed ? `${url.origin}/api/pagamento/pago` : appUrl(env),
    cancelUrl: installed ? `${url.origin}/api/pagamento/cancelado` : appUrl(env),
  });
  if (typeof session === 'string' || !session.url) return fail('upstream_error', 502, cors);

  await visit.save({ ...record, checkout: session.id });
  return json({ url: session.url }, 200, cors);
}

export async function handleManage(
  request: Request,
  env: LicencaEnv,
  cors: Record<string, string>,
  now: Date = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (!paymentsConfigured(env)) return fail('not_configured', 503, cors);
  const visit = await open(request, env, cors, now);
  if (visit instanceof Response) return visit;
  if (!visit.record.customer) return fail('no_subscription', 404, cors);

  const portal = await stripeOf(env, fetcher).portal(visit.record.customer, appUrl(env));
  return portal ? json({ url: portal }, 200, cors) : fail('upstream_error', 502, cors);
}

/** A página a que se volta depois de pagar com a aplicação instalada. */
export function returnPage(paid: boolean, env: LicencaEnv): Response {
  const title = paid ? 'Está pago. Obrigado!' : 'Não foi cobrado nada';
  const body = paid
    ? 'Fecha esta página e volta à PACE. A premium abre sozinha em poucos segundos.'
    : 'Fecha esta página e volta à PACE. Podes assinar quando quiseres.';
  const link = appUrl(env).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return new Response(`<!doctype html>
<html lang="pt">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PACE</title>
<style>
  :root { color-scheme: light dark; --fundo: #F7F6F3; --texto: #15161A; --leve: #5B5D66 }
  @media (prefers-color-scheme: dark) { :root { --fundo: #0D0E11; --texto: #F4F3F0; --leve: #A3A5AE } }
  body { margin: 0; min-height: 100svh; display: grid; place-content: center; padding: 2rem;
    background: var(--fundo); color: var(--texto); font: 1.0625rem/1.5 system-ui, sans-serif }
  main { max-width: 24rem }
  h1 { margin: 0 0 .75rem; font-size: 1.75rem; line-height: 1.2; text-wrap: balance }
  p { margin: 0 0 1.5rem; color: var(--leve) }
  a { color: inherit; padding: .75rem 0; display: inline-block }
</style>
<main>
  <h1>${title}</h1>
  <p>${body}</p>
  <a href="${link}">Abrir a PACE no browser</a>
</main>
</html>`, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

/* --- A porta da IA ------------------------------------------------ */

export async function licenceOf(request: Request, env: LicencaEnv): Promise<Licence | null> {
  const secret = env.LICENCE_SECRET?.trim();
  if (!secret) return null;
  const header = request.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return null;
  return readLicence(header.slice(7).trim(), secret);
}

/** De onde saem as perguntas de quem mostrou este cartão. */
export async function questionQuota(
  licence: Licence, env: LicencaEnv, now: Date = new Date(),
): Promise<Quota> {
  // A experiência conta por telemóvel, e aí não é preciso ir ler nada.
  const record = licence.kind === 'trial'
    ? null
    : await readJson<DeviceRecord>(env.LICENCAS as KvStore, `dispositivo:${licence.device}`);
  return quotaOf(licence.device, licence.kind, record, now);
}
