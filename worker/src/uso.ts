/**
 * Quanto cada pessoa já usou hoje.
 *
 * O limite por minuto vive na memória de cada isolate, e por isso é só um
 * travão. Este vive no KV e vale para todos: cada pedido à IA custa dinheiro a
 * quem a paga, e uma pessoa sozinha não a pode gastar toda.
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
