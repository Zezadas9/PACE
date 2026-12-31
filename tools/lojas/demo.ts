/**
 * Dados inventados para as imagens das lojas, numa das quatro línguas.
 *
 *   TZ=Europe/Lisbon node demo.mjs pt      (ver `imagens.cjs`, que o junta e corre)
 *
 * Cinco semanas de quem treina, corre, come e dorme. Nenhum valor é de alguém.
 */

import { install } from './relogio.cjs';
import { createId } from '../../src/core/utils/id';
import { addDaysToKey, todayKey } from '../../src/core/utils/date';
import { noRecurrence } from '../../src/core/scheduling';
import type { ExerciseBlock, Workout } from '../../src/core/types';
import { createRepositories } from '../../src/data/repositories';
import { STORAGE_KEY } from '../../src/data/snapshot';
import { Store } from '../../src/data/store';
import { emptyManualEntry, saveManual } from '../../src/services/activity';
import { addWater } from '../../src/services/nutrition';
import { completeOnboarding } from '../../src/services/profile';
import { emptyBlockDraft, emptyWorkoutDraft, saveWorkout } from '../../src/services/training';

install();

const WORDS = {
  pt: {
    push: 'Peito e costas', legs: 'Pernas', arms: 'Ombros e braços', full: 'Corpo inteiro', tennis: 'Ténis com a equipa',
    bench: 'Supino com barra', row: 'Remada com barra', fly: 'Aberturas com halteres', pulldown: 'Puxada à frente',
    squat: 'Agachamento', press: 'Prensa de pernas', deadlift: 'Peso morto romeno', calf: 'Elevação de gémeos',
    lateral: 'Elevação lateral', shoulder: 'Press de ombros', curl: 'Curl com barra', triceps: 'Tríceps na polia', plank: 'Prancha',
    oats: 'Flocos de aveia', milk: 'Leite meio-gordo', banana: 'Banana', chicken: 'Peito de frango grelhado',
    rice: 'Arroz branco cozido', broccoli: 'Brócolos cozidos', yogurt: 'Iogurte natural', nuts: 'Nozes', salmon: 'Salmão grelhado',
    potato: 'Batata-doce assada', read: 'Ler 20 minutos', stretch: 'Alongar', walk: 'Passear ao fim do dia',
    meeting: 'Reunião de projeto', dentist: 'Consulta no dentista', shop: 'Comprar legumes', dinner: 'Jantar fora', team: 'Equipa do parque', note: 'Custou, mas foi. Quem vem na sexta?',
  },
  en: {
    push: 'Chest and back', legs: 'Legs', arms: 'Shoulders and arms', full: 'Full body', tennis: 'Tennis with the team',
    bench: 'Barbell bench press', row: 'Barbell row', fly: 'Dumbbell flyes', pulldown: 'Lat pulldown',
    squat: 'Squat', press: 'Leg press', deadlift: 'Romanian deadlift', calf: 'Calf raise',
    lateral: 'Lateral raise', shoulder: 'Shoulder press', curl: 'Barbell curl', triceps: 'Triceps pushdown', plank: 'Plank',
    oats: 'Rolled oats', milk: 'Semi-skimmed milk', banana: 'Banana', chicken: 'Grilled chicken breast',
    rice: 'Boiled white rice', broccoli: 'Boiled broccoli', yogurt: 'Plain yogurt', nuts: 'Walnuts', salmon: 'Grilled salmon',
    potato: 'Baked sweet potato', read: 'Read for 20 minutes', stretch: 'Stretch', walk: 'Evening walk',
    meeting: 'Project meeting', dentist: 'Dentist appointment', shop: 'Buy vegetables', dinner: 'Dinner out', team: 'Park crew', note: "Tough one, but done. Who's in on Friday?",
  },
  es: {
    push: 'Pecho y espalda', legs: 'Piernas', arms: 'Hombros y brazos', full: 'Cuerpo entero', tennis: 'Tenis con el equipo',
    bench: 'Press de banca', row: 'Remo con barra', fly: 'Aperturas con mancuernas', pulldown: 'Jalón al pecho',
    squat: 'Sentadilla', press: 'Prensa de piernas', deadlift: 'Peso muerto rumano', calf: 'Elevación de gemelos',
    lateral: 'Elevación lateral', shoulder: 'Press de hombros', curl: 'Curl con barra', triceps: 'Tríceps en polea', plank: 'Plancha',
    oats: 'Copos de avena', milk: 'Leche semidesnatada', banana: 'Plátano', chicken: 'Pechuga de pollo a la plancha',
    rice: 'Arroz blanco cocido', broccoli: 'Brócoli cocido', yogurt: 'Yogur natural', nuts: 'Nueces', salmon: 'Salmón a la plancha',
    potato: 'Boniato asado', read: 'Leer 20 minutos', stretch: 'Estirar', walk: 'Paseo por la tarde',
    meeting: 'Reunión de proyecto', dentist: 'Cita en el dentista', shop: 'Comprar verduras', dinner: 'Cenar fuera', team: 'Equipo del parque', note: 'Costó, pero salió. ¿Quién viene el viernes?',
  },
  fr: {
    push: 'Pectoraux et dos', legs: 'Jambes', arms: 'Épaules et bras', full: 'Corps entier', tennis: "Tennis avec l'équipe",
    bench: 'Développé couché', row: 'Rowing barre', fly: 'Écartés avec haltères', pulldown: 'Tirage vertical',
    squat: 'Squat', press: 'Presse à cuisses', deadlift: 'Soulevé de terre roumain', calf: 'Extension des mollets',
    lateral: 'Élévation latérale', shoulder: 'Développé épaules', curl: 'Curl barre', triceps: 'Triceps à la poulie', plank: 'Planche',
    oats: "Flocons d'avoine", milk: 'Lait demi-écrémé', banana: 'Banane', chicken: 'Blanc de poulet grillé',
    rice: 'Riz blanc cuit', broccoli: 'Brocoli cuit', yogurt: 'Yaourt nature', nuts: 'Noix', salmon: 'Saumon grillé',
    potato: 'Patate douce au four', read: 'Lire 20 minutes', stretch: "S'étirer", walk: 'Balade du soir',
    meeting: 'Réunion de projet', dentist: 'Rendez-vous chez le dentiste', shop: 'Acheter des légumes', dinner: 'Dîner au restaurant', team: 'Équipe du parc', note: 'Dur, mais fait. Qui vient vendredi ?',
  },
} as const;

