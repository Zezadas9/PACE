import { beforeEach, describe, expect, it } from 'vitest';
import { addDaysToKey, todayKey } from '../core/utils/date';
import { mergeSnapshots } from '../data/merge';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import { MemoryStoragePort } from '../platform/web/storage';
import { recordWeight, removeWeight, weights } from './body';
import { completeOnboarding, updateBody } from './profile';

let repos: Repositories;
let store: Store;
const today = todayKey();
const ago = (days: number): string => addDaysToKey(today, -days);

beforeEach(async () => {
  store = new Store(new MemoryStoragePort());
  await store.load();
  repos = createRepositories(store);
  completeOnboarding(repos, {
    name: 'Rita', theme: 'dark', birthDate: null, gender: 'undisclosed', weightUnit: 'kg', distanceUnit: 'km',
    heightCm: 170, weightKg: 70, goalTypes: [], customGoal: '',
  });
});

const startedOn = (day: string): void => {
  repos.user.update({ body: { ...repos.user.get()!.body, measuredAt: `${day}T12:00:00.000Z` } });
};

describe('o registo do peso', () => {
  it('começa no peso do perfil, sem escrever nada', () => {
    startedOn(ago(20));
    expect(weights(repos)).toEqual([{ date: ago(20), weightKg: 70 }]);
    expect(repos.bodyEntries.all()).toEqual([]);
  });

  it('a primeira medição nova guarda também a de partida', () => {
    startedOn(ago(20));
    expect(recordWeight(repos, today, 69)).toBe(true);
    expect(weights(repos)).toEqual([{ date: ago(20), weightKg: 70 }, { date: today, weightKg: 69 }]);
    expect(repos.user.get()!.body.weightKg).toBe(69);
  });

  it('no mesmo dia corrige, e não duplica', () => {
    recordWeight(repos, today, 71);
    recordWeight(repos, today, 70.5);
    expect(weights(repos)).toEqual([{ date: today, weightKg: 70.5 }]);
  });

  it('uma medição antiga não muda o peso do perfil', () => {
    recordWeight(repos, ago(3), 68);
    expect(repos.user.get()!.body.weightKg).toBe(70);
    expect(weights(repos)).toHaveLength(2);
  });

  it('apagar a última volta à anterior, e a que resta não se apaga', () => {
    startedOn(ago(20));
    recordWeight(repos, today, 69);
    removeWeight(repos, today);
    expect(repos.user.get()!.body.weightKg).toBe(70);
    removeWeight(repos, ago(20));
    expect(weights(repos)).toHaveLength(1);
  });

  it('recusa pesos e dias impossíveis', () => {
    for (const value of [null, Number.NaN, 0, 7, 900]) expect(recordWeight(repos, today, value)).toBe(false);
    expect(recordWeight(repos, addDaysToKey(today, 1), 70)).toBe(false);
    expect(repos.bodyEntries.all()).toEqual([]);
  });

  it('mudar o peso no Perfil é uma medição; mudar a altura não', () => {
    startedOn(ago(20));
    updateBody(repos, { heightCm: 172 });
    expect(repos.user.get()!.body.heightCm).toBe(172);
    expect(weights(repos)).toEqual([{ date: ago(20), weightKg: 70 }]);
    updateBody(repos, { weightKg: 72 });
    expect(weights(repos).at(-1)).toEqual({ date: today, weightKg: 72 });
    expect(repos.user.get()!.body.heightCm).toBe(172);
  });

  it('dois telemóveis no mesmo dia ficam com uma medição', () => {
    recordWeight(repos, today, 71);
    const mine = structuredClone(store.snapshot);
    const theirs = structuredClone(store.snapshot);
    theirs.bodyEntries = [{ ...theirs.bodyEntries[0]!, id: 'outro', weightKg: 72, updatedAt: '2999-01-01T00:00:00.000Z' }];
    expect(mergeSnapshots(mine, theirs).bodyEntries.map((entry) => entry.weightKg)).toEqual([72]);
  });
});
