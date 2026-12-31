import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebPlaylistCheck } from './playlistCheck';

const MINE = 'https://open.spotify.com/playlist/1aBcDeFgHiJkLmNoPqRsTu?si=quem-partilhou';
const port = new WebPlaylistCheck();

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

  it('pergunta o nome ao YouTube, sem levar o que vinha colado ao link', async () => {
    const asked = spotify(() => Response.json({ title: 'Corrida' }));
    expect(await port.check('https://music.youtube.com/playlist?list=PLabcdef123&si=quem')).toEqual({ state: 'ok', title: 'Corrida' });
    expect(await port.check('https://youtu.be/dQw4w9WgXcQ?si=quem')).toEqual({ state: 'ok', title: 'Corrida' });
    expect(asked).toEqual([
      'https://www.youtube.com/playlist?list=PLabcdef123', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ]);
  });

  it('nas outras apps lê o nome no próprio link, e não pergunta nada', async () => {
    const asked = spotify(() => Response.json({}));
    const names: Array<[string, string | null]> = [
      ['https://music.apple.com/pt/playlist/para-correr-%C3%A0-chuva/pl.u-abc', 'Para correr à chuva'],
      ['https://music.apple.com/pt/playlist/pl.u-abc', null],
      ['https://soundcloud.com/alguem/sets/treino-de-pernas', 'Treino de pernas'],
      ['https://www.deezer.com/pt/playlist/123', null],
    ];
    for (const [link, title] of names) expect(await port.check(link)).toEqual({ state: 'unknown', title });
    expect(asked).toEqual([]);
  });
});
