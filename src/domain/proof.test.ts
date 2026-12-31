import { describe, expect, it } from 'vitest';
import {
  createActivitySession, createBodyEntry, createHabit, createHabitEntry, createMeal, createSleepEntry,
  createTask, createWaterEntry, createWorkoutSession,
} from '../core/factories';
import { dailyProgress, entryFor, isHabitDone, type ProgressDataset } from './progress';
import { guessProof, proofOf, withProof } from './proof';
import { activeDays, streakDetail } from './streak';

const TODAY = '2026-08-30';

function dataset(overrides: Partial<ProgressDataset> = {}): ProgressDataset {
  return {
    habits: [], habitEntries: [], tasks: [], workouts: [], workoutSessions: [],
    activitySessions: [], meals: [], foods: [], ...overrides,
  };
}
const meal = (date: string) => createMeal({
  date, items: [{ id: 'i', foodId: 'f', quantity: 1, unit: 'g' }] as never,
});
const night = (date: string, durationMin: number | null = null) => createSleepEntry({ date, durationMin });
const done = (data: ProgressDataset, id = 'h', date = TODAY): boolean => {
  const read = withProof(data);
  return isHabitDone(read.habits.find((habit) => habit.id === id)!, entryFor(read.habitEntries, id, date));
};
const value = (data: ProgressDataset): number =>
  entryFor(withProof(data).habitEntries, 'h', TODAY)?.value ?? 0;

describe('o que um título pede', () => {
  it.each([
    ['Registar o que comi na PACE', 'meal'],
    ['Registar refeições', 'meal'],
    ['Apontar o jantar', 'meal'],
    ['Log what I ate', 'meal'],
    ['Track calories', 'meal'],
    ['Registrar lo que como', 'meal'],
    ['Noter mes repas', 'meal'],
    ['Registar água', 'water'],
    ['Anotar as horas de sono', 'sleep'],
    ['Registar o peso', 'weight'],
    ['Registar o treino', 'movement'],
    ['Log my run', 'movement'],
  ])('"%s" pede %s', (title, kind) => {
    expect(guessProof(title)).toBe(kind);
  });

  it.each([
    'Beber água', 'Comer fruta', 'Treinar', 'Dormir 8 horas', 'Ler', 'Escrever no diário',
    'Registar as despesas', 'Fazer a cama', 'Log expenses', 'Registar como me sinto', 'Notes de cours',
  ])('"%s" continua a ser um toque', (title) => {
    expect(guessProof(title)).toBeNull();
  });

  it('a escolha da pessoa vale mais do que o título', () => {
    expect(proofOf({ title: 'Registar refeições', proof: 'tap' })).toBeNull();
    expect(proofOf({ title: 'Beber água', proof: 'water' })).toBe('water');
    expect(proofOf({ title: 'Registar refeições' })).toBe('meal');
  });
});

describe('um hábito que pede registo', () => {
  const habit = createHabit({ id: 'h', title: 'Registar o que comi', startDate: '2026-08-01' });

  it('sem refeição não está feito, e com uma fica feito sozinho nesse dia', () => {
    expect(done(dataset({ habits: [habit] }))).toBe(false);
    const eaten = dataset({ habits: [habit], meals: [meal(TODAY)] });
    expect(done(eaten)).toBe(true);
    expect(done(eaten, 'h', '2026-08-29')).toBe(false);
  });

  it('uma refeição vazia não comprova nada', () => {
    expect(done(dataset({ habits: [habit], meals: [createMeal({ date: TODAY, items: [], notes: null })] }))).toBe(false);
  });

  it('o que já estava marcado à mão fica como estava', () => {
    const entry = createHabitEntry({ habitId: 'h', date: '2026-08-20', completed: true, value: 1 });
    expect(done(dataset({ habits: [habit], habitEntries: [entry] }), 'h', '2026-08-20')).toBe(true);
  });

  it('não conta duas vezes no mesmo dia, nem antes de o hábito começar', () => {
    const read = withProof(dataset({
      habits: [habit], meals: [meal(TODAY), meal(TODAY), meal('2026-07-20')],
      habitEntries: [createHabitEntry({ habitId: 'h', date: TODAY, completed: false, value: 0 })],
    }));
    expect(read.habitEntries).toHaveLength(1);
  });

  it('arquivado, guarda o que fez e não ganha mais nada', () => {
    const old = { ...habit, archived: true, updatedAt: '2026-08-20T10:00:00.000Z' };
    const read = withProof(dataset({ habits: [old], meals: [meal('2026-08-19'), meal(TODAY)] }));
    expect(read.habitEntries.map(({ date }) => date)).toEqual(['2026-08-19']);
  });

  it('sem nada a pedir registo, os dados passam como vieram', () => {
    const data = dataset({ habits: [createHabit({ title: 'Ler' })], habitEntries: [createHabitEntry()], meals: [meal(TODAY)] });
    expect(withProof(data).habitEntries).toBe(data.habitEntries);
  });
});

