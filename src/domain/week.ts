/**
 * PACE — a semana, em frases curtas.
 *
 * É o que a IA lê para fazer o resumo da semana. As contas fazem-se aqui, e não
 * no modelo: ele escreve melhor do que soma. E a regra é a do resto da
 * aplicação: o que não foi registado diz-se, não se preenche.
 */

import type {
  ActivitySession, AiDataCategory, DayKey, Food, Habit, HabitEntry, Meal, NutritionGoal, SleepEntry,
  WaterEntry, Workout, WorkoutSession,
} from '../core/types';
import { addDaysToKey, fromKey } from '../core/utils/date';
import * as nutrition from './nutrition';
import { entryFor, habitsForDay, isHabitDone } from './progress';
import { stats as sleepStats } from './sleep';
import { workoutsForDay } from './training';

export interface WeekData {
  workouts: Workout[];
  sessions: WorkoutSession[];
  activities: ActivitySession[];
  sleep: SleepEntry[];
  meals: Meal[];
  foods: Food[];
  nutritionGoals: NutritionGoal[];
  water: WaterEntry[];
  habits: Habit[];
  habitEntries: HabitEntry[];
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ACTIVITIES: Record<string, string> = {
  run: 'corrida', brisk_walk: 'caminhada rápida', walk: 'caminhada', ride: 'bicicleta',
  hike: 'caminhada na natureza', other: 'atividade',
};

const number = (value: number, digits = 0): string => value.toFixed(digits).replace('.', ',');
const hours = (minutes: number): string => `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`;
const times = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const weekday = (date: DayKey): string => WEEKDAYS[fromKey(date)?.getDay() ?? 0] ?? '';
const minutesOf = ({ durationSec }: { durationSec: number | null }): number => Math.round((durationSec ?? 0) / 60);

/** Do primeiro dia para o último: é a ordem em que se conta uma semana. */
const inOrder = <T extends { date: DayKey }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date));

/** Um texto da pessoa numa linha só, para não se fazer passar por outra. */
const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 60);

function training(data: WeekData, days: DayKey[], feedback: boolean): string[] {
  const done = inOrder(data.sessions.filter((session) => session.completed && days.includes(session.date)));
  // Um plano criado depois não era para fazer naquela semana.
  const due = sum(days.map((date) => workoutsForDay(data.workouts, date)
    .filter((workout) => workout.createdAt.slice(0, 10) <= date).length));
  if (done.length === 0) return due > 0 ? [`Treinos: nenhum feito, ${due} no plano.`] : [];
  return [
    `Treinos: ${times(done.length, 'feito', 'feitos')}${due > 0 ? `, ${due} no plano` : ''}, `
      + `${sum(done.map(minutesOf))} min ao todo.`,
    ...done.slice(0, 10).map((session) => {
      const title = data.workouts.find((workout) => workout.id === session.workoutId)?.title
        ?? session.title ?? 'Treino';
      return `- ${weekday(session.date)}: ${oneLine(title)}, ${minutesOf(session)} min`
        + `${feedback && session.perceivedEffort != null ? `, esforço ${session.perceivedEffort} de 10` : ''}`;
    }),
  ];
}

function activity(data: WeekData, days: DayKey[]): string[] {
  const done = inOrder(data.activities.filter((entry) => entry.endedAt !== null && days.includes(entry.date)));
  if (done.length === 0) return [];
  const km = (entry: ActivitySession): number => (entry.distanceM ?? 0) / 1000;
  return [
    `Corrida, caminhada e bicicleta: ${times(done.length, 'vez', 'vezes')}, `
      + `${number(sum(done.map(km)), 1)} km, ${sum(done.map(minutesOf))} min ao todo.`,
    ...done.slice(0, 10).map((entry) => `- ${weekday(entry.date)}: ${ACTIVITIES[entry.type] ?? 'atividade'}, `
      + `${entry.distanceM ? `${number(km(entry), 1)} km, ` : ''}${minutesOf(entry)} min`),
  ];
}

