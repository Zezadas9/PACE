/**
 * Quanto cada pessoa já usou.
 *
 * O limite por minuto vive na memória de cada isolate, e por isso é só um
 * travão. Estes vivem no KV e valem para todos: cada pedido à IA custa dinheiro
 * a quem a paga, e uma pessoa sozinha não a pode gastar toda.
 *
 * São dois. As perguntas da premium contam-se por mês, e as da experiência ao
 * todo. Sem pagamentos ligados, e para proteger uma rede, contam-se por dia.
 *
 * O KV não soma de forma atómica. Dois pedidos ao mesmo tempo podem contar por
 * um, e não faz mal: o que se quer é um teto, não uma fatura.
 */

import type { KvStore } from './kv';

const PREFIX = 'uso:';
/** Dois dias, para o contador de hoje sobreviver aos fusos horários. */
const TTL_SECONDS = 2 * 24 * 3600;

/** Pedidos à IA por dia. Uma rede tem mais folga: pode ser uma escola inteira. */
export const AI_PER_ACCOUNT = 60;
export const AI_PER_NETWORK = 150;

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Conta mais um, e diz se passou do limite.
 *
 * O nome vai resumido e com a data: não fica guardado o IP de ninguém. Um KV
 * que falhe não fecha a porta, porque isto protege a conta e não a pessoa.
 */
export async function overDailyLimit(
  store: KvStore,
  who: string,
  limit: number,
  now = new Date(),
): Promise<boolean> {
  try {
    const day = now.toISOString().slice(0, 10);
    const key = `${PREFIX}${day}:${(await sha256(`${day}|${who}`)).slice(0, 32)}`;
    const used = Number(await store.get(key)) || 0;
    if (used >= limit) return true;
    await store.put(key, String(used + 1), { expirationTtl: TTL_SECONDS });
    return false;
  } catch {
    return false;
  }
}

/* --- As perguntas da premium ----------------------------------------------- */

/** O que a premium dá por mês. O ecrã da assinatura diz o mesmo número. */
export const PREMIUM_PER_MONTH = 100;
/** Para os sete dias de experiência, ao todo. */
export const TRIAL_QUESTIONS = 20;

/** Mais do que um mês, para o contador não desaparecer a meio. */
const QUOTA_TTL_SECONDS = 40 * 24 * 3600;

export interface Quota {
  key: string;
  limit: number;
}

export interface Questions {
  left: number;
  limit: number;
}

// Como em cima: um KV que falhe não deixa sem resposta quem pagou.
const usedOf = async (store: KvStore, quota: Quota): Promise<number> =>
  Number(await store.get(quota.key).catch(() => null)) || 0;

const write = (store: KvStore, quota: Quota, used: number): Promise<void> => store
  .put(quota.key, String(Math.max(0, used)), { expirationTtl: QUOTA_TTL_SECONDS })
  .catch(() => {});

export async function questionsLeft(store: KvStore, quota: Quota): Promise<Questions> {
  return { left: Math.max(0, quota.limit - await usedOf(store, quota)), limit: quota.limit };
}

/** Gasta uma pergunta antes de a fazer. Null quando já não há nenhuma. */
export async function takeQuestion(store: KvStore, quota: Quota): Promise<Questions | null> {
  const used = await usedOf(store, quota);
  if (used >= quota.limit) return null;
  await write(store, quota, used + 1);
  return { left: quota.limit - used - 1, limit: quota.limit };
}

/** A IA não respondeu: a pergunta volta para quem a fez. */
export async function returnQuestion(store: KvStore, quota: Quota): Promise<void> {
  await write(store, quota, await usedOf(store, quota) - 1);
}
