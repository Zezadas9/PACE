/**
 * O que as pessoas mandam a quem faz a PACE: uma mensagem, ou um problema.
 *
 * Nada chega aqui sozinho. Um ecrã que falha mostra um botão, e só vai o que a
 * pessoa vê e decide enviar: o que escreveu, a versão da aplicação, o telemóvel
 * e a falha. Os registos dela nunca vão.
 *
 * Fica no KV noventa dias, e depois apaga-se sozinho. Lê-se com
 * `npm run worker:mensagens`. Com o email configurado, chega também por lá.
 */

import { z } from 'zod';
import { emailConfigured, readEmail, sendEmail, type CorreioEnv } from './correio';
import { clientIp, fail, json } from './http';
import type { KvStore } from './kv';
import { overDailyLimit } from './uso';

export interface MensagensEnv extends CorreioEnv {
  PUSH?: KvStore;
}

export const MESSAGE = 'mensagem:';
const KEEP_SECONDS = 90 * 24 * 3600;
const MAX_BODY = 24_000;

/** Por rede, e ao todo: o KV gratuito tem um teto de escritas, que é da conta também. */
export const MESSAGES_PER_NETWORK = 10;
export const MESSAGES_PER_DAY = 150;

const short = z.string().trim().max(400);

const schema = z.object({
  kind: z.enum(['mensagem', 'erro']),
  text: z.string().trim().max(3000),
  email: z.string().max(254).nullable(),
  build: short,
  language: z.string().max(8),
  place: short,
  device: short,
  failure: z.string().max(6000).nullable(),
}).refine((message) => message.text !== '' || message.failure !== null);

export async function handleMensagem(
  request: Request,
  env: MensagensEnv,
  cors: Record<string, string>,
  now = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  const store = env.PUSH;
  if (!store) return fail('not_configured', 503, cors);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('payload_too_large', 413, cors);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid_json', 400, cors);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail('invalid_request', 400, cors);

  const message = parsed.data;
  const email = message.email?.trim() ? readEmail(message.email) : null;
  if (message.email?.trim() && !email) return fail('invalid_email', 400, cors);

  if (await overDailyLimit(store, `mensagem:${clientIp(request)}`, MESSAGES_PER_NETWORK, now)
    || await overDailyLimit(store, 'mensagens', MESSAGES_PER_DAY, now)) {
    return fail('daily_limit', 429, cors);
  }

  const kept = { at: now.toISOString(), ...message, email };
  const saved = await store
    .put(`${MESSAGE}${kept.at}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify(kept), {
      expirationTtl: KEEP_SECONDS,
    })
    .then(() => true, () => false);

  const to = readEmail(env.EMAIL_FROM);
  const sent = emailConfigured(env) && to !== null && await sendEmail(env, {
    to,
    replyTo: email,
    subject: message.kind === 'erro' ? 'PACE: um problema' : 'PACE: uma mensagem',
    lines: [
      message.text,
      message.failure ?? '',
      `${message.build} | ${message.language} | ${message.place} | ${message.device}`,
      email ? `Responder a: ${email}` : 'Sem email para responder.',
    ].filter((line) => line !== ''),
  }, fetcher);

  // Basta um dos dois. Dizer que chegou sem ter chegado é que não.
  return saved || sent ? json({ ok: true }, 200, cors) : fail('not_saved', 502, cors);
}
