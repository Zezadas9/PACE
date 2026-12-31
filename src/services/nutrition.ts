/**
 * PACE — Nutrition service.
 *
 * Meals, the weekly plan, water and food-related goals.
 *
 * Um alimento chega de quatro sítios — escrito à mão, da tabela que vem com a
 * aplicação, de um rótulo ou de um código de barras — e entra sempre pela mesma
 * porta, `keepFood`, que não deixa o mesmo alimento ficar guardado duas vezes.
 */

import { MEAL_ORDER } from '../core/constants';
import { createFood, createNutritionGoal } from '../core/factories';
import { createId } from '../core/utils/id';
import { addDaysToKey, toKey, todayKey } from '../core/utils/date';
import type {
  DayKey, Food, FoodUnit, Meal, MealItem, MealPlan, MealPlanEntry, MealType,
  NutritionGoal, WaterEntry,
} from '../core/types';
import { sameBarcode } from '../domain/barcode';
import { fold, rank, type FoodValues } from '../domain/foodTable';
import * as nutrition from '../domain/nutrition';
import type { FoodResult } from '../platform/types';
import type { Repositories } from '../data/repositories';
import { t } from '../i18n';

/* --- Foods ---------------------------------------------------------------------- */

const sameName = (a: Pick<Food, 'name' | 'brand'>, b: Pick<Food, 'name' | 'brand'>): boolean =>
  fold(a.name) === fold(b.name) && fold(a.brand ?? '') === fold(b.brand ?? '');

/**
 * Este alimento, tal como a pessoa já o tem.
 *
 * O mesmo código de barras, ou o mesmo nome e marca, é o mesmo alimento: sem
 * isto, cada procura por "arroz" deixava mais um arroz na lista. Os valores que
 * a pessoa já tinha ficam; só se preenche o que lhe faltava.
 */
export function asKnown(repos: Repositories, food: Food): Food {
  const known = repos.foods.byId(food.id)
    ?? (food.barcode ? findByBarcode(repos, food.barcode) : null)
    ?? repos.foods.all().find((candidate) => sameName(candidate, food)
      && !(candidate.barcode && food.barcode));
  if (!known) return food;

  const barcode = known.barcode ?? food.barcode;
  if (nutrition.hasNutrition(known) || !nutrition.hasNutrition(food)) {
    return barcode === known.barcode ? known : { ...known, barcode };
  }
  return {
    ...food,
    id: known.id,
    createdAt: known.createdAt,
    name: known.name,
    brand: known.brand ?? food.brand,
    gramsPerUnit: known.gramsPerUnit ?? food.gramsPerUnit,
    gramsPerMl: known.gramsPerMl ?? food.gramsPerMl,
    barcode,
  };
}

/** Guarda o alimento, ou devolve o que já lá estava. */
export function keepFood(repos: Repositories, food: Food): Food {
  const next = asKnown(repos, food);
  const stored = repos.foods.byId(next.id);
  if (!stored) return repos.foods.insert(next);
  if (stored === next) return stored;
  return repos.foods.update(next.id, next) ?? stored;
}

export function saveFood(repos: Repositories, food: Food): Food {
  return repos.foods.update(food.id, food) ?? repos.foods.insert(food);
}

export function findByBarcode(repos: Repositories, code: string): Food | null {
  return repos.foods.all().find((food) => sameBarcode(food.barcode, code)) ?? null;
}

/** O que veio de um rótulo, na forma em que a PACE guarda alimentos. */
export function foodFromLabel(found: FoodResult, scanned: string | null = null): Food {
  return createFood({
    ...found,
    name: found.name.slice(0, 80),
    barcode: scanned ?? found.barcode,
    source: scanned ? 'barcode' : 'database',
  });
}

export function foodFromTable(values: FoodValues): Food {
  return createFood(values);
}

export interface Portion {
  quantity: number;
  unit: FoodUnit;
}

