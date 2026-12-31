import { beforeEach, describe, expect, it } from 'vitest';
import { handleEquipa } from '../src/equipa';
import { resetRateLimit } from '../src/http';
import worker from '../src/index';
import type { KvStore } from '../src/kv';
import {
  FILES_PER_NETWORK, handlePublicacoes, MAX_IMAGE_BYTES, POSTS_PER_DAY,
} from '../src/publicacoes';

type Value = string | ArrayBuffer;
function memory(): KvStore & { data: Map<string, Value>; ttl: Map<string, number | undefined> } {
  const data = new Map<string, Value>();
  const ttl = new Map<string, number | undefined>();
  return {
    data,
    ttl,
    async get(key: string) { return (data.get(key) ?? null) as string | null; },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      data.set(key, value);
      ttl.set(key, options?.expirationTtl);
    },
    async delete(key: string) { data.delete(key); },
    async list() { return { keys: [], list_complete: true }; },
  };
}

const HOJE = '2026-12-31';
const agora = (time = '15:00', day = HOJE): Date => new Date(`${day}T${time}:00Z`);
const pessoa = (n: number): { member: string; token: string } => ({
  member: String(n).repeat(16), token: String(n).repeat(64),
});
const numero = (n: number): string => n.toString(16).padStart(16, '0');

let store: ReturnType<typeof memory>;
let code: string;

interface Entry {
  id: string; at: string; text: string; by: { id: string; nick: string; me: boolean };
  post: { title: string }; cheers: string[]; cheered: boolean; files: Array<{ id: string }>;
}
interface Answer { status: number; posts: Entry[]; error?: string }

async function equipa(path: string, body: object): Promise<Record<string, unknown>> {
  const url = new URL(`https://worker.dev/api/equipa/${path}`);
  const request = new Request(url, { method: 'POST', body: JSON.stringify(body) });
  return await (await handleEquipa(request, url, { PUSH: store }, {}, agora())).json() as Record<string, unknown>;
}

async function call(path: string, n: number, body: object = {}, now = agora()): Promise<Answer> {
  const url = new URL(`https://worker.dev/api/publicacoes/${path}`);
  const request = new Request(url, { method: 'POST', body: JSON.stringify({ ...pessoa(n), code, ...body }) });
  const response = await handlePublicacoes(request, url, { PUSH: store }, {}, now);
  return { status: response.status, ...await response.json() as Omit<Answer, 'status'> };
}

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
async function ficheiro(
  method: 'GET' | 'POST', n: number, file: string, options: { author?: string; bytes?: Uint8Array; token?: string } = {},
): Promise<Response> {
  const query = new URLSearchParams({ code, member: pessoa(n).member, file, ...(options.author ? { author: options.author } : {}) });
  const url = new URL(`https://worker.dev/api/publicacoes/ficheiro?${query}`);
  return handlePublicacoes(new Request(url, {
    method, headers: { authorization: `Bearer ${options.token ?? pessoa(n).token}` },
    ...(method === 'POST' ? { body: (options.bytes ?? JPG) as unknown as BodyInit } : {}),
  }), url, { PUSH: store }, {}, agora());
}

const treino = (over: object = {}): object => ({
  id: numero(1), text: 'Custou, mas foi.', look: { layout: 'art', backdrop: 'night' }, files: [],
  post: {
    kind: 'workout', sport: 'strength', title: 'Pernas', date: HOJE, durationSec: 3600, distanceM: null,
    paceSecPerKm: null, speedKmh: null, elevationM: null, splits: null, loadKg: 7840, sets: 18, reps: 160,
    muscles: { quads: 1, glutes: 0.8 }, route: null,
  },
  ...over,
});

beforeEach(async () => {
  store = memory();
  resetRateLimit();
  const base = { today: HOJE, days: {} };
  code = String((await equipa('criar', { ...pessoa(1), ...base, nick: 'Rita', name: 'Os do costume' })).code);
  await equipa('entrar', { ...pessoa(2), ...base, code, nick: 'Zé' });
});

