import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleCheckout, handleLicenca, handleManage, paymentsConfigured, TRIAL_DAYS,
} from '../src/licenca';
import { handleConta, SUBSCRIPTION_OF } from '../src/conta';
import worker from '../src/index';
import { resetRateLimit } from '../src/http';
import type { KvStore } from '../src/kv';
import { readLicence } from '../src/token';
import { AI_PER_NETWORK, PREMIUM_PER_MONTH, TRIAL_QUESTIONS } from '../src/uso';

function memoryStore(): KvStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async get(key) { return data.get(key) ?? null; },
    async put(key, value) { data.set(key, value); },
    async delete(key) { data.delete(key); },
    async list({ prefix }) {
      return {
        keys: [...data.keys()].filter((key) => key.startsWith(prefix)).map((name) => ({ name })),
        list_complete: true,
      };
    },
  };
}

const DEVICE = 'aparelho-de-teste-1234';
const OUTRO = 'outro-aparelho-de-teste';
const CONTA = { id: 'a'.repeat(32), token: 'b'.repeat(64) };
const SECRET = 'segredo-de-assinatura-de-teste';
const DIA_1 = new Date('2026-09-12T10:00:00Z');
const DIA_9 = new Date('2026-09-20T10:00:00Z');

const segundos = (data: string): number => new Date(data).getTime() / 1000;

/** Um Stripe a fingir, com um pagamento e uma assinatura de cada vez. */
function fakeStripe() {
  const pedidos: Array<{ path: string; method: string; fields: URLSearchParams; headers: Headers }> = [];
  const self = {
    pedidos,
    emBaixo: false,
    sessao: null as null | { id: string; status: string; url: string | null; subscription: unknown },
    assinatura: null as null | Record<string, unknown>,
    /** A pessoa escreveu o cartao e pagou. */
    pagar(over: Record<string, unknown> = {}) {
      self.assinatura = {
        id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at: null,
        cancel_at_period_end: false, ended_at: null,
        items: { data: [{ current_period_end: segundos('2026-10-12T10:00:00Z') }] }, ...over,
      };
      if (self.sessao) self.sessao = { ...self.sessao, status: 'complete', url: null };
    },
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const path = url.pathname.replace('/v1', '');
      pedidos.push({
        path, method: init?.method ?? 'GET', fields: new URLSearchParams(String(init?.body ?? '')),
        headers: new Headers(init?.headers),
      });
      if (self.emBaixo) return new Response('{}', { status: 503 });
      const ok = (body: unknown) => new Response(JSON.stringify(body));
      if (path === '/checkout/sessions') {
        self.sessao = {
          id: `cs_${pedidos.length}`, status: 'open',
          url: `https://checkout.stripe.com/c/${pedidos.length}`, subscription: null,
        };
        return ok(self.sessao);
      }
      if (path.startsWith('/checkout/sessions/') && self.sessao) {
        return ok({ ...self.sessao, subscription: self.sessao.status === 'complete' ? self.assinatura : null });
      }
      if (path === '/subscriptions/sub_1' && self.assinatura) return ok(self.assinatura);
      if (path === '/billing_portal/sessions') return ok({ url: 'https://billing.stripe.com/p/x' });
      return new Response('{"error":{"code":"resource_missing"}}', { status: 404 });
    }) as typeof fetch,
  };
  return self;
}

let stripe: ReturnType<typeof fakeStripe>;

let store: ReturnType<typeof memoryStore>;
let env: Parameters<typeof handleLicenca>[2];

beforeEach(() => {
  store = memoryStore();
  stripe = fakeStripe();
  resetRateLimit();
  env = {
    LICENCAS: store,
    PUSH: memoryStore(),
    LICENCE_SECRET: SECRET,
    ACCESS_CODE: 'EXEMPLO-acesso-1',
    STRIPE_SECRET_KEY: 'chave-de-teste',
    STRIPE_PRICE_ID: 'price_1',
    APP_URL: 'https://exemplo.github.io/PACE',
  };
});

