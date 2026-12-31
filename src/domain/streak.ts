/**
 * PACE — Streaks.
 *
 * Two different things, and for a long time they were the same one:
 *
 *   - a day is **kept** when *anything* was logged on it — a workout, a meal, a
 *     glass of water, a night, a weight, a habit, a task. That is what the
 *     streak counts, and it is one sentence on purpose: which records counted
 *     used to be something people had to guess.
 *   - a day is **perfect** when every essential is done. That is a prize, with
 *     its own count, and it no longer decides whether the streak survives.
 *
 * Asking for everything, every day, made the streak a thing to lose rather than
 * a thing to build: four essentials out of five was worth the same as none, and
 * after one bad day there was nothing left to come back for.
 *
 * Four rules keep it humane:
 *
 *   1. A day with no essentials scheduled and nothing done is **neutral** — it
 *      neither extends nor breaks a run.
 *   2. Today never breaks a run while it is still unfinished.
 *   3. Every seven days kept earn a **rest day**, two at most. A missed day
 *      spends one, on its own, and the run goes on.
 *   4. Nothing is stored. All of it is read from the records, so correcting
 *      yesterday corrects the streak.
 *
 * Evaluating a day through `dailyProgress` is O(records); doing that for two
 * years of history on every render is not acceptable, so this module indexes
 * the data once and then answers each day in near-constant time.
 */

import type { DayKey, Habit, WorkoutSession } from '../core/types';
import { addDaysToKey, todayKey } from '../core/utils/date';
import { habitAppliesOn, type ProgressDataset } from './progress';
import { recordsOf } from './proof';
import { daysBetween } from './recurrence';

/** How far back the statistics look. Two years of history is plenty. */
export const MAX_HISTORY_DAYS = 730;

/** Every this many days kept, one rest day is earned. */
export const DAYS_PER_REST = 7;
/** And never more than this many in the bank. */
export const MAX_REST_DAYS = 2;

export interface StreakStats {
  /** 🔥 consecutive days kept, ending today (or yesterday, if today is open). */
  current: number;
  /** 🏆 the longest run inside the window. */
  best: number;
  /** 📅 how many perfect days there have been. */
  perfectDays: number;
  /** 📊 perfect days over days that actually had essentials, 0..1. */
  consistency: number;
  /** Days that had at least one essential item — the denominator above. */
  qualifyingDays: number;
  /** Rest days in the bank, ready to cover a missed day. */
  restDays: number;
}

interface DayVerdict {
  /** No essentials scheduled and nothing done: does not count either way. */
  neutral: boolean;
  /** At least one thing was done. This is what the streak counts. */
  kept: boolean;
  perfect: boolean;
  /** Essenciais do dia, e quantos já estão feitos. */
  total: number;
  done: number;
}

/**
 * Pre-indexes the dataset so a day can be judged without re-scanning arrays.
 * Returns a function, which keeps the index private and the call site clean.
 */
export function createDayEvaluator(data: ProgressDataset): (date: DayKey) => DayVerdict {
  const essentialHabits = data.habits.filter((habit) => habit.essential && !habit.archived);
  const active = activeDays(data);

  const entriesByKey = new Map<string, { completed: boolean; value: number }>();
  for (const entry of data.habitEntries) {
    entriesByKey.set(`${entry.habitId}|${entry.date}`, entry);
  }

  const tasksByDate = new Map<DayKey, { total: number; done: number }>();
  for (const task of data.tasks) {
    if (!task.essential || !task.date) continue;
    const bucket = tasksByDate.get(task.date) ?? { total: 0, done: 0 };
    bucket.total += 1;
    if (task.status === 'done') bucket.done += 1;
    tasksByDate.set(task.date, bucket);
  }

  const sessionsByDate = new Map<DayKey, WorkoutSession[]>();
  for (const session of data.workoutSessions) {
    if (!session.essential) continue;
    const bucket = sessionsByDate.get(session.date) ?? [];
    bucket.push(session);
    sessionsByDate.set(session.date, bucket);
  }

  // Atividades essenciais contam-se do mesmo modo, e dão-se por feitas quando
  // a sessão termina — o utilizador já a fez, não tem de a marcar outra vez.
  const activityByDate = new Map<DayKey, Array<{ done: boolean }>>();
  for (const session of data.activitySessions) {
    if (!session.essential) continue;
    const bucket = activityByDate.get(session.date) ?? [];
    bucket.push({ done: session.endedAt !== null });
    activityByDate.set(session.date, bucket);
  }

  // Same rule as isHabitDone, inlined against the index rather than a record.
  const habitDone = (habit: Habit, date: DayKey): boolean => {
    const entry = entriesByKey.get(`${habit.id}|${date}`);
    if (!entry) return false;
    if (habit.kind === 'check') return entry.completed;
    return entry.completed || entry.value >= habit.target;
  };

  return (date: DayKey): DayVerdict => {
    let total = 0;
    let done = 0;

    for (const habit of essentialHabits) {
      if (!habitAppliesOn(habit, date)) continue;
      total += 1;
      if (habitDone(habit, date)) done += 1;
    }

    const tasks = tasksByDate.get(date);
    if (tasks) {
      total += tasks.total;
      done += tasks.done;
    }

    for (const session of sessionsByDate.get(date) ?? []) {
      total += 1;
      if (session.completed) done += 1;
    }

    for (const session of activityByDate.get(date) ?? []) {
      total += 1;
      if (session.done) done += 1;
    }

    const kept = active.has(date);
    if (total === 0) return { neutral: !kept, kept, perfect: false, total, done };
    return { neutral: false, kept: kept || done > 0, perfect: done === total, total, done };
  };
}

