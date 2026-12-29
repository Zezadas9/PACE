import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpotifyPlaylistCheck } from './playlistCheck';

const MINE = 'https://open.spotify.com/playlist/1aBcDeFgHiJkLmNoPqRsTu?si=quem-partilhou';
const port = new SpotifyPlaylistCheck();

/** O Spotify, a responder a umas e a recusar outras como o browser o vê. */
function spotify(answer: (id: string) => Response | null): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (input: string) => {
    const link = new URL(input).searchParams.get('url') ?? '';
    asked.push(link);
    const response = answer(link.split('/').pop() ?? '');
    if (!response) throw new TypeError('Failed to fetch');
    return response;
  });
  return asked;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('perguntar se uma playlist toca fora do Spotify', () => {
  it('traz o nome de uma que toca, sem dizer quem a partilhou', async () => {
    const asked = spotify(() => Response.json({ title: 'Treino do Rui' }));
    expect(await port.check(MINE)).toEqual({ state: 'ok', title: 'Treino do Rui' });
    expect(asked).toEqual(['https://open.spotify.com/playlist/1aBcDeFgHiJkLmNoPqRsTu']);
  });

  it('recusada, quando o Spotify responde às outras', async () => {
    spotify((id) => (id === '1aBcDeFgHiJkLmNoPqRsTu' ? null : Response.json({ title: 'Beast Mode' })));
    expect(await port.check(MINE)).toEqual({ state: 'blocked' });
  });

  it('sem rede não acusa a playlist', async () => {
    spotify(() => null);
    expect(await port.check(MINE)).toEqual({ state: 'unknown' });
  });

  it('não pergunta nada por links de outras apps', async () => {
    const asked = spotify(() => Response.json({}));
    expect(await port.check('https://youtu.be/dQw4w9WgXcQ')).toEqual({ state: 'unknown' });
    expect(asked).toEqual([]);
  });
});
