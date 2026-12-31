/**
 * PACE — pontos, níveis, missões e conquistas.
 *
 * Existe por uma razão: registar um treino não dava nada em troca. A pessoa
 * abria a aplicação, escrevia o que fez, e o ecrã ficava igual. Aqui, cada
 * coisa feita empurra alguma coisa para a frente — e vê-se.
 *
 * Quatro regras:
 *
 *   1. **Só conta o que se fez.** Abrir a aplicação não dá pontos, e não há
 *      pontos a perder. Nada aqui castiga.
 *   2. **Mexer o corpo vale mais do que tudo.** Um treino são cinco hábitos.
 *   3. **Há um tecto por dia.** Registar vinte refeições não faz um nível.
 *   4. **Nada é guardado.** Tudo se lê dos registos, como a sequência: apagar
 *      um treino tira os pontos dele, e uma cópia restaurada traz tudo.
 */

import type { DayKey, SleepEntry, WaterEntry } from '../core/types';
import { addDaysToKey, fromKey, todayKey } from '../core/utils/date';
import type { ProgressDataset } from './progress';
import { daysBetween } from './recurrence';
import { MAX_HISTORY_DAYS, activeDays, createDayEvaluator, streakStats } from './streak';
import { t } from '../i18n';

/* --- O que vale cada coisa ---------------------------------------------------- */

export const POINTS = {
  movement: 50, habit: 10, task: 5, meal: 5, water: 5, sleep: 5, perfect: 30, mission: 60,
} as const;

/** Quantos de cada um contam num dia. O resto fica registado, sem pontos. */
export const DAILY_CAP = { movement: 3, habit: 10, task: 10, meal: 4 } as const;

export interface RewardsInput {
  data: ProgressDataset;
  water: ReadonlyArray<WaterEntry>;
  sleep: ReadonlyArray<SleepEntry>;
  accountStart: DayKey | null;
  today?: DayKey;
}

interface DayCount {
  movement: number;
  minutes: number;
  meters: number;
  habit: number;
  task: number;
  meal: number;
  water: number;
  sleep: number;
}

const emptyCount = (): DayCount => ({
  movement: 0, minutes: 0, meters: 0, habit: 0, task: 0, meal: 0, water: 0, sleep: 0,
});

function countDays({ data, water, sleep }: RewardsInput): Map<DayKey, DayCount> {
  const days = new Map<DayKey, DayCount>();
  const on = (date: DayKey): DayCount => {
    let day = days.get(date);
    if (!day) { day = emptyCount(); days.set(date, day); }
    return day;
  };

  for (const session of data.workoutSessions) {
    if (!session.completed) continue;
    const day = on(session.date);
    day.movement += 1;
    day.minutes += (session.durationSec ?? 0) / 60;
  }
  for (const session of data.activitySessions) {
    if (session.endedAt === null) continue;
    const day = on(session.date);
    day.movement += 1;
    day.minutes += (session.durationSec ?? 0) / 60;
    day.meters += session.distanceM ?? 0;
  }
  const habits = new Map(data.habits.map((habit) => [habit.id, habit]));
  for (const entry of data.habitEntries) {
    const habit = habits.get(entry.habitId);
    const done = entry.completed
      || (habit != null && habit.kind !== 'check' && habit.target > 0 && entry.value >= habit.target);
    if (done) on(entry.date).habit += 1;
  }
  for (const task of data.tasks) if (task.date && task.status === 'done') on(task.date).task += 1;
  for (const meal of data.meals) on(meal.date).meal += 1;
  for (const entry of water) on(entry.date).water = 1;
  for (const entry of sleep) on(entry.date).sleep = 1;
  return days;
}

/* --- Níveis --------------------------------------------------------------------- */

/** Pontos precisos para chegar a um nível. Cada um pede mais 100 do que o anterior. */
export function pointsForLevel(level: number): number {
  return 50 * level * (level - 1);
}