async function call(
  path: string,
  body: unknown,
  now = DIA_1,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request(`https://worker.example${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const url = new URL(request.url);
  const response = path === '/api/pagamento/checkout'
    ? await handleCheckout(request, url, env, {}, now, stripe.fetch)
    : path === '/api/pagamento/gerir'
      ? await handleManage(request, env, {}, now, stripe.fetch)
      : await handleLicenca(request, url, env, {}, now, stripe.fetch);
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

describe('sem pagamentos configurados', () => {
  it('nao cobra nada a ninguem', async () => {
    env = {};
    expect(paymentsConfigured(env)).toBe(false);
    const { body } = await call('/api/licenca', { device: DEVICE });
    expect(body.state).toBe('unmanaged');
  });

  it('basta faltar o preco para continuar de graca', () => {
    expect(paymentsConfigured(env)).toBe(true);
    expect(paymentsConfigured({ ...env, STRIPE_PRICE_ID: '' })).toBe(false);
    expect(paymentsConfigured({ ...env, STRIPE_SECRET_KEY: ' ' })).toBe(false);
  });
});

describe('a semana de experiencia', () => {
  it('comeca no primeiro pedido e da um cartao', async () => {
    const { body } = await call('/api/licenca', { device: DEVICE });
    expect(body.state).toBe('trial');
    expect(body.endsAt).toBe('2026-09-19T00:00:00.000Z');

    const licence = await readLicence(String(body.card), SECRET, DIA_1);
    expect(licence).toMatchObject({ device: DEVICE, kind: 'trial' });
  });

  it('conta no servidor, e nao volta atras quando se pergunta outra vez', async () => {
    await call('/api/licenca', { device: DEVICE });
    const { body } = await call('/api/licenca', { device: DEVICE }, new Date('2026-09-15T10:00:00Z'));
    expect(body.endsAt).toBe('2026-09-19T00:00:00.000Z');
    expect(TRIAL_DAYS).toBe(7);
  });

  it('acabada a semana, passa a versao normal e fica sem cartao', async () => {
    await call('/api/licenca', { device: DEVICE });
    const { body } = await call('/api/licenca', { device: DEVICE }, DIA_9);
    expect(body.state).toBe('free');
    expect(body.card).toBeUndefined();
  });

  it('recusa um aparelho com forma estranha', async () => {
    const { status } = await call('/api/licenca', { device: 'curto' });
    expect(status).toBe(400);
  });
});

describe('codigo de acesso', () => {
  it('da acesso permanente, e nao passa pelo Stripe', async () => {
    const { body } = await call('/api/licenca/codigo', { device: DEVICE, code: 'EXEMPLO-acesso-1' }, DIA_9);
    expect(body.state).toBe('lifetime');

    // E continua a valer depois de a experiencia ter acabado.
    expect((await call('/api/licenca', { device: DEVICE }, DIA_9)).body.state).toBe('lifetime');
    expect(stripe.pedidos).toHaveLength(0);
  });

  it('um codigo errado nao passa', async () => {
    const { status } = await call('/api/licenca/codigo', { device: DEVICE, code: 'EXEMPLO-acesso-2' });
    expect(status).toBe(400);
  });

  it('sem codigo configurado, nenhum serve', async () => {
    env.ACCESS_CODE = '';
    expect((await call('/api/licenca/codigo', { device: DEVICE, code: '' })).status).toBe(400);
  });
});

describe('pagar', () => {
  it('abre o pagamento no Stripe, que vende e trata do IVA', async () => {
    const { body } = await call('/api/pagamento/checkout', { device: DEVICE });
    expect(body.url).toBe('https://checkout.stripe.com/c/1');

    const { fields, headers } = stripe.pedidos[0]!;
    expect(Object.fromEntries(fields)).toEqual({
      mode: 'subscription',
      'managed_payments[enabled]': 'true',
      'line_items[0][price]': 'price_1',
      'line_items[0][quantity]': '1',
      client_reference_id: DEVICE,
      allow_promotion_codes: 'true',
      locale: 'pt',
      success_url: 'https://exemplo.github.io/PACE/#/assinatura',
      cancel_url: 'https://exemplo.github.io/PACE/#/assinatura',
    });
    expect(headers.get('authorization')).toBe('Bearer chave-de-teste');
    expect(headers.get('stripe-version')).toMatch(/^2026-/);
  });

  it('com a aplicacao instalada, volta a uma pagina que diz para fechar', async () => {
    await call('/api/pagamento/checkout', { device: DEVICE, standalone: true });
    const voltar = stripe.pedidos[0]!.fields.get('success_url') as string;
    expect(voltar).toBe('https://worker.example/api/pagamento/pago');

    const pagina = await worker.fetch(new Request(voltar), env);
    expect(pagina.headers.get('content-type')).toContain('text/html');
    expect(await pagina.text()).toContain('Está pago');
  });

  it('quem pagou abre logo na volta, sem escrever nada', async () => {
    await call('/api/licenca', { device: DEVICE });
    await call('/api/pagamento/checkout', { device: DEVICE }, DIA_9);
    expect((await call('/api/licenca', { device: DEVICE }, DIA_9)).body.state).toBe('free');

    stripe.pagar();
    const { body } = await call('/api/licenca', { device: DEVICE }, DIA_9);
    expect(body).toMatchObject({ state: 'paid', renewsAt: '2026-10-12T10:00:00.000Z', canManage: true });
    expect(await readLicence(String(body.card), SECRET, DIA_9)).toMatchObject({ kind: 'paid' });
  });

  it('nunca ha dois pagamentos abertos, nem se paga duas vezes', async () => {
    const primeiro = await call('/api/pagamento/checkout', { device: DEVICE });
    const segundo = await call('/api/pagamento/checkout', { device: DEVICE });
    expect(segundo.body.url).toBe(primeiro.body.url);

    stripe.pagar();
    const terceiro = await call('/api/pagamento/checkout', { device: DEVICE });
    expect(terceiro).toMatchObject({ status: 409, body: { error: 'already_paid' } });
    expect(stripe.pedidos.filter(({ path }) => path === '/checkout/sessions')).toHaveLength(1);
  });

  it('sem saber se o anterior foi pago, nao abre outro', async () => {
    await call('/api/pagamento/checkout', { device: DEVICE });
    stripe.emBaixo = true;
    expect((await call('/api/pagamento/checkout', { device: DEVICE })).status).toBe(502);
    stripe.emBaixo = false;
    stripe.pagar();
    expect((await call('/api/licenca', { device: DEVICE }, DIA_9)).body.state).toBe('paid');
  });

  it('um pagamento que expirou da lugar a outro', async () => {
    const primeiro = await call('/api/pagamento/checkout', { device: DEVICE });
    stripe.sessao = { ...stripe.sessao!, status: 'expired', url: null };
    const segundo = await call('/api/pagamento/checkout', { device: DEVICE });
    expect(segundo.status).toBe(200);
    expect(segundo.body.url).not.toBe(primeiro.body.url);
  });
});

describe('a assinatura ao longo do tempo', () => {
  beforeEach(async () => {
    await call('/api/pagamento/checkout', { device: DEVICE });
    stripe.pagar();
    await call('/api/licenca', { device: DEVICE });
    stripe.pedidos.length = 0;
  });
  const estado = async (data: string) => (await call('/api/licenca', { device: DEVICE }, new Date(data))).body;

  it('nao pergunta ao Stripe a cada abertura', async () => {
    expect((await estado('2026-09-12T20:00:00Z')).state).toBe('paid');
    expect(stripe.pedidos).toHaveLength(0);
    await estado('2026-09-13T10:00:00Z');
    expect(stripe.pedidos.map(({ path }) => path)).toEqual(['/subscriptions/sub_1']);
  });

  it('cancelada, vale ate ao fim do que ja foi pago', async () => {
    stripe.pagar({ cancel_at_period_end: true });
    const depois = await estado('2026-10-10T10:00:00Z');
    expect(depois).toMatchObject({ state: 'paid', renewsAt: null, endsAt: '2026-10-12T10:00:00.000Z' });
    // E o cartao nao dura mais do que isso, mesmo sem rede.
    const cartao = await readLicence(String(depois.card), SECRET, DIA_1);
    expect(cartao?.exp).toBe(segundos('2026-10-12T10:00:00Z'));

    stripe.pagar({ status: 'canceled', ended_at: segundos('2026-10-12T10:00:00Z') });
    expect((await estado('2026-10-12T10:00:01Z')).state).toBe('free');
  });

  it('um cartao que falhou nao tranca logo; desistir tranca', async () => {
    stripe.pagar({ status: 'past_due' });
    expect((await estado('2026-10-13T10:00:00Z')).state).toBe('paid');
    stripe.pagar({ status: 'unpaid' });
    expect((await estado('2026-10-20T10:00:00Z')).state).toBe('free');
    // E pagar o que faltava volta a abrir.
    stripe.pagar();
    expect((await estado('2026-10-21T10:00:00Z')).state).toBe('paid');
  });

  it('com o Stripe em baixo, ninguem e trancado', async () => {
    stripe.emBaixo = true;
    expect((await estado('2026-10-01T10:00:00Z')).state).toBe('paid');
  });

  it('gerir leva a pagina do Stripe, e so a quem tem assinatura', async () => {
    const { body } = await call('/api/pagamento/gerir', { device: DEVICE });
    expect(body.url).toBe('https://billing.stripe.com/p/x');
    expect(stripe.pedidos[0]?.fields.get('customer')).toBe('cus_1');
    expect((await call('/api/pagamento/gerir', { device: OUTRO })).status).toBe(404);
  });
});

describe('noutro telemovel', () => {
  const conta = async (path: string, extra: Record<string, unknown> = {}) => {
    const url = new URL(`https://worker.example/api/conta/${path}`);
    const request = new Request(url, { method: 'POST', body: JSON.stringify({ ...CONTA, ...extra }) });
    return handleConta(request, url, env, {});
  };

  beforeEach(async () => {
    await conta('guardar', { base: null, data: 'cifrado' });
    await call('/api/pagamento/checkout', { device: DEVICE });
    stripe.pagar();
  });

  it('a assinatura vai com a conta', async () => {
    await call('/api/licenca', { device: DEVICE, account: CONTA });
    const { body } = await call('/api/licenca', { device: OUTRO, account: CONTA });
    expect(body).toMatchObject({ state: 'paid', canManage: true });
    // E quem ja paga nao consegue pagar outra vez no telemovel novo.
    expect((await call('/api/pagamento/checkout', { device: OUTRO, account: CONTA })).status).toBe(409);
  });

  it('criar a conta depois de pagar tambem serve', async () => {
    await call('/api/licenca', { device: DEVICE });
    expect((await call('/api/licenca', { device: OUTRO, account: CONTA })).body.state).toBe('trial');
    await call('/api/licenca', { device: DEVICE, account: CONTA });
    expect((await call('/api/licenca', { device: OUTRO, account: CONTA })).body.state).toBe('paid');
  });

  it('com a senha errada nao leva nada', async () => {
    await call('/api/licenca', { device: DEVICE, account: CONTA });
    const intruso = { ...CONTA, token: 'c'.repeat(64) };
    expect((await call('/api/licenca', { device: OUTRO, account: intruso })).body.state).toBe('trial');
  });

  it('uma assinatura que acabou nao abre outro telemovel', async () => {
    await call('/api/licenca', { device: DEVICE, account: CONTA });
    stripe.pagar({ status: 'canceled', ended_at: segundos('2026-09-13T10:00:00Z') });
    await call('/api/licenca', { device: OUTRO }, DIA_1);
    expect((await call('/api/licenca', { device: OUTRO, account: CONTA }, DIA_9)).body.state).toBe('free');
  });

  it('apagar a conta apaga a ligacao, e quem pagou continua a ter acesso', async () => {
    await call('/api/licenca', { device: DEVICE, account: CONTA });
    expect(store.data.get(SUBSCRIPTION_OF + CONTA.id)).toBe('sub_1');
    await conta('apagar');
    expect(store.data.has(SUBSCRIPTION_OF + CONTA.id)).toBe(false);
    expect((await call('/api/licenca', { device: DEVICE }, DIA_9)).body.state).toBe('paid');
  });
});

