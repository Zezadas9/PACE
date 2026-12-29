import { describe, expect, it } from 'vitest';
import {
  createActivitySession, createHabit, createHabitEntry, createMeal, createWorkoutSession,
} from '../core/factories';
import type { ProgressDataset } from './progress';
import { POINTS, levelOf, pointsForLevel, rewards, weekStart } from './rewards';

// Uma quinta-feira.
const TODAY = '2026-09-17';

function dataset(overrides: Partial<ProgressDataset> = {}): ProgressDataset {
  return {
    habits: [], habitEntries: [], tasks: [], workouts: [], workoutSessions: [],
    activitySessions: [], meals: [], foods: [], ...overrides,
  };
}

const at = (data: ProgressDataset) =>
  rewards({ data, water: [], sleep: [], accountStart: '2026-09-01', today: TODAY });

const workout = (date: string, minutes = 30) =>
  createWorkoutSession({ date, completed: true, durationSec: minutes * 60 });

describe('níveis', () => {
  it('cada nível pede mais 100 pontos do que o anterior', () => {
    expect([1, 2, 3, 4].map(pointsForLevel)).toEqual([0, 100, 300, 600]);
  });

  it('diz onde se está dentro do nível', () => {
    expect(levelOf(0)).toMatchObject({ level: 1, into: 0, span: 100 });
    expect(levelOf(99).level).toBe(1);
    expect(levelOf(150)).toMatchObject({ level: 2, into: 50, span: 200, ratio: 0.25 });
  });
});

describe('pontos', () => {
  it('sem nada feito não há pontos, nem conquistas', () => {
    const result = at(dataset());
    expect(result.points).toBe(0);
    expect(result.badges.some((badge) => badge.unlocked)).toBe(false);
  });

  it('um treino por acabar não conta', () => {
    expect(at(dataset({ workoutSessions: [createWorkoutSession({ date: TODAY })] })).points).toBe(0);
  });

  it('um treino vale mais do que um hábito, e desbloqueia a primeira conquista', () => {
    const result = at(dataset({ workoutSessions: [workout(TODAY)] }));
    expect(result.today).toBe(POINTS.movement);
    expect(result.badges.find((badge) => badge.id === 'move-1')?.unlocked).toBe(true);
  });

  it('há um tecto por dia: vinte refeições não fazem um nível', () => {
    const meals = Array.from({ length: 20 }, () => createMeal({ date: TODAY }));
    expect(at(dataset({ meals })).today).toBe(4 * POINTS.meal);
  });

  it('o dia perfeito dá um bónus por cima do hábito', () => {
    const result = at(dataset({
      habits: [createHabit({ id: 'h', essential: true, startDate: TODAY })],
      habitEntries: [createHabitEntry({ habitId: 'h', date: TODAY, completed: true })],
    }));
    expect(result.today).toBe(POINTS.habit + POINTS.perfect);
  });

  it('o que tem data de amanhã ainda não aconteceu', () => {
    expect(at(dataset({ workoutSessions: [workout('2026-09-18')] })).today).toBe(0);
  });
});

describe('missões', () => {
  it('a semana começa à segunda', () => {
    expect(weekStart(TODAY)).toBe('2026-09-14');
    expect(weekStart('2026-09-20')).toBe('2026-09-14');
    expect(weekStart('2026-09-14')).toBe('2026-09-14');
  });

  it('quem esteve parado começa por duas vezes, e não por cinco', () => {
    expect(at(dataset()).missions[0]).toMatchObject({ id: 'move', target: 2, value: 0, done: false });
  });

  it('o alvo sobe um degrau sobre a semana anterior, e não foge a meio desta', () => {
    const before = ['2026-09-07', '2026-09-08', '2026-09-09'].map((date) => workout(date));
    const one = at(dataset({ workoutSessions: [...before, workout('2026-09-14')] }));
    const three = at(dataset({
      workoutSessions: [...before, workout('2026-09-14'), workout('2026-09-15'), workout('2026-09-16')],
    }));
    expect(one.missions[0]?.target).toBe(4);
    expect(three.missions[0]?.target).toBe(4);
    expect(three.missions[0]?.value).toBe(3);
  });

  it('são sempre três, e cumprir uma dá pontos', () => {
    const result = at(dataset({ workoutSessions: [workout('2026-09-14'), workout('2026-09-15')] }));
    expect(result.missions).toHaveLength(3);
    expect(result.missions[0]?.done).toBe(true);
    expect(result.points).toBeGreaterThanOrEqual(2 * POINTS.movement + POINTS.mission);
  });
});

describe('conquistas', () => {
  it('5 km contam numa só atividade, e não somados', () => {
    const run = (distanceM: number) => createActivitySession({
      date: TODAY, distanceM, endedAt: `${TODAY}T10:00:00.000Z`,
    });
    const badge = (runs: number[]) => at(dataset({ activitySessions: runs.map(run) }))
      .badges.find((entry) => entry.id === 'km-5');
    expect(badge([3000, 3000])).toMatchObject({ unlocked: false, value: 3 });
    expect(badge([5200])?.unlocked).toBe(true);
  });

  it('aponta a que está mais perto', () => {
    const result = at(dataset({
      workoutSessions: ['2026-09-08', '2026-09-10', '2026-09-14', '2026-09-16'].map((date) => workout(date)),
    }));
    expect(result.next?.id).toBe('move-5');
  });
});
