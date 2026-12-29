/**
 * Perguntar ao Spotify se uma playlist toca fora da app dele.
 *
 * O leitor vive numa moldura de outro site, e a PACE não pode ver o que lá
 * aparece: uma playlist privada dava um "Page not found" em inglês, e mais nada.
 * O endereço de "oEmbed" do Spotify é público, não pede conta, e responde 404 a
 * essas playlists.
 *
 * Só que esse 404 vem sem os cabeçalhos que deixam o browser lê-lo, e por isso
 * chega aqui igual a uma falha de rede. Para os distinguir pergunta-se por uma
 * playlist que existe de certeza: se essa responder, a rede está boa e o
 * problema é a outra.
 */

import { READY_PLAYLISTS, appOfLink, embedOf, readyLink } from '../../domain/music';
import type { PlaylistCheck, PlaylistCheckPort } from '../types';

const TIMEOUT_MS = 6000;

export class SpotifyPlaylistCheck implements PlaylistCheckPort {
  async check(url: string): Promise<PlaylistCheck> {
    const embed = embedOf(url);
    if (!embed || appOfLink(url) !== 'Spotify') return { state: 'unknown' };
    // O endereço vai sem o que vinha colado ao link: o `si` identifica quem partilhou.
    const answer = await ask(embed.src.replace('/embed/', '/'));
    if (answer) return { state: 'ok', title: answer.title };

    const control = READY_PLAYLISTS.map(readyLink).find((link) => embedOf(link)?.src !== embed.src);
    return control && await ask(control) ? { state: 'blocked' } : { state: 'unknown' };
  }
}

/** `null` quando não houve uma resposta boa, seja qual for a razão. */
async function ask(link: string): Promise<{ title: string | null } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`,
      { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' },
    );
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    const title = (payload as { title?: unknown } | null)?.title;
    return { title: typeof title === 'string' && title.trim() !== '' ? title.trim() : null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
