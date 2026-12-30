import { describe, expect, it } from 'vitest';
import {
  createActivitySession, createHabit, createMeal, createSleepEntry, createWorkout, createWorkoutSession,
} from '../core/factories';
import type { HabitEntry, WaterEntry } from '../core/types';
import { hasStory, monthRecap, monthsWithStory, monthToOffer, type MonthInput } from './month';

const HOJE = '2027-01-02';

const vazio: MonthInput = {
  data: {
    habits: [], habitEntries: [], tasks: [], workouts: [], workoutSessions: [], activitySessions: [],
    meals: [], foods: [],
  },
  water: [], sleep: [], accountStart: '2026-11-10', today: HOJE,
};
const com = (data: Partial<MonthInput['data']>, over: Partial<MonthInput> = {}): MonthInput => ({
  ...vazio, ...over, data: { ...vazio.data, ...data },
});

const pernas = createWorkout({ title: 'Pernas' });
const treino = (date: string, over = {}) => createWorkoutSession({
  workoutId: pernas.id, date, completed: true, durationSec: 1800, ...over,
});
const corrida = (date: string, over = {}) => createActivitySession({
  type: 'run', date, endedAt: `${date}T10:30:00Z`, durationSec: 1500, distanceM: 5200, ...over,
});

describe('o mês em números', () => {
  it('sem registos não há história, e nada aparece como zero', () => {
    const recap = monthRecap(vazio, '2026-12-15');
    expect(hasStory(recap)).toBe(false);
    expect(recap).toMatchObject({
      month: '2026-12-01', over: true, workouts: null, outings: null, sleep: null, meals: null,
      waterMl: null, habits: null,
    });
    expect(recap.days).toHaveLength(31);
  });

  it('soma só o que é daquele mês', () => {
    const recap = monthRecap(com({
      workouts: [pernas],
      workoutSessions: [
        treino('2026-11-30'), treino('2026-12-01'), treino('2026-12-31'), treino('2027-01-01'),
        treino('2026-12-05', { completed: false }),
      ],
      activitySessions: [corrida('2026-12-02'), corrida('2026-12-03', { distanceM: 10000 }), corrida('2026-12-04', { endedAt: null })],
    }), '2026-12-01');
    expect(recap.workouts).toEqual({ count: 2, minutes: 60, favourite: { title: 'Pernas', times: 2 } });
    expect(recap.outings).toEqual({ count: 2, minutes: 50, distanceM: 15200, longestM: 10000 });
    expect(recap.activeDays).toBe(4);
  });

  it('uma saída sem distância medida não diz 0 km', () => {
    const recap = monthRecap(com({ activitySessions: [corrida('2026-12-02', { distanceM: null })] }), '2026-12-01');
    expect(recap.outings).toMatchObject({ count: 1, distanceM: null, longestM: null });
  });

  it('os dias antes da conta não contam como falhados', () => {
    const recap = monthRecap(com({ workoutSessions: [treino('2026-11-20')] }), '2026-11-01');
    expect(recap.countedDays).toBe(21);
    expect(recap.days[8]).toMatchObject({ date: '2026-11-09', counts: false });
  });

  it('no mês a meio, os dias que faltam também não', () => {
    const recap = monthRecap(vazio, HOJE);
    expect(recap.over).toBe(false);
    expect(recap.countedDays).toBe(2);
  });

  it('a sequência que vem do mês anterior traz os dias que já tinha', () => {
    const dias = ['28', '29', '30'].map((day) => treino(`2026-11-${day}`));
    const recap = monthRecap(com({ workoutSessions: [...dias, treino('2026-12-01'), treino('2026-12-02')] }), '2026-12-01');
    expect(recap.bestRun).toBe(5);
    expect(monthRecap(com({ workoutSessions: dias }), '2026-12-01').bestRun).toBe(0);
  });

  it('o sono, as refeições e a água', () => {
    const recap = monthRecap(com({
      meals: [createMeal({ date: '2026-12-02' }), createMeal({ date: '2026-12-02' }), createMeal({ date: '2026-12-09' })],
    }, {
      sleep: [
        createSleepEntry({ date: '2026-12-02', durationMin: 450 }),
        createSleepEntry({ date: '2026-12-03', durationMin: 360 }),
        createSleepEntry({ date: '2026-12-04' }),
      ],
      water: [{ id: 'a', date: '2026-12-02', ml: 1500 }, { id: 'b', date: '2027-01-01', ml: 900 }] as WaterEntry[],
    }), '2026-12-01');
    expect(recap.sleep).toEqual({ nights: 3, goodNights: 1, averageMin: 405 });
    expect(recap.meals).toEqual({ count: 3, days: 2 });
    expect(recap.waterMl).toBe(1500);
    expect(hasStory(recap)).toBe(true);
  });

  it('o hábito mais certo, contado também pelos que são de quantidade', () => {
    const ler = createHabit({ title: 'Ler', kind: 'check', startDate: '2026-12-01' });
    const agua = createHabit({ title: 'Água', kind: 'count', target: 8, startDate: '2026-12-01' });
    const marca = (habitId: string, date: string, value = 1, completed = true) => ({
      id: `${habitId}${date}`, habitId, date, value, completed,
    } as HabitEntry);
    const recap = monthRecap(com({
      habits: [ler, agua],
      habitEntries: [
        marca(ler.id, '2026-12-01'),
        marca(agua.id, '2026-12-01', 8, false), marca(agua.id, '2026-12-02', 9, false), marca(agua.id, '2026-12-03', 3, false),
      ],
    }), '2026-12-01');
    expect(recap.habits).toEqual({ count: 3, favourite: { title: 'Água', times: 2 } });
  });
});

describe('quando se mostra', () => {
  const dezembro = com({ workoutSessions: ['01', '02', '03'].map((day) => treino(`2026-12-${day}`)) });

  it('o mês que acabou oferece-se nos primeiros sete dias do seguinte', () => {
    expect(monthToOffer(dezembro)?.month).toBe('2026-12-01');
    expect(monthToOffer({ ...dezembro, today: '2027-01-07' })?.month).toBe('2026-12-01');
    expect(monthToOffer({ ...dezembro, today: '2027-01-08' })).toBeNull();
    expect(monthToOffer({ ...dezembro, today: '2026-12-30' })).toBeNull();
  });

  it('com dois dias feitos ainda não vale a pena', () => {
    expect(monthToOffer(com({ workoutSessions: [treino('2026-12-01'), treino('2026-12-02')] }))).toBeNull();
  });

  it('a lista só tem os meses com alguma coisa, do mais novo para o mais antigo', () => {
    const months = monthsWithStory(com({ workoutSessions: [treino('2026-12-01'), treino('2026-10-05'), treino('2027-01-01')] }));
    expect(months.map((recap) => recap.month)).toEqual(['2027-01-01', '2026-12-01', '2026-10-01']);
  });
});
