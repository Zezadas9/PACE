import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDays, flameUntil, handleEquipa, isPaused, MAX_MEMBERS, MAX_NEW_TEAMS, teamDay, TRIPS,
  type Member, type Team,
} from '../src/equipa';
import { resetRateLimit } from '../src/http';
import worker from '../src/index';
import type { KvStore } from '../src/kv';

function memory(): KvStore & { data: Map<string, string>; writes: number } {
  const data = new Map<string, string>();
  const store = {
    data,
    writes: 0,
    async get(key: string) { return data.get(key) ?? null; },
    async put(key: string, value: string) { store.writes += 1; data.set(key, value); },
    async delete(key: string) { data.delete(key); },
    async list() { return { keys: [], list_complete: true }; },
  };
  return store;
}

const HOJE = '2026-12-31';
const dia = (back: number): string => addDays(HOJE, -back);

let store: ReturnType<typeof memory>;
beforeEach(() => { store = memory(); resetRateLimit(); });

interface View {
  code: string; name: string; error?: string;
  flame: { days: number; best: number; rest: number; today: boolean };
  members: Array<{
    id: string; nick: string; me: boolean; metres: number; done: boolean; paused: boolean;
    touched: boolean; removable: boolean;
  }>;
  trip: { id: string; metres: number };
  finished: Array<{ id: string; on: string }>;
  touches: Array<{ nick: string; at: string }>;
}


async function call(
  path: string, body: unknown, today = HOJE, env: object = {}, fetcher?: typeof fetch,
): Promise<{ status: number; body: View }> {
  const url = new URL(`https://worker.dev/api/equipa/${path}`);
  const request = new Request(url, {
    method: 'POST', headers: { 'cf-connecting-ip': '1.1.1.1' }, body: JSON.stringify(body),
  });
  const response = await handleEquipa(
    request, url, { PUSH: store, ...env }, {}, new Date(`${today}T15:00:00Z`), fetcher,
  );
  return { status: response.status, body: await response.json() as View };
}

const pessoa = (n: number): { member: string; token: string } => ({
  member: String(n).repeat(16), token: String(n).repeat(64),
});
const criar = (over: object = {}, today = HOJE): ReturnType<typeof call> => call('criar', {
  ...pessoa(1), nick: 'Rita', name: 'Os do costume', trip: 'costa', today, days: {}, ...over,
}, today);
const entrar = (code: string, n: number, over: object = {}, today = HOJE): ReturnType<typeof call> => call('entrar', {
  ...pessoa(n), code, nick: `Pessoa ${n}`, today, days: {}, ...over,
}, today);
const contar = (code: string, n: number, days: Record<string, number>, today = HOJE): ReturnType<typeof call> => (
  call('dia', { ...pessoa(n), code, today, days }, today));

describe('a chama da equipa', () => {
  const quem = (since: string, ...days: string[]): Member => ({
    nick: 'x', seal: '', since, base: 0, push: null, seen: since,
    days: Object.fromEntries(days.map((day) => [day, 0])),
  });
  const equipa = (createdOn: string): Pick<Team, 'createdOn' | 'mark'> => ({ createdOn, mark: null });
  const todos = (from: number, to: number): string[] => (
    Array.from({ length: from - to + 1 }, (_, index) => dia(from - index)));

  it('sobe quando todos fazem alguma coisa, e hoje nunca a parte', () => {
    const pessoas = [quem(dia(5), ...todos(4, 1)), quem(dia(5), ...todos(4, 0))];
    expect(flameUntil(equipa(dia(5)), pessoas, HOJE, HOJE)).toMatchObject({ run: 4, best: 4 });
    pessoas[0]!.days[HOJE] = 0;
    expect(flameUntil(equipa(dia(5)), pessoas, HOJE, HOJE).run).toBe(5);
  });

  it('parte se faltar uma pessoa, a não ser que haja folga', () => {
    const pessoas = [quem(dia(12), ...todos(11, 1)), quem(dia(12), ...todos(11, 1))];
    delete pessoas[1]!.days[dia(9)];
    // Dois dias, partiu, e oito depois disso.
    expect(flameUntil(equipa(dia(12)), pessoas, HOJE, HOJE)).toMatchObject({ run: 8, rest: 1 });
    // A meio da segunda série já havia uma folga, e foi ela que se gastou.
    pessoas[1]!.days[dia(9)] = 0;
    delete pessoas[1]!.days[dia(2)];
    expect(flameUntil(equipa(dia(12)), pessoas, HOJE, HOJE)).toMatchObject({ run: 10, rest: 0 });
  });

  it('quem entra num dia ajuda e não trava, e quem desaparece fica em pausa', () => {
    const [a, b] = [quem(dia(9), ...todos(9, 1)), quem(dia(9), ...todos(9, 1))];
    const nova = quem(dia(4));
    expect(teamDay([a, b, nova], dia(4))).toBe('kept');
    expect(teamDay([a, b, nova], dia(3))).toBe('missed');
    expect(isPaused(nova, dia(1))).toBe(false);
    expect(isPaused(nova, HOJE)).toBe(true);
    expect(teamDay([a, b, nova], HOJE)).toBe('missed');
    a.days[HOJE] = 0;
    b.days[HOJE] = 0;
    expect(teamDay([a, b, nova], HOJE)).toBe('kept');
  });

  it('com uma pessoa só, não sobe nem parte', () => {
    expect(teamDay([quem(dia(3), dia(1))], dia(1))).toBe('neutral');
  });
});

