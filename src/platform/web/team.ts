/** A equipa, através do Worker. Ver `worker/src/equipa.ts`. */

import type { TeamView } from '../../domain/team';
import type { TeamAnswer, TeamCredentials, TeamPort, TeamProblem, TeamReport } from '../types';

const PROBLEMS: ReadonlySet<string> = new Set<TeamProblem>([
  'rate_limited', 'denied', 'no_team', 'no_member', 'team_full', 'still_active',
]);

/** O que o service worker lê quando chega um push. Ver `public/sw.js`. */
const STATE_CACHE = 'pace-estado';
const TEAM_KEY = './_equipa';

function isView(body: Record<string, unknown>): boolean {
  return typeof body.code === 'string' && typeof body.name === 'string'
    && Array.isArray(body.members) && Array.isArray(body.finished) && Array.isArray(body.touches)
    && typeof body.flame === 'object' && body.flame !== null
    && typeof body.trip === 'object' && body.trip !== null;
}

export class RemoteTeamPort implements TeamPort {
  constructor(private readonly baseUrl: string) {}

  available(): boolean {
    return true;
  }

  private address(path: string): string {
    return `${this.baseUrl.replace(/\/+$/, '')}/api/equipa/${path}`;
  }

  private async post(
    path: string, body: unknown,
  ): Promise<{ body: Record<string, unknown>; problem: TeamProblem | null }> {
    try {
      const response = await fetch(this.address(path), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const answer = await response.json() as Record<string, unknown>;
      if (response.ok) return { body: answer, problem: null };
      const error = String(answer.error);
      // Um servidor por atualizar não conhece este endereço.
      if (error === 'not_found') return { body: answer, problem: 'unsupported' };
      return { body: answer, problem: PROBLEMS.has(error) ? error as TeamProblem : 'offline' };
    } catch {
      return { body: {}, problem: 'offline' };
    }
  }

  private async ask(path: string, body: unknown): Promise<TeamAnswer> {
    const answer = await this.post(path, body);
    if (answer.problem) return { ok: false, problem: answer.problem };
    if (!isView(answer.body)) return { ok: false, problem: 'offline' };
    return { ok: true, view: answer.body as unknown as TeamView };
  }

  create(who: TeamCredentials, input: TeamReport & { name: string; nick: string; trip: string }): Promise<TeamAnswer> {
    return this.ask('criar', { ...who, ...input });
  }

  join(who: TeamCredentials, input: TeamReport & { code: string; nick: string }): Promise<TeamAnswer> {
    return this.ask('entrar', { ...who, ...input });
  }

  report(who: TeamCredentials, input: TeamReport & { code: string; nick: string }): Promise<TeamAnswer> {
    return this.ask('dia', { ...who, ...input });
  }

  changeTrip(who: TeamCredentials, input: { code: string; today: string; trip: string }): Promise<TeamAnswer> {
    return this.ask('viagem', { ...who, ...input });
  }

  touch(who: TeamCredentials, input: { code: string; today: string; to: string }): Promise<TeamAnswer> {
    return this.ask('toque', { ...who, ...input });
  }

  removeMember(who: TeamCredentials, input: { code: string; today: string; target: string }): Promise<TeamAnswer> {
    return this.ask('tirar', { ...who, ...input });
  }

  async leave(who: TeamCredentials, input: { code: string; today: string }): Promise<TeamProblem | null> {
    return (await this.post('sair', { ...who, ...input })).problem;
  }

  async remember(who: (TeamCredentials & { code: string }) | null): Promise<void> {
    if (typeof caches === 'undefined') return;
    try {
      const cache = await caches.open(STATE_CACHE);
      if (who) {
        await cache.put(TEAM_KEY, new Response(JSON.stringify({ url: this.address('toques'), ...who }), {
          headers: { 'content-type': 'application/json' },
        }));
      } else {
        await cache.delete(TEAM_KEY);
      }
    } catch {
      /* Sem isto, o aviso usa o texto genérico. */
    }
  }
}

/** Sem servidor não há equipas, e os ecrãs não as oferecem. */
export class UnavailableTeamPort implements TeamPort {
  available(): boolean { return false; }
  private async none(): Promise<TeamAnswer> { return { ok: false, problem: 'offline' }; }
  create(): Promise<TeamAnswer> { return this.none(); }
  join(): Promise<TeamAnswer> { return this.none(); }
  report(): Promise<TeamAnswer> { return this.none(); }
  changeTrip(): Promise<TeamAnswer> { return this.none(); }
  touch(): Promise<TeamAnswer> { return this.none(); }
  removeMember(): Promise<TeamAnswer> { return this.none(); }
  async leave(): Promise<TeamProblem | null> { return 'offline'; }
  async remember(): Promise<void> { /* nada a guardar */ }
}