const LEVEL_NAMES: ReadonlyArray<{ from: number; name: string }> = [
  { from: 1, name: t('Arranque') },
  { from: 3, name: t('Embalo') },
  { from: 5, name: t('Ritmo') },
  { from: 8, name: t('Passada') },
  { from: 12, name: t('Fôlego') },
  { from: 16, name: t('Força') },
  { from: 20, name: t('Resistência') },
  { from: 30, name: t('Elite') },
  { from: 40, name: t('Lenda') },
];

export interface Level {
  level: number;
  name: string;
  /** Pontos já feitos dentro deste nível, e quantos ele tem. */
  into: number;
  span: number;
  ratio: number;
}

export function levelOf(points: number): Level {
  let level = 1;
  while (points >= pointsForLevel(level + 1)) level += 1;
  const from = pointsForLevel(level);
  const span = pointsForLevel(level + 1) - from;
  return {
    level,
    name: LEVEL_NAMES.filter((entry) => entry.from <= level).pop()?.name ?? t('Arranque'),
    into: points - from,
    span,
    ratio: (points - from) / span,
  };
}

/* --- Missões da semana ------------------------------------------------------------ */

export type MissionId = 'move' | 'kept' | 'minutes' | 'habits' | 'water' | 'meals' | 'sleep';

export interface Mission {
  id: MissionId;
  title: string;
  /** Como se faz, para quem toca nela. */
  how: string;
  value: number;
  target: number;
  done: boolean;
}

/** A terceira missão roda de semana para semana, para não ser sempre a mesma lista. */
const ROTATION: ReadonlyArray<MissionId> = ['minutes', 'habits', 'water', 'meals', 'sleep'];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** A segunda-feira da semana de um dia. */
export function weekStart(date: DayKey): DayKey {
  const weekday = fromKey(date)?.getDay() ?? 1;
  return addDaysToKey(date, -((weekday + 6) % 7));
}

interface WeekCount extends DayCount {
  keptDays: number;
  mealDays: number;
}

function countWeek(days: Map<DayKey, DayCount>, kept: Set<DayKey>, monday: DayKey): WeekCount {
  const total: WeekCount = { ...emptyCount(), keptDays: 0, mealDays: 0 };
  for (let i = 0; i < 7; i += 1) {
    const date = addDaysToKey(monday, i);
    if (kept.has(date)) total.keptDays += 1;
    const day = days.get(date);
    if (!day) continue;
    total.movement += day.movement;
    total.minutes += day.minutes;
    total.habit += day.habit;
    total.water += day.water;
    total.sleep += day.sleep;
    if (day.meal > 0) total.mealDays += 1;
  }
  return total;
}

/**
 * As três missões de uma semana.
 *
 * O alvo sai da semana anterior: um degrau acima do que se fez, nunca um salto.
 * E só da anterior — se dependesse desta, a meta fugia à medida que se andava.
 */
function missionsFor(now: WeekCount, before: WeekCount, weekIndex: number): Mission[] {
  const mission = (id: MissionId, title: string, value: number, target: number): Mission => ({
    id, title, how: HOW[id], value: Math.min(Math.floor(value), target), target, done: value >= target,
  });

  const moves = clamp(before.movement + 1, 2, 5);
  const minutes = clamp(Math.ceil((before.minutes + 15) / 15) * 15, 45, 300);
  const habits = clamp(before.habit + 2, 5, 21);

  const all: Record<MissionId, () => Mission> = {
    move: () => mission('move', t('Mexe-te {0} vezes', moves), now.movement, moves),
    kept: () => mission('kept', t('Acende a chama em 5 dias'), now.keptDays, 5),
    minutes: () => mission('minutes', t('Soma {0} minutos de treino', minutes), now.minutes, minutes),
    habits: () => mission('habits', t('Conclui {0} hábitos', habits), now.habit, habits),
    water: () => mission('water', t('Regista água em 4 dias'), now.water, 4),
    meals: () => mission('meals', t('Regista refeições em 4 dias'), now.mealDays, 4),
    sleep: () => mission('sleep', t('Regista 4 noites de sono'), now.sleep, 4),
  };

  const third = ROTATION[((weekIndex % ROTATION.length) + ROTATION.length) % ROTATION.length]!;
  return [all.move(), all.kept(), all[third]()];
}

