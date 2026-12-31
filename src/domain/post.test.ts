import { describe, expect, it } from 'vitest';
import { createActivitySession, createExercise, createWorkout, createWorkoutSession } from '../core/factories';
import type { ActivityTrackPoint, SetLog, WorkoutBlock } from '../core/types';
import { haversineM } from './activity';
import {
  heavierThan, musclesOf, partsOf, postOfActivity, postOfWorkout, routeShape, without, zonesByWork,
} from './post';

const block = (id: string, exerciseId: string, sets: number, loadKg: number | null = 60): WorkoutBlock => ({
  id, section: 'main', exerciseId, sets, reps: 10, loadKg, durationSec: null, restSec: 60, notes: null,
} as unknown as WorkoutBlock);
const logs = (count: number, done: number, loadKg: number | null = 60): SetLog[] => (
  Array.from({ length: count }, (_, setIndex) => ({
    setIndex, reps: 10, loadKg, durationSec: null, rpe: null, completed: setIndex < done,
  })));

const bench = createExercise({ id: 'supino', name: 'Supino com barra' });
const squat = createExercise({ id: 'agacho', name: 'Agachamento' });
const odd = createExercise({ id: 'raro', name: 'Zorbok invertido', muscleGroups: ['arms'] });
const blank = createExercise({ id: 'nada', name: 'Zorbok lateral' });
const plan = createWorkout({
  id: 'plano', title: 'Peito e pernas', type: 'strength', blocks: [block('a', 'supino', 4), block('b', 'agacho', 2)],
});
const session = createWorkoutSession({
  workoutId: 'plano', startedAt: '2026-12-31T10:00:00Z', completed: true, durationSec: 3600,
  logs: { a: logs(4, 4), b: logs(2, 1, 100) },
});

describe('os músculos', () => {
  it('conta as séries feitas, e quem levou mais fica com 1', () => {
    const muscles = musclesOf(session, plan, [bench, squat]);
    expect(muscles.chest).toBe(1);
    expect(muscles.quads).toBeLessThan(1);
    expect(muscles.quads).toBeGreaterThan(0);
    expect(zonesByWork(muscles)[0]).toBe('chest');
  });

  it('uma série por fazer não conta', () => {
    const none = { ...session, logs: { a: logs(4, 0), b: logs(2, 2) } };
    expect(musclesOf(none, plan, [bench, squat]).chest).toBeUndefined();
  });

  it('um treino dado por feito sem séries conta inteiro; um que se terminou sem nenhuma, não', () => {
    const said = { ...session, startedAt: null, logs: {} };
    expect(musclesOf(said, plan, [bench, squat]).chest).toBe(1);
    expect(musclesOf({ ...session, logs: {} }, plan, [bench, squat])).toEqual({});
  });

  it('um exercício que não se conhece vale pelos grupos dele, e sem grupos não vale nada', () => {
    const other = createWorkout({ blocks: [block('a', 'raro', 3), block('b', 'nada', 3)] });
    const done = { ...session, logs: { a: logs(3, 3), b: logs(3, 3) } };
    expect(Object.keys(musclesOf(done, other, [odd, blank])).sort()).toEqual(['biceps', 'triceps']);
  });
});

/** Uma volta quadrada, com um quilómetro de lado. */
const loop: ActivityTrackPoint[] = Array.from({ length: 401 }, (_, index) => {
  const [side, along] = [Math.min(3, Math.floor(index / 100)), index === 400 ? 1 : (index % 100) / 100];
  const [x, y] = [[along, 0], [1, along], [1 - along, 1], [0, 1 - along]][side]!;
  return { lat: 38.7 + y! * 0.009, lon: -9.1 + x! * 0.0115, t: index * 3000, altitudeM: null };
});

