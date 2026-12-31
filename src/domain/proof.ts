/**
 * PACE — o que comprova uma coisa feita.
 *
 * "Registar o que comi" dava-se por feito com um toque, sem haver refeição
 * nenhuma escrita. Um hábito ou uma tarefa pode agora pedir um registo: enquanto
 * ele não existir, o círculo não fica cheio; assim que existir, enche-se sozinho.
 *
 * Nada disto se guarda. Lê-se dos registos, como a sequência: apagar a refeição
 * volta a pôr o hábito por fazer, e escrevê-la mais tarde dá-o por feito nesse dia.
 * O que já tinha sido marcado à mão antes disto fica como estava.
 */

import type { DayKey, Habit, HabitEntry, ProofKind, Task } from '../core/types';
import { habitAppliesOn, isHabitDone, type ProgressDataset } from './progress';
import { durationOf } from './sleep';

/** Um copo. É o que cada toque na água regista. */
export const GLASS_ML = 250;

const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Escrever qualquer coisa num sítio, nas quatro línguas. "Comer" não é "registar o que comi". */
const WRITING = /\b(regist|anot|apont|apunt|escrev|escrib|log|record|track|write|noter?\b|enregistr|saisir|inscrire)/;

/** Pela ordem em que se procura: "registar o jantar" é comida antes de ser noite. */
const ABOUT: ReadonlyArray<readonly [ProofKind, RegExp]> = [
  ['meal', /\b(com(i|er|ida|idas|este|eu)\b|que como\b|refeic|aliment|calorias?|caloric?s?\b|calories\b|pequeno.almoco|almoc|jantar|lanch|cei?a\b|food|meals?\b|eat\b|eats\b|eating|ate\b|breakfast|lunch|dinner|supper|snack|desayun|almuerz|almorz|cenar?\b|merienda|repas|mang|nourriture|dejeuner|diner)/],
  ['water', /\b(agua|water|eau)\b/],
  ['sleep', /\b(sono|dorm|noites?\b|sleep|slept|nights?\b|sueno|noches?\b|sommeil|nuits?\b)/],
  ['weight', /\b(peso|pesar|weight|weigh|poids|peser)\b/],
  ['movement', /\b(trein|corrid|corri\b|caminhad|atividade|exercicio|workout|training|exercise|activity|runs?\b|walks?\b|entren|ejercicio|actividad|carrera|entrainement|seance|activite|course)/],
];

/** O registo de que um título fala. Null quando não fala de registar nada. */
export function guessProof(title: string): ProofKind | null {
  const text = plain(title);
  if (!WRITING.test(text)) return null;
  return ABOUT.find(([, words]) => words.test(text))?.[0] ?? null;
}

/** O que esta coisa pede: a escolha de quem a criou, e sem escolha o que o título diz. */
export function proofOf(item: { title: string; proof?: Habit['proof'] }): ProofKind | null {
  if (item.proof === 'tap') return null;
  return item.proof ?? guessProof(item.title);
}

/** O que está registado num dia. */
interface Shown {
  times: number;
  minutes: number;
  ml: number;
}

/** Os dias com um registo deste género. */
export function recordsOf(data: ProgressDataset, kind: ProofKind): Map<DayKey, Shown> {
  const days = new Map<DayKey, Shown>();
  const add = (date: DayKey, minutes = 0, ml = 0): void => {
    const day = days.get(date) ?? { times: 0, minutes: 0, ml: 0 };
    days.set(date, { times: day.times + 1, minutes: day.minutes + minutes, ml: day.ml + ml });
  };
  switch (kind) {
    case 'meal':
      for (const meal of data.meals) if (meal.items.length > 0 || meal.notes) add(meal.date);
      break;
    case 'water':
      for (const entry of data.water ?? []) add(entry.date, 0, entry.ml);
      break;
    case 'sleep':
      for (const night of data.sleep ?? []) add(night.date, durationOf(night) ?? 0);
      break;
    case 'weight':
      for (const entry of data.weights ?? []) add(entry.date);
      break;
    case 'movement':
      for (const session of data.workoutSessions) {
        if (session.completed) add(session.date, (session.durationSec ?? 0) / 60);
      }
      for (const session of data.activitySessions) {
        if (session.endedAt !== null) add(session.date, (session.durationSec ?? 0) / 60);
      }
      break;
  }
  return days;
}

const LITRES = /^l(t|itros?|itres?|iters?)?\.?$/i;

/** Quanto do hábito o registo desse dia já faz. */
function amount(habit: Habit, kind: ProofKind, shown: Shown): number {
  if (habit.kind === 'check') return 1;
  if (habit.kind === 'duration') {
    // Uma refeição não se mede em minutos: havendo registo, está feito.
    return kind === 'movement' || kind === 'sleep' ? Math.floor(shown.minutes) : habit.target;
  }
  if (kind === 'water') return Math.floor(shown.ml / (LITRES.test(habit.unit?.trim() ?? '') ? 1000 : GLASS_ML));
  return shown.times;
}

/**
 * Os mesmos dados, com o que os registos comprovam já dado por feito.
 *
 * Passa por aqui tudo o que lê hábitos e tarefas — o dia, a agenda, a sequência,
 * os pontos, a equipa e a IA —, para que ninguém diga uma coisa diferente.
 */
export function withProof(data: ProgressDataset): ProgressDataset {
  const cache = new Map<ProofKind, Map<DayKey, Shown>>();
  const records = (kind: ProofKind): Map<DayKey, Shown> => {
    let days = cache.get(kind);
    if (!days) { days = recordsOf(data, kind); cache.set(kind, days); }
    return days;
  };

  const proven = new Map<string, HabitEntry>();
  const stored = new Map<string, HabitEntry>();
  const asking = data.habits.flatMap((habit) => {
    const kind = proofOf(habit);
    return kind ? [{ habit, kind }] : [];
  });
  if (asking.length > 0) {
    for (const entry of data.habitEntries) stored.set(`${entry.habitId}|${entry.date}`, entry);
  }
  for (const { habit, kind } of asking) {
    // Um hábito arquivado guarda o que já tinha feito, e não ganha mais nada.
    const until = habit.archived ? habit.updatedAt.slice(0, 10) : null;
    const target = Math.max(1, habit.target);
    for (const [date, shown] of records(kind)) {
      if ((until && date > until) || !habitAppliesOn({ ...habit, archived: false }, date)) continue;
      const key = `${habit.id}|${date}`;
      const before = stored.get(key) ?? null;
      if (isHabitDone(habit, before)) continue;
      const value = Math.min(target, Math.max(before?.value ?? 0, amount(habit, kind, shown)));
      if (value === 0) continue;
      proven.set(key, {
        id: before?.id ?? `registo-${key}`, habitId: habit.id, date, value,
        completed: value >= target, completedAt: null,
      });
    }
  }

  const tasks = data.tasks.map((task): Task => {
    const kind = task.status !== 'done' && task.date ? proofOf(task) : null;
    return kind && records(kind).has(task.date!) ? { ...task, status: 'done' } : task;
  });

  return {
    ...data,
    tasks,
    habitEntries: proven.size === 0 ? data.habitEntries : [
      ...data.habitEntries.filter((entry) => !proven.has(`${entry.habitId}|${entry.date}`)),
      ...proven.values(),
    ],
  };
}