/** Quanto se costuma pôr deste alimento, antes de haver um hábito para copiar. */
export function defaultPortion(food: Food): Portion {
  if (food.gramsPerUnit != null) {
    // Num rótulo o peso é o de uma porção; num ovo é o de um ovo.
    const label = food.source === 'database' || food.source === 'barcode';
    return { quantity: 1, unit: label ? 'portion' : 'unit' };
  }
  if (food.gramsPerMl != null) return { quantity: 250, unit: 'ml' };
  return { quantity: 100, unit: 'g' };
}

/** Um alimento da pessoa, com a quantidade da última vez. */
export interface KnownFood {
  food: Food;
  last: Portion;
  /** Quantas vezes apareceu em refeições. */
  uses: number;
}

/** Os alimentos já usados, os mais frequentes e recentes primeiro. */
export function knownFoods(repos: Repositories, type?: MealType): KnownFood[] {
  const seen = new Map<string, { last: Portion; at: string; uses: number; score: number }>();
  const today = todayKey();
  for (const meal of repos.meals.all()) {
    // O que se comeu na última semana pesa mais, e o que é desta refeição também.
    const weight = (meal.date >= addDaysToKey(today, -7) ? 2 : 1) + (meal.type === type ? 3 : 0);
    const at = `${meal.date} ${meal.time ?? ''} ${meal.createdAt}`;
    for (const item of meal.items) {
      const entry = seen.get(item.foodId);
      const last = { quantity: item.quantity, unit: item.unit };
      if (!entry) seen.set(item.foodId, { last, at, uses: 1, score: weight });
      else {
        entry.uses += 1;
        entry.score += weight;
        if (at > entry.at) { entry.at = at; entry.last = last; }
      }
    }
  }
  return repos.foods
    .all()
    .map((food) => {
      const entry = seen.get(food.id);
      return {
        food,
        last: entry?.last ?? defaultPortion(food),
        uses: entry?.uses ?? 0,
        score: entry?.score ?? 0,
        at: entry?.at ?? food.createdAt,
      };
    })
    .sort((a, b) => b.score - a.score || b.at.localeCompare(a.at))
    .map(({ food, last, uses }) => ({ food, last, uses }));
}

export function searchKnown(known: KnownFood[], query: string, limit = 6): KnownFood[] {
  return rank(query, known, ({ food }) => ({ name: food.name, also: food.brand ?? '' }), limit);
}

/* --- Meals ------------------------------------------------------------------------ */

/**
 * Uma linha de uma refeição que ainda não foi guardada.
 *
 * Leva o alimento inteiro, e não o nome: há dois iogurtes naturais de marcas
 * diferentes, e pelo nome os dois eram o mesmo.
 */
export interface MealItemDraft {
  id: string;
  food: Food;
  quantity: number;
  unit: FoodUnit;
}

export interface MealDraft {
  id: string | null;
  date: DayKey;
  type: MealType;
  time: string | null;
  notes: string | null;
  items: MealItemDraft[];
  planEntryId: string | null;
}

export function itemDraft(food: Food, portion: Portion = defaultPortion(food)): MealItemDraft {
  return { id: createId(), food, ...portion };
}

export function emptyMealDraft(date: DayKey = todayKey(), type: MealType = 'snack'): MealDraft {
  return { id: null, date, type, time: null, notes: null, items: [], planEntryId: null };
}

/** As refeições grandes, com a hora (em minutos) a que cada uma costuma acabar. */
const MAIN_MEALS: ReadonlyArray<{ type: MealType; from: number; to: number }> = [
  { type: 'breakfast', from: 5 * 60, to: 11 * 60 },
  { type: 'lunch', from: 11 * 60 + 30, to: 15 * 60 + 30 },
  { type: 'dinner', from: 18 * 60 + 30, to: 23 * 60 },
];