const w = WORDS[process.argv.at(-1) as keyof typeof WORDS] ?? WORDS.pt;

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
  name: 'Alex', theme: 'dark', birthDate: '1996-04-10', gender: 'undisclosed',
  weightUnit: 'kg', distanceUnit: 'km', heightCm: 172, weightKg: 70, goalTypes: ['improve_fitness'], customGoal: '',
});
repos.settings.updateCelebration({ tour: false });

const today = todayKey();
const iso = (day: string, time: string): string => new Date(`${day}T${time}:00Z`).toISOString();
const back = (days: number): string => addDaysToKey(today, -days);
const longAgo = iso(back(40), '09:00');
repos.user.get()!.createdAt = longAgo;

/* --- Treinos ---------------------------------------------------------------- */

const block = (exerciseName: string, muscleGroups: string[], sets: number, reps: number | null, loadKg: number | null, over = {}) =>
  ({ ...emptyBlockDraft(), exerciseName, muscleGroups, sets, reps, loadKg, ...over }) as ReturnType<typeof emptyBlockDraft>;

const workout = (title: string, weekday: number, blocks: ReturnType<typeof block>[], over = {}): Workout => {
  const made = saveWorkout(repos, { ...emptyWorkoutDraft(), title, weekdays: [weekday as 0], estimatedMin: 60, blocks, ...over });
  (made as { createdAt: string }).createdAt = longAgo;
  return made;
};