describe('a equipa', () => {
  it('cria-se, entra-se com o código, e soma os quilómetros de todos', async () => {
    const { body: nova } = await criar({ days: { [HOJE]: 5000 } });
    expect(nova.code).toMatch(/^[0-9A-Z]{8}$/);
    const { status, body } = await entrar(nova.code, 2, { days: { [HOJE]: 3000.4, [dia(1)]: 9000 } });
    expect(status).toBe(200);
    // O que se fez antes de entrar não conta.
    expect(body.trip).toEqual({ id: 'costa', metres: 8000 });
    expect(body.members.map(({ nick, me, metres, done }) => [nick, me, metres, done])).toEqual([
      ['Rita', false, 5000, true], ['Pessoa 2', true, 3000, true],
    ]);
    expect(body.flame).toMatchObject({ days: 1, today: true });
  });

  it('aos outros só mostra a alcunha, os quilómetros e se já fez alguma coisa hoje', async () => {
    const { body } = await criar({ days: { [HOJE]: 5000 } });
    const outra = (await entrar(body.code, 2)).body;
    expect(Object.keys(outra.members[0]!).sort()).toEqual([
      'done', 'id', 'me', 'metres', 'nick', 'paused', 'removable', 'touched',
    ]);
    expect(JSON.stringify(outra)).not.toContain(pessoa(1).token);
    // E a senha nem sequer fica guardada.
    expect([...store.data.values()].join()).not.toContain(pessoa(1).token);
  });

  it('não deixa ninguém fazer-se passar por outra pessoa', async () => {
    const { body } = await criar();
    for (const path of ['dia', 'sair', 'toques', 'entrar']) {
      const answer = await call(path, {
        member: pessoa(1).member, token: pessoa(9).token, code: body.code, today: HOJE, days: {}, nick: 'Eu',
      });
      expect(answer.status).toBe(403);
    }
    expect((await call('dia', { ...pessoa(9), code: body.code, today: HOJE, days: {} })).body.error).toBe('no_member');
    expect((await call('dia', { ...pessoa(1), code: 'ZZZZZZZZ', today: HOJE, days: {} })).body.error).toBe('no_team');
  });

  it('leva no máximo seis pessoas, e quem já lá está volta a entrar', async () => {
    const { body: { code } } = await criar();
    for (let n = 2; n <= MAX_MEMBERS; n += 1) expect((await entrar(code, n)).status).toBe(200);
    expect((await entrar(code, 7)).body.error).toBe('team_full');
    expect((await entrar(code, 6, { nick: 'Outro nome' })).body.members).toHaveLength(MAX_MEMBERS);
  });

  it('um dia desmarcado deixa de contar, e só se escreve quando muda alguma coisa', async () => {
    const { body: { code } } = await criar({}, dia(2));
    await contar(code, 1, { [dia(2)]: 1000, [dia(1)]: 2000 }, dia(1));
    const { body } = await contar(code, 1, { [dia(2)]: 1000 }, dia(1));
    expect(body.trip.metres).toBe(1000);
    const antes = store.writes;
    await contar(code, 1, { [dia(2)]: 1000 }, dia(1));
    expect(store.writes).toBe(antes);
  });

  it('recusa um dia que não pode ser hoje, e metros que ninguém faz', async () => {
    const { body: { code } } = await criar();
    expect((await call('dia', { ...pessoa(1), code, today: '2027-02-01', days: {} })).status).toBe(400);
    expect((await call('dia', { ...pessoa(1), code, today: '2026-02-31', days: {} })).status).toBe(400);
    expect((await contar(code, 1, { [HOJE]: 9e6 })).status).toBe(400);
    // Um dia no futuro, ou de antes da janela, não entra.
    expect((await contar(code, 1, { '2027-01-02': 5000, '2026-01-01': 5000 })).body.trip.metres).toBe(0);
  });

  it('limpa a alcunha, e não aceita uma vazia nem enorme', async () => {
    const { body } = await criar({ nick: '  Zé\n\u202eda  Horta ' });
    expect(body.members[0]?.nick).toBe('Zé da Horta');
    expect((await criar({ nick: ' \n ' })).status).toBe(400);
    expect((await criar({ nick: 'a'.repeat(21) })).status).toBe(400);
  });

  it('volta à lista quem outra pessoa apagou dela sem querer', async () => {
    const { body: { code } } = await criar();
    await entrar(code, 2);
    const key = `equipa:${code}`;
    store.data.set(key, JSON.stringify({ ...JSON.parse(store.data.get(key)!) as Team, members: [pessoa(1).member] }));
    expect((await contar(code, 2, {})).body.members).toHaveLength(2);
  });

  it('põe um teto às equipas novas de cada rede', async () => {
    for (let n = 0; n < MAX_NEW_TEAMS; n += 1) expect((await criar()).status).toBe(200);
    expect((await criar()).status).toBe(429);
  });
});

