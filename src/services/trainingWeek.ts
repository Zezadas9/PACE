/**
 * PACE — a semana de treinos, dia a dia.
 *
 * Junta o que está marcado (planos com dias da semana, o plano de corrida) com o
 * que se fez mesmo (treinos, corridas, registos rápidos). O que se fez ganha: um
 * treino marcado e feito aparece uma vez só.
 */

import { ACTIVITY_LABELS } from '../core/constants';
import type { DayKey, RunPlanSession, Workout } from '../core/types';
import { fromKey, toKey, todayKey, weekKeys } from '../core/utils/date';
import { metricsOf } from '../domain/activity';
import { sportOf, type SportId } from '../domain/sport';
import { workoutsForDay } from '../domain/training';
import type { Repositories } from '../data/repositories';
import { sportOfActivity } from './quickLog';
import { t } from '../i18n';

export interface DayTraining {
  key: string;
  /** `missed`: estava marcado para um dia que já passou. */
  state: 'done' | 'running' | 'planned' | 'missed';
  title: string;
  sport: SportId;
  minutes: number | null;
  distanceM: number | null;
  /** O ritmo de uma corrida ou de uma caminhada feita. */
  paceSecPerKm: number | null;
}

export interface TrainingDay {
  date: DayKey;
  weekday: number;
  isToday: boolean;
  items: DayTraining[];
}

const minutesOf = (seconds: number | null): number | null => (seconds ? Math.max(1, Math.round(seconds / 60)) : null);

export const RUN_LABELS: Record<Exclude<RunPlanSession['kind'], 'rest'>, string> = {
  walk_run: t('Corrida e caminhada'), easy_run: t('Corrida leve'), long_run: t('Corrida longa'),
};

/** A semana de segunda a domingo que tem este dia. */
export function trainingWeek(repos: Repositories, date: DayKey, today: DayKey = todayKey()): TrainingDay[] {
  const workouts = repos.workouts.all();
  const byId = new Map(workouts.map((workout) => [workout.id, workout]));
  const sessions = repos.workoutSessions.all();
  const activities = repos.activitySessions.where((session) => session.endedAt !== null);
  const runs = repos.runPlans.where((plan) => plan.active)[0]?.sessions ?? [];

  return weekKeys(fromKey(date) ?? new Date()).map((day) => {
    const items: DayTraining[] = [];
    const used = new Set<string>();
    const waiting: DayTraining['state'] = day < today ? 'missed' : 'planned';

    for (const session of sessions.filter((entry) => entry.date === day)) {
      const workout = session.workoutId ? byId.get(session.workoutId) : null;
      const running = !session.completed && session.startedAt !== null && day === today;
      if (session.workoutId) used.add(session.workoutId);
      // Marcado à mão e depois arquivado: já não é para fazer.
      if (!session.completed && (!workout || workout.archived)) continue;
      const title = workout?.title ?? session.title ?? t('Treino');
      items.push({
        key: session.id, title, distanceM: null, paceSecPerKm: null,
        state: session.completed ? 'done' : running ? 'running' : waiting,
        sport: sportOf(workout ?? { title, type: 'other' }),
        minutes: minutesOf(session.completed ? session.durationSec : null) ?? workout?.estimatedMin ?? null,
      });
    }

    for (const session of activities.filter((entry) => entry.date === day)) {
      const metrics = metricsOf(session);
      items.push({
        key: session.id, state: 'done', title: ACTIVITY_LABELS[session.type], sport: sportOfActivity(session.type),
        minutes: minutesOf(session.durationSec), distanceM: session.distanceM,
        paceSecPerKm: metrics.paceMode === 'pace' ? metrics.paceSecPerKm : null,
      });
    }

    for (const workout of workoutsForDay(workouts, day)) {
      // Um plano criado hoje não ficou por fazer na segunda.
      if (used.has(workout.id) || (day < today && toKey(new Date(workout.createdAt)) > day)) continue;
      items.push({
        key: `${workout.id}:${day}`, state: waiting, title: workout.title, sport: sportOf(workout),
        minutes: workout.estimatedMin, distanceM: null, paceSecPerKm: null,
      });
    }

    for (const run of runs) {
      if (run.date !== day || run.kind === 'rest' || run.status !== 'planned') continue;
      items.push({
        key: run.id, state: waiting, title: RUN_LABELS[run.kind], sport: 'running',
        minutes: minutesOf(run.targetDurationSec), distanceM: run.targetDistanceM, paceSecPerKm: null,
      });
    }

    const order = { done: 0, running: 1, planned: 2, missed: 3 } as const;
    items.sort((a, b) => order[a.state] - order[b.state]);
    return { date: day, weekday: fromKey(day)?.getDay() ?? 0, isToday: day === today, items };
  });
}

/** Marca ou desmarca um treino num dia da semana. Vale para todas as semanas. */
export function setWorkoutDay(repos: Repositories, workout: Workout, weekday: number, on: boolean): void {
  const rest = workout.weekdays.filter((day) => day !== weekday);
  repos.workouts.update(workout.id, { weekdays: on ? [...rest, weekday].sort((a, b) => a - b) : rest });
}