describe('publicar', () => {
  it('toda a equipa vê, com o nome de quem publicou', async () => {
    expect((await call('publicar', 1, treino())).status).toBe(200);
    const [post] = (await call('lista', 2)).posts;
    expect(post).toMatchObject({ text: 'Custou, mas foi.', by: { nick: 'Rita', me: false }, post: { title: 'Pernas' } });
    expect((await call('lista', 1)).posts[0]!.by.me).toBe(true);
  });

  it('as mais novas primeiro, e ao fim de trinta dias desaparecem', async () => {
    await call('publicar', 1, treino(), agora('10:00'));
    await call('publicar', 2, treino({ id: numero(2) }), agora('11:00'));
    expect((await call('lista', 1)).posts.map((post) => post.by.nick)).toEqual(['Zé', 'Rita']);
    expect((await call('lista', 1, {}, agora('12:00', '2027-02-01'))).posts).toEqual([]);
    for (const [key, ttl] of store.ttl) if (key.startsWith('posts:')) expect(ttl).toBe(30 * 24 * 3600);
  });

  it('o mesmo pedido duas vezes é uma publicação só, e há um limite por dia', async () => {
    await call('publicar', 1, treino());
    expect((await call('publicar', 1, treino())).posts).toHaveLength(1);
    for (let n = 2; n <= POSTS_PER_DAY; n += 1) await call('publicar', 1, treino({ id: numero(n) }));
    expect(await call('publicar', 1, treino({ id: numero(99) }))).toMatchObject({ status: 429, error: 'daily_limit' });
    expect((await call('publicar', 1, treino({ id: numero(99) }), agora('16:00', '2027-01-01'))).status).toBe(200);
  });

  it('não aceita coordenadas, músculos inventados, nem uma fotografia que não vem', async () => {
    const mau = (post: object): Promise<Answer> => call('publicar', 1, treino({
      post: { ...(treino() as { post: object }).post, ...post },
    }));
    expect((await mau({ route: [[38.72, -9.14], [38.73, -9.15]] })).status).toBe(400);
    expect((await mau({ muscles: { asas: 1 } })).status).toBe(400);
    expect((await mau({ loadKg: -5 })).status).toBe(400);
    expect((await mau({ route: [[0, 0], [500, 1000]] })).status).toBe(200);
    expect((await call('publicar', 1, treino({ id: numero(3), look: { layout: 'art', backdrop: 'media' } }))).status).toBe(400);
  });

  it('o que a pessoa escreve perde o que se esconde, e fica com as linhas', async () => {
    const { posts } = await call('publicar', 1, treino({ text: 'Olá\u202e\n\n\n\nmundo\u0007 ' }));
    expect(posts[0]!.text).toBe('Olá \n\nmundo');
  });
});

describe('quem pode ver', () => {
  it('sem a senha certa, ou fora da equipa, não se vê nada', async () => {
    await call('publicar', 1, treino());
    expect(await call('lista', 2, { token: '9'.repeat(64) })).toMatchObject({ status: 403, error: 'denied' });
    expect(await call('lista', 7)).toMatchObject({ status: 404, error: 'no_member' });
    expect(await call('lista', 1, { code: '00000000' })).toMatchObject({ status: 404, error: 'no_team' });
  });

  it('as fotografias pedem a mesma senha', async () => {
    const nome = `${numero(5)}.jpg`;
    expect((await ficheiro('POST', 1, nome)).status).toBe(200);
    const mine = pessoa(1).member;
    const vista = await ficheiro('GET', 2, nome, { author: mine });
    expect(vista.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await vista.arrayBuffer())).toEqual(JPG);
    expect((await ficheiro('GET', 2, nome, { author: mine, token: '9'.repeat(64) })).status).toBe(403);
    expect((await ficheiro('GET', 7, nome, { author: mine })).status).toBe(404);
    expect((await ficheiro('GET', 2, `${numero(6)}.jpg`, { author: mine })).status).toBe(404);
  });

  it('só entram imagens e vídeos de verdade, e com um tamanho decente', async () => {
    const texto = new TextEncoder().encode('<script>alert(1)</script>');
    expect((await ficheiro('POST', 1, `${numero(5)}.jpg`, { bytes: texto })).status).toBe(400);
    expect((await ficheiro('POST', 1, `${numero(5)}.mp4`, { bytes: JPG })).status).toBe(400);
    expect((await ficheiro('POST', 1, `${numero(5)}.svg`)).status).toBe(400);
    const grande = new Uint8Array(MAX_IMAGE_BYTES + 1);
    grande.set(JPG);
    expect((await ficheiro('POST', 1, `${numero(5)}.jpg`, { bytes: grande })).status).toBe(413);
    for (let n = 1; n < FILES_PER_NETWORK; n += 1) await ficheiro('POST', 1, `${numero(n)}.jpg`);
    expect((await ficheiro('POST', 1, `${numero(999)}.jpg`)).status).toBe(429);
  });
});

