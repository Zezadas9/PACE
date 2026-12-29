import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFood, createMeal, createNutritionGoal } from '../core/factories';
import { addDaysToKey, todayKey } from '../core/utils/date';
import type { Food, MealType } from '../core/types';
import { TABLE_FOODS } from '../domain/foodTable';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import type { StoragePort } from '../platform/types';
import {
  asKnown, dailyTargetValues, defaultPortion, draftTotals, emptyMealDraft, findByBarcode,
  foodFromLabel, foodFromTable, itemDraft, keepFood, knownFoods, nutritionDay, nutritionDigest,
  saveDailyTargets, saveMeal, suggestedMeal, toMealItems, usualMeals,
} from './nutrition';

function memoryStorage(): StoragePort {
  const map = new Map<string, unknown>();
  return {
    name: 'memory',
    isAvailable: async () => true,
    get: async <T,>(key: string) => (map.get(key) as T) ?? null,
    set: async (key, value) => { map.set(key, value); },
    remove: async (key) => { map.delete(key); },
    keys: async () => [...map.keys()],
  };
}

let repos: Repositories;
const today = todayKey();

beforeEach(async () => {
  const store = new Store(memoryStorage());
  await store.load();
  repos = createRepositories(store);
});

const banana = (): Food => foodFromTable(TABLE_FOODS.find(({ food }) => food.name === 'Banana')!.food);
const label = (name: string, brand: string, barcode: string | null, kcal: number | null = 100) => ({
  name, brand, barcode, kcalPer100g: kcal, proteinPer100g: null, carbsPer100g: null,
  fatPer100g: null, fiberPer100g: null, gramsPerUnit: null, gramsPerMl: null,
});

function eat(daysAgo: number, type: MealType, foods: Array<[Food, number]>): void {
  saveMeal(repos, {
    ...emptyMealDraft(addDaysToKey(today, -daysAgo), type),
    items: foods.map(([food, quantity]) => itemDraft(food, { quantity, unit: 'g' })),
  });
}

describe('guardar um alimento', () => {
  it('não fica duas vezes na lista', () => {
    keepFood(repos, banana());
    const again = keepFood(repos, { ...banana(), name: 'banana' });
    expect(repos.foods.all()).toHaveLength(1);
    expect(again.id).toBe(repos.foods.all()[0]!.id);
  });

  it('separa marcas diferentes com o mesmo nome', () => {
    keepFood(repos, foodFromLabel(label('Iogurte natural', 'Danone', null)));
    keepFood(repos, foodFromLabel(label('Iogurte natural', 'Continente', null)));
    expect(repos.foods.all()).toHaveLength(2);
  });

  it('separa dois produtos com códigos diferentes', () => {
    keepFood(repos, foodFromLabel(label('Iogurte', 'Danone', null), '3017620422003'));
    keepFood(repos, foodFromLabel(label('Iogurte', 'Danone', null), '96385074'));
    expect(repos.foods.all()).toHaveLength(2);
    expect(findByBarcode(repos, '96385074')?.barcode).toBe('96385074');
  });

  it('nunca troca os valores que a pessoa já tinha', () => {
    keepFood(repos, createFood({ name: 'Banana', kcalPer100g: 95 }));
    expect(asKnown(repos, banana()).kcalPer100g).toBe(95);
    keepFood(repos, banana());
    expect(repos.foods.all()[0]).toMatchObject({ kcalPer100g: 95, source: 'manual' });
  });

  it('preenche um alimento antigo que não tinha valores', () => {
    const old = keepFood(repos, createFood({ name: 'banana' }));
    keepFood(repos, banana());
    expect(repos.foods.all()).toHaveLength(1);
    expect(repos.foods.all()[0]).toMatchObject({
      id: old.id, name: 'banana', kcalPer100g: 89, source: 'table',
    });
  });

  it('lembra o código de barras de um alimento que já existia', () => {
    keepFood(repos, createFood({ name: 'Leite', brand: 'Mimosa', kcalPer100g: 47 }));
    keepFood(repos, foodFromLabel(label('Leite', 'Mimosa', null), '3017620422003'));
    expect(findByBarcode(repos, '3017620422003')?.kcalPer100g).toBe(47);
  });
});