function sleep(data: WeekData, days: DayKey[]): string[] {
  const nights = data.sleep.filter((entry) => days.includes(entry.date));
  if (nights.length === 0) return [];
  const week = sleepStats(nights);
  return [[
    `Sono: ${times(nights.length, 'noite registada', 'noites registadas')} em 7`,
    week.averageMin !== null ? `média de ${hours(week.averageMin)}` : null,
    week.averageMin !== null ? `${times(week.goodNights, 'noite', 'noites')} com 7 horas ou mais` : null,
    week.averageQuality !== null ? `qualidade média ${number(week.averageQuality, 1)} de 5` : null,
    week.bedtimeSpreadMin !== null ? `a hora de deitar variou ${hours(week.bedtimeSpreadMin)}` : null,
  ].filter(Boolean).join(', ') + '.'];
}

function food(data: WeekData, days: DayKey[]): string[] {
  const lines: string[] = [];
  const targets = nutrition.dailyTargets(data.nutritionGoals);
  const goal = (metric: nutrition.DailyMetric, unit: string): string =>
    (targets[metric] ? ` (meta: ${number(targets[metric].target)} ${unit})` : '');

  // O dia a seguir ao último, porque a média conta os sete dias antes deste.
  const average = nutrition.averageDay(data.meals, data.foods, 7, addDaysToKey(days[6] ?? '', 1));
  if (average.days > 0) {
    const { kcal, protein } = average.values;
    // Só as calorias: a fibra falta em quase tudo, e avisar sempre é não avisar.
    const missing = days
      .filter((date) => nutrition.dayTotals(data.meals, data.foods, date).unknown.kcal > 0).length;
    lines.push([
      `Alimentação: ${times(average.days, 'dia', 'dias')} com registos em 7`,
      kcal !== null ? `média de ${number(kcal)} kcal por dia registado${goal('calories', 'kcal')}` : null,
      protein !== null ? `${number(protein)} g de proteína${goal('protein', 'g')}` : null,
      missing > 0 ? `em ${times(missing, 'dia', 'dias')} faltam valores, e o total real é maior` : null,
    ].filter(Boolean).join(', ') + '.');
  }

  const water = days.map((date) => nutrition.waterOn(data.water, date)).filter((ml) => ml > 0);
  if (water.length > 0) {
    lines.push(`Água: ${times(water.length, 'dia', 'dias')} com registos em 7, `
      + `média de ${number(sum(water) / water.length)} ml por dia registado${goal('water', 'ml')}.`);
  }
  return lines;
}

function habits(data: WeekData, days: DayKey[]): string[] {
  if (!data.habitEntries.some((entry) => days.includes(entry.date))) return [];
  const rows = data.habits.flatMap((habit) => {
    const due = days.filter((date) => habitsForDay([habit], date).length > 0);
    const done = due.filter((date) => isHabitDone(habit, entryFor(data.habitEntries, habit.id, date)));
    return due.length > 0 ? [`- ${oneLine(habit.title)}: ${done.length} de ${due.length}`] : [];
  });
  return rows.length > 0 ? ['Hábitos feitos, dos dias em que contavam:', ...rows.slice(0, 15)] : [];
}

const SECTIONS: ReadonlyArray<{
  category: AiDataCategory;
  name: string;
  read: (data: WeekData, days: DayKey[], feedback: boolean) => string[];
}> = [
  { category: 'training', name: 'Treinos', read: training },
  { category: 'activity', name: 'Corrida, caminhada e bicicleta', read: activity },
  { category: 'sleep', name: 'Sono', read: sleep },
  { category: 'nutrition', name: 'Alimentação e água', read: food },
  { category: 'habits', name: 'Hábitos', read: habits },
];

/**
 * A semana que começa nesta segunda-feira. Vazia quando não há nada para contar.
 *
 * O que não tem registos e o que a pessoa não autorizou diz-se de maneira
 * diferente: num caso não houve, no outro não se sabe.
 */
export function weekLines(
  data: WeekData, monday: DayKey, can: (category: AiDataCategory) => boolean,
): string[] {
  const days = Array.from({ length: 7 }, (_, index) => addDaysToKey(monday, index));
  let known = false;
  const lines = SECTIONS.flatMap(({ category, name, read }) => {
    if (!can(category)) return [`${name}: a pessoa não deu acesso.`];
    const found = read(data, days, can('feedback'));
    if (found.length === 0) return [`${name}: sem registos.`];
    known = true;
    return found;
  });
  return known ? lines : [];
}