describe('força, apagar, sair e denunciar', () => {
  const rita = pessoa(1).member;

  it('dá-se força uma vez, vê-se quem deu, e tira-se', async () => {
    await call('publicar', 1, treino());
    const dada = await call('forca', 2, { author: rita, post: numero(1), on: true });
    expect(dada.posts[0]).toMatchObject({ cheers: ['Zé'], cheered: true });
    await call('forca', 2, { author: rita, post: numero(1), on: true });
    expect((await call('lista', 1)).posts[0]).toMatchObject({ cheers: ['Zé'], cheered: false });
    expect((await call('forca', 2, { author: rita, post: numero(1), on: false })).posts[0]!.cheers).toEqual([]);
  });

  it('só se apaga o que é nosso, e as fotografias vão atrás', async () => {
    const nome = `${numero(5)}.jpg`;
    await ficheiro('POST', 1, nome);
    await call('publicar', 1, treino({ files: [{ id: nome, width: 800, height: 600 }] }));
    expect((await call('apagar', 2, { post: numero(1) })).posts).toHaveLength(1);
    expect((await call('apagar', 1, { post: numero(1) })).posts).toEqual([]);
    expect([...store.data.keys()].filter((key) => key.startsWith('ficheiro:'))).toEqual([]);
  });

  it('quem sai da equipa leva tudo o que publicou', async () => {
    const nome = `${numero(5)}.jpg`;
    await ficheiro('POST', 1, nome);
    await call('publicar', 1, treino({ files: [{ id: nome, width: 800, height: 600 }] }));
    await equipa('sair', { ...pessoa(1), code, today: HOJE });
    expect((await call('lista', 2)).posts).toEqual([]);
    expect([...store.data.keys()].filter((key) => /^(posts|forcas|ficheiro):.*1111/.test(key))).toEqual([]);
  });

  it('uma denúncia chega às mensagens da PACE com o que foi denunciado', async () => {
    await call('publicar', 1, treino());
    expect((await call('denunciar', 2, { author: rita, post: numero(1), reason: 'Ofende' })).status).toBe(200);
    const [chave, texto] = [...store.data].find(([key]) => key.startsWith('mensagem:'))!;
    expect(chave).toMatch(/^mensagem:[0-9TZ:.-]+:[0-9a-f]{8}$/);
    expect(String(texto)).toContain('Ofende');
    expect(String(texto)).toContain('Custou, mas foi.');
    expect(JSON.parse(String(texto))).toMatchObject({ kind: 'denuncia', about: { team: code, author: rita, post: numero(1) } });
    expect((await call('denunciar', 2, { author: rita, post: numero(9), reason: '' })).status).toBe(404);
  });

  it('com o email ligado, a denúncia também chega por lá', async () => {
    await call('publicar', 1, treino());
    const enviados: string[] = [];
    const carteiro = (async (_: unknown, init?: RequestInit) => {
      enviados.push(String(init?.body));
      return new Response('{}', { status: 201 });
    }) as typeof fetch;
    const url = new URL('https://worker.dev/api/publicacoes/denunciar');
    const pedido = new Request(url, {
      method: 'POST', body: JSON.stringify({ ...pessoa(2), code, author: rita, post: numero(1), reason: 'Ofende' }),
    });
    const env = { PUSH: store, EMAIL_API_KEY: 'chave', EMAIL_FROM: 'pace@exemplo.pt' };
    expect((await handlePublicacoes(pedido, url, env, {}, agora(), carteiro)).status).toBe(200);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toContain('Custou, mas foi.');
    // Quem denunciou não vai no email, nem o código da equipa.
    expect(enviados[0]).not.toContain(pessoa(2).member);
    expect(enviados[0]).not.toContain(code);
  });
});

it('passa pela porta do servidor, e só para as origens da PACE', async () => {
  const pedido = (origin: string): Promise<Response> => worker.fetch(new Request('https://worker.dev/api/publicacoes/lista', {
    method: 'POST', headers: { origin }, body: JSON.stringify({ ...pessoa(1), code }),
  }), { PUSH: store } as never, undefined as never);
  expect((await pedido('http://localhost:4173')).status).toBe(200);
  expect((await pedido('https://outro.site')).status).toBe(403);
});
