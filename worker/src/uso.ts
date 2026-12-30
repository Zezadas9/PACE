/**
 * Quanto cada pessoa já usou.
 *
 * O limite por minuto vive na memória de cada isolate, e por isso é só um
 * travão. Estes vivem no KV e valem para todos: cada pedido à IA custa dinheiro
 * a quem a paga, e uma pessoa sozinha não a pode gastar toda.
 *
 * As perguntas de quem paga contam-se por mês, e as da experiência ao todo. Sem
 * pagamentos ligados, e para proteger uma rede, contam-se por dia.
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

/* --- As perguntas de quem paga --------------------------------------------- */

/** O que cada versão dá. O ecrã da assinatura diz os mesmos números. */
export const PREMIUM_PER_MONTH = 100;
export const MAX_PER_MONTH = 150;
/** Gastas as do mês, a Max continua com uma IA mais simples, que custa muito menos. */
export const MAX_SIMPLE_PER_DAY = 30;
/** Um resumo por semana, e mais um para quem o quiser refazer. */
export const SUMMARIES_PER_WEEK = 2;
/** Para os sete dias de experiência, ao todo. */
export const TRIAL_QUESTIONS = 20;

/** Mais do que um mês, para o contador não desaparecer a meio. */
const QUOTA_TTL_SECONDS = 40 * 24 * 3600;

export interface Quota {
  key: string;
  limit: number;
  /** Quem responde é a IA mais simples. */
  simple?: boolean;
}

interface Count {
  left: number;
  limit: number;
}

export interface Questions extends Count {
  /** As da IA mais simples, por dia. Só na Max. */
  simple?: Count;
}

// Como em cima: um KV que falhe não deixa sem resposta quem pagou.
const usedOf = async (store: KvStore, quota: Quota): Promise<number> =>
  Number(await store.get(quota.key).catch(() => null)) || 0;

const allUsed = (store: KvStore, quotas: Quota[]): Promise<number[]> =>
  Promise.all(quotas.map((quota) => usedOf(store, quota)));

const write = (store: KvStore, quota: Quota, used: number): Promise<void> => store
  .put(quota.key, String(Math.max(0, used)), { expirationTtl: QUOTA_TTL_SECONDS })
  .catch(() => {});

function summary(quotas: Quota[], used: number[]): Questions {
  const total: Questions = { left: 0, limit: 0 };
  quotas.forEach(({ limit, simple }, index) => {
    const count = { left: Math.max(0, limit - (used[index] ?? 0)), limit };
    if (simple) total.simple = count;
    else Object.assign(total, count);
  });
  return total;
}

export async function questionsLeft(store: KvStore, quotas: Quota[]): Promise<Questions> {
  return summary(quotas, await allUsed(store, quotas));
}

/**
 * Gasta uma pergunta antes de a fazer. Null quando já não há nenhuma.
 *
 * Os sacos vão por ordem: só se mexe no segundo depois de o primeiro acabar.
 */
export async function takeQuestion(
  store: KvStore, quotas: Quota[],
): Promise<{ quota: Quota; questions: Questions } | null> {
  const used = await allUsed(store, quotas);
  const index = quotas.findIndex((quota, i) => (used[i] ?? 0) < quota.limit);
  const quota = quotas[index];
  if (!quota) return null;
  used[index] = (used[index] ?? 0) + 1;
  await write(store, quota, used[index] ?? 0);
  return { quota, questions: summary(quotas, used) };
}

/** A IA não respondeu: a pergunta volta para quem a fez. */
export async function returnQuestion(store: KvStore, quota: Quota): Promise<void> {
  await write(store, quota, await usedOf(store, quota) - 1);
}
