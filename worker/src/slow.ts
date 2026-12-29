/**
 * Responder devagar sem parecer que se morreu.
 *
 * Um plano de corrida leva um minuto a escrever. O iPhone desiste de um pedido
 * que fica sessenta segundos sem receber nada — e do lado de lá isso lê-se como
 * "sem rede", quando a resposta vinha a caminho.
 *
 * Por isso, passados uns segundos, começa-se a responder: um espaço de vez em
 * quando, e no fim o JSON. Espaços antes de um JSON não contam para nada, por
 * isso quem lê com `response.json()` não dá por eles — nem uma aplicação já
 * instalada, que não sabe que isto existe.
 *
 * O preço: depois de o primeiro byte sair, o código HTTP já é 200. Um erro que
 * apareça mais tarde vai no corpo, em `error`, e o cliente olha para lá.
 */

import { json } from './http';

export const HEARTBEAT_MS = 8_000;

export interface Outcome {
  status: number;
  body: unknown;
}

export async function respondWhenReady(
  pending: Promise<Outcome>,
  cors: Record<string, string>,
  heartbeatMs = HEARTBEAT_MS,
): Promise<Response> {
  const settled = pending.catch((): Outcome => ({ status: 502, body: { error: 'unavailable' } }));

  // As respostas rápidas ficam como sempre foram, com o código HTTP certo.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const early = await Promise.race([
    settled,
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), heartbeatMs); }),
  ]);
  clearTimeout(timer);
  if (early) return json(early.body, early.status, cors);

  const encoder = new TextEncoder();
  let beat: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(' '));
      beat = setInterval(() => controller.enqueue(encoder.encode(' ')), heartbeatMs);
      const outcome = await settled;
      clearInterval(beat);
      try {
        controller.enqueue(encoder.encode(JSON.stringify(outcome.body)));
        controller.close();
      } catch {
        /* Quem pediu já se foi embora. */
      }
    },
    cancel() {
      clearInterval(beat);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // Sem isto, um intermediário pode guardar os espaços e entregá-los no fim.
      'cache-control': 'no-store, no-transform',
      ...cors,
    },
  });
}