/** The days with anything at all logged. One record lights the flame. */
export function activeDays(data: ProgressDataset): Set<DayKey> {
  const days = new Set<DayKey>();
  const targets = new Map(data.habits.map((habit) => [habit.id, habit]));

  for (const entry of data.habitEntries) {
    const habit = targets.get(entry.habitId);
    // An entry whose habit is gone still happened; its own flag is the witness.
    const done = entry.completed
      || (habit != null && habit.kind !== 'check' && habit.target > 0 && entry.value >= habit.target);
    if (done) days.add(entry.date);
  }
  for (const task of data.tasks) {
    if (task.date && task.status === 'done') days.add(task.date);
  }
  for (const session of data.workoutSessions) if (session.completed) days.add(session.date);
  for (const session of data.activitySessions) if (session.endedAt !== null) days.add(session.date);
  for (const kind of ['meal', 'water', 'sleep', 'weight'] as const) {
    for (const date of recordsOf(data, kind).keys()) days.add(date);
  }
  return days;
}

interface Walk {
  current: number;
  best: number;
  restDays: number;
  /** The missed days that a rest day covered. */
  covered: Set<DayKey>;
}

/**
 * Walks the history once, forwards.
 *
 * Forwards matters: whether a missed day was covered depends on how many rest
 * days had been earned *by then*, which a walk back from today cannot know.
 */
function walk(
  verdict: (date: DayKey) => DayVerdict,
  from: DayKey,
  today: DayKey,
  span: number,
  onDay?: (day: DayVerdict, date: DayKey, run: number) => void,
): Walk {
  let run = 0;
  let best = 0;
  let rest = 0;
  let covered = new Set<DayKey>();

  let cursor = from;
  for (let i = 0; i <= span; i += 1) {
    const day = verdict(cursor);
    if (day.kept) {
      run += 1;
      if (run > best) best = run;
      if (run % DAYS_PER_REST === 0) rest = Math.min(MAX_REST_DAYS, rest + 1);
    } else if (!day.neutral && cursor !== today) {
      if (run > 0 && rest > 0) {
        rest -= 1;
        covered.add(cursor);
      } else {
        run = 0;
        rest = 0;
        covered = new Set();
      }
    }
    onDay?.(day, cursor, run);
    cursor = addDaysToKey(cursor, 1);
  }
  return { current: run, best, restDays: rest, covered };
}

/**
 * The first day worth looking at: whichever is later, the account's start or
 * the history cap.
 */
export function historyStart(accountStart: DayKey | null, today: DayKey = todayKey()): DayKey {
  const cap = addDaysToKey(today, -MAX_HISTORY_DAYS);
  if (!accountStart) return cap;
  return accountStart > cap ? accountStart : cap;
}

export function streakStats(
  data: ProgressDataset,
  accountStart: DayKey | null,
  today: DayKey = todayKey(),
): StreakStats {
  const verdict = createDayEvaluator(data);
  const from = historyStart(accountStart, today);
  const span = daysBetween(from, today);
  if (span == null || span < 0) {
    return { current: 0, best: 0, perfectDays: 0, consistency: 0, qualifyingDays: 0, restDays: 0 };
  }

  let perfectDays = 0;
  let qualifyingDays = 0;
  const { current, best, restDays } = walk(verdict, from, today, span, (day) => {
    if (day.total === 0) return;
    qualifyingDays += 1;
    if (day.perfect) perfectDays += 1;
  });

  return {
    current,
    best,
    perfectDays,
    consistency: qualifyingDays === 0 ? 0 : Math.round((perfectDays / qualifyingDays) * 100) / 100,
    qualifyingDays,
    restDays,
  };
}