describe('a viagem', () => {
  it('tem as mesmas viagens e as mesmas distâncias que a aplicação', () => {
    const app = readFileSync(fileURLToPath(new URL('../../src/domain/tripsData.ts', import.meta.url).href), 'utf8');
    const theirs = [...app.matchAll(/id: '([\w-]+)'.*?metres: (\d+)/g)].map((found) => [found[1], Number(found[2])]);
    expect(TRIPS).toEqual(theirs);
  });

  it('chega ao fim, fica na lista, e os quilómetros a mais seguem para a próxima', async () => {
    const { body: { code } } = await criar({}, dia(1));
    const { body } = await contar(code, 1, { [dia(1)]: 60_000, [HOJE]: 50_000 });
    expect(body.finished).toEqual([{ id: 'costa', on: HOJE }]);
    expect(body.trip).toEqual({ id: 'algarve', metres: 110_000 - TRIPS[0]![1] });
  });

  it('muda-se a meio sem perder o que já se andou', async () => {
    const { body: { code } } = await criar({ days: { [HOJE]: 40_000 } });
    const { body } = await call('viagem', { ...pessoa(1), code, today: HOJE, trip: 'paris' });
    expect(body.trip).toEqual({ id: 'paris', metres: 40_000 });
    expect((await call('viagem', { ...pessoa(1), code, today: HOJE, trip: 'lua' })).status).toBe(400);
  });
});

describe('sair e tirar', () => {
  it('quem sai deixa os quilómetros e a chama, e leva o resto', async () => {
    const dias = (n: number): Record<string, number> => (
      Object.fromEntries(Array.from({ length: n }, (_, index) => [dia(5 - index), 1000])));
    const { body: { code } } = await criar({}, dia(5));
    await entrar(code, 2, {}, dia(5));
    await entrar(code, 3, {}, dia(5));
    for (const n of [1, 2]) await contar(code, n, dias(5));
    expect((await contar(code, 3, dias(5))).body.flame.days).toBe(5);

    expect((await call('sair', { ...pessoa(3), code, today: HOJE })).status).toBe(200);
    expect([...store.data].some(([key, value]) => `${key}${value}`.includes('Pessoa 3'))).toBe(false);
    const { body } = await contar(code, 1, dias(5));
    expect(body.members).toHaveLength(2);
    expect(body.trip.metres).toBe(15_000);
    expect(body.flame.days).toBe(5);
    expect((await contar(code, 3, {})).body.error).toBe('no_member');
  });

  it('a última pessoa a sair apaga a equipa', async () => {
    const { body: { code } } = await criar();
    await call('sair', { ...pessoa(1), code, today: HOJE });
    expect([...store.data.keys()].filter((key) => !key.startsWith('uso:'))).toEqual([]);
  });

  it('só se tira quem não dá notícias há mais de duas semanas', async () => {
    const { body: { code } } = await criar({}, dia(20));
    await entrar(code, 2, {}, dia(20));
    const target = pessoa(2).member;
    const cedo = await call('tirar', { ...pessoa(1), code, today: dia(8), target }, dia(8));
    expect(cedo.body.error).toBe('still_active');
    expect((await contar(code, 1, {})).body.members[1]?.removable).toBe(true);
    expect((await call('tirar', { ...pessoa(1), code, today: HOJE, target })).body.members).toHaveLength(1);
  });
});

