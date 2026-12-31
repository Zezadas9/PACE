import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTeamPost } from '../../domain/post';
import { RemotePostsPort } from './posts';

const PASS = { member: 'a'.repeat(16), token: 'segredo', code: 'ABCD2345' };
const boa = {
  id: '1'.repeat(16), at: '2026-12-31T10:00:00Z', text: 'Olá', by: { id: 'b'.repeat(16), nick: 'Rui', me: false },
  cheers: ['Rita'], cheered: true, files: [{ id: 'f.jpg', width: 800, height: 600 }],
  look: { layout: 'corner', backdrop: 'media' },
  post: {
    kind: 'workout', sport: 'strength', title: 'Pernas', date: '2026-12-31', durationSec: 60, loadKg: 100,
    muscles: { quads: 1, asas: 1 }, route: null,
  },
};
const responde = (status: number, body: unknown): ReturnType<typeof vi.fn> => {
  const fake = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fake);
  return fake;
};
afterEach(() => vi.unstubAllGlobals());

describe('as publicações da equipa', () => {
  it('uma que não se percebe não esconde as outras', async () => {
    responde(200, { posts: [{ id: 'x' }, null, boa] });
    const answer = await new RemotePostsPort('https://w.dev/').list(PASS);
    expect(answer.ok && answer.posts.map((post) => post.post.title)).toEqual(['Pernas']);
    expect(answer.ok && answer.posts[0]!.post.muscles).toEqual({ quads: 1 });
  });

  it('um desporto ou um aspeto que ainda não se conhece não estraga nada', () => {
    const lida = readTeamPost({ ...boa, files: [], look: { layout: 'holograma', backdrop: 'media' }, post: { ...boa.post, sport: 'quidditch' } })!;
    expect(lida.post.sport).toBe('generic');
    // Quem publicou com uma versão sem ritmos por quilómetro continua a ver-se.
    expect(lida.post.splits).toBeNull();
    expect(readTeamPost({ ...boa, post: { ...boa.post, splits: [300, null, 'x'] } })!.post.splits).toEqual([300, null, null]);
    expect(lida.look).toEqual({ layout: 'art', backdrop: 'night' });
  });

  it('um servidor por atualizar é diferente de uma publicação que já não existe', async () => {
    responde(404, { error: 'not_found' });
    expect(await new RemotePostsPort('https://w.dev').list(PASS)).toEqual({ ok: false, problem: 'unsupported' });
    responde(429, { error: 'daily_limit' });
    expect(await new RemotePostsPort('https://w.dev').list(PASS)).toEqual({ ok: false, problem: 'daily_limit' });
  });

  it('a senha nunca vai no endereço', async () => {
    const fake = responde(200, {});
    await new RemotePostsPort('https://w.dev').file(PASS, 'b'.repeat(16), 'f.jpg');
    const [url, init] = fake.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('segredo');
    expect(init.headers).toEqual({ authorization: 'Bearer segredo' });
  });
});
