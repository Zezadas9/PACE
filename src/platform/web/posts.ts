/** As publicações da equipa, através do Worker. Ver `worker/src/publicacoes.ts`. */

import type { PostDraft, TeamPost } from '../../domain/post';
import { readTeamPost } from '../../domain/post';
import type { PostsAnswer, PostsPort, TeamPass, TeamProblem } from '../types';

const PROBLEMS: ReadonlySet<string> = new Set<TeamProblem>([
  'rate_limited', 'denied', 'no_team', 'no_member', 'daily_limit', 'payload_too_large',
]);

/** Um servidor por atualizar não conhece este endereço. */
const problemOf = (error: unknown, status: number): TeamProblem => {
  const code = String(error);
  if (code === 'not_found' && status === 404) return 'unsupported';
  return PROBLEMS.has(code) ? code as TeamProblem : 'offline';
};

export class RemotePostsPort implements PostsPort {
  constructor(private readonly baseUrl: string) {}

  private address(path: string): string {
    return `${this.baseUrl.replace(/\/+$/, '')}/api/publicacoes/${path}`;
  }

  private async post(path: string, body: unknown): Promise<{ body: Record<string, unknown>; problem: TeamProblem | null }> {
    try {
      const response = await fetch(this.address(path), {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const answer = await response.json() as Record<string, unknown>;
      return { body: answer, problem: response.ok ? null : problemOf(answer.error, response.status) };
    } catch {
      return { body: {}, problem: 'offline' };
    }
  }

  private async ask(path: string, body: unknown): Promise<PostsAnswer> {
    const answer = await this.post(path, body);
    if (answer.problem) return { ok: false, problem: answer.problem };
    if (!Array.isArray(answer.body.posts)) return { ok: false, problem: 'offline' };
    // Uma publicação que não se perceba não pode esconder as outras.
    const posts = answer.body.posts.map(readTeamPost).filter((post): post is TeamPost => post !== null);
    return { ok: true, posts };
  }

  private fileRequest(pass: TeamPass, id: string, init: RequestInit, author?: string): Promise<Response> {
    const query = new URLSearchParams({ code: pass.code, member: pass.member, file: id, ...(author ? { author } : {}) });
    // A senha vai no cabeçalho: um endereço fica escrito em registos, e ela não pode ficar.
    return fetch(`${this.address('ficheiro')}?${query}`, { ...init, headers: { authorization: `Bearer ${pass.token}` } });
  }

  list(pass: TeamPass): Promise<PostsAnswer> {
    return this.ask('lista', pass);
  }

  publish(pass: TeamPass, draft: PostDraft): Promise<PostsAnswer> {
    return this.ask('publicar', { ...pass, ...draft });
  }

  cheer(pass: TeamPass, input: { author: string; post: string; on: boolean }): Promise<PostsAnswer> {
    return this.ask('forca', { ...pass, ...input });
  }

  remove(pass: TeamPass, post: string): Promise<PostsAnswer> {
    return this.ask('apagar', { ...pass, post });
  }

  async report(pass: TeamPass, input: { author: string; post: string; reason: string }): Promise<TeamProblem | null> {
    return (await this.post('denunciar', { ...pass, ...input })).problem;
  }

  async upload(pass: TeamPass, id: string, file: Blob): Promise<TeamProblem | null> {
    try {
      const response = await this.fileRequest(pass, id, { method: 'POST', body: file });
      if (response.ok) return null;
      const answer = await response.json() as Record<string, unknown>;
      return problemOf(answer.error, response.status);
    } catch {
      return 'offline';
    }
  }

  async file(pass: TeamPass, author: string, id: string): Promise<Blob | null> {
    try {
      const response = await this.fileRequest(pass, id, { method: 'GET' }, author);
      return response.ok ? await response.blob() : null;
    } catch {
      return null;
    }
  }
}

/** Sem servidor não há a quem publicar. */
export class UnavailablePostsPort implements PostsPort {
  private async none(): Promise<PostsAnswer> { return { ok: false, problem: 'offline' }; }
  list(): Promise<PostsAnswer> { return this.none(); }
  publish(): Promise<PostsAnswer> { return this.none(); }
  cheer(): Promise<PostsAnswer> { return this.none(); }
  remove(): Promise<PostsAnswer> { return this.none(); }
  async report(): Promise<TeamProblem | null> { return 'offline'; }
  async upload(): Promise<TeamProblem | null> { return 'offline'; }
  async file(): Promise<Blob | null> { return null; }
}