describe('a IA e a premium', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  let modelo: { pedidos: number; emBaixo: boolean };

  beforeEach(() => {
    // So a data: o cartao le o relogio a serio, e o resto do tempo tem de andar.
    vi.useFakeTimers({ now: DIA_1, toFake: ['Date'] });
    modelo = { pedidos: 0, emBaixo: false };
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('stripe.com')) return stripe.fetch(input, init);
      modelo.pedidos += 1;
      if (modelo.emBaixo) {
        return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'x' } }, { status: 400 });
      }
      return Response.json({
        id: 'msg_1', type: 'message', role: 'assistant', model: 'm', stop_reason: 'tool_use',
        content: [{
          type: 'tool_use', id: 'toolu_1', name: 'submit_coach_turn',
          input: { blocks: [{ kind: 'text', text: 'Boa escolha.' }], actions: [], followUps: [] },
        }],
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    });
  });

  async function pedir(path: string, body: unknown, card?: unknown) {
    resetRateLimit();
    const response = await worker.fetch(new Request(`https://worker.example${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(card ? { authorization: `Bearer ${card}` } : {}) },
      body: JSON.stringify(body),
    }), { ...env, ANTHROPIC_API_KEY: 'chave-de-teste' });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }
  const perguntar = (card?: unknown) => pedir('/api/coach', {
    message: 'olá', context: { today: '2026-09-12', settings: { enabled: true, categories: {} }, profile: null },
  }, card);
  const estado = async (device = DEVICE) => (await pedir('/api/licenca', { device })).body;
  /** Poe o contador quase no fim, sem fazer cem perguntas. */
  const gastar = (parte: string, quantas: number): void => {
    for (const key of store.data.keys()) {
      if (key.startsWith('perguntas:') && key.includes(parte)) store.data.set(key, String(quantas));
    }
  };

  it('sem cartao nao se pergunta, e o modelo nem chega a ser chamado', async () => {
    expect(await perguntar()).toEqual({ status: 402, body: { error: 'licence_required' } });
    expect((await perguntar('inventado')).status).toBe(402);
    expect(modelo.pedidos).toBe(0);
  });

  it('sem pagamentos configurados, a IA e de toda a gente', async () => {
    env.STRIPE_PRICE_ID = '';
    expect((await perguntar()).status).toBe(200);
  });

  it('a aplicacao anuncia o mesmo numero que o servidor conta', () => {
    const app = readFileSync(
      fileURLToPath(new URL('../../src/services/subscription.ts', import.meta.url).href), 'utf8',
    );
    expect(app).toContain(`export const PREMIUM_QUESTIONS = ${PREMIUM_PER_MONTH};`);
  });

  it('os alimentos e os avisos sao da versao normal', async () => {
    const alimentos = await worker.fetch(new Request('https://worker.example/api/foods'), env);
    expect(alimentos.status).toBe(400);
    const avisos = await worker.fetch(new Request('https://worker.example/api/push/key'), env);
    expect(avisos.status).not.toBe(402);
  });

  it('a experiencia tem as suas perguntas, contadas ao todo', async () => {
    const { card, questions } = await estado();
    expect(questions).toEqual({ left: TRIAL_QUESTIONS, limit: TRIAL_QUESTIONS });

    expect((await perguntar(card)).body.questions).toEqual({ left: TRIAL_QUESTIONS - 1, limit: TRIAL_QUESTIONS });
    gastar(DEVICE, TRIAL_QUESTIONS);
    expect(await perguntar(card)).toEqual({ status: 429, body: { error: 'question_limit' } });
    expect(modelo.pedidos).toBe(1);
    expect((await estado()).questions).toMatchObject({ left: 0 });
  });

  it('uma pergunta sem resposta nao se gasta', async () => {
    const { card } = await estado();
    modelo.emBaixo = true;
    expect((await perguntar(card)).status).toBe(502);
    expect((await estado()).questions).toMatchObject({ left: TRIAL_QUESTIONS });
  });

  it('muitas experiencias na mesma rede tem um teto', async () => {
    const { card } = await estado();
    await perguntar(card);
    const uso = env.PUSH as ReturnType<typeof memoryStore>;
    for (const key of uso.data.keys()) if (key.startsWith('uso:')) uso.data.set(key, String(AI_PER_NETWORK));
    expect((await perguntar(card)).body).toEqual({ error: 'daily_limit' });
  });

  it('a premium conta por mes, e dois telemoveis gastam do mesmo saco', async () => {
    await pedir('/api/pagamento/checkout', { device: DEVICE, account: CONTA });
    await handleConta(new Request('https://worker.example/api/conta/guardar', {
      method: 'POST', body: JSON.stringify({ ...CONTA, data: 'AAAA', base: null }),
    }), new URL('https://worker.example/api/conta/guardar'), env as never, {});
    stripe.pagar();
    const um = (await pedir('/api/licenca', { device: DEVICE, account: CONTA })).body;
    const dois = (await pedir('/api/licenca', { device: OUTRO, account: CONTA })).body;
    expect([um.state, dois.state]).toEqual(['paid', 'paid']);

    await perguntar(um.card);
    expect((await perguntar(dois.card)).body.questions)
      .toEqual({ left: PREMIUM_PER_MONTH - 2, limit: PREMIUM_PER_MONTH });
    gastar('sub_1', PREMIUM_PER_MONTH);
    expect((await perguntar(um.card)).body).toEqual({ error: 'question_limit' });

    vi.setSystemTime(new Date('2026-10-01T00:00:01Z'));
    expect((await estado()).questions).toEqual({ left: PREMIUM_PER_MONTH, limit: PREMIUM_PER_MONTH });
  });

  it('a experiencia nao gasta as perguntas da premium', async () => {
    const { card } = await estado();
    await perguntar(card);
    await pedir('/api/pagamento/checkout', { device: DEVICE });
    stripe.pagar();
    expect((await estado()).questions).toMatchObject({ left: PREMIUM_PER_MONTH });
  });

  it('um armazenamento em baixo nao deixa sem resposta quem tem a premium', async () => {
    const { card } = await estado();
    env.LICENCAS = { ...store, get: async () => null, put: async () => { throw new Error('kv'); } };
    expect((await perguntar(card)).status).toBe(200);
  });
});