/** Uma missão que é preciso adivinhar não é uma missão. */
const HOW: Record<MissionId, string> = {
  move: t('Conta cada treino, corrida, caminhada ou jogo que registes esta semana.'),
  kept: t('Um registo por dia chega: um treino, uma refeição, um copo de água, o sono, um hábito ou uma tarefa. Não têm de ser dias seguidos.'),
  minutes: t('Somam-se os minutos de todos os treinos e atividades desta semana.'),
  habits: t('No Hoje, toca no círculo ao lado do hábito para o dares por feito. Se ainda não tens nenhum, cria um na Agenda, no botão +.'),
  water: t('Regista água em quatro dias diferentes. No Hoje, cada toque na gota é um copo.'),
  meals: t('Regista pelo menos uma refeição em quatro dias diferentes.'),
  sleep: t('Regista a que horas te deitaste e acordaste, em quatro noites.'),
};

/** O número da semana contado de uma segunda-feira fixa, igual em todo o lado. */
function weekIndexOf(monday: DayKey): number {
  return Math.round((daysBetween('2024-01-01', monday) ?? 0) / 7);
}

/* --- Conquistas -------------------------------------------------------------------- */

export type BadgeKind = 'movement' | 'streak' | 'perfect' | 'distance' | 'habit' | 'sleep'
  | 'water' | 'mission';

export interface Badge {
  id: string;
  kind: BadgeKind;
  title: string;
  body: string;
  value: number;
  goal: number;
  unlocked: boolean;
}

interface Totals {
  movement: number;
  km: number;
  longestKm: number;
  habits: number;
  perfect: number;
  bestStreak: number;
  sleep: number;
  water: number;
  missions: number;
}

const BADGES: ReadonlyArray<{
  id: string; kind: BadgeKind; title: string; body: string; goal: number; of: keyof Totals;
}> = [
  { id: 'move-1', kind: 'movement', title: t('O primeiro'), body: t('Regista um treino'), goal: 1, of: 'movement' },
  { id: 'streak-3', kind: 'streak', title: t('Pegou fogo'), body: t('3 dias seguidos'), goal: 3, of: 'bestStreak' },
  { id: 'move-5', kind: 'movement', title: t('Já é hábito'), body: t('5 treinos'), goal: 5, of: 'movement' },
  { id: 'perfect-1', kind: 'perfect', title: t('Dia perfeito'), body: t('Fecha todos os essenciais'), goal: 1, of: 'perfect' },
  { id: 'streak-7', kind: 'streak', title: t('Uma semana'), body: t('7 dias seguidos'), goal: 7, of: 'bestStreak' },
  { id: 'km-5', kind: 'distance', title: t('5 km de seguida'), body: t('Numa só atividade'), goal: 5, of: 'longestKm' },
  { id: 'mission-3', kind: 'mission', title: t('Em missão'), body: t('3 missões cumpridas'), goal: 3, of: 'missions' },
  { id: 'sleep-7', kind: 'sleep', title: t('Bom sono'), body: t('7 noites registadas'), goal: 7, of: 'sleep' },
  { id: 'water-7', kind: 'water', title: t('Bem regado'), body: t('Água em 7 dias'), goal: 7, of: 'water' },
  { id: 'move-25', kind: 'movement', title: t('Vinte e cinco'), body: t('25 treinos'), goal: 25, of: 'movement' },
  { id: 'habit-50', kind: 'habit', title: t('Constância'), body: t('50 hábitos concluídos'), goal: 50, of: 'habits' },
  { id: 'streak-30', kind: 'streak', title: t('Um mês'), body: t('30 dias seguidos'), goal: 30, of: 'bestStreak' },
  { id: 'km-10', kind: 'distance', title: t('10 km de seguida'), body: t('Numa só atividade'), goal: 10, of: 'longestKm' },
  { id: 'km-50', kind: 'distance', title: t('50 km na conta'), body: t('Todas as atividades somadas'), goal: 50, of: 'km' },
  { id: 'perfect-25', kind: 'perfect', title: t('Imaculado'), body: t('25 dias perfeitos'), goal: 25, of: 'perfect' },
  { id: 'mission-20', kind: 'mission', title: t('Cumpridor'), body: t('20 missões cumpridas'), goal: 20, of: 'missions' },
  { id: 'move-100', kind: 'movement', title: t('Cem treinos'), body: t('100 treinos'), goal: 100, of: 'movement' },
  { id: 'streak-100', kind: 'streak', title: t('Cem dias'), body: t('100 dias seguidos'), goal: 100, of: 'bestStreak' },
];