describe('uma refeição', () => {
  it('guarda o alimento só quando a refeição se guarda', () => {
    const items = [itemDraft(banana())];
    expect(repos.foods.all()).toHaveLength(0);
    toMealItems(repos, items);
    expect(repos.foods.all()).toHaveLength(1);
  });

  it('soma antes de se guardar, e diz o que falta saber', () => {
    const totals = draftTotals([
      itemDraft(banana(), { quantity: 1, unit: 'unit' }),
      itemDraft(createFood({ name: 'Sopa' }), { quantity: 300, unit: 'g' }),
    ]);
    expect(totals.values.kcal).toBeCloseTo(105, 0);
    expect(totals.unknown.kcal).toBe(1);
  });

  it('propõe a medida natural de cada alimento', () => {
    expect(defaultPortion(banana())).toEqual({ quantity: 1, unit: 'unit' });
    expect(defaultPortion(createFood({ gramsPerMl: 1 }))).toEqual({ quantity: 250, unit: 'ml' });
    expect(defaultPortion(createFood())).toEqual({ quantity: 100, unit: 'g' });
    expect(defaultPortion(createFood({ gramsPerUnit: 30, source: 'barcode' })))
      .toEqual({ quantity: 1, unit: 'portion' });
  });

  it('adivinha qual é pela hora, e pelo que já está registado', () => {
    const at = (hour: number): Date => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d; };
    expect(suggestedMeal(repos, today, at(8))).toBe('breakfast');
    expect(suggestedMeal(repos, today, at(13))).toBe('lunch');
    expect(suggestedMeal(repos, today, at(17))).toBe('snack');
    expect(suggestedMeal(repos, today, at(20))).toBe('dinner');
    eat(0, 'lunch', [[banana(), 100]]);
    expect(suggestedMeal(repos, today, at(13))).toBe('snack');
    expect(suggestedMeal(repos, addDaysToKey(today, -1), at(20))).toBe('breakfast');
  });
});

describe('o que se costuma comer', () => {
  it('lembra a última quantidade, e põe primeiro o que se usa mais', () => {
    const rice = createFood({ name: 'Arroz' });
    const milk = createFood({ name: 'Leite' });
    eat(9, 'lunch', [[rice, 100]]);
    eat(3, 'lunch', [[rice, 180]]);
    eat(2, 'breakfast', [[milk, 200]]);
    const known = knownFoods(repos);
    expect(known.map(({ food }) => food.name)).toEqual(['Arroz', 'Leite']);
    expect(known[0]).toMatchObject({ last: { quantity: 180, unit: 'g' }, uses: 2 });
    expect(knownFoods(repos, 'breakfast')[0]!.food.name).toBe('Leite');
  });

  it('junta as refeições iguais, com as quantidades da última', () => {
    const oats = createFood({ name: 'Aveia', kcalPer100g: 379 });
    const milk = createFood({ name: 'Leite' });
    eat(4, 'breakfast', [[oats, 40], [milk, 200]]);
    eat(2, 'breakfast', [[milk, 250], [oats, 50]]);
    eat(1, 'breakfast', [[banana(), 100]]);
    eat(1, 'dinner', [[oats, 10]]);
    const [first, second] = usualMeals(repos, 'breakfast');
    expect(first).toMatchObject({ times: 2, names: ['Leite', 'Aveia'] });
    expect(first!.items.map((item) => item.quantity)).toEqual([250, 50]);
    expect(second!.names).toEqual(['Banana']);
  });

  it('repetir uma refeição não mexe na original', () => {
    eat(1, 'lunch', [[banana(), 100]]);
    const before = repos.meals.all()[0]!;
    const [usual] = usualMeals(repos, 'lunch');
    saveMeal(repos, { ...emptyMealDraft(today, 'lunch'), items: usual!.items });
    const items = repos.meals.all().flatMap((meal) => meal.items.map((item) => item.id));
    expect(new Set(items).size).toBe(2);
    expect(repos.meals.byId(before.id)).toEqual(before);
  });
});