/**
 * Até onde chegou a sequência entre dois dias.
 *
 * Uma que venha de trás traz os dias que já tinha: é o número que a chama
 * mostrava nessa altura.
 */
export function bestRunBetween(
  data: ProgressDataset,
  accountStart: DayKey | null,
  from: DayKey,
  to: DayKey,
  today: DayKey = todayKey(),
): number {
  const start = historyStart(accountStart, today);
  const end = to < today ? to : today;
  const span = daysBetween(start, end);
  if (span == null || span < 0) return 0;
  let best = 0;
  walk(createDayEvaluator(data), start, today, span, (day, date, run) => {
    // Só num dia em que se fez alguma coisa: num dia neutro a sequência está
    // parada, e um mês sem nada feito não chegou a lado nenhum.
    if (day.kept && date >= from && run > best) best = run;
  });
  return best;
}

/* --- A sequência, vista de perto -------------------------------------------- */

/** Os marcos que valem uma celebração. Nem tantos que percam graça. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 365] as const;

export interface StreakDay {
  date: DayKey;
  /** 0 = domingo .. 6 = sábado. */
  weekday: number;
  perfect: boolean;
  /** Há pelo menos um registo: o dia conta para a sequência. */
  kept: boolean;
  /** Um dia falhado que uma folga cobriu. */
  rested: boolean;
  /** Dia sem essenciais e sem nada feito: não conta nem para bem nem para mal. */
  neutral: boolean;
  isToday: boolean;
}

export interface StreakDetail extends StreakStats {
  /** Os últimos sete dias, do mais antigo para hoje. */
  recent: StreakDay[];
  /** Já há um registo hoje: a sequência está segura até amanhã. */
  keptToday: boolean;
  /** Essenciais que faltam hoje para o dia ser perfeito. */
  remainingToday: number;
  /** O próximo marco, quando existe um à frente. */
  nextMilestone: number | null;
  /** Dias que faltam para bater o recorde, ou null se já é o recorde. */
  toRecord: number | null;
}

export function streakDetail(
  data: ProgressDataset,
  accountStart: DayKey | null,
  today: DayKey = todayKey(),
): StreakDetail {
  const stats = streakStats(data, accountStart, today);
  const verdict = createDayEvaluator(data);
  const from = historyStart(accountStart, today);
  const covered = walk(verdict, from, today, daysBetween(from, today) ?? -1).covered;

  const recent: StreakDay[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = addDaysToKey(today, -i);
    const day = verdict(date);
    recent.push({
      date,
      weekday: new Date(`${date}T12:00:00`).getDay(),
      perfect: day.perfect,
      kept: day.kept,
      rested: covered.has(date),
      neutral: day.neutral,
      isToday: date === today,
    });
  }

  const todayVerdict = verdict(today);
  const nextMilestone = STREAK_MILESTONES.find((milestone) => milestone > stats.current) ?? null;
  // Só é "bater o recorde" quando há um recorde para bater e ainda não se lá
  // chegou. Empatar com o próprio recorde não é notícia.
  const toRecord = stats.best > stats.current && stats.best > 0
    ? stats.best - stats.current + 1
    : null;

  return {
    ...stats,
    recent,
    keptToday: todayVerdict.kept,
    remainingToday: Math.max(0, todayVerdict.total - todayVerdict.done),
    nextMilestone,
    toRecord,
  };
}

/**
 * Quao quente esta a sequencia, de 0 a 1.
 *
 * Logaritmico de proposito: do dia 1 ao dia 7 a diferenca tem de se ver, e do
 * dia 200 ao 207 nao — senao a chama estava sempre ao maximo ao fim de um mes,
 * e deixava de haver para onde crescer. Chega ao topo aos 30 dias.
 */
export function streakHeat(days: number): number {
  if (days <= 0) return 0;
  return Math.min(1, Math.log(days + 1) / Math.log(31));
}

export interface MilestoneProgress {
  /** O ultimo marco ja passado, ou 0 antes do primeiro. */
  from: number;
  to: number;
  /** Quanto do caminho entre os dois ja foi feito, de 0 a 1. */
  ratio: number;
  left: number;
}

/**
 * O caminho entre o ultimo marco e o proximo.
 *
 * Mede-se a partir do marco anterior e nao do zero: aos 31 dias, a caminho dos
 * 60, uma barra contada do zero estaria a meio e pareceria que falta muito. Do
 * marco anterior esta no principio, que e onde a pessoa sente que esta.
 */
export function milestoneProgress(current: number, next: number | null): MilestoneProgress | null {
  if (next == null || next <= current) return null;
  const from = STREAK_MILESTONES.filter((milestone) => milestone <= current).pop() ?? 0;
  return {
    from,
    to: next,
    ratio: (current - from) / (next - from),
    left: next - current,
  };
}
