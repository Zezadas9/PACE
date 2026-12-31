/**
 * Perguntar o nome de uma playlist, e se ela toca fora da app de onde vem.
 *
 * Um link não diz o nome. O Spotify e o YouTube dizem-no num endereço público;
 * a Apple Music e o SoundCloud escrevem-no no próprio link.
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

const SPOTIFY = 'https://open.spotify.com/oembed?url=';
const YOUTUBE = 'https://www.youtube.com/oembed?format=json&url=';

export class WebPlaylistCheck implements PlaylistCheckPort {
  async check(url: string): Promise<PlaylistCheck> {
    const embed = embedOf(url);
    if (!embed) return { state: 'unknown', title: titleInLink(url) };
    // Os endereços vão sem o que vinha colado ao link: o `si` identifica quem partilhou.
    if (appOfLink(url) !== 'Spotify') {
      const answer = await ask(YOUTUBE, youtubePage(embed.src));
      return answer ? { state: 'ok', title: answer.title } : { state: 'unknown' };
    }
    const answer = await ask(SPOTIFY, embed.src.replace('/embed/', '/'));
    if (answer) return { state: 'ok', title: answer.title };

    const control = READY_PLAYLISTS.map(readyLink).find((link) => embedOf(link)?.src !== embed.src);
    return control && await ask(SPOTIFY, control) ? { state: 'blocked' } : { state: 'unknown' };
  }
}

function youtubePage(src: string): string {
  const embed = new URL(src);
  const list = embed.searchParams.get('list');
  return list
    ? `https://www.youtube.com/playlist?list=${list}`
    : `https://www.youtube.com/watch?v=${embed.pathname.split('/').pop()}`;
}

/** "…/pt/playlist/para-correr/pl.u-abc" traz o nome escrito: "Para correr". */
function titleInLink(url: string): string | null {
  const { hostname, pathname } = new URL(url);
  const slug = hostname === 'music.apple.com'
    ? /\/(?:playlist|album)\/([^/]+)\/[^/]+/.exec(pathname)?.[1]
    : hostname.endsWith('soundcloud.com') ? /^\/[^/]+\/sets\/([^/]+)/.exec(pathname)?.[1] : null;
  if (!slug) return null;
  try {
    const words = decodeURIComponent(slug).replace(/-+/g, ' ').trim();
    return words === '' ? null : words.charAt(0).toUpperCase() + words.slice(1);
  } catch {
    return null;
  }
}

/** `null` quando não houve uma resposta boa, seja qual for a razão. */
async function ask(service: string, link: string): Promise<{ title: string | null } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `${service}${encodeURIComponent(link)}`,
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