/**
 * Que refeição é esta, provavelmente.
 *
 * Hoje vale a hora: às 13h quem regista está a almoçar, e se o almoço já lá
 * estiver é um snack. Noutro dia vale o que falta registar.
 */
export function suggestedMeal(
  repos: Repositories,
  date: DayKey,
  now: Date = new Date(),
): MealType {
  const logged = new Set(repos.meals.where((meal) => meal.date === date).map((meal) => meal.type));
  if (date !== toKey(now)) {
    return MAIN_MEALS.find((meal) => !logged.has(meal.type))?.type ?? 'snack';
  }
  const minutes = now.getHours() * 60 + now.getMinutes();
  const main = MAIN_MEALS.find((meal) => minutes >= meal.from && minutes < meal.to);
  return main && !logged.has(main.type) ? main.type : 'snack';
}

export function draftFromMeal(meal: Meal, foods: Food[]): MealDraft {
  return {
    id: meal.id,
    date: meal.date,
    type: meal.type,
    time: meal.time,
    notes: meal.notes,
    planEntryId: meal.planEntryId,
    items: draftItems(meal.items, foods),
  };
}

/** Draft rows become real items, keeping any food the catalogue lacks. */
export function toMealItems(repos: Repositories, items: MealItemDraft[]): MealItem[] {
  return items.map((item) => ({
    id: item.id,
    foodId: keepFood(repos, item.food).id,
    quantity: item.quantity,
    unit: item.unit,
  }));
}

export function draftItems(items: MealItem[], foods: Food[]): MealItemDraft[] {
  return items.map((item) => ({
    id: item.id,
    food: foods.find((food) => food.id === item.foodId)
      ?? createFood({ id: item.foodId, name: t('Alimento') }),
    quantity: item.quantity,
    unit: item.unit,
  }));
}

/** O que uma refeição ainda por guardar vai somar. */
export function draftTotals(items: MealItemDraft[]): nutrition.NutritionTotals {
  return nutrition.totalsOf(
    items.map((item) => ({ ...item, foodId: item.food.id })),
    items.map((item) => item.food),
  );
}

/** Uma refeição que se repete, pronta a registar outra vez. */
export interface UsualMeal {
  key: string;
  items: MealItemDraft[];
  names: string[];
  kcal: number | null;
  times: number;
}

/**
 * As refeições habituais deste tipo.
 *
 * Quase toda a gente come o mesmo pequeno-almoço, e escolher os mesmos três
 * alimentos todas as manhãs é o que faz desistir de registar. Os alimentos dizem
 * se é a mesma refeição; as quantidades são as da última vez.
 */
export function usualMeals(repos: Repositories, type: MealType, limit = 3): UsualMeal[] {
  const foods = repos.foods.all();
  const groups = new Map<string, { meal: Meal; times: number }>();
  const recent = repos.meals
    .where((meal) => meal.type === type && meal.items.length > 0
      && meal.date >= addDaysToKey(todayKey(), -60))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  for (const meal of recent) {
    const key = meal.items.map((item) => item.foodId).sort().join('|');
    const group = groups.get(key);
    if (group) group.times += 1;
    else groups.set(key, { meal, times: 1 });
  }

  // `sort` mantém a ordem dos empates, e a ordem de entrada é a mais recente.
  return [...groups]
    .sort(([, a], [, b]) => b.times - a.times)
    .slice(0, limit)
    .map(([key, { meal, times }]) => ({
      key,
      times,
      items: draftItems(meal.items, foods).map((item) => ({ ...item, id: createId() })),
      names: namesOf(meal.items, foods),
      kcal: nutrition.mealTotals(meal, foods).values.kcal,
    }));
}

export function saveMeal(repos: Repositories, draft: MealDraft): Meal {
  const payload = {
    date: draft.date,
    type: draft.type,
    time: draft.time,
    notes: draft.notes,
    planEntryId: draft.planEntryId,
    items: toMealItems(repos, draft.items),
  };
  if (draft.id) {
    const updated = repos.meals.update(draft.id, payload);
    if (updated) return updated;
  }
  return repos.meals.create(payload);
}

