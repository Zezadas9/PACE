/**
 * PACE — a equipa.
 *
 * Duas a seis pessoas com uma chama em comum e uma meta que se faz com os
 * quilómetros de todas. Sai deste telemóvel uma alcunha e, por dia, um número de
 * metros. O peso, a comida e os percursos não saem.
 *
 * A última resposta do servidor fica guardada à parte dos dados da pessoa: é uma
 * cópia do que está lá, e não vale a pena ir com ela para a conta.
 */

import { createUser } from '../core/factories';
import type { DayKey, TeamSettings } from '../core/types';
import { todayKey, toKey } from '../core/utils/date';
import {
  goalMark, onDay, readTeamCode, teamDays, type TeamView,
} from '../domain/team';
import type { Repositories } from '../data/repositories';
import type { TeamAnswer, TeamCredentials, TeamProblem, TeamReport } from '../platform/types';
import { syncAccount, type AccountContext } from './account';
import { progressDataset } from './agenda';
import { countryOf, updatePreferences } from './profile';

export type TeamContext = AccountContext;

export function teamOf(repos: Repositories): TeamSettings {
  return repos.settings.get().team;
}

/* --- A última resposta ------------------------------------------------------------------ */

const STORAGE_KEY = 'pace.equipa';

interface Kept { day: DayKey; view: TeamView }

export interface TeamState {
  kept: Kept | null;
  /** Porque é que a última vez não deu. Null quando deu. */
  problem: TeamProblem | null;
}

let state: TeamState = { kept: null, problem: null };
const listeners = new Set<() => void>();

