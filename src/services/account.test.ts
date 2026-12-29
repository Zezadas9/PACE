import { beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../data/repositories';
import { Store } from '../data/store';
import { MemoryStoragePort } from '../platform/web/storage';
import type { AccountCredentials, AccountPort, Platform } from '../platform/types';
import {
  accountOf, createAccount, deleteAccount, joinAccount, leaveAccount, newCode, readCode,
  reviveAccount, syncAccount, type AccountContext,
} from './account';
import { completeOnboarding } from './profile';

/** O servidor, com as mesmas regras do verdadeiro e nenhuma rede. */
class FakeServer implements AccountPort {
  records = new Map<string, { token: string; version: string; updatedAt: string; data: string }>();
  down = false;
  saves = 0;
  private clock = Date.now();

  available(): boolean { return true; }

  async read({ id, token }: AccountCredentials, known: string | null) {
    if (this.down) return { state: 'failed' as const };
    const record = this.records.get(id);
    if (!record) return { state: 'missing' as const };
    if (record.token !== token) return { state: 'failed' as const };
    const { version, updatedAt, data } = record;
    return { state: 'ok' as const, version, updatedAt, data: known === version ? null : data };
  }

  async save({ id, token }: AccountCredentials, base: string | null, data: string) {
    if (this.down) return { state: 'failed' as const };
    if ((this.records.get(id)?.version ?? null) !== base) return { state: 'conflict' as const };
    this.saves += 1;
    this.clock += 1000;
    const next = { version: `v${this.saves}`, updatedAt: new Date(this.clock).toISOString() };
    this.records.set(id, { token, data, ...next });
    return { state: 'ok' as const, ...next };
  }

  async remove({ id }: AccountCredentials): Promise<boolean> {
    return !this.down && this.records.delete(id);
  }
}

let server: FakeServer;

async function phone(name?: string): Promise<AccountContext> {
  const store = new Store(new MemoryStoragePort());
  await store.load();
  const repos = createRepositories(store);
  if (name) {
    completeOnboarding(repos, {
      name, theme: 'dark', birthDate: '2000-01-10', gender: 'undisclosed', weightUnit: 'kg',
      distanceUnit: 'km', heightCm: 170, weightKg: 70, goalTypes: ['improve_fitness'], customGoal: '',
    });
  }
  return { store, repos, platform: { account: server } as unknown as Platform };
}

const titles = (context: AccountContext): string[] =>
  context.repos.workouts.all().map((workout) => workout.title).sort();

beforeEach(() => { server = new FakeServer(); });

describe('o código', () => {
  it('lê-se de volta como a pessoa o escrever', () => {
    const code = newCode();
    expect(code).toMatch(/^PACE(-[0-9A-HJKMNP-TV-Z]{5}){4}$/);
    expect(readCode(code.toLowerCase().replace(/-/g, ' '))).toBe(code);
    expect(readCode(code.slice(5))).toBe(code);
    expect(readCode('PACE-OOOOO-IIIII-LLLLL-00000')).toBe('PACE-00000-11111-11111-00000');
  });

  it('não aceita um código cortado, nem se repete', () => {
    expect(readCode('PACE-12345')).toBeNull();
    expect(readCode('')).toBeNull();
    expect(new Set(Array.from({ length: 50 }, newCode)).size).toBe(50);
  });
});

describe('a conta', () => {
  it('leva os dados para outro telemóvel', async () => {
    const old = await phone('Rita');
    old.repos.workouts.create({ title: 'Pernas' });
    const code = newCode();
    expect(await createAccount(old, code)).toBe(true);

    const fresh = await phone();
    expect(await joinAccount(fresh, code)).toBe('ok');
    expect(fresh.repos.user.get()?.name).toBe('Rita');
    expect(fresh.repos.user.get()?.onboardingCompleted).toBe(true);
    expect(titles(fresh)).toEqual(['Pernas']);
  });

  it('o servidor não vê nada do que lá está', async () => {
    const context = await phone('Rita');
    context.repos.workouts.create({ title: 'Pernas' });
    const code = newCode();
    await createAccount(context, code);

    const [id, record] = [...server.records][0]!;
    const seen = `${id}${record.token}${record.data}${atob(record.data)}`;
    for (const secret of ['Rita', 'Pernas', code, code.replace(/-/g, '')]) {
      expect(seen).not.toContain(secret);
    }
  });

  it('não leva o que é deste telemóvel', async () => {
    const old = await phone('Rita');
    old.repos.settings.updateLicence({ device: 'aparelho-antigo' });
    old.repos.settings.update({ enabled: true, pushId: 'push-antigo' });
    const code = newCode();
    await createAccount(old, code);

    const fresh = await phone();
    await joinAccount(fresh, code);
    expect(fresh.repos.settings.get().licence.device).not.toBe('aparelho-antigo');
    expect(fresh.repos.settings.get().notifications.pushId).toBeNull();
    expect(fresh.repos.settings.get().notifications.enabled).toBe(false);
  });

  it('sem mudanças não gasta uma escrita', async () => {
    const context = await phone('Rita');
    await createAccount(context, newCode());
    expect(server.saves).toBe(1);
    expect(await syncAccount(context)).toBe('ok');
    await context.store.flush();
    expect(await syncAccount(context)).toBe('ok');
    expect(server.saves).toBe(1);
  });

  it('sem rede não cria meia conta', async () => {
    const context = await phone('Rita');
    server.down = true;
    expect(await createAccount(context, newCode())).toBe(false);
    expect(accountOf(context.repos).code).toBeNull();
  });

  it('distingue um código errado de um código que não existe', async () => {
    const context = await phone();
    expect(await joinAccount(context, 'PACE-123')).toBe('invalid');
    expect(await joinAccount(context, newCode())).toBe('unknown');
    server.down = true;
    expect(await joinAccount(context, newCode())).toBe('offline');
  });
});

describe('dois telemóveis', () => {
  async function pair(): Promise<[AccountContext, AccountContext]> {
    const a = await phone('Rita');
    a.repos.workouts.create({ title: 'Pernas' });
    const code = newCode();
    await createAccount(a, code);
    const b = await phone();
    await joinAccount(b, code);
    await syncAccount(b);
    await syncAccount(a);
    return [a, b];
  }

  it('o que se apaga num desaparece no outro', async () => {
    const [a, b] = await pair();
    a.repos.workouts.remove(a.repos.workouts.all()[0]!.id);
    await syncAccount(a);
    await syncAccount(b);
    expect(titles(b)).toEqual([]);
  });

  it('se os dois mudaram, fica o de ambos', async () => {
    const [a, b] = await pair();
    a.repos.workouts.create({ title: 'Costas' });
    b.repos.workouts.create({ title: 'Peito' });
    await syncAccount(a);
    await syncAccount(b);
    await syncAccount(a);
    expect(titles(a)).toEqual(['Costas', 'Peito', 'Pernas']);
    expect(titles(b)).toEqual(titles(a));
  });

  it('um hábito marcado nos dois no mesmo dia conta uma vez', async () => {
    const [a, b] = await pair();
    for (const context of [a, b]) {
      context.repos.habitEntries.create({ habitId: 'agua', date: '2026-12-29', completed: true, value: 1 });
    }
    await syncAccount(a);
    await syncAccount(b);
    expect(b.repos.habitEntries.all()).toHaveLength(1);
  });

  it('o que se escreve a meio da ida ao servidor não se perde', async () => {
    const [a, b] = await pair();
    a.repos.workouts.create({ title: 'Costas' });
    await syncAccount(a);
    const pending = syncAccount(b);
    b.repos.workouts.create({ title: 'Peito' });
    await pending;
    await syncAccount(b);
    expect(titles(b)).toEqual(['Costas', 'Peito', 'Pernas']);
  });

  it('uma conta apagada não leva os dados, e pode voltar', async () => {
    const [a, b] = await pair();
    expect(await deleteAccount(a)).toBe(true);
    expect(accountOf(a.repos).code).toBeNull();
    expect(titles(a)).toEqual(['Pernas']);

    // Pode ser só o servidor ainda a espalhar o que se escreveu há pouco.
    expect(await syncAccount(b)).toBe('later');
    b.repos.settings.updateAccount({ savedAt: '2026-01-01T00:00:00.000Z' });
    expect(await syncAccount(b)).toBe('missing');
    expect(titles(b)).toEqual(['Pernas']);
    expect(accountOf(b.repos).code).not.toBeNull();
    expect(await reviveAccount(b)).toBe('ok');
  });

  it('sair de um telemóvel não apaga nada', async () => {
    const [a] = await pair();
    leaveAccount(a.repos);
    expect(await syncAccount(a)).toBe('off');
    expect(titles(a)).toEqual(['Pernas']);
    expect(server.records.size).toBe(1);
  });
});
