import { describe, expect, it } from 'vitest';
import { createHabit, createHabitEntry, createTask, createWorkoutSession } from '../core/factories';
import { addDaysToKey } from '../core/utils/date';
import type { ProgressDataset } from './progress';
import { historyStart, streakDetail, streakStats } from './streak';

const TODAY = '2026-08-30';

function dataset(overrides: Partial<ProgressDataset> = {}): ProgressDataset {
  return {
    habits: [], habitEntries: [], tasks: [], workouts: [], workoutSessions: [],
    activitySessions: [], meals: [], foods: [], ...overrides,
  };
}

/** One essential daily habit, ticked on the given days. */
function withHabitOn(dates: string[], startDate = '2026-08-01'): ProgressDataset {
  return dataset({
    habits: [createHabit({ id: 'h1', essential: true, frequency: 'daily', startDate })],
    habitEntries: dates.map((date) => createHabitEntry({ habitId: 'h1', date, completed: true })),
  });
}

describe('streakStats — current', () => {
  it('counts consecutive perfect days ending today', () => {
    const data = withHabitOn(['2026-08-28', '2026-08-29', TODAY]);
    expect(streakStats(data, '2026-08-01', TODAY).current).toBe(3);
  });

  it('does not break because today is still unfinished', () => {
    const data = withHabitOn(['2026-08-28', '2026-08-29']);
    expect(streakStats(data, '2026-08-01', TODAY).current).toBe(2);
  });

  it('breaks on a missed day that had essentials', () => {
    const data = withHabitOn(['2026-08-26', '2026-08-29', TODAY]);
    // 27 and 28 were expected and missed, so only 29 + 30 survive.
    expect(streakStats(data, '2026-08-01', TODAY).current).toBe(2);
  });

  it('is zero with nothing behind it', () => {
    expect(streakStats(dataset(), '2026-08-01', TODAY).current).toBe(0);
  });
});

describe('streakStats — one thing is enough', () => {
  const two = [
    createHabit({ id: 'h1', essential: true, startDate: '2026-08-01' }),
    createHabit({ id: 'h2', essential: true, startDate: '2026-08-01' }),
  ];

  it('keeps the run on a day that was good but not perfect', () => {
    const data = dataset({
      habits: two,
      habitEntries: ['2026-08-28', '2026-08-29', TODAY].map((date) =>
        createHabitEntry({ habitId: 'h1', date, completed: true })),
    });
    const stats = streakStats(data, '2026-08-01', TODAY);
    expect(stats.current).toBe(3);
    expect(stats.perfectDays).toBe(0);
  });

  it('counts a workout nobody marked as essential', () => {
    const data = dataset({ workoutSessions: [createWorkoutSession({ date: TODAY, completed: true })] });
    expect(streakStats(data, '2026-08-01', TODAY).current).toBe(1);
  });

  it('a habit half way to its target is not something done', () => {
    const data = dataset({
      habits: [createHabit({ id: 'h1', kind: 'count', target: 8, startDate: '2026-08-01' })],
      habitEntries: [createHabitEntry({ habitId: 'h1', date: TODAY, value: 3 })],
    });
    expect(streakStats(data, '2026-08-01', TODAY).current).toBe(0);
  });
});

describe('streakStats — rest days', () => {
  const days = (from: string, count: number): string[] =>
    Array.from({ length: count }, (_, i) => addDaysToKey(from, i));

  it('seven days earn a rest day, and it covers a miss on its own', () => {
    // 20..26 kept, 27 missed, 28..30 kept.
    const data = withHabitOn([...days('2026-08-20', 7), ...days('2026-08-28', 3)], '2026-08-20');
    const stats = streakStats(data, '2026-08-20', TODAY);
    expect(stats.current).toBe(10);
    expect(stats.restDays).toBe(0);
    const missed = streakDetail(data, '2026-08-20', TODAY).recent.find((day) => day.date === '2026-08-27');
    expect(missed).toMatchObject({ rested: true, kept: false });
  });

  it('does not cover two misses with one rest day', () => {
    const data = withHabitOn([...days('2026-08-19', 7), ...days('2026-08-28', 3)], '2026-08-19');
    expect(streakStats(data, '2026-08-19', TODAY).current).toBe(3);
  });

  it('never keeps more than two in the bank', () => {
    const data = withHabitOn(days('2026-08-01', 30));
    expect(streakStats(data, '2026-08-01', TODAY).restDays).toBe(2);
  });
});

describe('streakStats — neutral days', () => {
  it('does not break a run on a day with no essentials scheduled', () => {
    // Weekday-only habit: the weekend is neutral, not a failure.
    const data = dataset({
      habits: [createHabit({
        id: 'h1', essential: true, frequency: 'weekdays', startDate: '2026-08-01',
      })],
      habitEntries: ['2026-08-26', '2026-08-27', '2026-08-28'].map((date) =>
        createHabitEntry({ habitId: 'h1', date, completed: true })),
    });
    // 29 (Sat) and 30 (Sun) are neutral; the Wed–Fri run stays intact.
    const stats = streakStats(data, '2026-08-01', TODAY);
    expect(stats.current).toBe(3);
  });

  it('leaves neutral days out of the consistency denominator', () => {
    const data = dataset({
      habits: [createHabit({
        id: 'h1', essential: true, frequency: 'custom', weekdays: [1],
        startDate: '2026-08-24',
      })],
      habitEntries: [createHabitEntry({ habitId: 'h1', date: '2026-08-24', completed: true })],
    });
    const stats = streakStats(data, '2026-08-24', TODAY);
    // Only one Monday in the window, and it was perfect.
    expect(stats.qualifyingDays).toBe(1);
    expect(stats.perfectDays).toBe(1);
    expect(stats.consistency).toBe(1);
  });
});

