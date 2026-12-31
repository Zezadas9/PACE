/**
 * A equipa, vista do telemóvel: o que se entrega, e o que se recebe.
 *
 * Entrega-se um número de metros por dia, e mais nada. Um dia com um número
 * (mesmo zero) é um dia em que se fez alguma coisa. Do que se recebe, as contas
 * da chama já vêm feitas do servidor. A da meta faz-se aqui: cada pessoa mede os
 * km da equipa com o seu país.
 */

import type { DayKey } from '../core/types';
import { addDaysToKey } from '../core/utils/date';
import type { ProgressDataset } from './progress';
import { createDayEvaluator } from './streak';
import { crossing } from './countries';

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
  /** Os de toda a gente, incluindo quem já saiu. */
  metres: number;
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

/* --- A meta ------------------------------------------------------------------------------- */

const PARTS = 4;
/** Num país pequeno, um quarto do caminho faz-se numa tarde: só se festeja a chegada. */
const PARTS_FROM = 100_000;

/** Até onde a meta já chegou, numa marca que se guarda e se compara. */
export function goalMark(view: TeamView, country: string): string {
  const now = crossing(country, view.metres);
  return `${country}.${now ? now.times * PARTS + Math.floor(now.ratio * PARTS) : 0}`;
}

export type GoalNews =
  | { kind: 'finish'; times: number }
  | { kind: 'part'; part: 1 | 2 | 3 };

/** O que aconteceu na meta desde a última vez que se viu. Noutro país não há com que comparar. */
export function goalNews(view: TeamView, country: string, seen: string | null): GoalNews | null {
  const now = crossing(country, view.metres);
  const [before, at] = (seen ?? '').split('.');
  if (!now || before !== country) return null;
  const old = Number(at);
  if (now.times > Math.floor(old / PARTS)) return { kind: 'finish', times: now.times };
  const part = Math.floor(now.ratio * PARTS);
  if (now.length < PARTS_FROM || now.times * PARTS + part <= old) return null;
  return { kind: 'part', part: part as 1 | 2 | 3 };
}
