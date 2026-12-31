import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRateLimit, type Env } from '../src/http';
import worker from '../src/index';
import type { KvStore } from '../src/kv';
import { handleMensagem, MESSAGE, MESSAGES_PER_NETWORK, type MensagensEnv } from '../src/mensagens';

function memory(): KvStore & { data: Map<string, string>; ttl: Map<string, number | undefined> } {
  const data = new Map<string, string>();
  const ttl = new Map<string, number | undefined>();
  return {
    data, ttl,
    async get(key) { return data.get(key) ?? null; },
    async put(key, value, options) { data.set(key, value); ttl.set(key, options?.expirationTtl); },
    async delete(key) { data.delete(key); },
    async list() { return { keys: [], list_complete: true }; },
  };
}

const MESSAGE_BODY = {
  kind: 'mensagem', text: 'O botão não faz nada.', email: null, build: '0.3.0 (abc)', language: 'pt',
  place: '/treino', device: 'iPhone', failure: null,
};

let store: ReturnType<typeof memory>;
let env: MensagensEnv;
let mails: Array<Record<string, unknown>>;
const fetcher = (async (_url: string, init: RequestInit) => {
  mails.push(JSON.parse(String(init.body)) as Record<string, unknown>);
  return new Response('{}', { status: 201 });
}) as unknown as typeof fetch;

const send = async (body: unknown, ip = '1.1.1.1'): Promise<{ status: number; error?: string }> => {
  const response = await handleMensagem(new Request('https://worker.dev/api/mensagem', {
    method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(body),
  }), env, {}, new Date('2027-01-10T10:00:00Z'), fetcher);
  return { status: response.status, ...await response.json() as { error?: string } };
};
const kept = (): Array<[string, string]> => [...store.data].filter(([key]) => key.startsWith(MESSAGE));

beforeEach(() => { store = memory(); env = { PUSH: store }; mails = []; resetRateLimit(); });

describe('as mensagens para quem faz a PACE', () => {
  it('guarda a mensagem, com data e com prazo', async () => {
    expect((await send(MESSAGE_BODY)).status).toBe(200);
    const [[key, value]] = kept() as [[string, string]];
    expect(key).toMatch(/^mensagem:2027-01-10T10:00:00\.000Z:/);
    expect(JSON.parse(value)).toMatchObject({ text: 'O botão não faz nada.', email: null });
    expect(store.ttl.get(key)).toBe(90 * 24 * 3600);
  });

  it('aceita um problema sem texto, mas não uma mensagem vazia', async () => {
    expect((await send({ ...MESSAGE_BODY, kind: 'erro', text: '', failure: 'TypeError: x' })).status).toBe(200);
    expect((await send({ ...MESSAGE_BODY, text: '  ' })).error).toBe('invalid_request');
    expect((await send({ ...MESSAGE_BODY, email: 'isto não é um email' })).error).toBe('invalid_email');
  });

  it('com o email ligado, chega também por lá, e responde-se a quem escreveu', async () => {
    env = { PUSH: store, EMAIL_API_KEY: 'chave', EMAIL_FROM: 'pace@exemplo.pt' };
    await send({ ...MESSAGE_BODY, email: 'Pessoa@exemplo.pt', text: '<b>olá</b>' });
    expect(mails[0]).toMatchObject({
      to: [{ email: 'pace@exemplo.pt' }], replyTo: { email: 'pessoa@exemplo.pt' }, subject: 'PACE: uma mensagem',
    });
    expect(mails[0]!.htmlContent).toContain('&lt;b&gt;olá');
  });

  it('se não ficar em lado nenhum, diz que não chegou', async () => {
    store.put = async () => { throw new Error('sem escritas'); };
    expect((await send(MESSAGE_BODY)).error).toBe('not_saved');
  });

  it('tem um limite por dia', async () => {
    for (let i = 0; i < MESSAGES_PER_NETWORK; i += 1) await send(MESSAGE_BODY);
    expect((await send(MESSAGE_BODY)).status).toBe(429);
    expect((await send(MESSAGE_BODY, '2.2.2.2')).status).toBe(200);
  });

  it('passa pelo Worker, e uma origem desconhecida não', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const request = (origin: string): Request => new Request('https://worker.dev/api/mensagem', {
      method: 'POST', headers: { origin }, body: JSON.stringify(MESSAGE_BODY),
    });
    expect((await worker.fetch(request('http://localhost:4173'), env as Env)).status).toBe(200);
    expect((await worker.fetch(request('https://outra.exemplo'), env as Env)).status).toBe(403);
  });
});