describe('streakStats — best, perfect days and consistency', () => {
  it('remembers the longest run even after it breaks', () => {
    const data = withHabitOn([
      '2026-08-20', '2026-08-21', '2026-08-22', '2026-08-23', // run of 4
      '2026-08-29', TODAY,                                     // current run of 2
    ]);
    const stats = streakStats(data, '2026-08-01', TODAY);
    expect(stats.best).toBe(4);
    expect(stats.current).toBe(2);
    expect(stats.perfectDays).toBe(6);
  });

  it('reports consistency as perfect days over days that had essentials', () => {
    const data = withHabitOn(['2026-08-28', '2026-08-29', TODAY], '2026-08-26');
    // Essentials existed on 26..30 (5 days); 3 of them were perfect.
    const stats = streakStats(data, '2026-08-26', TODAY);
    expect(stats.qualifyingDays).toBe(5);
    expect(stats.perfectDays).toBe(3);
    expect(stats.consistency).toBe(0.6);
  });

  it('is all zeroes when nothing was ever essential', () => {
    const data = dataset({
      habits: [createHabit({ id: 'h1', essential: false, startDate: '2026-08-01' })],
    });
    expect(streakStats(data, '2026-08-01', TODAY)).toEqual({
      current: 0, best: 0, perfectDays: 0, consistency: 0, qualifyingDays: 0, restDays: 0,
    });
  });
});

describe('streakStats — mixed essentials', () => {
  it('requires every kind of essential to be done', () => {
    const base = {
      habits: [createHabit({ id: 'h1', essential: true, startDate: TODAY })],
      habitEntries: [createHabitEntry({ habitId: 'h1', date: TODAY, completed: true })],
    };

    // Habit done, essential task still open.
    const withOpenTask = dataset({
      ...base,
      tasks: [createTask({ id: 't1', date: TODAY, essential: true })],
    });
    expect(streakStats(withOpenTask, TODAY, TODAY).perfectDays).toBe(0);

    // Same day with the task done.
    const withDoneTask = dataset({
      ...base,
      tasks: [createTask({ id: 't1', date: TODAY, essential: true, status: 'done' })],
    });
    expect(streakStats(withDoneTask, TODAY, TODAY).perfectDays).toBe(1);
  });

  it('ignores a non-essential task left undone', () => {
    const data = dataset({
      habits: [createHabit({ id: 'h1', essential: true, startDate: TODAY })],
      habitEntries: [createHabitEntry({ habitId: 'h1', date: TODAY, completed: true })],
      tasks: [createTask({ id: 't1', title: 'Responder a email', date: TODAY })],
    });
    expect(streakStats(data, TODAY, TODAY).current).toBe(1);
  });

  it('counts an essential workout session', () => {
    const open = dataset({
      workoutSessions: [createWorkoutSession({ date: TODAY, essential: true })],
    });
    expect(streakStats(open, TODAY, TODAY).perfectDays).toBe(0);

    const done = dataset({
      workoutSessions: [
        createWorkoutSession({ date: TODAY, essential: true, completed: true }),
      ],
    });
    expect(streakStats(done, TODAY, TODAY).perfectDays).toBe(1);
  });
});

describe('historyStart', () => {
  it('never looks back further than the cap', () => {
    expect(historyStart('2000-01-01', TODAY)).toBe(addDaysToKey(TODAY, -730));
  });

  it('starts at the account creation date when it is recent', () => {
    expect(historyStart('2026-08-01', TODAY)).toBe('2026-08-01');
  });
});

describe('streakDetail', () => {
  it('devolve os últimos sete dias, do mais antigo para hoje', () => {
    const detail = streakDetail(withHabitOn([TODAY]), null, TODAY);
    expect(detail.recent).toHaveLength(7);
    expect(detail.recent[6]?.date).toBe(TODAY);
    expect(detail.recent[6]?.isToday).toBe(true);
    expect(detail.recent[6]?.perfect).toBe(true);
  });

  it('conta os essenciais que faltam hoje', () => {
    const data = dataset({
      habits: [
        createHabit({ id: 'h1', essential: true, frequency: 'daily', startDate: '2026-08-01' }),
        createHabit({ id: 'h2', essential: true, frequency: 'daily', startDate: '2026-08-01' }),
      ],
      habitEntries: [createHabitEntry({ habitId: 'h1', date: TODAY, completed: true })],
    });
    expect(streakDetail(data, null, TODAY).remainingToday).toBe(1);
  });

  it('sabe que o dia de hoje já conta, mesmo sem estar perfeito', () => {
    expect(streakDetail(withHabitOn([TODAY]), null, TODAY).keptToday).toBe(true);
    expect(streakDetail(withHabitOn([]), null, TODAY).keptToday).toBe(false);
  });

  it('aponta o próximo marco', () => {
    expect(streakDetail(dataset(), null, TODAY).nextMilestone).toBe(3);
  });

  it('marca como neutro um dia sem essenciais', () => {
    expect(streakDetail(dataset(), null, TODAY).recent.every((day) => day.neutral)).toBe(true);
  });
});
