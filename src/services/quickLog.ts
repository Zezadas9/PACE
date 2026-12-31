/**
 * PACE — registar um treino em três toques.
 *
 * Montar um plano, começar a sessão e marcar série a série serve a quem está a
 * treinar com a aplicação na mão. Quem chega de um jogo de futebol só quer
 * dizer "joguei, uma hora", e até aqui não tinha onde — por isso não dizia.
 *
 * O que se pergunta é o que a pessoa sabe de cor: o quê, quanto tempo, e como
 * correu. Tudo o resto fica por saber, e por saber fica escrito: distância,
 * séries e cargas não se inventam.
 */

import type {
  ActivityType, DayKey, SessionDifficulty, WorkoutSession,
} from '../core/types';
import { addDaysToKey, todayKey } from '../core/utils/date';
import { SPORT_LABELS, sportOf, type SportId } from '../domain/sport';
import type { Repositories } from '../data/repositories';
import { emptyManualEntry, saveManual } from './activity';

export interface QuickSport {
  id: SportId;
  /** O nome que fica no histórico, e de onde se volta a ler o desporto. */
  label: string;
  /** As três que têm lugar próprio na Atividade. */
  activity?: ActivityType;
}

export const QUICK_SPORTS: ReadonlyArray<QuickSport> = [
  { id: 'strength', label: SPORT_LABELS.strength },
  { id: 'running', label: SPORT_LABELS.running, activity: 'run' },
  { id: 'football', label: SPORT_LABELS.football },
  { id: 'walking', label: SPORT_LABELS.walking, activity: 'walk' },
  { id: 'basketball', label: SPORT_LABELS.basketball },
  { id: 'cycling', label: SPORT_LABELS.cycling, activity: 'ride' },
  { id: 'tennis', label: SPORT_LABELS.tennis },
  { id: 'swimming', label: SPORT_LABELS.swimming },
  { id: 'dance', label: SPORT_LABELS.dance },
  { id: 'boxing', label: SPORT_LABELS.boxing },
  { id: 'volleyball', label: SPORT_LABELS.volleyball },
  { id: 'yoga', label: SPORT_LABELS.yoga },
  { id: 'surf', label: SPORT_LABELS.surf },
  { id: 'skate', label: SPORT_LABELS.skate },
  { id: 'martialarts', label: SPORT_LABELS.martialarts },
  { id: 'climbing', label: SPORT_LABELS.climbing },
];

export const QUICK_DURATIONS = [15, 30, 45, 60, 90] as const;

const SPORT_OF_ACTIVITY: Partial<Record<ActivityType, SportId>> = {
  run: 'running', walk: 'walking', brisk_walk: 'walking', ride: 'cycling',
};

/** O desporto de uma atividade, para lhe dar a figura certa. */
export function sportOfActivity(type: ActivityType): SportId {
  return SPORT_OF_ACTIVITY[type] ?? 'generic';
}

/** Os desportos, com os que a pessoa faz mais vezes à frente. */
export function quickSports(repos: Repositories, today: DayKey = todayKey()): QuickSport[] {
  const from = addDaysToKey(today, -90);
  const uses = new Map<SportId, number>();
  const add = (id: SportId | undefined): void => {
    if (id) uses.set(id, (uses.get(id) ?? 0) + 1);
  };

  for (const session of repos.workoutSessions.all()) {
    if (!session.completed || session.date < from) continue;
    const workout = session.workoutId ? repos.workouts.byId(session.workoutId) : null;
    if (workout) add(sportOf(workout));
    else if (session.title) add(sportOf({ title: session.title, type: 'other' }));
  }
  for (const session of repos.activitySessions.all()) {
    if (session.endedAt !== null && session.date >= from) add(SPORT_OF_ACTIVITY[session.type]);
  }
  // `sort` é estável: quem nunca foi usado fica pela ordem da lista.
  return [...QUICK_SPORTS].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
}

export interface QuickLog {
  sport: QuickSport;
  minutes: number;
  difficulty: SessionDifficulty | null;
  date: DayKey;
}

/** Um treino ou uma atividade já guardados, como vão no endereço de publicar. */
export interface DoneRef { kind: 'treino' | 'atividade'; id: string }

/** Devolve onde ficou, para se poder publicar. */
export function saveQuickLog(repos: Repositories, log: QuickLog): DoneRef {
  const durationSec = Math.max(1, Math.round(log.minutes)) * 60;

  if (log.sport.activity) {
    const session = saveManual(repos, {
      ...emptyManualEntry(log.date),
      type: log.sport.activity,
      durationSec,
    });
    if (log.difficulty) repos.activitySessions.update(session.id, { difficulty: log.difficulty });
    return { kind: 'atividade', id: session.id };
  }

  const session = repos.workoutSessions.create({
    title: log.sport.label,
    date: log.date,
    completed: true,
    endedAt: new Date().toISOString(),
    durationSec,
    difficulty: log.difficulty,
  });
  return { kind: 'treino', id: session.id };
}

/**
 * Dá um treino planeado por feito, sem passar pelas séries.
 *
 * As séries ficam por marcar, de propósito: a pessoa disse que treinou, não
 * disse com que cargas. O gráfico da evolução não ganha pontos inventados.
 */
export function savePlannedAsDone(
  repos: Repositories,
  workoutId: string,
  log: Omit<QuickLog, 'sport'>,
): WorkoutSession {
  const patch = {
    completed: true,
    endedAt: new Date().toISOString(),
    durationSec: Math.max(1, Math.round(log.minutes)) * 60,
    difficulty: log.difficulty,
  };
  const planned = repos.workoutSessions.where((session) =>
    session.date === log.date && session.workoutId === workoutId && !session.completed)[0];
  return (planned && repos.workoutSessions.update(planned.id, patch))
    ?? repos.workoutSessions.create({ workoutId, date: log.date, ...patch });
}
