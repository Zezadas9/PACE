/**
 * Dados inventados, para ver as apps com alguma coisa lá dentro.
 *
 *   npx esbuild tools/apps/demo.ts --bundle --platform=node --format=esm | node --input-type=module - light
 */

import { createId } from '../../src/core/utils/id';
import { addDaysToKey, todayKey } from '../../src/core/utils/date';
import type { ThemePreference } from '../../src/core/types';
import { createRepositories } from '../../src/data/repositories';
import { STORAGE_KEY } from '../../src/data/snapshot';
import { Store } from '../../src/data/store';
import { emptyManualEntry, saveManual } from '../../src/services/activity';
import { addWater } from '../../src/services/nutrition';
import { completeOnboarding } from '../../src/services/profile';
import { emptyBlockDraft, emptyWorkoutDraft, saveWorkout } from '../../src/services/training';

let saved: unknown = null;
const store = new Store({
  name: 'demo',
  isAvailable: async () => true,
  get: async () => null,
  set: async (_key, value) => { saved = value; },
  remove: async () => {},
  keys: async () => [],
});
await store.load();
const repos = createRepositories(store);

completeOnboarding(repos, {
  name: 'Rita', theme: process.argv.at(-1) as ThemePreference, birthDate: '2000-01-10', gender: 'undisclosed',
  weightUnit: 'kg', distanceUnit: 'km', heightCm: 170, weightKg: 70, goalTypes: ['improve_fitness'], customGoal: '',
});
repos.settings.updateCelebration({ tour: false });

const today = todayKey();
const user = repos.user.get()!;
user.createdAt = new Date(Date.now() - 40 * 86_400_000).toISOString();

const block = (exerciseName: string, over = {}) => ({ ...emptyBlockDraft(), exerciseName, loadKg: 40, ...over });
saveWorkout(repos, {
  ...emptyWorkoutDraft(),
  title: 'Pernas',
  weekdays: [new Date(`${today}T12:00:00`).getDay() as 0],
  blocks: [block('Agachamento'), block('Peso morto'), block('Prancha', { reps: null, durationSec: 40, loadKg: null })],
});
for (const [daysAgo, distanceM] of [[1, 5000], [3, 4200], [6, 6100]] as const) {
  saveManual(repos, { ...emptyManualEntry(addDaysToKey(today, -daysAgo)), durationSec: 1800, distanceM });
}

const food = (name: string, [kcal, protein, carbs, fat, fiber]: number[], over = {}) => repos.foods.create({
  name, kcalPer100g: kcal!, proteinPer100g: protein!, carbsPer100g: carbs!, fatPer100g: fat!, fiberPer100g: fiber!, ...over,
});
const oats = food('Aveia', [372, 13.5, 59, 7, 10]);
const milk = food('Leite meio-gordo', [47, 3.4, 4.9, 1.6, 0], { gramsPerMl: 1.03 });
const chicken = food('Peito de frango grelhado', [165, 31, 0, 3.6, 0]);
const rice = food('Arroz branco cozido', [130, 2.7, 28, 0.3, 0.4]);
const item = (foodId: string, quantity: number, unit: 'g' | 'ml' = 'g') => ({ id: createId(), foodId, quantity, unit });

const reading = repos.habits.create({ title: 'Ler', essential: true });
for (let day = 0; day < 12; day += 1) {
  const date = addDaysToKey(today, -day);
  repos.meals.create({
    date, type: 'breakfast', time: '08:00', items: [item(oats.id, 50 + day * 3), item(milk.id, 250, 'ml')],
  });
  repos.meals.create({ date, type: 'lunch', time: '13:00', items: [item(chicken.id, 150), item(rice.id, 180)] });
  addWater(repos, 1500, date);
  repos.sleepEntries.create({ date, bedtime: '23:30', wakeTime: '07:15', durationMin: 465, quality: 4 });
  if (day > 0) repos.habitEntries.create({ habitId: reading.id, date, completed: true, value: 1 });
}
await store.flush();
console.log(JSON.stringify({ key: STORAGE_KEY, value: saved }));
