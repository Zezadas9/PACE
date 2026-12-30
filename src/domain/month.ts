/**
 * PACE — um mês, em números.
 *
 * É o que se conta no fim do mês, e o que se pode partilhar. As regras são as do
 * resto da aplicação: só entra o que foi registado, e o que não foi fica a null
 * para o ecrã o deixar de fora, em vez de mostrar um zero.
 */

import type { DayKey, SleepEntry, WaterEntry } from '../core/types';
import {
  addDaysToKey, addMonthsToKey, endOfMonthKey, fromKey, startOfMonthKey, todayKey,
} from '../core/utils/date';
import { habitAppliesOn, type ProgressDataset } from './progress';
import { stats as sleepStats } from './sleep';
import { activeDays, bestRunBetween, createDayEvaluator } from './streak';

export interface MonthInput {
  data: ProgressDataset;
  water: WaterEntry[];
  sleep: SleepEntry[];
  /** O dia em que a conta nasceu: antes dele não há dias falhados. */
  accountStart: DayKey | null;
  today?: DayKey;
}

export interface MonthDay {
  date: DayKey;
  /** Fez-se pelo menos uma coisa. */
  active: boolean;
  /** Já passou, e a conta já existia. */
  counts: boolean;
}

export interface Favourite { title: string; times: number }

export interface MonthRecap {
  /** O primeiro dia do mês: é também o que o identifica. */
  month: DayKey;
  over: boolean;
  days: MonthDay[];
  activeDays: number;
  /** Os dias que já contavam, para dizer "23 em 31". */
  countedDays: number;
  perfectDays: number;
  /** A sequência mais longa a que se chegou neste mês. */
  bestRun: number;

  workouts: { count: number; minutes: number; favourite: Favourite | null } | null;
  /** Corridas, caminhadas e bicicleta. A distância é null quando nenhuma a mediu. */
  outings: { count: number; minutes: number; distanceM: number | null; longestM: number | null } | null;
  sleep: { nights: number; goodNights: number; averageMin: number | null } | null;
  meals: { count: number; days: number } | null;
  waterMl: number | null;
  habits: { count: number; favourite: Favourite | null } | null;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const minutesOf = (rows: Array<{ durationSec: number | null }>): number =>
  Math.round(sum(rows.map((row) => row.durationSec ?? 0)) / 60);

/** O que mais se repetiu. Uma vez só não é um favorito. */
function favourite(titles: string[]): Favourite | null {
  const times = new Map<string, number>();
  for (const title of titles) times.set(title, (times.get(title) ?? 0) + 1);
  const [top] = [...times].sort((a, b) => b[1] - a[1]);
  return top && top[1] > 1 ? { title: top[0], times: top[1] } : null;
}

export function monthRecap(input: MonthInput, of: DayKey): MonthRecap {
  const { data, accountStart } = input;
  const today = input.today ?? todayKey();
  const month = startOfMonthKey(of);
  const last = endOfMonthKey(of);
  const inMonth = (row: { date: DayKey }): boolean => row.date >= month && row.date <= last;

  const active = activeDays(data);
  const verdict = createDayEvaluator(data);
  const days: MonthDay[] = [];
  let perfectDays = 0;
  for (let date = month; date <= last; date = addDaysToKey(date, 1)) {
    const done = active.has(date);
    // Um registo escrito para trás conta, mesmo que a conta seja mais nova.
    days.push({
      date, active: done, counts: date <= today && (done || accountStart === null || date >= accountStart),
    });
    if (verdict(date).perfect) perfectDays += 1;
  }

  const workouts = data.workoutSessions.filter((session) => session.completed && inMonth(session));
  const outings = data.activitySessions.filter((session) => session.endedAt !== null && inMonth(session));
  const distances = outings.map((session) => session.distanceM ?? 0).filter((meters) => meters > 0);
  const nights = input.sleep.filter(inMonth);
  const sleep = sleepStats(nights);
  const meals = data.meals.filter(inMonth);
  const water = sum(input.water.filter(inMonth).map((entry) => entry.ml));

  const habits = new Map(data.habits.map((habit) => [habit.id, habit]));
  const habitsDone = data.habitEntries.filter((entry) => {
    if (!inMonth(entry)) return false;
    const habit = habits.get(entry.habitId);
    return entry.completed || (habit != null && habit.kind !== 'check' && habit.target > 0
      && entry.value >= habit.target && habitAppliesOn(habit, entry.date));
  });

  return {
    month,
    over: last < today,
    days,
    activeDays: days.filter((day) => day.active).length,
    countedDays: days.filter((day) => day.counts).length,
    perfectDays,
    bestRun: bestRunBetween(data, accountStart, month, last, today),
    workouts: workouts.length === 0 ? null : {
      count: workouts.length,
      minutes: minutesOf(workouts),
      favourite: favourite(workouts.flatMap((session) => {
        const title = data.workouts.find((workout) => workout.id === session.workoutId)?.title ?? session.title;
        return title ? [title] : [];
      })),
    },
    outings: outings.length === 0 ? null : {
      count: outings.length,
      minutes: minutesOf(outings),
      distanceM: distances.length > 0 ? sum(distances) : null,
      longestM: distances.length > 0 ? Math.max(...distances) : null,
    },
    sleep: nights.length === 0 ? null : {
      nights: nights.length, goodNights: sleep.goodNights, averageMin: sleep.averageMin,
    },
    meals: meals.length === 0 ? null : {
      count: meals.length, days: new Set(meals.map((meal) => meal.date)).size,
    },
    waterMl: water > 0 ? water : null,
    habits: habitsDone.length === 0 ? null : {
      count: habitsDone.length,
      favourite: favourite(habitsDone.flatMap((entry) => habits.get(entry.habitId)?.title ?? [])),
    },
  };
}

/** Há alguma coisa para contar? */
export function hasStory(recap: MonthRecap): boolean {
  return recap.activeDays > 0 || recap.sleep !== null || recap.meals !== null || recap.waterMl !== null;
}

/** Quantos meses para trás se mostram. */
const MONTHS_SHOWN = 12;

/** Os meses com alguma coisa registada, do mais novo para o mais antigo. */
export function monthsWithStory(input: MonthInput): MonthRecap[] {
  const today = input.today ?? todayKey();
  return Array.from({ length: MONTHS_SHOWN }, (_, back) => monthRecap(input, addMonthsToKey(startOfMonthKey(today), -back)))
    .filter(hasStory);
}

/** Durante quantos dias o mês que acabou se oferece no Hoje. */
const OFFER_DAYS = 7;
/** Menos do que isto dava uma história de três linhas. */
const WORTH_TELLING = 3;

/** O mês que acabou, nos primeiros dias do seguinte e se houver o que contar. */
export function monthToOffer(input: MonthInput): MonthRecap | null {
  const today = input.today ?? todayKey();
  if ((fromKey(today)?.getDate() ?? 99) > OFFER_DAYS) return null;
  const recap = monthRecap(input, addMonthsToKey(startOfMonthKey(today), -1));
  return recap.activeDays >= WORTH_TELLING ? recap : null;
}
