/**
 * A equipa, vista do telemóvel: o que se entrega, e o que se recebe.
 *
 * Entrega-se um número de metros por dia, e mais nada. Um dia com um número
 * (mesmo zero) é um dia em que se fez alguma coisa. Do que se recebe, as contas
 * da chama e da viagem já vêm feitas do servidor.
 */

import type { DayKey } from '../core/types';
import { addDaysToKey } from '../core/utils/date';
import type { ProgressDataset } from './progress';
import { createDayEvaluator } from './streak';
import { placeOn, tripById, type Trip, type TripStop } from './trips';

export const MAX_MEMBERS = 6;
/** Quantos dias para trás ainda se corrigem. O servidor não aceita mais. */
export const REPORT_DAYS = 14;
export const NICK_MAX = 20;
export const TEAM_NAME_MAX = 30;
/** Mais do que isto num dia é um engano, e o servidor recusava o pedido todo. */
const MAX_METRES_PER_DAY = 300_000;

export interface TeamMember {
  id: string;
  nick: string;
  me: boolean;
  metres: number;
  /** Já fez alguma coisa hoje. */
  done: boolean;
  /** Sem dar notícias há dias: já não trava a chama. */
  paused: boolean;
  /** Já lhe dei um toque hoje. */
  touched: boolean;
  /** Parada há tanto tempo que se pode tirar da equipa. */
  removable: boolean;
}

export interface TeamView {
  code: string;
  name: string;
  flame: { days: number; best: number; rest: number; today: boolean };
  members: TeamMember[];
  trip: { id: string; metres: number };
  finished: Array<{ id: string; on: DayKey }>;
  /** Quem me deu um toque hoje. */
  touches: Array<{ nick: string; at: string }>;
}

/* --- O que se entrega ---------------------------------------------------------------- */

/** Os dias em que se fez alguma coisa desde que se entrou, com os metros de cada um. */
export function teamDays(data: ProgressDataset, since: DayKey, today: DayKey): Record<DayKey, number> {
  const verdict = createDayEvaluator(data);
  const metres = new Map<DayKey, number>();
  for (const session of data.activitySessions) {
    if (session.endedAt === null || !session.distanceM) continue;
    metres.set(session.date, (metres.get(session.date) ?? 0) + session.distanceM);
  }
  const days: Record<DayKey, number> = {};
  for (let back = REPORT_DAYS - 1; back >= 0; back -= 1) {
    const day = addDaysToKey(today, -back);
    if (day < since || !verdict(day).kept) continue;
    days[day] = Math.round(Math.min(MAX_METRES_PER_DAY, Math.max(0, metres.get(day) ?? 0)));
  }
  return days;
}

/* --- O código ------------------------------------------------------------------------- */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 8;

/** Aceita o código como vier: com traço, em minúsculas, ou o convite inteiro. */
export function readTeamCode(typed: string): string | null {
  const linked = /equipa\/([0-9a-z-]+)/i.exec(typed)?.[1] ?? typed;
  const code = linked.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.length === CODE_LENGTH && [...code].every((symbol) => ALPHABET.includes(symbol)) ? code : null;
}

/** "ABCD-2345": a meio lê-se melhor em voz alta. */
export function showTeamCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/* --- O que se recebe -------------------------------------------------------------------- */

/** Uma resposta de outro dia: os quilómetros ficam, o "hoje" não. */
export function onDay(view: TeamView, day: DayKey, today: DayKey): TeamView {
  if (day === today) return view;
  return {
    ...view,
    flame: { ...view.flame, today: false },
    members: view.members.map((member) => ({ ...member, done: false, touched: false })),
    touches: [],
  };
}

/** Quem ainda falta para o dia contar. Quem está em pausa não trava ninguém. */
export function missing(view: TeamView): TeamMember[] {
  return view.members.filter((member) => !member.done && !member.paused);
}

const reached = (trip: Trip, metres: number): number =>
  trip.stops.indexOf(placeOn(trip, metres).last);

/** Até onde a viagem já chegou, numa marca que se guarda e se compara. */
export function stopMark(view: TeamView): string {
  const trip = tripById(view.trip.id);
  return `${view.finished.length}.${trip ? reached(trip, view.trip.metres) : 0}`;
}

export type TripNews =
  | { kind: 'finish'; trip: Trip }
  | { kind: 'stop'; trip: Trip; stop: TripStop };

/** O que aconteceu na viagem desde a última vez que se viu. */
export function tripNews(view: TeamView, seen: string | null): TripNews | null {
  if (!seen) return null;
  const [trips = 0, stop = 0] = seen.split('.').map(Number);
  const last = view.finished.at(-1);
  if (view.finished.length > trips && last) {
    const trip = tripById(last.id);
    return trip ? { kind: 'finish', trip } : null;
  }
  const trip = tripById(view.trip.id);
  if (!trip || view.finished.length !== trips) return null;
  const at = reached(trip, view.trip.metres);
  return at > stop ? { kind: 'stop', trip, stop: trip.stops[at]! } : null;
}
