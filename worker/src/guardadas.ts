/**
 * Onde ficam as publicações de uma equipa.
 *
 * Cada pessoa tem as suas numa chave só dela, e as forças que deu noutra: dois
 * telemóveis a escrever ao mesmo tempo nunca se apagam um ao outro. As fotografias
 * e os vídeos ficam à parte, cada um na sua.
 */

import { readJson, type KvStore } from './kv';

/** O que se publica fica trinta dias. Depois apaga-se sozinho. */
export const KEEP_DAYS = 30;
export const KEEP_SECONDS = KEEP_DAYS * 24 * 3600;

export interface StoredFile { id: string; width: number; height: number }

export interface StoredPost {
  id: string;
  at: string;
  post: Record<string, unknown>;
  text: string;
  look: { layout: string; backdrop: string };
  files: StoredFile[];
}

export const POSTS = 'posts:';
export const CHEERS = 'forcas:';
export const FILES = 'ficheiro:';

/** O mesmo KV, quando o que se guarda são bytes. */
export interface FileStore {
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
  put(key: string, value: ArrayBuffer, options?: { expirationTtl?: number }): Promise<void>;
}

export const fileKey = (team: string, member: string, file: string): string => `${FILES}${team}:${member}:${file}`;

export async function postsOf(store: KvStore, team: string, member: string, now: Date): Promise<StoredPost[]> {
  const kept = await readJson<StoredPost[]>(store, `${POSTS}${team}:${member}`) ?? [];
  const oldest = new Date(now.getTime() - KEEP_SECONDS * 1000).toISOString();
  return Array.isArray(kept) ? kept.filter((post) => post.at > oldest) : [];
}

export async function forgetFiles(store: KvStore, team: string, member: string, posts: readonly StoredPost[]): Promise<void> {
  await Promise.all(posts.flatMap((post) => post.files).map((file) => store.delete(fileKey(team, member, file.id))));
}

/** Quem sai da equipa leva o que publicou. */
export async function forgetPosts(store: KvStore, team: string, member: string): Promise<void> {
  const kept = await readJson<StoredPost[]>(store, `${POSTS}${team}:${member}`);
  if (Array.isArray(kept)) await forgetFiles(store, team, member, kept);
  await store.delete(`${POSTS}${team}:${member}`);
  await store.delete(`${CHEERS}${team}:${member}`);
}