/* --- Tudo junto --------------------------------------------------------------------- */

export interface Rewards {
  points: number;
  /** Pontos feitos hoje. */
  today: number;
  level: Level;
  missions: Mission[];
  badges: Badge[];
  /** A conquista por desbloquear que está mais perto. */
  next: Badge | null;
  /** Treinos e atividades nesta semana. */
  weekMoves: number;
}

export function rewards(input: RewardsInput): Rewards {
  const today = input.today ?? todayKey();
  const days = countDays(input);
  const data: ProgressDataset = { ...input.data, water: input.water, sleep: input.sleep };
  const verdict = createDayEvaluator(data);
  const kept = activeDays(data);
  const oldest = addDaysToKey(today, -MAX_HISTORY_DAYS);

  let points = 0;
  let pointsToday = 0;
  let first = today;
  const totals: Totals = {
    movement: 0, km: 0, longestKm: 0, habits: 0, perfect: 0, bestStreak: 0,
    sleep: 0, water: 0, missions: 0,
  };

  for (const [date, day] of days) {
    // Um registo com data de amanhã ainda não aconteceu.
    if (date > today || date < oldest) continue;
    if (date < first) first = date;
    const perfect = verdict(date).perfect;
    const earned = Math.min(day.movement, DAILY_CAP.movement) * POINTS.movement
      + Math.min(day.habit, DAILY_CAP.habit) * POINTS.habit
      + Math.min(day.task, DAILY_CAP.task) * POINTS.task
      + Math.min(day.meal, DAILY_CAP.meal) * POINTS.meal
      + day.water * POINTS.water
      + day.sleep * POINTS.sleep
      + (perfect ? POINTS.perfect : 0);
    points += earned;
    if (date === today) pointsToday = earned;

    totals.movement += day.movement;
    totals.km += day.meters / 1000;
    totals.habits += day.habit;
    totals.sleep += day.sleep;
    totals.water += day.water;
    if (perfect) totals.perfect += 1;
  }

  // As missões de cada semana desde o primeiro registo: as cumpridas contam.
  const thisWeek = weekStart(today);
  let monday = weekStart(first);
  let before = countWeek(days, kept, addDaysToKey(monday, -7));
  let missions: Mission[] = [];
  let weekMoves = 0;
  while (monday <= thisWeek) {
    const now = countWeek(days, kept, monday);
    missions = missionsFor(now, before, weekIndexOf(monday));
    const done = missions.filter((mission) => mission.done).length;
    totals.missions += done;
    points += done * POINTS.mission;
    weekMoves = now.movement;
    before = now;
    monday = addDaysToKey(monday, 7);
  }

  for (const session of input.data.activitySessions) {
    if (session.endedAt === null || session.distanceM == null) continue;
    totals.longestKm = Math.max(totals.longestKm, session.distanceM / 1000);
  }
  totals.bestStreak = streakStats(data, input.accountStart, today).best;

  const badges = BADGES.map(({ of, ...badge }): Badge => ({
    ...badge,
    value: Math.min(Math.floor(totals[of] * 10) / 10, badge.goal),
    unlocked: totals[of] >= badge.goal,
  }));
  const next = badges
    .filter((badge) => !badge.unlocked)
    .sort((a, b) => b.value / b.goal - a.value / a.goal)[0] ?? null;

  return {
    points, today: pointsToday, level: levelOf(points), missions, badges, next, weekMoves,
  };
}