describe('os toques', () => {
  it('um por dia a quem falta, e aparece do outro lado', async () => {
    const { body: { code } } = await criar();
    await entrar(code, 2);
    const to = pessoa(1).member;
    const { body } = await call('toque', { ...pessoa(2), code, today: HOJE, to });
    expect(body.members[0]?.touched).toBe(true);
    const antes = store.writes;
    await call('toque', { ...pessoa(2), code, today: HOJE, to });
    expect(store.writes).toBe(antes);

    expect((await contar(code, 1, {})).body.touches).toMatchObject([{ nick: 'Pessoa 2' }]);
    expect((await call('toques', { ...pessoa(1), code })).body).toMatchObject({
      team: 'Os do costume', touches: [{ nick: 'Pessoa 2' }],
    });
  });

  it('não incomoda quem já fez o dia', async () => {
    const { body: { code } } = await criar({ days: { [HOJE]: 0 } });
    await entrar(code, 2);
    const { body } = await call('toque', { ...pessoa(2), code, today: HOJE, to: pessoa(1).member });
    expect(body.members[0]?.touched).toBe(false);
  });

  it('avisa o telemóvel com um push vazio, e só se esse telemóvel aceitou avisos', async () => {
    const pair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'],
    ) as CryptoKeyPair;
    const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey;
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
    const env = {
      VAPID_PRIVATE_KEY: d,
      VAPID_PUBLIC_KEY: btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    };
    const push = 'telemovel-da-rita-1';
    store.data.set(`sub:${push}`, JSON.stringify({ endpoint: 'https://web.push.apple.com/x' }));
    const { body: { code } } = await criar({ push });
    await entrar(code, 2);
    const fetcher = vi.fn(async () => new Response(null, { status: 201 }));
    const toque = { ...pessoa(2), code, today: HOJE, to: pessoa(1).member };
    await call('toque', toque, HOJE, env, fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(endpoint).toBe('https://web.push.apple.com/x');
    expect(init.body).toBeUndefined();

    // Quem não aceitou avisos vê o toque quando abrir a aplicação.
    await call('toque', { ...pessoa(1), code, today: HOJE, to: pessoa(2).member }, HOJE, env, fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('um passado comprido', () => {
  it('fecha-se sem mudar a chama nem os quilómetros', async () => {
    const start = dia(120);
    const { body: { code } } = await criar({ trip: 'paris' }, start);
    await entrar(code, 2, {}, start);
    let last: View | undefined;
    for (let back = 119; back >= 0; back -= 1) {
      const today = dia(back);
      const days = Object.fromEntries(Array.from({ length: 14 }, (_, index) => addDays(today, -index))
        .filter((day) => day > start).map((day) => [day, 1000]));
      await contar(code, 1, days, today);
      last = (await contar(code, 2, days, today)).body;
    }
    expect(last?.flame).toMatchObject({ days: 120, best: 120, rest: 2 });
    expect(last?.trip.metres).toBe(240_000);
    const guardado = JSON.parse(store.data.get(`membro:${code}:${pessoa(1).member}`)!) as Member;
    expect(Object.keys(guardado.days).length).toBeLessThan(70);
    expect(store.data.size).toBeLessThan(10);
  });
});

describe('a porta', () => {
  it('existe no servidor, e recusa quem vem de outro sítio', async () => {
    const env = { PUSH: store, ALLOWED_ORIGINS: 'https://pace.test' };
    const ask = (origin: string): Promise<Response> => worker.fetch(new Request('https://worker.dev/api/equipa/criar', {
      method: 'POST', headers: { origin }, body: '{}',
    }), env as never);
    expect((await ask('https://pace.test')).status).toBe(400);
    expect((await ask('https://outro.test')).status).toBe(403);
    expect((await call('__proto__', {})).status).toBe(404);
  });
});