export function deleteMeal(repos: Repositories, mealId: string): void {
  repos.meals.remove(mealId);
}

/* --- Water -------------------------------------------------------------------------- */

export function addWater(repos: Repositories, ml: number, date: DayKey = todayKey()): void {
  repos.waterEntries.create({ date, ml, at: new Date().toISOString() });
}

/** Removes the most recent entry of the day — the undo for a mis-tap. */
export function undoWater(repos: Repositories, date: DayKey = todayKey()): void {
  const latest = repos.waterEntries
    .where((entry: WaterEntry) => entry.date === date)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  if (latest) repos.waterEntries.remove(latest.id);
}

/* --- The plan ------------------------------------------------------------------------ */

export function activePlan(repos: Repositories): MealPlan | null {
  return repos.mealPlans.where((plan) => plan.active)[0] ?? null;
}

/** O plano que se usava antes deste, para se poder voltar a ele. */
export function previousPlan(repos: Repositories): MealPlan | null {
  return repos.mealPlans
    .where((plan) => !plan.active && plan.entries.length > 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

/** Um plano de cada vez: os outros ficam guardados. */
export function switchPlan(repos: Repositories, planId: string): void {
  for (const plan of repos.mealPlans.all()) {
    if (plan.id !== planId && plan.active) repos.mealPlans.update(plan.id, { active: false });
  }
  repos.mealPlans.update(planId, { active: true });
}

export function savePlan(repos: Repositories, plan: MealPlan): MealPlan {
  return repos.mealPlans.update(plan.id, plan) ?? repos.mealPlans.insert(plan);
}

export function savePlanEntry(
  repos: Repositories,
  planId: string,
  entry: MealPlanEntry,
): MealPlan | null {
  const plan = repos.mealPlans.byId(planId);
  if (!plan) return null;
  const exists = plan.entries.some((candidate) => candidate.id === entry.id);
  const entries = exists
    ? plan.entries.map((candidate) => (candidate.id === entry.id ? entry : candidate))
    : [...plan.entries, entry];
  return repos.mealPlans.update(planId, { entries });
}

export function deletePlanEntry(repos: Repositories, planId: string, entryId: string): void {
  const plan = repos.mealPlans.byId(planId);
  if (!plan) return;
  repos.mealPlans.update(planId, {
    entries: plan.entries.filter((entry) => entry.id !== entryId),
  });
}

/** Turns a plan entry into a real logged meal — "marcar como concluída". */
export function completePlanEntry(
  repos: Repositories,
  entry: MealPlanEntry,
  date: DayKey = todayKey(),
): Meal {
  return repos.meals.create({
    date,
    type: entry.type,
    time: entry.time,
    notes: entry.notes,
    // The items are copied, so editing the plan later never rewrites history.
    items: entry.items.map((item) => ({ ...item, id: createId() })),
    planEntryId: entry.id,
  });
}

/* --- Goals ---------------------------------------------------------------------------- */

export function saveGoal(
  repos: Repositories,
  goal: NutritionGoal,
  existingId?: string,
): NutritionGoal {
  if (existingId) {
    const updated = repos.nutritionGoals.update(existingId, goal);
    if (updated) return updated;
  }
  return repos.nutritionGoals.insert(goal);
}

export function deleteGoal(repos: Repositories, goalId: string): void {
  repos.nutritionGoals.remove(goalId);
}

/** As metas do dia, todas de uma vez. `null` quer dizer "sem meta". */
export type DailyTargetValues = Record<nutrition.DailyMetric, number | null>;

export function dailyTargetValues(goals: NutritionGoal[]): DailyTargetValues {
  const targets = nutrition.dailyTargets(goals);
  return Object.fromEntries(
    nutrition.DAILY_METRICS.map((metric) => [metric, targets[metric]?.target ?? null]),
  ) as DailyTargetValues;
}

export function saveDailyTargets(
  repos: Repositories,
  values: DailyTargetValues,
  titleOf: (goal: NutritionGoal) => string,
): void {
  for (const metric of nutrition.DAILY_METRICS) {
    const target = values[metric];
    const mine = repos.nutritionGoals.where(
      (goal) => goal.metric === metric && goal.period === 'day' && goal.active,
    );
    if (target == null) {
      for (const goal of mine) repos.nutritionGoals.remove(goal.id);
      continue;
    }
    const current = mine[mine.length - 1];
    if (current?.target === target) continue;
    const next = { ...(current ?? createNutritionGoal({ metric, period: 'day' })), target };
    // Um nome escrito pela pessoa fica; o automático leva o número novo.
    const automatic = !current || current.title === '' || current.title === titleOf(current);
    saveGoal(repos, automatic ? { ...next, title: titleOf(next) } : next, current?.id);
  }
}

/* --- Screen model ----------------------------------------------------------------------- */

/** One row in the day: either a logged meal or a plan entry still to do. */
export interface DayMeal {
  key: string;
  type: MealType;
  time: string | null;
  meal: Meal | null;
  planEntry: MealPlanEntry | null;
  totals: nutrition.NutritionTotals;
  itemNames: string[];
}

export interface NutritionDay {
  date: DayKey;
  meals: DayMeal[];
  totals: nutrition.NutritionTotals;
  waterMl: number;
  /** Os objetivos que não cabem no cartão do dia nem no da água. */
  goals: nutrition.NutritionProgress[];
  targets: Partial<Record<nutrition.DailyMetric, nutrition.NutritionProgress>>;
  average: nutrition.DayAverage;
  consistency: nutrition.LoggingStreak;
  calories: Array<{ date: DayKey; kcal: number | null }>;
  /** True when at least one logged food has no nutrition entered. */
  hasUnknowns: boolean;
}

export function nutritionDay(
  repos: Repositories,
  date: DayKey = todayKey(),
): NutritionDay {
  const foods = repos.foods.all();
  const allMeals = repos.meals.all();
  const logged = allMeals.filter((meal) => meal.date === date);
  const plan = activePlan(repos);

  const weekday = new Date(`${date}T12:00:00`).getDay();
  const planned = (plan?.entries ?? []).filter(
    (entry) => entry.weekday === weekday
      && !logged.some((meal) => meal.planEntryId === entry.id),
  );

  const rows: DayMeal[] = [
    ...logged.map((meal) => ({
      key: `meal-${meal.id}`,
      type: meal.type,
      time: meal.time,
      meal,
      planEntry: null,
      totals: nutrition.mealTotals(meal, foods),
      itemNames: namesOf(meal.items, foods),
    })),
    ...planned.map((entry) => ({
      key: `plan-${entry.id}`,
      type: entry.type,
      time: entry.time,
      meal: null,
      planEntry: entry,
      totals: nutrition.totalsOf(entry.items, foods),
      itemNames: namesOf(entry.items, foods),
    })),
  ].sort(byMealOrder);

  const totals = nutrition.dayTotals(allMeals, foods, date);
  const water = repos.waterEntries.all();
  const allGoals = repos.nutritionGoals.all();
  const daily = nutrition.dailyTargets(allGoals);
  const shown = new Set(Object.values(daily).map((goal) => goal.id));

  return {
    date,
    meals: rows,
    totals,
    waterMl: nutrition.waterOn(water, date),
    goals: nutrition.activeGoalProgress(
      allGoals.filter((goal) => !shown.has(goal.id)), allMeals, foods, water, date,
    ),
    targets: Object.fromEntries(Object.entries(daily).map(
      ([metric, goal]) => [metric, nutrition.goalProgress(goal, allMeals, foods, water, date)],
    )),
    average: nutrition.averageDay(allMeals, foods, 7, date),
    consistency: nutrition.loggingConsistency(allMeals, 30, date),
    calories: nutrition.dailyCalories(allMeals, foods, 14, date),
    hasUnknowns: Object.values(totals.unknown).some((count) => count > 0),
  };
}

/* --- O que a IA lê -------------------------------------------------------------------- */

/** Uma semana cheia, com cinco ou seis refeições por dia. */
const MAX_DIGEST_MEALS = 40;

/**
 * Os últimos dias já somados, e o que se comeu em cada refeição.
 *
 * As contas fazem-se aqui, com o que não se sabe contado à parte, e não no
 * servidor nem no modelo: somar refeições é onde um modelo se engana.
 */
export function nutritionDigest(
  repos: Repositories,
  today: DayKey = todayKey(),
  days = 7,
): nutrition.NutritionDigest {
  const foods = repos.foods.all();
  const meals = repos.meals.all();
  const out: nutrition.DigestDay[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDaysToKey(today, -i);
    const totals = nutrition.dayTotals(meals, foods, date);
    if (totals.itemCount === 0) continue;
    out.push({
      date,
      meals: meals.filter((meal) => meal.date === date).length,
      ...totals.values,
      unknownItems: totals.unknown.kcal,
    });
  }
  const targets = nutrition.dailyTargets(repos.nutritionGoals.all());
  const from = addDaysToKey(today, 1 - days);
  return {
    days: out,
    meals: meals
      .filter((meal) => meal.date >= from && meal.date <= today && meal.items.length > 0)
      // Dentro do dia conta a ordem do registo: "o que comi agora" é a última.
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_DIGEST_MEALS)
      .map((meal) => ({
        date: meal.date,
        type: meal.type,
        time: meal.time,
        items: meal.items.map((item) => digestItem(item, foods)),
        notes: meal.notes,
      })),
    targets: nutrition.DAILY_METRICS.flatMap((metric) => {
      const goal = targets[metric];
      return goal ? [{ metric, target: goal.target }] : [];
    }),
  };
}

function digestItem(item: MealItem, foods: Food[]): nutrition.DigestItem {
  const food = foods.find((candidate) => candidate.id === item.foodId);
  return {
    name: food?.name ?? t('Alimento apagado'),
    brand: food?.brand ?? null,
    quantity: item.quantity,
    unit: item.unit,
    estimated: food?.source === 'ai_estimate',
    ...nutrition.nutritionOf(item, food),
  };
}

function namesOf(items: MealItem[], foods: Food[]): string[] {
  return items.map(
    (item) => foods.find((food) => food.id === item.foodId)?.name ?? t('Alimento'),
  );
}

/** Breakfast before lunch before dinner, and timed meals before untimed ones. */
function byMealOrder(a: DayMeal, b: DayMeal): number {
  const typeDelta = MEAL_ORDER.indexOf(a.type) - MEAL_ORDER.indexOf(b.type);
  if (typeDelta !== 0) return typeDelta;
  if (a.time && b.time) return a.time.localeCompare(b.time);
  return a.time ? -1 : b.time ? 1 : 0;
}

/** The most recent meals across all days, newest first — the history list. */
export function recentMeals(repos: Repositories, limit = 12): DayMeal[] {
  const foods = repos.foods.all();
  return repos.meals
    .all()
    .slice()
    .sort((a, b) => (a.date === b.date
      ? (b.time ?? '').localeCompare(a.time ?? '')
      : b.date.localeCompare(a.date)))
    .slice(0, limit)
    .map((meal) => ({
      key: `meal-${meal.id}`,
      type: meal.type,
      time: meal.time,
      meal,
      planEntry: null,
      totals: nutrition.mealTotals(meal, foods),
      itemNames: namesOf(meal.items, foods),
    }));
}