describe('um hábito que conta', () => {
  const of = (changes: Parameters<typeof createHabit>[0]) => createHabit({ id: 'h', startDate: '2026-08-01', ...changes });
  const water = (ml: number) => createWaterEntry({ date: TODAY, ml });

  it('a água conta em copos', () => {
    const habits = [of({ title: 'Beber água', proof: 'water', kind: 'count', target: 8, unit: 'copos' })];
    expect(value(dataset({ habits, water: [water(250), water(500)] }))).toBe(3);
    expect(done(dataset({ habits, water: [water(250)] }))).toBe(false);
    expect(done(dataset({ habits, water: [water(2000)] }))).toBe(true);
  });

  it('e em litros quando o hábito é em litros: dois copos não são dois litros', () => {
    const habits = [of({ title: 'Beber água', proof: 'water', kind: 'count', target: 2, unit: 'litros' })];
    expect(done(dataset({ habits, water: [water(250), water(250)] }))).toBe(false);
    expect(done(dataset({ habits, water: [water(2000)] }))).toBe(true);
  });

  it('os minutos são os do treino e os do sono', () => {
    const run = createActivitySession({ date: TODAY, endedAt: `${TODAY}T10:00:00Z`, durationSec: 1500 });
    const moving = [of({ title: 'Mexer-me', proof: 'movement', kind: 'duration', target: 30 })];
    expect(value(dataset({ habits: moving, activitySessions: [run] }))).toBe(25);
    expect(done(dataset({ habits: moving, activitySessions: [run, run] }))).toBe(true);
    const asleep = [of({ title: 'Dormir', proof: 'sleep', kind: 'duration', target: 99 })];
    expect(done(dataset({ habits: asleep, sleep: [night(TODAY, 420)] }))).toBe(true);
  });

  it('três refeições são três refeições', () => {
    const habits = [of({ title: 'Registar refeições', kind: 'count', target: 3 })];
    expect(value(dataset({ habits, meals: [meal(TODAY), meal(TODAY)] }))).toBe(2);
  });
});

describe('uma tarefa que pede registo', () => {
  it('fica feita com o registo do dia dela', () => {
    const task = createTask({ title: 'Registar o jantar', date: TODAY, essential: true });
    expect(dailyProgress(withProof(dataset({ tasks: [task] })), TODAY).isPerfectDay).toBe(false);
    expect(dailyProgress(withProof(dataset({ tasks: [task], meals: [meal(TODAY)] })), TODAY).isPerfectDay).toBe(true);
    expect(withProof(dataset({ tasks: [task], meals: [meal('2026-08-29')] })).tasks[0]!.status).toBe('open');
  });
});

describe('a chama acende com qualquer registo', () => {
  const cases: Array<[string, Partial<ProgressDataset>]> = [
    ['uma refeição', { meals: [meal(TODAY)] }],
    ['um copo de água', { water: [createWaterEntry({ date: TODAY, ml: 250 })] }],
    ['uma noite', { sleep: [night(TODAY)] }],
    ['um peso', { weights: [createBodyEntry({ date: TODAY, weightKg: 70 })] }],
    ['um treino', { workoutSessions: [createWorkoutSession({ date: TODAY, completed: true })] }],
  ];
  it.each(cases)('%s', (_, records) => {
    const data = dataset(records);
    expect([...activeDays(data)]).toEqual([TODAY]);
    const streak = streakDetail(data, '2026-08-01', TODAY);
    expect(streak.current).toBe(1);
    expect(streak.keptToday).toBe(true);
  });

  it('sem registo nenhum, não acende', () => {
    expect(streakDetail(dataset({ workoutSessions: [createWorkoutSession({ date: TODAY })] }), '2026-08-01', TODAY).keptToday).toBe(false);
  });
});
