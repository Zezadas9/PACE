import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMAIL_OF, handleConta, RECOVERY } from '../src/conta';
import { readEmail } from '../src/correio';
import { resetRateLimit, type Env } from '../src/http';
import worker from '../src/index';
import type { KvStore } from '../src/kv';
import {
  CODES_PER_EMAIL, handleRecuperar, hintOf, recoveryConfigured, TRIES_PER_NETWORK, type RecuperarEnv,
} from '../src/recuperar';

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

const ME = { id: 'a'.repeat(32), token: 'b'.repeat(64) };
const OTHER = { id: 'c'.repeat(32), token: 'd'.repeat(64) };
const ACCOUNT = 'PACE-7K2QM-9XWTB-0123A-ZZZZZ';
const EMAIL = 'pessoa@exemplo.pt';
const NOW = new Date('2027-01-10T10:00:00Z');

let store: ReturnType<typeof memory>;
let env: RecuperarEnv;
let sent: Array<{ to: string; subject: string; code: string; text: string }>;
let works: Array<Promise<unknown>>;
let mailStatus: number;

const fetcher = (async (_url: string, init: RequestInit) => {
  const mail = JSON.parse(String(init.body)) as {
    to: Array<{ email: string }>; subject: string; textContent: string;
  };
  if (mailStatus < 300) {
    sent.push({
      to: mail.to[0]!.email, subject: mail.subject, text: mail.textContent,
      code: /[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(mail.textContent)?.[0] ?? '',
    });
  }
  return new Response('{}', { status: mailStatus });
}) as unknown as typeof fetch;

async function call(path: string, body: unknown, now = NOW, ip = '1.1.1.1'): Promise<{ status: number; body: Record<string, unknown> }> {
  const url = new URL(`https://worker.dev/api/conta/${path}`);
  const request = new Request(url, {
    method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(body),
  });
  const response = await handleRecuperar(request, url, env, {}, (work) => works.push(work), now, fetcher);
  await Promise.all(works);
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

async function createAccount(who: { id: string; token: string }): Promise<void> {
  const url = new URL('https://worker.dev/api/conta/guardar');
  await handleConta(new Request(url, {
    method: 'POST', body: JSON.stringify({ ...who, base: null, data: 'cifrado' }),
  }), url, { PUSH: store }, {});
}

async function link(who = ME, email = EMAIL, account = ACCOUNT): Promise<{ status: number; body: Record<string, unknown> }> {
  const { body } = await call('email/pedir', { ...who, email });
  return call('email/confirmar', { ...who, email, account, ticket: body.ticket, code: sent.at(-1)!.code });
}

beforeEach(async () => {
  store = memory();
  sent = [];
  works = [];
  mailStatus = 201;
  resetRateLimit();
  env = { PUSH: store, RECOVERY_SECRET: 'segredo-de-teste', EMAIL_API_KEY: 'chave', EMAIL_FROM: 'pace@exemplo.pt' };
  await createAccount(ME);
  await createAccount(OTHER);
});

describe('recuperar a conta pelo email', () => {
  it('liga o email, e devolve o código da conta a quem o tem', async () => {
    expect(await link()).toEqual({ status: 200, body: { email: 'p•••@exemplo.pt' } });
    expect((await call('email/estado', ME)).body).toEqual({ email: 'p•••@exemplo.pt' });

    const { body } = await call('recuperar/pedir', { email: ' Pessoa@Exemplo.PT ', language: 'en' });
    expect(sent.at(-1)).toMatchObject({ to: EMAIL, subject: 'Recover your PACE account' });
    const code = sent.at(-1)!.code.toLowerCase().replace('-', ' ');
    expect(await call('recuperar/abrir', { email: EMAIL, ticket: body.ticket, code }))
      .toEqual({ status: 200, body: { account: ACCOUNT } });
  });

  it('não guarda o email nem o código da conta à vista', async () => {
    await link();
    const kept = JSON.stringify([...store.data]);
    expect(kept).not.toContain('pessoa');
    expect(kept).not.toContain(ACCOUNT);
    expect(kept).not.toContain('7K2QM');
  });

  it('com outro segredo, a cópia guardada não se abre', async () => {
    await link();
    const kept = [...store.data].find(([key]) => key.startsWith(RECOVERY))![1];
    env = { ...env, RECOVERY_SECRET: 'outro' };
    const { body } = await call('recuperar/pedir', { email: EMAIL });
    // Com o segredo trocado, o resumo é outro: põe-se lá a cópia antiga à força.
    await link(OTHER);
    const key = [...store.data.keys()].filter((name) => name.startsWith(RECOVERY)).at(-1)!;
    store.data.set(key, kept);
    expect(body.ticket).toBeTypeOf('string');
    const again = await call('recuperar/pedir', { email: EMAIL });
    expect((await call('recuperar/abrir', { email: EMAIL, ticket: again.body.ticket, code: sent.at(-1)!.code })).status)
      .toBe(404);
  });

  it('responde o mesmo a um email que não conhece, e não lhe envia nada', async () => {
    await link();
    const before = sent.length;
    const known = await call('recuperar/pedir', { email: EMAIL });
    const unknown = await call('recuperar/pedir', { email: 'ninguem@exemplo.pt' });
    expect(sent.length).toBe(before + 1);
    expect(unknown.status).toBe(known.status);
    expect(Object.keys(unknown.body)).toEqual(Object.keys(known.body));
  });

  it('só aceita o código certo, do email certo, para aquilo a que serve, e a tempo', async () => {
    await link();
    const { body } = await call('recuperar/pedir', { email: EMAIL });
    const { code } = sent.at(-1)!;
    const open = { email: EMAIL, ticket: body.ticket, code };
    expect((await call('recuperar/abrir', { ...open, code: '0000-0000' })).body.error).toBe('wrong_code');
    expect((await call('recuperar/abrir', { ...open, email: 'outra@exemplo.pt' })).body.error).toBe('wrong_code');
    expect((await call('recuperar/abrir', { ...open, ticket: 'a.b' })).body.error).toBe('wrong_code');
    expect((await call('recuperar/abrir', { ...open, ticket: undefined })).body.error).toBe('wrong_code');
    expect((await call('email/confirmar', { ...ME, ...open, account: ACCOUNT })).body.error).toBe('wrong_code');
    const late = new Date(NOW.getTime() + 31 * 60_000);
    expect((await call('recuperar/abrir', open, late)).body.error).toBe('wrong_code');
    expect((await call('recuperar/abrir', open)).status).toBe(200);
  });

  it('não liga um email sem provar que é da pessoa, nem à conta de outra', async () => {
    const { body } = await call('email/pedir', { ...ME, email: EMAIL });
    const confirm = { email: EMAIL, account: ACCOUNT, ticket: body.ticket, code: sent.at(-1)!.code };
    expect((await call('email/confirmar', { ...ME, ...confirm, code: '1111-1111' })).status).toBe(403);
    expect((await call('email/confirmar', { ...OTHER, ...confirm })).status).toBe(403);
    expect((await call('email/confirmar', { ...ME, ...confirm, account: 'qualquer coisa' })).status).toBe(400);
    expect([...store.data.keys()].some((key) => key.startsWith(RECOVERY))).toBe(false);
  });

  it('um email abre uma conta só, e a outra não fica sem ele', async () => {
    await link();
    expect((await link(OTHER, EMAIL, 'PACE-AAAAA-BBBBB-CCCCC-DDDDD')).body.error).toBe('email_in_use');
    const { body } = await call('recuperar/pedir', { email: EMAIL });
    expect((await call('recuperar/abrir', { email: EMAIL, ticket: body.ticket, code: sent.at(-1)!.code })).body.account)
      .toBe(ACCOUNT);
  });

  it('trocar de email esquece o anterior', async () => {
    await link();
    await link(ME, 'nova@exemplo.pt');
    expect([...store.data.keys()].filter((key) => key.startsWith(RECOVERY))).toHaveLength(1);
    expect((await call('email/estado', ME)).body.email).toBe('n•••@exemplo.pt');
  });

  it('tirar o email, ou apagar a conta, não deixa nada para trás', async () => {
    const left = (): string[] => [...store.data.keys()]
      .filter((key) => key.startsWith(RECOVERY) || key.startsWith(EMAIL_OF));
    await link();
    await call('email/tirar', ME);
    expect(left()).toEqual([]);

    await link();
    const url = new URL('https://worker.dev/api/conta/apagar');
    await handleConta(new Request(url, { method: 'POST', body: JSON.stringify(ME) }), url, { PUSH: store }, {});
    expect(left()).toEqual([]);
  });

  it('exige a senha da conta para ver, ligar ou tirar o email', async () => {
    await link();
    const wrong = { id: ME.id, token: 'e'.repeat(64) };
    for (const path of ['estado', 'pedir', 'confirmar', 'tirar']) {
      expect((await call(`email/${path}`, { ...wrong, email: EMAIL })).status).toBe(403);
    }
    expect((await call('email/estado', ME)).body.email).toBe('p•••@exemplo.pt');
  });

  it('não enche a caixa de ninguém, nem deixa tentar para sempre', async () => {
    for (let i = 0; i < CODES_PER_EMAIL; i += 1) await call('recuperar/pedir', { email: EMAIL }, NOW, `2.2.2.${i}`);
    expect((await call('recuperar/pedir', { email: EMAIL }, NOW, '3.3.3.3')).status).toBe(429);

    for (let i = 0; i < TRIES_PER_NETWORK; i += 1) await call('recuperar/abrir', { email: EMAIL, ticket: 'a.b', code: '0000-0000' });
    expect((await call('recuperar/abrir', { email: EMAIL, ticket: 'a.b', code: '0000-0000' })).status).toBe(429);
  });

  it('diz que não enviou, em vez de fingir', async () => {
    mailStatus = 401;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await call('email/pedir', { ...ME, email: EMAIL })).body.error).toBe('not_sent');
  });

  it('sem chave, remetente ou segredo, está desligado', async () => {
    expect(recoveryConfigured(env)).toBe(true);
    for (const missing of ['PUSH', 'RECOVERY_SECRET', 'EMAIL_API_KEY', 'EMAIL_FROM'] as const) {
      const less = { ...env, [missing]: undefined };
      expect(recoveryConfigured(less)).toBe(false);
    }
    env = { ...env, EMAIL_API_KEY: '' };
    expect((await call('recuperar/pedir', { email: EMAIL })).status).toBe(503);
  });

  it('o Worker encaminha, e o /health diz se está ligado', async () => {
    const health = await worker.fetch(new Request('https://worker.dev/health'), env as Env);
    expect(await health.json()).toMatchObject({ recovery: true });
    const state = await worker.fetch(new Request('https://worker.dev/api/conta/email/estado', {
      method: 'POST', body: JSON.stringify(ME),
    }), env as Env);
    expect(await state.json()).toEqual({ email: null });
  });
});

it('lê emails, e recusa o que não é', () => {
  expect(readEmail(' A.b+c@Exemplo.co.pt ')).toBe('a.b+c@exemplo.co.pt');
  for (const bad of ['', 'a', 'a@b', 'a@b.', 'a b@c.pt', 'a@b.pt,c@d.pt', 'a@b.pt\nbcc:x@y.pt', '<a@b.pt>', 5, null]) {
    expect(readEmail(bad)).toBeNull();
  }
  expect(hintOf('joana@exemplo.pt')).toBe('j•••@exemplo.pt');
});
