import { beforeEach, describe, expect, it } from 'vitest';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import type { StoragePort } from '../platform/types';
import { todayKey } from '../core/utils/date';
import * as training from '../domain/training';
import { QUICK_SPORTS, quickSports, savePlannedAsDone, saveQuickLog } from './quickLog';
import { sportOf } from '../domain/sport';
import { plannedForDay } from './training';

let repos: Repositories;
const today = todayKey();
const sport = (id: string) => QUICK_SPORTS.find((entry) => entry.id === id)!;

beforeEach(async () => {
  const map = new Map<string, unknown>();
  const storage: StoragePort = {
    name: 'memory',
    isAvailable: async () => true,
    get: async <T,>(key: string) => (map.get(key) as T) ?? null,
    set: async (key, value) => { map.set(key, value); },
    remove: async (key) => { map.delete(key); },
    keys: async () => [...map.keys()],
  };
  const store = new Store(storage);
  await store.load();
  repos = createRepositories(store);
});

describe('registo rápido', () => {
  it('cada nome da lista volta a ler-se como o mesmo desporto', () => {
    for (const entry of QUICK_SPORTS) {
      expect(sportOf({ title: entry.label, type: 'other' })).toBe(entry.id);
    }
  });

  it('um jogo de futebol fica no histórico com o nome e o tempo', () => {
    saveQuickLog(repos, { sport: sport('football'), minutes: 60, difficulty: 'hard', date: today });
    const [row] = training.history(repos.workoutSessions.all(), []);
    expect(row).toMatchObject({ title: 'Futebol', durationSec: 3600 });
    expect(row?.session.perceivedEffort).toBeNull();
  });

  it('uma corrida vai para a Atividade, e a distância fica por saber', () => {
    saveQuickLog(repos, { sport: sport('running'), minutes: 30, difficulty: null, date: today });
    expect(repos.workoutSessions.all()).toHaveLength(0);
    expect(repos.activitySessions.all()[0]).toMatchObject({
      type: 'run', durationSec: 1800, distanceM: null,
    });
  });

  it('o que se faz mais vezes passa para a frente', () => {
    saveQuickLog(repos, { sport: sport('surf'), minutes: 60, difficulty: null, date: today });
    expect(quickSports(repos)[0]?.id).toBe('surf');
  });

  it('dar o plano por feito não inventa séries', () => {
    const exercise = repos.exercises.create({ name: 'Agachamento' });
    const workout = repos.workouts.create({
      title: 'Pernas',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      blocks: [{
        id: 'b', section: 'main', exerciseId: exercise.id, sets: 3, reps: 10, loadKg: 60,
        durationSec: null, restSec: 90, note: null,
      }],
    });
    const session = savePlannedAsDone(repos, workout.id, { minutes: 45, difficulty: null, date: today });
    expect(session.completed).toBe(true);
    expect(training.sessionReps(session, workout)).toBe(0);
  });

  it('um jogo de manhã não esconde o treino marcado para hoje', () => {
    const workout = repos.workouts.create({ title: 'Pernas', weekdays: [0, 1, 2, 3, 4, 5, 6] });
    saveQuickLog(repos, { sport: sport('football'), minutes: 60, difficulty: null, date: today });
    expect(plannedForDay(repos, today)).toMatchObject({ session: null, workout: { id: workout.id } });
  });
});
