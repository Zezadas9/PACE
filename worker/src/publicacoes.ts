/**
 * As publicações da equipa: um treino, com fotografias ou vídeos, para quem lá está.
 *
 * Só chega aqui o que a pessoa escolheu publicar, já sem o que escondeu. O percurso
 * vem em desenho, sem coordenadas. Só quem é da equipa o lê: cada pedido traz a
 * senha de quem o faz, também os das fotografias.
 *
 * Quem recebe pode denunciar. A denúncia chega a quem faz a PACE pelo mesmo sítio
 * das mensagens, com o texto que foi denunciado.
 */

import { z } from 'zod';
import { emailConfigured, readEmail, sendEmail, type CorreioEnv } from './correio';
import { code, label, MEMBER, TEAM, who, type Member, type Team } from './equipa';
import {
  CHEERS, fileKey, forgetFiles, KEEP_SECONDS, POSTS, postsOf, type FileStore, type StoredPost,
} from './guardadas';
import { clientIp, fail, json } from './http';
import { readJson, type KvStore } from './kv';
import { MESSAGE } from './mensagens';
import { overDailyLimit, sha256 } from './uso';

export interface PublicacoesEnv extends CorreioEnv { PUSH?: KvStore }

export const POSTS_PER_DAY = 10;
export const MAX_POSTS = 30;
export const MAX_FILES = 4;
/** Por rede e por dia: o KV gratuito tem um teto de escritas, que é da conta também. */
export const FILES_PER_NETWORK = 40;
export const REPORTS_PER_NETWORK = 10;
const REPORT_SECONDS = 90 * 24 * 3600;

const MAX_BODY = 24_000;
export const MAX_IMAGE_BYTES = 1_500_000;
export const MAX_VIDEO_BYTES = 20_000_000;

/* --- O que chega ------------------------------------------------------------------------- */

const id = z.string().regex(/^[0-9a-f]{16}$/);
const fileId = z.string().regex(/^[0-9a-f]{16}\.(jpg|mp4|webm)$/);
const amount = (max: number): z.ZodNullable<z.ZodNumber> => z.number().min(0).max(max).nullable();
const side = z.number().int().min(1).max(8000);
/** O texto livre pode ter linhas, mas não caracteres que se escondem. */
const note = z.string().max(1200).transform((text) => text.normalize('NFC')
  .replace(/[^\P{C}\n\u200d]/gu, ' ').replace(/\n{3,}/g, '\n\n').trim()).pipe(z.string().max(500));

const ZONES = ['chest', 'back', 'core', 'glutes', 'quads', 'hams', 'calves', 'shoulders', 'biceps', 'triceps'] as const;

