import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleConta, MAX_NEW_PER_DAY } from '../src/conta';
import { resetRateLimit, type Env } from '../src/http';
import worker from '../src/index';
import type { KvStore } from '../src/kv';
import { AI_PER_ACCOUNT, AI_PER_NETWORK, overDailyLimit } from '../src/uso';

function memory(): KvStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async get(key) { return data.get(key) ?? null; },
    async put(key, value) { data.set(key, value); },
    async delete(key) { data.delete(key); },
    async list() { return { keys: [], list_complete: true }; },
  };
}

const ID = 'a'.repeat(32);
const TOKEN = 'b'.repeat(64);

let store: ReturnType<typeof memory>;
beforeEach(() => { store = memory(); resetRateLimit(); });

async function call(
  path: string, body: unknown, ip = '1.1.1.1',
): Promise<{ status: number; body: Record<string, unknown> }> {
  const url = new URL(`https://worker.dev/api/conta/${path}`);
  const request = new Request(url, {
    method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(body),
  });
  const response = await handleConta(request, url, { PUSH: store }, {});
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

describe('a conta', () => {
  it('guarda, e devolve o mesmo', async () => {
    const saved = await call('guardar', { id: ID, token: TOKEN, base: null, data: 'cifrado' });
    expect(saved.status).toBe(200);

    const read = await call('ler', { id: ID, token: TOKEN });
    expect(read.body).toMatchObject({ data: 'cifrado', version: saved.body.version });
  });

  it('não descarrega outra vez o que o telemóvel já tem', async () => {
    const { body } = await call('guardar', { id: ID, token: TOKEN, base: null, data: 'cifrado' });
    expect((await call('ler', { id: ID, token: TOKEN, known: body.version })).body.data).toBeNull();
  });

  it('não abre com outra senha, nem para ler, nem para escrever, nem para apagar', async () => {
    await call('guardar', { id: ID, token: TOKEN, base: null, data: 'cifrado' });
    const wrong = { id: ID, token: 'c'.repeat(64) };
    expect((await call('ler', wrong)).status).toBe(403);
    expect((await call('guardar', { ...wrong, base: null, data: 'x' })).status).toBe(403);
    expect((await call('apagar', wrong)).status).toBe(403);
    expect((await call('ler', { id: ID, token: TOKEN })).body.data).toBe('cifrado');
  });

  it('não deixa um telemóvel atrasado escrever por cima do outro', async () => {
    const first = await call('guardar', { id: ID, token: TOKEN, base: null, data: 'um' });
    await call('guardar', { id: ID, token: TOKEN, base: first.body.version, data: 'dois' });
    const late = await call('guardar', { id: ID, token: TOKEN, base: first.body.version, data: 'tarde' });
    expect(late.status).toBe(409);
    expect((await call('ler', { id: ID, token: TOKEN })).body.data).toBe('dois');
  });

  it('apaga tudo o que sabia', async () => {
    await call('guardar', { id: ID, token: TOKEN, base: null, data: 'cifrado' });
    await call('apagar', { id: ID, token: TOKEN });
    expect([...store.data.keys()].filter((key) => key.includes(ID))).toEqual([]);
    expect((await call('ler', { id: ID, token: TOKEN })).status).toBe(404);
  });

  it('trava quem cria contas em série', async () => {
    const id = (n: number): string => n.toString(16).padStart(32, '0');
    for (let n = 0; n < MAX_NEW_PER_DAY; n += 1) {
      expect((await call('guardar', { id: id(n), token: TOKEN, base: null, data: 'x' })).status).toBe(200);
    }
    expect((await call('guardar', { id: id(99), token: TOKEN, base: null, data: 'x' })).status).toBe(429);
    expect((await call('guardar', { id: id(99), token: TOKEN, base: null, data: 'x' }, '2.2.2.2')).status).toBe(200);
  });

  it('nunca guarda a senha nem o IP', async () => {
    await call('guardar', { id: ID, token: TOKEN, base: null, data: 'cifrado' }, '9.8.7.6');
    const everything = JSON.stringify([...store.data]);
    expect(everything).not.toContain(TOKEN);
    expect(everything).not.toContain('9.8.7.6');
  });

  it('recusa um pedido mal formado', async () => {
    expect((await call('ler', { id: '../sub', token: TOKEN })).status).toBe(400);
    expect((await call('guardar', { id: ID, token: TOKEN, base: 1, data: 'x' })).status).toBe(400);
    expect((await call('outra', { id: ID, token: TOKEN })).status).toBe(404);
  });
});

describe('o limite diário', () => {
  it('conta por pessoa e recomeça no dia seguinte', async () => {
    const monday = new Date('2026-12-28T10:00:00Z');
    for (let n = 0; n < 3; n += 1) expect(await overDailyLimit(store, 'rita', 3, monday)).toBe(false);
    expect(await overDailyLimit(store, 'rita', 3, monday)).toBe(true);
    expect(await overDailyLimit(store, 'outra', 3, monday)).toBe(false);
    expect(await overDailyLimit(store, 'rita', 3, new Date('2026-12-29T10:00:00Z'))).toBe(false);
  });

  it('um armazenamento em baixo não fecha a porta a ninguém', async () => {
    const broken = { ...store, get: async () => { throw new Error('kv'); } };
    expect(await overDailyLimit(broken, 'rita', 1)).toBe(false);
  });

  it('trava a IA antes de ela custar dinheiro', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    // O contador de hoje já no fim, para as duas maneiras de contar.
    const full: KvStore = {
      ...store,
      get: async (key) => (key.startsWith('uso:') ? String(Math.max(AI_PER_ACCOUNT, AI_PER_NETWORK)) : null),
    };
    const response = await worker.fetch(new Request('https://worker.dev/api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:4173' },
      body: JSON.stringify({ message: 'olá', context: contexto() }),
    }), { ANTHROPIC_API_KEY: 'chave-de-teste', PUSH: full } as Env);
    vi.unstubAllGlobals();

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'daily_limit' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function contexto(): unknown {
  return {
    today: '2026-12-29',
    settings: { enabled: true, categories: {} },
    profile: null,
  };
}