const push = workout(w.push, 1, [
  block(w.bench, ['chest'], 4, 8, 60), block(w.row, ['back'], 4, 10, 50),
  block(w.fly, ['chest'], 3, 12, 14), block(w.pulldown, ['back'], 3, 12, 45),
]);
const legs = workout(w.legs, 2, [
  block(w.squat, ['legs', 'glutes'], 5, 8, 80), block(w.press, ['legs'], 4, 12, 130),
  block(w.deadlift, ['legs', 'glutes'], 3, 10, 60), block(w.calf, ['legs'], 3, 15, 40),
]);
const arms = workout(w.arms, 4, [
  block(w.shoulder, ['shoulders'], 4, 10, 30), block(w.lateral, ['shoulders'], 3, 15, 8),
  block(w.curl, ['arms'], 3, 12, 25), block(w.triceps, ['arms'], 3, 12, 22),
], { estimatedMin: 50 });
const full = workout(w.full, 5, [
  block(w.squat, ['legs'], 4, 10, 60), block(w.bench, ['chest'], 4, 10, 50),
  block(w.row, ['back'], 4, 10, 45), block(w.plank, ['core'], 3, null, null, { durationSec: 45, isBodyweight: true }),
], { estimatedMin: 45 });
workout(w.tennis, 6, [], { type: 'sport', estimatedMin: 60 });

const done = (which: Workout, day: string, minutes: number, heavier = 0) => repos.workoutSessions.create({
  workoutId: which.id, date: day, completed: true, durationSec: minutes * 60,
  startedAt: iso(day, '17:30'), endedAt: iso(day, '18:30'),
  logs: Object.fromEntries(which.blocks.map((item: ExerciseBlock) => [item.id, Array.from({ length: item.sets ?? 1 }, (_, setIndex) => ({
    setIndex, reps: item.reps, loadKg: item.loadKg === null ? null : item.loadKg + heavier,
    durationSec: item.durationSec, rpe: null, completed: true,
  }))])),
} as never);

const monday = addDaysToKey(today, -3);
for (let week = 5; week >= 1; week -= 1) {
  const start = addDaysToKey(monday, -7 * week);
  done(push, start, 56 + week, -2.5 * week);
  done(legs, addDaysToKey(start, 1), 60 + week, -2.5 * week);
  if (week !== 3) done(arms, addDaysToKey(start, 3), 48);
  done(full, addDaysToKey(start, 4), 45);
  saveManual(repos, { ...emptyManualEntry(addDaysToKey(start, 2)), durationSec: 2500 - week * 30, distanceM: 8200 - week * 350 });
  saveManual(repos, { ...emptyManualEntry(addDaysToKey(start, 6)), durationSec: 1950 - week * 20, distanceM: 6000 - week * 180 });
}
done(push, monday, 58);
const session = done(legs, addDaysToKey(monday, 1), 64);

/* --- A corrida de quarta, com percurso --------------------------------------- */

/** Uma volta inventada, no meio do mar: tem forma de percurso e não é de sítio nenhum. */
const points = Array.from({ length: 520 }, (_, index) => {
  const a = (index / 520) * Math.PI * 1.9;
  const q = 1 + 0.26 * Math.sin(3 * a + 0.4) + 0.12 * Math.cos(6 * a) + 0.025 * Math.sin(29 * a);
  return { lat: 40 + 0.0088 * q * Math.sin(a), lon: -30 + 0.0142 * q * Math.cos(a), t: 0, altitudeM: null };
});
let metres = 0;
let clock = 0;
points.forEach((point, index) => {
  if (index === 0) return;
  const last = points[index - 1]!;
  const step = Math.hypot((point.lat - last.lat) * 111_195, (point.lon - last.lon) * 111_195 * Math.cos((40 * Math.PI) / 180));
  metres += step;
  clock += step * (302 + 17 * Math.sin(metres / 1300) - metres / 520);
  point.t = Math.round(clock);
});
const runDay = addDaysToKey(monday, 2);
const run = repos.activitySessions.create({
  type: 'run', date: runDay, startedAt: iso(runDay, '18:05'), endedAt: new Date(Date.parse(iso(runDay, '18:05')) + clock + 3000).toISOString(),
  durationSec: Math.round(clock / 1000) + 3, distanceM: Math.round(metres), elevationGainM: 74, track: points,
} as never);

/* --- Comida, água, sono e hábitos -------------------------------------------- */