const post = z.object({
  kind: z.enum(['workout', 'activity']),
  sport: z.string().regex(/^[a-z]{2,20}$/),
  title: label(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  durationSec: amount(172_800),
  distanceM: amount(1_000_000),
  paceSecPerKm: amount(36_000),
  speedKmh: amount(200),
  elevationM: amount(20_000),
  splits: z.array(amount(36_000)).min(2).max(100).nullable(),
  loadKg: amount(1_000_000),
  sets: amount(1000),
  reps: amount(100_000),
  muscles: z.partialRecord(z.enum(ZONES), z.number().min(0).max(1)),
  route: z.array(z.tuple([z.number().int().min(0).max(1000), z.number().int().min(0).max(1000)])).min(2).max(260).nullable(),
});

const SCHEMAS = {
  lista: z.object({}),
  publicar: z.object({
    id,
    post,
    text: note,
    look: z.object({
      layout: z.enum(['art', 'corner', 'number']),
      backdrop: z.enum(['night', 'color', 'light', 'media']),
    }),
    files: z.array(z.object({ id: fileId, width: side, height: side })).max(MAX_FILES),
  }).refine((input) => input.look.backdrop !== 'media' || input.files.length > 0),
  forca: z.object({ author: id, post: id, on: z.boolean() }),
  apagar: z.object({ post: id }),
  denunciar: z.object({ author: id, post: id, reason: note }),
};

/* --- Quem pede ------------------------------------------------------------------------------ */

const badge = who.extend({ code });
type Badge = z.infer<typeof badge>;

/** A equipa de quem pede, ou o código do que falhou. */
async function admit(store: KvStore, { code: team, member, token }: Badge): Promise<Team | [string, number]> {
  const [found, mine] = await Promise.all([
    readJson<Team>(store, TEAM + team), readJson<Member>(store, `${MEMBER}${team}:${member}`),
  ]);
  if (!found) return ['no_team', 404];
  if (!mine || !found.members.includes(member)) return ['no_member', 404];
  if (mine.seal !== await sha256(token)) return ['denied', 403];
  return found;
}

/* --- O que se vê ------------------------------------------------------------------------------ */

async function wall(
  store: KvStore, teamId: string, team: Team, me: string, now: Date, fresh: { posts?: StoredPost[]; cheers?: string[] } = {},
): Promise<{ posts: unknown[] }> {
  const people = await Promise.all(team.members.map(async (member) => {
    const [person, posts, cheers] = await Promise.all([
      readJson<Member>(store, `${MEMBER}${teamId}:${member}`),
      // O KV demora a espalhar o que se acabou de escrever: o que é meu vem da mão.
      member === me && fresh.posts ? fresh.posts : postsOf(store, teamId, member, now),
      member === me && fresh.cheers ? fresh.cheers : readJson<string[]>(store, `${CHEERS}${teamId}:${member}`),
    ]);
    return { member, nick: person?.nick ?? null, posts, cheers: new Set(cheers ?? []) };
  }));
  return {
    posts: people.filter((person) => person.nick !== null)
      .flatMap((person) => person.posts.map((entry) => ({
        ...entry,
        by: { id: person.member, nick: person.nick, me: person.member === me },
        cheers: people.filter((other) => other.nick !== null && other.cheers.has(entry.id)).map((other) => other.nick),
        cheered: people.some((other) => other.member === me && other.cheers.has(entry.id)),
      })))
      .sort((a, b) => b.at.localeCompare(a.at)),
  };
}

/* --- Os ficheiros ------------------------------------------------------------------------------ */

const TYPES: Record<string, string> = { jpg: 'image/jpeg', mp4: 'video/mp4', webm: 'video/webm' };

/** O que o ficheiro é, pelos primeiros bytes. O nome diz-se, e os bytes provam-se. */
function looksLike(kind: string, bytes: Uint8Array): boolean {
  if (kind === 'jpg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (kind === 'webm') return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  return String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
}

/** POST guarda um ficheiro meu; GET lê um de alguém da equipa. */
async function handleFile(
  request: Request, url: URL, store: KvStore, cors: Record<string, string>, now: Date,
): Promise<Response> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const asked = badge.safeParse({ code: url.searchParams.get('code'), member: url.searchParams.get('member'), token });
  const file = fileId.safeParse(url.searchParams.get('file'));
  if (!asked.success || !file.success) return fail('invalid_request', 400, cors);
  const { code: teamId, member: me } = asked.data;
  const team = await admit(store, asked.data);
  if (Array.isArray(team)) return fail(...team, cors);
  const files = store as unknown as FileStore;
  const kind = file.data.split('.')[1]!;

  if (request.method === 'GET') {
    const author = url.searchParams.get('author') ?? '';
    if (!team.members.includes(author)) return fail('no_member', 404, cors);
    const bytes = await files.get(fileKey(teamId, author, file.data), 'arrayBuffer');
    if (!bytes) return fail('not_found', 404, cors);
    return new Response(bytes, {
      headers: {
        ...cors,
        'content-type': TYPES[kind]!,
        'cache-control': 'private, max-age=604800, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  }
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);

  const most = kind === 'jpg' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (Number(request.headers.get('content-length') ?? '0') > most) return fail('payload_too_large', 413, cors);
  if (await overDailyLimit(store, `ficheiro:${clientIp(request)}`, FILES_PER_NETWORK, now)) {
    return fail('daily_limit', 429, cors);
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > most) return fail('payload_too_large', 413, cors);
  if (!looksLike(kind, new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)))) return fail('invalid_request', 400, cors);
  await files.put(fileKey(teamId, me, file.data), bytes, { expirationTtl: KEEP_SECONDS });
  return json({ ok: true }, 200, cors);
}

/* --- Os pedidos ---------------------------------------------------------------------------------- */

export async function handlePublicacoes(
  request: Request, url: URL, env: PublicacoesEnv, cors: Record<string, string>, now = new Date(), fetcher: typeof fetch = fetch,
): Promise<Response> {
  const store = env.PUSH;
  if (!store) return fail('not_configured', 503, cors);
  const path = url.pathname.slice('/api/publicacoes/'.length);
  if (path === 'ficheiro') return handleFile(request, url, store, cors, now);
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  if (!Object.hasOwn(SCHEMAS, path)) return fail('not_found', 404, cors);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('payload_too_large', 413, cors);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid_json', 400, cors);
  }
  const asked = badge.safeParse(body);
  const parsed = SCHEMAS[path as keyof typeof SCHEMAS].safeParse(body);
  if (!asked.success || !parsed.success) return fail('invalid_request', 400, cors);
  const team = await admit(store, asked.data);
  if (Array.isArray(team)) return fail(...team, cors);
  const { code: teamId, member: me } = asked.data;

  const savePosts = (posts: StoredPost[]): Promise<void> => (
    store.put(`${POSTS}${teamId}:${me}`, JSON.stringify(posts), { expirationTtl: KEEP_SECONDS }));

  switch (path as keyof typeof SCHEMAS) {
    case 'publicar': {
      const input = parsed.data as z.infer<typeof SCHEMAS.publicar>;
      const mine = await postsOf(store, teamId, me, now);
      // Um pedido repetido, porque a resposta se perdeu, não publica duas vezes.
      if (mine.some((entry) => entry.id === input.id)) return json(await wall(store, teamId, team, me, now), 200, cors);
      const yesterday = new Date(now.getTime() - 86_400_000).toISOString();
      if (mine.filter((entry) => entry.at > yesterday).length >= POSTS_PER_DAY) return fail('daily_limit', 429, cors);
      const all = [{
        id: input.id, at: now.toISOString(), post: input.post, text: input.text, look: input.look, files: input.files,
      }, ...mine];
      const posts = all.slice(0, MAX_POSTS);
      await savePosts(posts);
      await forgetFiles(store, teamId, me, all.slice(MAX_POSTS));
      return json(await wall(store, teamId, team, me, now, { posts }), 200, cors);
    }

    case 'forca': {
      const { author, post: target, on } = parsed.data as z.infer<typeof SCHEMAS.forca>;
      if (!team.members.includes(author)) return fail('no_member', 404, cors);
      const key = `${CHEERS}${teamId}:${me}`;
      const before = await readJson<string[]>(store, key) ?? [];
      const cheers = [...(on ? [target] : []), ...before.filter((entry) => entry !== target)].slice(0, MAX_POSTS * 6);
      if (before.includes(target) !== on) {
        await store.put(key, JSON.stringify(cheers), { expirationTtl: KEEP_SECONDS });
      }
      return json(await wall(store, teamId, team, me, now, { cheers }), 200, cors);
    }

    case 'apagar': {
      const { post: target } = parsed.data as z.infer<typeof SCHEMAS.apagar>;
      const mine = await postsOf(store, teamId, me, now);
      const posts = mine.filter((entry) => entry.id !== target);
      if (posts.length !== mine.length) {
        await savePosts(posts);
        await forgetFiles(store, teamId, me, mine.filter((entry) => entry.id === target));
      }
      return json(await wall(store, teamId, team, me, now, { posts }), 200, cors);
    }

    case 'denunciar': {
      const { author, post: target, reason } = parsed.data as z.infer<typeof SCHEMAS.denunciar>;
      if (!team.members.includes(author)) return fail('no_member', 404, cors);
      const found = (await postsOf(store, teamId, author, now)).find((entry) => entry.id === target);
      if (!found) return fail('not_found', 404, cors);
      if (await overDailyLimit(store, `denuncia:${clientIp(request)}`, REPORTS_PER_NETWORK, now)) {
        return fail('daily_limit', 429, cors);
      }
      const lines = [
        'Uma publicação foi denunciada.',
        `Motivo: ${reason || 'não disse'}`,
        `Título: ${String(found.post.title)}`,
        `Texto: ${found.text || 'sem texto'}`,
        `Ficheiros: ${found.files.map((file) => file.id).join(', ') || 'nenhum'}`,
      ];
      await store.put(`${MESSAGE}${now.toISOString()}:${target.slice(0, 8)}`, JSON.stringify({
        at: now.toISOString(), kind: 'denuncia', email: null, build: '', language: '', device: '', failure: null, place: '',
        // É com isto que `npm run worker:mensagens` consegue apagar a publicação.
        about: { team: teamId, author, post: target },
        text: lines.join('\n'),
      }), { expirationTtl: REPORT_SECONDS });
      // Já ficou guardada: o email só faz com que se veja mais cedo.
      const to = readEmail(env.EMAIL_FROM);
      if (emailConfigured(env) && to) {
        await sendEmail(env, {
          to, subject: 'PACE: uma denúncia', lines: [...lines, 'Para ver e apagar: npm run worker:mensagens'],
        }, fetcher);
      }
      return json({ ok: true }, 200, cors);
    }

    default:
      return json(await wall(store, teamId, team, me, now), 200, cors);
  }
}