describe('as metas do dia', () => {
  const titleOf = (goal: { metric: string; target: number }): string => `${goal.metric} ${goal.target}`;
  const none = { calories: null, protein: null, carbs: null, fat: null, fiber: null, water: null };

  it('guarda as que têm número e apaga as que ficaram vazias', () => {
    saveDailyTargets(repos, { ...none, calories: 2200, water: 2000 }, titleOf);
    expect(dailyTargetValues(repos.nutritionGoals.all())).toEqual({ ...none, calories: 2200, water: 2000 });
    saveDailyTargets(repos, { ...none, calories: 2100 }, titleOf);
    expect(repos.nutritionGoals.all()).toHaveLength(1);
    expect(repos.nutritionGoals.all()[0]).toMatchObject({ target: 2100, title: 'calories 2100' });
  });

  it('não toca nos objetivos por semana, nem num nome escrito à mão', () => {
    repos.nutritionGoals.insert(createNutritionGoal({
      metric: 'protein', period: 'week', target: 700, title: 'Semana',
    }));
    repos.nutritionGoals.insert(createNutritionGoal({
      metric: 'water', period: 'day', target: 1500, title: 'Beber mais',
    }));
    saveDailyTargets(repos, { ...none, water: 2000 }, titleOf);
    expect(repos.nutritionGoals.all().map((goal) => goal.title)).toEqual(['Semana', 'Beber mais']);
    saveDailyTargets(repos, none, titleOf);
    expect(repos.nutritionGoals.all().map((goal) => goal.title)).toEqual(['Semana']);
  });

  it('aparecem no cartão do dia, e não outra vez nos objetivos', () => {
    saveDailyTargets(repos, { ...none, calories: 2000 }, titleOf);
    repos.nutritionGoals.insert(createNutritionGoal({ metric: 'meals', period: 'day', target: 3 }));
    eat(0, 'lunch', [[banana(), 1000]]);
    const day = nutritionDay(repos, today);
    expect(day.targets.calories).toMatchObject({ target: 2000, current: 890 });
    expect(day.goals.map((progress) => progress.goal.metric)).toEqual(['meals']);
  });
});

describe('a média e o resumo para a IA', () => {
  it('a média conta só dias com registo, e deixa hoje de fora', () => {
    eat(0, 'lunch', [[banana(), 5000]]);
    eat(1, 'lunch', [[banana(), 1000]]);
    eat(3, 'lunch', [[banana(), 2000]]);
    expect(nutritionDay(repos, today).average).toMatchObject({
      days: 2, incompleteDays: 0, values: { kcal: 1335 },
    });
  });

  it('o resumo leva os totais, e diz quantos alimentos ficaram por contar', () => {
    repos.meals.insert(createMeal({ date: today }));
    eat(1, 'lunch', [[banana(), 200], [createFood({ name: 'Sopa' }), 300]]);
    const digest = nutritionDigest(repos, today);
    expect(digest.days).toHaveLength(1);
    expect(digest.days[0]).toMatchObject({
      date: addDaysToKey(today, -1), meals: 1, kcal: 178, unknownItems: 1,
    });
  });

  it('leva o que se comeu, com a última refeição registada à cabeça', () => {
    const wait = (iso: string): void => { vi.setSystemTime(new Date(iso)); };
    vi.useFakeTimers();
    try {
      wait(`${today}T09:00:00`); eat(0, 'breakfast', [[banana(), 100]]);
      wait(`${today}T17:00:00`); eat(0, 'snack', [[foodFromLabel(label('Iogurte', 'Marca X', null, 60)), 125]]);
      eat(9, 'lunch', [[banana(), 100]]);
    } finally { vi.useRealTimers(); }
    const { meals } = nutritionDigest(repos, today);
    expect(meals.map((meal) => meal.type)).toEqual(['snack', 'breakfast']);
    expect(meals[0]?.items[0]).toMatchObject({
      name: 'Iogurte', brand: 'Marca X', quantity: 125, unit: 'g', kcal: 75, protein: null, estimated: false,
    });
  });
});