describe('o percurso', () => {
  it('sai em desenho, sem coordenadas, e com as proporções certas', () => {
    const shape = routeShape(loop, 0)!;
    const xs = shape.map(([x]) => x);
    const ys = shape.map(([, y]) => y);
    expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs, ...ys)).toBeLessThanOrEqual(1000);
    expect((Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys))).toBeCloseTo(1, 1);
    // O norte fica em cima.
    expect(shape[0]![1]).toBeGreaterThan(900);
    expect(shape.length).toBeLessThanOrEqual(240);
  });

  it('corta duzentos metros em cada ponta', () => {
    const shape = routeShape(loop)!;
    const side = haversineM(loop[0]!, loop[100]!);
    // O princípio já não está no canto onde a pessoa mora.
    const [x, y] = shape[0]!;
    const [left, bottom] = [Math.min(...shape.map(([a]) => a)), Math.max(...shape.map(([, b]) => b))];
    expect(Math.hypot(x - left, y - bottom)).toBeGreaterThan((150 / side) * 1000);
  });

  it('num percurso curto corta menos, e um GPS parado não é percurso', () => {
    expect(routeShape(loop.slice(0, 20))).not.toBeNull();
    expect(routeShape(loop.slice(0, 2))).toBeNull();
    expect(routeShape(loop.slice(0, 30).map((point) => ({ ...point, lat: 38.7, lon: -9.1 })))).toBeNull();
  });
});

describe('a publicação', () => {
  it('um treino traz a carga das séries feitas e o que se treinou', () => {
    const post = postOfWorkout(session, plan, [bench, squat]);
    expect(post).toMatchObject({ kind: 'workout', title: 'Peito e pernas', loadKg: 4 * 600 + 1000, sets: 5, reps: 50 });
    expect(partsOf(post)).toEqual(['muscles', 'load', 'duration', 'sets']);
  });

  it('uma corrida traz ritmo, e uma volta de bicicleta traz velocidade', () => {
    const base = { startedAt: '2026-12-31T10:00:00Z', endedAt: '2026-12-31T10:30:00Z', durationSec: 1800, distanceM: 6000, track: loop };
    const run = postOfActivity(createActivitySession({ ...base, type: 'run' }), 'running');
    expect(run).toMatchObject({ distanceM: 6000, paceSecPerKm: 300, speedKmh: null });
    expect(run.route).not.toBeNull();
    const ride = postOfActivity(createActivitySession({ ...base, type: 'ride' }), 'cycling');
    expect(ride).toMatchObject({ paceSecPerKm: null, speedKmh: 12 });
  });

  it('uma corrida com GPS traz o ritmo de cada quilómetro, e dá para o esconder', () => {
    // Um ponto a cada 100 metros, para norte: 25 segundos cada um, e depois 30.
    let t = 0;
    const track = Array.from({ length: 24 }, (_, index) => {
      if (index > 0) t += index <= 10 ? 25_000 : 30_000;
      return { lat: 38.7 + (index * 100.01) / 111_194.93, lon: -9.1, t, altitudeM: null };
    });
    const base = { startedAt: '2026-12-31T10:00:00Z', endedAt: '2026-12-31T10:12:00Z', durationSec: t / 1000, distanceM: 2300, track };
    const run = postOfActivity(createActivitySession({ ...base, type: 'run' }), 'running');
    expect(run.splits).toEqual([250, 300]);
    expect(partsOf(run)).toContain('splits');
    expect(without(run, new Set(['splits'])).splits).toBeNull();
    // De bicicleta conta-se a velocidade.
    expect(postOfActivity(createActivitySession({ ...base, type: 'ride' }), 'cycling').splits).toBeNull();
  });

  it('o que se esconde deixa mesmo de lá estar', () => {
    const post = without(postOfWorkout(session, plan, [bench, squat]), new Set(['muscles', 'load', 'sets']));
    expect(post).toMatchObject({ muscles: {}, loadKg: null, sets: null, reps: null, durationSec: 3600 });
  });

  it('só compara o peso com o que é mesmo mais leve', () => {
    expect(heavierThan(100)).toBeNull();
    expect(heavierThan(3400)).toContain('rinoceronte');
    expect(heavierThan(699)).toContain('piano');
    expect(heavierThan(null)).toBeNull();
  });
});
