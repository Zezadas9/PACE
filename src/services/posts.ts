/**
 * PACE — o que se publica na equipa.
 *
 * O que está no servidor é que conta: aqui fica só a última resposta, em memória.
 * As fotografias dos outros vão-se buscar quando se veem, e não ficam guardadas.
 */

import type { PostDraft, TeamPost } from '../domain/post';
import type { Repositories } from '../data/repositories';
import type { Platform, PostsAnswer, TeamPass, TeamProblem } from '../platform/types';
import { teamOf } from './team';

export interface PostsContext { repos: Repositories; platform: Platform }

export interface PostsState {
  /** A equipa de que se está a falar. Quem muda de equipa não leva as da outra. */
  team: string | null;
  posts: TeamPost[] | null;
  problem: TeamProblem | null;
  /** O que se escondeu neste telemóvel, depois de o denunciar. */
  hidden: readonly string[];
  /** Até quando já se viu. */
  seen: string | null;
}

const EMPTY: PostsState = { team: null, posts: null, problem: null, hidden: [], seen: null };
const STORAGE_KEY = 'pace.publicacoes';

let state: PostsState = EMPTY;
const listeners = new Set<() => void>();

function set(patch: Partial<PostsState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function subscribePosts(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const postsState = (): PostsState => state;

/** O que se mostra: sem o que se escondeu, e sem o que é de outra equipa. */
export function shownPosts(current: PostsState, team: string | null): TeamPost[] | null {
  if (!team || current.team !== team || !current.posts) return null;
  return current.posts.filter((post) => !current.hidden.includes(post.id));
}

/** A mais nova que outra pessoa publicou e que ainda não se viu. */
export function freshPost(current: PostsState, team: string | null): TeamPost | null {
  const latest = shownPosts(current, team)?.find((post) => !post.by.me) ?? null;
  return latest && (current.seen === null || latest.at > current.seen) ? latest : null;
}

function passOf({ repos }: PostsContext): TeamPass | null {
  const { code, member, token } = teamOf(repos);
  return code && member && token ? { code, member, token } : null;
}

const remember = ({ platform }: PostsContext): Promise<void> => (
  platform.storage.set(STORAGE_KEY, { hidden: state.hidden.slice(-200), seen: state.seen }).catch(() => {}));

let recalled = false;
let askedAt = 0;

async function recall({ platform }: PostsContext): Promise<void> {
  if (recalled) return;
  recalled = true;
  const kept = await platform.storage.get<Pick<PostsState, 'hidden' | 'seen'>>(STORAGE_KEY).catch(() => null);
  if (kept) set({ hidden: Array.isArray(kept.hidden) ? kept.hidden : [], seen: kept.seen ?? null });
}

/** Faz um pedido e fica com a resposta. Null quando correu bem. */
async function ask(
  context: PostsContext, send: (pass: TeamPass) => Promise<PostsAnswer>,
): Promise<TeamProblem | null> {
  const pass = passOf(context);
  if (!pass) return 'no_team';
  await recall(context);
  askedAt = Date.now();
  const answer = await send(pass);
  // Saiu-se da equipa enquanto se esperava.
  if (passOf(context)?.code !== pass.code) return null;
  if (answer.ok) {
    set({ team: pass.code, posts: answer.posts, problem: null });
    return null;
  }
  return answer.problem;
}

/** `maxAgeMs`: não volta a perguntar se já se perguntou há menos tempo do que isso. */
export async function loadPosts(context: PostsContext, maxAgeMs = 0): Promise<void> {
  const pass = passOf(context);
  if (!pass || (state.team === pass.code && Date.now() - askedAt < maxAgeMs)) return;
  const problem = await ask(context, (pass) => context.platform.posts.list(pass));
  if (problem) set({ problem });
}

export function publishPost(context: PostsContext, draft: PostDraft): Promise<TeamProblem | null> {
  return ask(context, (pass) => context.platform.posts.publish(pass, draft));
}

export async function uploadPostFile(context: PostsContext, id: string, file: Blob): Promise<TeamProblem | null> {
  const pass = passOf(context);
  return pass ? context.platform.posts.upload(pass, id, file) : 'no_team';
}

/** A força vê-se logo, e volta atrás se o servidor não a receber. */
export async function cheerPost(context: PostsContext, post: TeamPost, nick: string): Promise<TeamProblem | null> {
  const on = !post.cheered;
  const before = state.posts;
  set({
    posts: before?.map((other) => (other.id !== post.id ? other : {
      ...other,
      cheered: on,
      cheers: on ? [...other.cheers, nick] : other.cheers.filter((_, index) => index !== other.cheers.lastIndexOf(nick)),
    })) ?? null,
  });
  const problem = await ask(context, (pass) => (
    context.platform.posts.cheer(pass, { author: post.by.id, post: post.id, on })));
  if (problem) set({ posts: before });
  return problem;
}

export function removePost(context: PostsContext, post: TeamPost): Promise<TeamProblem | null> {
  return ask(context, (pass) => context.platform.posts.remove(pass, post.id));
}

/** Denuncia, e esconde logo neste telemóvel, mesmo que o aviso não siga. */
export async function reportPost(context: PostsContext, post: TeamPost, reason: string): Promise<TeamProblem | null> {
  const pass = passOf(context);
  if (!pass) return 'no_team';
  await recall(context);
  set({ hidden: [...state.hidden, post.id] });
  await remember(context);
  return context.platform.posts.report(pass, { author: post.by.id, post: post.id, reason });
}

/** Já se viu tudo o que cá está. */
export function seePosts(context: PostsContext): void {
  const latest = state.posts?.[0]?.at ?? null;
  if (!latest || (state.seen && latest <= state.seen)) return;
  set({ seen: latest });
  void remember(context);
}

/* --- Os ficheiros ------------------------------------------------------------------------ */

/** Os que já se foram buscar, enquanto a aplicação está aberta. */
const files = new Map<string, Promise<Blob | null>>();
const MAX_FILES = 40;

export function postFile(context: PostsContext, author: string, id: string): Promise<Blob | null> {
  const known = files.get(id);
  if (known) return known;
  const pass = passOf(context);
  if (!pass) return Promise.resolve(null);
  const asked = context.platform.posts.file(pass, author, id).then((blob) => {
    // Um que falhou volta a pedir-se da próxima vez.
    if (!blob) files.delete(id);
    return blob;
  });
  files.set(id, asked);
  const oldest = files.keys().next().value;
  if (files.size > MAX_FILES && oldest) files.delete(oldest);
  return asked;
}

/** Quem publicou já tem o ficheiro: não o vai buscar ao servidor. */
export function keepFile(id: string, blob: Blob): void {
  files.set(id, Promise.resolve(blob));
}

/** Para os testes: isto vive em memória, e tem de se poder esquecer. */
export function forgetPostsSession(): void {
  state = EMPTY;
  recalled = false;
  askedAt = 0;
  files.clear();
}
