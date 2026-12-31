import { beforeEach, describe, expect, it } from 'vitest';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import type { StoragePort } from '../platform/types';
import { saveQuickLog, savePlannedAsDone, quickSports } from './quickLog';
import { setWorkoutDay, trainingWeek } from './trainingWeek';

const HOJE = '2026-12-31';
let repos: Repositories;

const cria = (title: string, weekdays: number[], extra: object = {}): string => {
  const { id } = repos.workouts.create({ title, type: 'strength', weekdays, estimatedMin: 45, ...extra });
  // Feito há muito, para a semana inteira contar.
  repos.workouts.byId(id)!.createdAt = '2026-01-01T09:00:00.000Z';
  return id;
};
const semana = (date = HOJE): string[] => trainingWeek(repos, date, HOJE)
  .map((day) => `${day.date.slice(8)} ${day.items.map((item) => `${item.title}:${item.state}`).join(', ')}`.trim());

beforeEach(async () => {
  const storage = {
    name: 'mem', isAvailable: async () => true, get: async () => null, set: async () => {}, remove: async () => {}, keys: async () => [],
  } as unknown as StoragePort;
  const store = new Store(storage);
  await store.load();
  repos = createRepositories(store);
});

describe('a semana de treinos', () => {
  it('de segunda a domingo, com o treino de cada dia', () => {
    cria('Pernas', [2, 5]);
    cria('Costas', [4]);
    expect(semana()).toEqual(['28', '29 Pernas:missed', '30', '31 Costas:planned', '01 Pernas:planned', '02', '03']);
  });

  it('o que se fez aparece uma vez, e ganha ao que estava marcado', () => {
    const costas = cria('Costas', [4]);
    savePlannedAsDone(repos, costas, { minutes: 50, difficulty: null, date: HOJE });
    const run = quickSports(repos).find((sport) => sport.id === 'running')!;
    saveQuickLog(repos, { sport: run, minutes: 30, difficulty: null, date: HOJE });
    const quinta = trainingWeek(repos, HOJE, HOJE)[3]!;
    expect(quinta.items.map((item) => [item.state, item.minutes])).toEqual([['done', 50], ['done', 30]]);
    expect(quinta.items[1]!.sport).toBe('running');
  });

  it('um plano novo não ficou por fazer antes de existir, nem antes de começar', () => {
    const novo = cria('Novo', [1, 4]);
    repos.workouts.byId(novo)!.createdAt = '2026-12-31T10:00:00.000Z';
    cria('Ano novo', [1], { startDate: '2027-01-04' });
    expect(semana()[0]).toBe('28');
    expect(semana()[3]).toBe('31 Novo:planned');
    expect(semana('2027-01-07')[0]).toBe('04 Novo:planned, Ano novo:planned');
  });

  it('um treino arquivado desaparece do que falta, mas não do que se fez', () => {
    const pernas = cria('Pernas', [2, 5]);
    savePlannedAsDone(repos, pernas, { minutes: 40, difficulty: null, date: '2026-12-29' });
    repos.workouts.update(pernas, { archived: true });
    expect(semana().slice(1, 5)).toEqual(['29 Pernas:done', '30', '31', '01']);
  });

  it('marca e desmarca um dia da semana', () => {
    const id = cria('Pernas', [5]);
    setWorkoutDay(repos, repos.workouts.byId(id)!, 0, true);
    setWorkoutDay(repos, repos.workouts.byId(id)!, 0, true);
    expect(repos.workouts.byId(id)!.weekdays).toEqual([0, 5]);
    expect(semana()[6]).toBe('03 Pernas:planned');
    setWorkoutDay(repos, repos.workouts.byId(id)!, 5, false);
    expect(repos.workouts.byId(id)!.weekdays).toEqual([0]);
  });
});