const food = (name: string, [kcal, protein, carbs, fat, fiber]: number[], over = {}) => repos.foods.create({
  name, kcalPer100g: kcal!, proteinPer100g: protein!, carbsPer100g: carbs!, fatPer100g: fat!, fiberPer100g: fiber!, ...over,
});
const oats = food(w.oats, [372, 13.5, 59, 7, 10]);
const milk = food(w.milk, [47, 3.4, 4.9, 1.6, 0], { gramsPerMl: 1.03 });
const banana = food(w.banana, [89, 1.1, 23, 0.3, 2.6], { gramsPerUnit: 118 });
const chicken = food(w.chicken, [165, 31, 0, 3.6, 0]);
const rice = food(w.rice, [130, 2.7, 28, 0.3, 0.4]);
const broccoli = food(w.broccoli, [35, 2.4, 7.2, 0.4, 3.3]);
const yogurt = food(w.yogurt, [61, 3.5, 4.7, 3.3, 0], { gramsPerUnit: 125 });
const nuts = food(w.nuts, [654, 15.2, 13.7, 65.2, 6.7]);
const salmon = food(w.salmon, [206, 22, 0, 12, 0]);
const potato = food(w.potato, [90, 2, 20.7, 0.2, 3.3]);
const item = (of: { id: string }, quantity: number, unit: 'g' | 'ml' | 'unit' = 'g') => ({ id: createId(), foodId: of.id, quantity, unit });

const reading = repos.habits.create({ title: w.read, essential: true });
const stretching = repos.habits.create({ title: w.stretch });
for (const habit of [reading, stretching]) (habit as { startDate: string }).startDate = back(38);

for (let day = 38; day >= 0; day -= 1) {
  const date = back(day);
  repos.meals.create({ date, type: 'breakfast', time: '08:00', items: [item(oats, 50 + (day % 4) * 5), item(milk, 250, 'ml'), item(banana, 1, 'unit')] });
  repos.meals.create({ date, type: 'lunch', time: '13:00', items: [item(chicken, 160), item(rice, 200), item(broccoli, 120)] });
  repos.meals.create({ date, type: 'snack', time: '17:00', items: [item(yogurt, 2, 'unit'), item(nuts, 25)] });
  if (day > 0) repos.meals.create({ date, type: 'dinner', time: '20:15', items: [item(salmon, 150), item(potato, 220)] });
  addWater(repos, day === 0 ? 1500 : 1900 + (day % 3) * 150, date);
  repos.sleepEntries.create({
    date, bedtime: day % 5 === 0 ? '00:05' : '23:20', wakeTime: day % 7 > 4 ? '07:40' : '07:00',
    durationMin: day % 5 === 0 ? 415 : 460, quality: day % 5 === 0 ? 3 : 4,
  });
  if (day !== 21 && day > 0) repos.habitEntries.create({ habitId: reading.id, date, completed: true, value: 1 });
  if (day % 3 !== 1) repos.habitEntries.create({ habitId: stretching.id, date, completed: true, value: 1 });
}
for (const [metric, target] of [['calories', 2300], ['protein', 130], ['water', 2000]] as const) {
  repos.nutritionGoals.create({ title: '', metric, target, period: 'day', active: true } as never);
}

/* --- Agenda ------------------------------------------------------------------ */

const event = (title: string, date: string, startTime: string, endTime: string, over = {}) => repos.events.create({ title, date, startTime, endTime, ...over });
event(w.meeting, back(3), '10:00', '11:00', { recurrence: { ...noRecurrence(), kind: 'weekly' as const, weekdays: [1, 4] } });
event(w.dentist, back(-1), '15:30', '16:15');
event(w.dinner, today, '20:45', '22:30');
repos.tasks.create({ title: w.shop, date: today, time: '19:30' });
const walk = repos.tasks.create({ title: w.walk, date: today, time: '18:00' });
repos.tasks.update(walk.id, { status: 'done' });

await store.flush();
console.log(JSON.stringify({ session: (session as { id: string }).id, run: (run as { id: string }).id, key: STORAGE_KEY, value: saved, words: w }));