function set(next: TeamState): void {
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeTeam(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const teamState = (): TeamState => state;

/** A equipa como se conhece agora. Uma resposta de ontem não sabe de hoje. */
export function viewOf(team: TeamSettings, current: TeamState, today = todayKey()): TeamView | null {
  const { kept } = current;
  return kept && kept.view.code === team.code ? onDay(kept.view, kept.day, today) : null;
}

/** Vai buscar o que ficou guardado, para o cartão não começar vazio. */
export async function loadTeam({ repos, platform }: TeamContext): Promise<void> {
  const { code } = teamOf(repos);
  if (!code || state.kept) return;
  const kept = await platform.storage.get<Kept>(STORAGE_KEY).catch(() => null);
  if (kept?.view?.code === code && !state.kept) set({ kept, problem: null });
}

/* --- O que se entrega --------------------------------------------------------------------- */

const who = ({ member, token }: TeamSettings): TeamCredentials => ({ member: member!, token: token! });

/** No site, os toques vão pelo mesmo caminho do lembrete da sequência. */
export function touchesReachMe({ repos, platform }: Pick<TeamContext, 'repos' | 'platform'>): boolean {
  const { enabled, streakReminder } = repos.settings.get().notifications;
  return platform.push.touches && enabled && streakReminder;
}

function reportOf(context: TeamContext, since: DayKey, today: DayKey): TeamReport {
  const { repos } = context;
  return {
    today,
    days: teamDays(progressDataset(repos), since, today),
    push: touchesReachMe(context) ? repos.settings.get().notifications.pushId : null,
  };
}

/** O que já se disse ao servidor. Marcar quatro hábitos seguidos é um pedido, e não quatro. */
let reported = '';
let running: Promise<void> | null = null;

/** O servidor leva até um minuto a espalhar uma equipa acabada de criar. */
const SETTLE_MS = 5 * 60_000;

async function accept({ repos, platform }: TeamContext, view: TeamView, today: DayKey): Promise<void> {
  const kept = { day: today, view };
  set({ kept, problem: null });
  await platform.storage.set(STORAGE_KEY, kept).catch(() => {});
  const team = teamOf(repos);
  if (team.code) void platform.team.remember({ code: team.code, ...who(team) });
}

/** Esquece a equipa neste telemóvel. */
async function forget({ repos, platform }: TeamContext): Promise<void> {
  reported = '';
  repos.settings.updateTeam({
    code: null, member: null, token: null, at: new Date().toISOString(), seen: null,
  });
  set({ kept: null, problem: null });
  void platform.team.remember(null);
  await platform.storage.remove(STORAGE_KEY).catch(() => {});
}

/**
 * Entrega os últimos dias e traz a equipa como está.
 *
 * `onlyChanges`: não incomoda o servidor quando não há nada de novo para dizer.
 */
export function syncTeam(context: TeamContext, onlyChanges = false): Promise<void> {
  running ??= sync(context, onlyChanges)
    .catch(() => {})
    .finally(() => { running = null; });
  return running;
}

async function sync(context: TeamContext, onlyChanges: boolean): Promise<void> {
  const { repos, platform } = context;
  const before = teamOf(repos);
  if (!before.code || !platform.team.available()) return;

  const today = todayKey();
  const line = (team: TeamSettings): string =>
    JSON.stringify([team.code, team.nick, reportOf(context, sinceOf(team, today), today)]);
  if (onlyChanges && line(before) === reported) return;

  // Com conta, o treino pode ter sido feito no outro telemóvel. Entregar os dias
  // antes de os juntar apagava-os da equipa.
  if (repos.settings.get().account.code) {
    const outcome = await syncAccount(context);
    if (outcome === 'offline') set({ ...state, problem: 'offline' });
    if (outcome === 'offline' || outcome === 'later') return;
  }

  const team = teamOf(repos);
  if (!team.code) return;
  const sent = line(team);
  const answer = await platform.team.report(who(team), {
    code: team.code, nick: team.nick ?? '', ...reportOf(context, sinceOf(team, today), today),
  });
  if (teamOf(repos).token !== team.token) return;
  if (answer.ok) {
    reported = sent;
    await accept(context, answer.view, today);
    return;
  }
  const settling = team.at !== null && Date.now() - new Date(team.at).getTime() < SETTLE_MS;
  if (answer.problem === 'no_team' || answer.problem === 'no_member') {
    if (!settling) await forget(context);
    return;
  }
  set({ ...state, problem: answer.problem });
}

/** O dia em que se entrou. O que se fez antes não é da equipa. */
function sinceOf(team: TeamSettings, today: DayKey): DayKey {
  return team.at ? toKey(new Date(team.at)) : today;
}

/* --- Entrar e sair -------------------------------------------------------------------------- */

const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))]
  .map((byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * Quem se vai ser na equipa nova. Guarda-se até resultar: se a resposta se perder
 * pelo caminho, tentar outra vez não põe a mesma pessoa duas vezes na equipa.
 */
let pending: TeamCredentials | null = null;

async function enter(
  context: TeamContext, nick: string, send: (me: TeamCredentials, report: TeamReport) => Promise<TeamAnswer>,
): Promise<TeamProblem | null> {
  const { repos, store } = context;
  pending ??= { member: hex(8), token: hex(32) };
  const today = todayKey();
  const answer = await send(pending, reportOf(context, today, today));
  if (!answer.ok) return answer.problem;
  repos.settings.updateTeam({
    code: answer.view.code, ...pending, nick, at: new Date().toISOString(),
    invite: null, hidden: true, seen: goalMark(answer.view, countryHere(repos)),
  });
  pending = null;
  reported = '';
  await accept(context, answer.view, today);
  await store.flush();
  return null;
}

/** Null quando correu bem. */
export function createTeam(
  context: TeamContext, input: { name: string; nick: string },
): Promise<TeamProblem | null> {
  const nick = input.nick.trim();
  return enter(context, nick, (me, report) => (
    context.platform.team.create(me, { ...report, name: input.name.trim(), nick })));
}

export type JoinProblem = TeamProblem | 'invalid';

/** Entra com um código, ou com o convite inteiro colado. */
export async function joinTeam(
  context: TeamContext, input: { code: string; nick: string },
): Promise<JoinProblem | null> {
  const code = readTeamCode(input.code);
  if (!code) return 'invalid';
  const nick = input.nick.trim();
  return enter(context, nick, (me, report) => (
    context.platform.team.join(me, { ...report, code, nick })));
}

/** Null quando correu bem. Só se esquece a equipa depois de o servidor o saber. */
export async function leaveTeam(context: TeamContext): Promise<TeamProblem | null> {
  const team = teamOf(context.repos);
  if (!team.code) return null;
  await running;
  const problem = await context.platform.team.leave(who(team), { code: team.code, today: todayKey() });
  if (problem && problem !== 'no_team' && problem !== 'no_member') return problem;
  await forget(context);
  return null;
}

/* --- Dentro da equipa ------------------------------------------------------------------------ */

async function act(
  context: TeamContext,
  send: (me: TeamCredentials, base: { code: string; today: DayKey }) => Promise<TeamAnswer>,
): Promise<TeamProblem | null> {
  const team = teamOf(context.repos);
  if (!team.code) return 'no_team';
  await running;
  const today = todayKey();
  const answer = await send(who(team), { code: team.code, today });
  if (!answer.ok) return answer.problem;
  if (teamOf(context.repos).code === team.code) await accept(context, answer.view, today);
  return null;
}

/** Um toque a quem falta hoje. */
export function touchMember(context: TeamContext, to: string): Promise<TeamProblem | null> {
  return act(context, (me, base) => context.platform.team.touch(me, { ...base, to }));
}

export function removeMember(context: TeamContext, target: string): Promise<TeamProblem | null> {
  return act(context, (me, base) => context.platform.team.removeMember(me, { ...base, target }));
}

export async function rename(context: TeamContext, nick: string): Promise<void> {
  context.repos.settings.updateTeam({ nick: nick.trim() });
  await running;
  await syncTeam(context);
}

/* --- A meta ----------------------------------------------------------------------------------- */

const countryHere = (repos: Repositories): string => (
  countryOf((repos.user.get() ?? createUser()).preferences));

/** Já se viu até onde a meta chegou. */
export function seeGoal(repos: Repositories): void {
  const view = viewOf(teamOf(repos), state);
  if (view) repos.settings.updateTeam({ seen: goalMark(view, countryHere(repos)) });
}

/** Mudar de país não é notícia: o que já lá estava feito não se festeja outra vez. */
export function changeCountry(repos: Repositories, country: string): void {
  updatePreferences(repos, { country });
  seeGoal(repos);
}

/** Guarda um convite até se poder responder: quem chega de novo ainda não tem perfil. */
export function keepInvite(repos: Repositories, typed: string): string | null {
  const code = readTeamCode(typed);
  if (code) repos.settings.updateTeam({ invite: code });
  return code;
}

/**
 * Antes de repor a aplicação. Sem conta, a senha perde-se com o resto, e ficava
 * na equipa uma pessoa que já ninguém pode ser.
 */
export async function resetTeam(context: TeamContext): Promise<void> {
  const { account, team } = context.repos.settings.get();
  if (!team.code) return;
  if (!account.code) await leaveTeam(context).catch(() => {});
  await forget(context);
}

/** Para os testes: isto vive em memória, e tem de se poder esquecer. */
export function forgetTeamSession(): void {
  state = { kept: null, problem: null };
  reported = '';
  running = null;
  pending = null;
}
