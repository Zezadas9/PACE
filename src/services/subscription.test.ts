import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import { createUser } from '../core/factories';
import type { LicenceSettings } from '../core/types';
import type { LicenceInfo, LicencePort, Platform, StoragePort } from '../platform/types';
import {
  cardExpiry, checkoutPending, hasMax, hasPremium, questionsText, redeemCode, shouldSync, startCheckout,
  syncLicence, trialDaysLeft,
} from './subscription';

function memoryStorage(): StoragePort {
  const map = new Map<string, unknown>();
  return {
    name: 'memory',
    isAvailable: async () => true,
    get: async <T,>(key: string) => (map.get(key) as T) ?? null,
    set: async (key, value) => { map.set(key, value); },
    remove: async (key) => { map.delete(key); },
    keys: async () => [...map.keys()],
  };
}

/** Um cartao com a validade que se quiser. Nao e assinado: aqui so se le a data. */
function card(expires: Date): string {
  const claims = btoa(JSON.stringify({ sub: 'x', kind: 'trial', exp: Math.floor(expires.getTime() / 1000) }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `cabecalho.${claims}.assinatura`;
}

const settings = (over: Partial<LicenceSettings> = {}): LicenceSettings => ({
  device: 'aparelho', card: null, state: null, plan: null, validUntil: null, endsAt: null,
  renewsAt: null, canManage: false, checkoutAt: null, canBuy: false, canBuyMax: false,
  questions: null,
  checkedAt: null, ...over,
});

const AGORA = new Date('2026-09-12T10:00:00Z');

let repos: Repositories;

beforeEach(async () => {
  const store = new Store(memoryStorage());
  await store.load();
  repos = createRepositories(store);
});

describe('quem tem a premium', () => {
  const premium = (over: Partial<LicenceSettings>): boolean => hasPremium(settings(over), AGORA);

  it('a experiencia, quem paga e quem tem um codigo', () => {
    expect(premium({ state: 'trial', endsAt: '2026-09-19T00:00:00.000Z' })).toBe(true);
    expect(premium({ state: 'paid' })).toBe(true);
    expect(premium({ state: 'lifetime' })).toBe(true);
  });

  it('a versao normal nao, nem uma experiencia que acabou sem rede', () => {
    expect(premium({ state: 'free' })).toBe(false);
    expect(premium({ state: 'trial', endsAt: '2026-09-11T00:00:00.000Z' })).toBe(false);
  });

  it('cancelada, vale ate ao fim do que se pagou', () => {
    expect(premium({ state: 'paid', endsAt: '2026-09-30T00:00:00.000Z' })).toBe(true);
    expect(premium({ state: 'paid', endsAt: '2026-09-10T00:00:00.000Z' })).toBe(false);
  });

  it('sem pagamentos, ou antes de saber, nao se anuncia nada', () => {
    expect(premium({ state: 'unmanaged' })).toBe(true);
    expect(premium({ state: null })).toBe(true);
  });
});

describe('quem tem a Max', () => {
  const max = (over: Partial<LicenceSettings>): boolean => hasMax(settings(over), AGORA);

  it('quem a paga ou tem o codigo dela, enquanto durar', () => {
    expect(max({ state: 'paid', plan: 'max' })).toBe(true);
    expect(max({ state: 'lifetime', plan: 'max' })).toBe(true);
    expect(max({ state: 'paid', plan: 'premium' })).toBe(false);
    expect(max({ state: 'paid', plan: 'max', endsAt: '2026-09-10T00:00:00.000Z' })).toBe(false);
  });

  it('sem pagamentos, toda a gente; antes de saber, ninguem', () => {
    expect(max({ state: 'unmanaged' })).toBe(true);
    expect(max({ state: null })).toBe(false);
  });
});

describe('as perguntas que restam', () => {
  it('dizem-se por extenso', () => {
    const text = (state: LicenceSettings['state'], left: number) =>
      questionsText(settings({ state, questions: { left, limit: 100 } }));
    expect(text('paid', 8)).toBe('Restam 8 perguntas à IA este mês.');
    expect(text('trial', 1)).toBe('Resta 1 pergunta à IA na experiência.');
    expect(text('paid', 0)).toBe('Já não tens perguntas à IA este mês.');
    expect(questionsText(settings({ state: 'free' }))).toBeNull();
  });

  it('na Max dizem quando passa a responder a IA mais simples', () => {
    const max = (left: number, simple: number) => questionsText(settings({
      state: 'paid', plan: 'max', questions: { left, limit: 150, simple: { left: simple, limit: 30 } },
    }));
    expect(max(9, 30)).toBe('Restam 9 perguntas à IA este mês.');
    expect(max(0, 28)).toBe('Já usaste as 150 perguntas do mês com a IA mais forte. '
      + 'Agora responde uma mais simples: restam 28 hoje.');
    expect(max(0, 1)).toContain('resta 1 hoje');
    expect(max(0, 0)).toBe('Já não tens perguntas à IA hoje. Amanhã há mais.');
  });

  it('gastas as do mes, na Max um dia novo faz perguntar outra vez', () => {
    const licence = settings({
      state: 'paid', plan: 'max', checkedAt: '2026-09-12T23:30:00.000Z',
      questions: { left: 0, limit: 150, simple: { left: 0, limit: 30 } },
    });
    expect(shouldSync(licence, new Date('2026-09-12T23:50:00Z'))).toBe(false);
    expect(shouldSync(licence, new Date('2026-09-13T00:10:00Z'))).toBe(true);
  });

  it('um mes novo faz perguntar outra vez', () => {
    const licence = settings({ state: 'paid', checkedAt: '2026-09-30T23:00:00.000Z' });
    expect(shouldSync(licence, new Date('2026-09-30T23:30:00Z'))).toBe(false);
    expect(shouldSync(licence, new Date('2026-10-01T00:30:00Z'))).toBe(true);
  });
});

describe('a contagem da experiencia', () => {
  it('conta os dias que faltam, e nunca menos de zero', () => {
    expect(trialDaysLeft(settings({ state: 'trial', endsAt: '2026-09-15T00:00:00.000Z' }), AGORA)).toBe(3);
    expect(trialDaysLeft(settings({ state: 'trial', endsAt: '2026-09-01T00:00:00.000Z' }), AGORA)).toBe(0);
    expect(trialDaysLeft(settings({ state: 'paid' }), AGORA)).toBeNull();
  });
});

describe('o cartao', () => {
  it('diz a validade sem precisar do segredo', () => {
    expect(cardExpiry(card(new Date('2026-09-19T00:00:00Z')))).toBe('2026-09-19T00:00:00.000Z');
    expect(cardExpiry('lixo')).toBeNull();
  });
});

describe('falar com o servidor', () => {
  function platformWith(port: Partial<LicencePort>): Platform {
    return {
      info: { isStandalone: true },
      licence: {
        status: async () => null,
        redeem: async () => ({ ok: false, error: 'invalid' }),
        checkout: async () => 'failed',
        manage: async () => null,
        ...port,
      },
    } as unknown as Platform;
  }

  it('guarda o que o servidor disser, e cria o aparelho a primeira vez', async () => {
    const info: LicenceInfo = {
      state: 'trial',
      card: card(new Date('2026-09-19T00:00:00Z')),
      endsAt: '2026-09-19T00:00:00.000Z',
      canBuy: true,
    };
    const status = vi.fn(async (_device: string) => info);
    await syncLicence(repos, platformWith({ status }));

    const licence = repos.settings.get().licence;
    expect(licence.state).toBe('trial');
    expect(licence.validUntil).toBe('2026-09-19T00:00:00.000Z');
    expect(licence.device).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(status).toHaveBeenCalledWith(licence.device, null);
  });

  it('sem rede, fica o que ja estava', async () => {
    repos.settings.updateLicence({ state: 'paid', validUntil: '2026-09-30T00:00:00.000Z', checkedAt: 'antes' });
    await syncLicence(repos, platformWith({ status: async () => null }));
    expect(repos.settings.get().licence.state).toBe('paid');
  });

  it('um codigo aceite abre a porta; um recusado diz porque', async () => {
    const info: LicenceInfo = { state: 'lifetime', card: card(new Date('2026-12-12T00:00:00Z')) };
    expect(await redeemCode(repos, platformWith({ redeem: async () => ({ ok: true, info }) }), 'x')).toBe('ok');
    expect(repos.settings.get().licence.state).toBe('lifetime');

    expect(await redeemCode(
      repos, platformWith({ redeem: async () => ({ ok: false, error: 'invalid' }) }), 'x',
    )).toBe('invalid');
  });

  it('leva a conta, e nunca o codigo dela', async () => {
    repos.settings.updateAccount({ code: 'PACE-00000-00000-00000-00000', version: 'v1' });
    const status = vi.fn(async (_device: string, _account: unknown) => ({ state: 'trial' }) as LicenceInfo);
    await syncLicence(repos, platformWith({ status }));
    expect(status.mock.calls[0]?.[1]).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{32}$/), token: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(JSON.stringify(status.mock.calls)).not.toContain('PACE-');
  });

  it('com um pagamento aberto, pergunta sempre que a pessoa volta', async () => {
    const checkout = vi.fn(async () => ({ url: 'https://checkout.stripe.com/x' }));
    expect(await startCheckout(repos, platformWith({ checkout }))).toEqual({
      url: 'https://checkout.stripe.com/x',
    });
    expect(checkout).toHaveBeenCalledWith(expect.any(String), null, true, 'premium');
    await startCheckout(repos, platformWith({ checkout }), 'max');
    expect(checkout).toHaveBeenLastCalledWith(expect.any(String), null, true, 'max');

    repos.settings.updateLicence({ checkedAt: new Date().toISOString() });
    expect(shouldSync(repos.settings.get().licence)).toBe(true);
    const amanha = new Date(Date.now() + 25 * 3600 * 1000);
    expect(checkoutPending(repos.settings.get().licence, amanha)).toBe(false);

    const info: LicenceInfo = { state: 'paid', card: card(new Date(Date.now() + 7 * 864e5)), canManage: true };
    await syncLicence(repos, platformWith({ status: async () => info }));
    expect(repos.settings.get().licence).toMatchObject({ state: 'paid', canManage: true, checkoutAt: null });
    expect(shouldSync(repos.settings.get().licence)).toBe(false);
  });

  it('quem afinal ja pagou nao vai pagar outra vez', async () => {
    const info: LicenceInfo = { state: 'paid', card: card(new Date(Date.now() + 7 * 864e5)) };
    const platform = platformWith({ checkout: async () => 'paid', status: async () => info });
    expect(await startCheckout(repos, platform)).toBe('paid');
    expect(repos.settings.get().licence).toMatchObject({ state: 'paid', checkoutAt: null });
  });

  it('o aparelho e o mesmo entre chamadas', async () => {
    repos.user.set(createUser({ name: 'Demo' }));
    const status = vi.fn(async (_device: string) => ({ state: 'trial' }) as LicenceInfo);
    const platform = platformWith({ status });
    await syncLicence(repos, platform);
    await syncLicence(repos, platform);
    expect(status.mock.calls[0]?.[0]).toBe(status.mock.calls[1]?.[0]);
  });
});
