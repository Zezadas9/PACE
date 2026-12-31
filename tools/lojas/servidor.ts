/**
 * O Worker verdadeiro, com tudo em memória, para as imagens da equipa.
 *
 * Sem segredos não há assinatura nem IA, e nada sai desta máquina.
 */

import { createServer } from 'node:http';
import { install } from './relogio.cjs';
import worker from '../../worker/src/index';

install();

const data = new Map<string, unknown>();
const PUSH = {
  get: async (key: string) => data.get(key) ?? null,
  put: async (key: string, value: unknown) => { data.set(key, value); },
  delete: async (key: string) => { data.delete(key); },
  list: async ({ prefix = '' } = {}) => ({ keys: [...data.keys()].filter((key) => key.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
};
const env = { PUSH, ALLOWED_ORIGINS: process.env.ORIGIN };

/** Uma morada por pedido: o Worker limita os pedidos de cada uma, e aqui vêm todos do mesmo lado. */
let count = 0;

createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = Buffer.concat(chunks);
  const url = new URL(request.url!, `http://localhost:${process.env.PORT}`);
  if (url.pathname === '/__dados') {
    for (const [key, value] of Object.entries(JSON.parse(body.toString()) as Record<string, unknown>)) data.set(key, JSON.stringify(value));
    response.end('{}');
    return;
  }
  const answer = await worker.fetch(new Request(url, {
    method: request.method,
    headers: { ...(request.headers as Record<string, string>), 'cf-connecting-ip': `10.0.${count >> 8}.${count++ & 255}` },
    body: ['GET', 'HEAD', 'OPTIONS'].includes(request.method!) ? undefined : body,
  }), env as never);
  response.writeHead(answer.status, Object.fromEntries(answer.headers));
  response.end(Buffer.from(await answer.arrayBuffer()));
}).listen(Number(process.env.PORT), () => console.log('pronto'));
