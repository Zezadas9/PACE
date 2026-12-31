/**
 * PACE — a ponte para a app de música.
 *
 * Há dois caminhos. Dentro da PACE, com o leitor oficial do Spotify ou do
 * YouTube numa moldura; ou na app onde a pessoa ouve, com a música a continuar
 * por trás enquanto a sessão decorre.
 *
 * O leitor do Spotify não pede conta à PACE, mas é ele que decide se toca a
 * música inteira ou um excerto: depende de a pessoa ter sessão iniciada no
 * browser, e o Safari costuma esconder-lha. Por isso o caminho da app nunca sai
 * dali.
 *
 * Porque não ligar a conta: desde 2026 o Spotify só deixa uma aplicação nova
 * ligar-se à conta de cinco pessoas, e o acesso alargado é só para empresas
 * com 250 000 utilizadores por mês. Um botão "ligar ao Spotify" funcionaria
 * para quem fez a app e mais quatro, e falharia para todos os outros. Um link
 * funciona para toda a gente.
 */

import type { MusicApp, PlaylistTrack } from '../core/types';
import { t } from '../i18n';

export const MUSIC_APPS: Record<MusicApp, { label: string; search: (query: string) => string }> = {
  spotify: {
    label: 'Spotify',
    search: (query) => `https://open.spotify.com/search/${encodeURIComponent(query)}`,
  },
  apple: {
    label: 'Apple Music',
    search: (query) => `https://music.apple.com/search?term=${encodeURIComponent(query)}`,
  },
  youtube: {
    label: 'YouTube Music',
    search: (query) => `https://music.youtube.com/search?q=${encodeURIComponent(query)}`,
  },
};

/**
 * Os sítios de onde se aceita um link de playlist.
 *
 * Uma lista fechada, porque o link vira um botão que abre sozinho. Um link que
 * não é de música não tem lugar num botão chamado "Música".
 */
const HOSTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^open\.spotify\.com$/, label: 'Spotify' },
  { pattern: /^spotify\.link$/, label: 'Spotify' },
  { pattern: /^music\.apple\.com$/, label: 'Apple Music' },
  { pattern: /^music\.youtube\.com$/, label: 'YouTube Music' },
  { pattern: /^(www\.|m\.)?youtube\.com$/, label: 'YouTube' },
  { pattern: /^youtu\.be$/, label: 'YouTube' },
  { pattern: /^(www\.)?deezer\.com$/, label: 'Deezer' },
  { pattern: /^(link\.)?deezer\.page\.link$/, label: 'Deezer' },
  { pattern: /^(www\.|listen\.)?tidal\.com$/, label: 'Tidal' },
  { pattern: /^music\.amazon\.[a-z.]+$/, label: 'Amazon Music' },
  { pattern: /^(www\.|on\.)?soundcloud\.com$/, label: 'SoundCloud' },
];

function hostOf(input: string): { url: URL; label: string } | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  const found = HOSTS.find((entry) => entry.pattern.test(host));
  return found ? { url, label: found.label } : null;
}

/**
 * Um link de playlist limpo, ou null.
 *
 * Aceita o que a app de música dá ao partilhar — com ou sem "https://" à
 * frente, que é como muita gente o cola.
 */
export function cleanMusicLink(input: string): string | null {
  const text = input.trim();
  if (text === '') return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  const found = hostOf(withScheme.replace(/^http:\/\//i, 'https://'));
  return found ? found.url.toString() : null;
}

/** "Spotify", "Apple Music" — de onde é um link, para o botão o poder dizer. */
export function appOfLink(url: string): string {
  return hostOf(url)?.label ?? t('Música');
}

/** Um leitor que cabe dentro da PACE. */
export interface Embed {
  src: string;
  height: number;
  /** A altura com a lista das músicas à vista, quando o leitor a tem. */
  tall: number | null;
}

/**
 * O leitor de um link, ou null quando essa app não deixa tocar fora dela.
 *
 * O endereço é montado de raiz com o identificador, e nunca com o link que foi
 * colado: o que vai para dentro de uma moldura tem de ser um leitor.
 */
export function embedOf(link: string): Embed | null {
  const found = hostOf(link);
  if (!found) return null;
  const { url, label } = found;

  if (label === 'Spotify') {
    const match = /^\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist)\/([A-Za-z0-9]{22})\/?$/.exec(url.pathname);
    if (!match) return null;
    return {
      src: `https://open.spotify.com/embed/${match[1]}/${match[2]}`, height: 80,
      tall: match[1] === 'track' ? null : 352,
    };
  }
  if (label === 'YouTube' || label === 'YouTube Music') {
    const id = /^[A-Za-z0-9_-]{6,64}$/;
    const list = url.searchParams.get('list');
    const video = url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v');
    const base = 'https://www.youtube-nocookie.com/embed/';
    // As regras do YouTube não deixam o leitor ficar mais pequeno do que isto.
    if (list && id.test(list)) return { src: `${base}videoseries?list=${list}&playsinline=1`, height: 200, tall: null };
    if (video && id.test(video)) return { src: `${base}${video}?playsinline=1`, height: 200, tall: null };
  }
  return null;
}

export type Mood = 'Força' | 'Corrida' | 'Energia' | 'Calma';

/** Playlists públicas do Spotify, para quem ainda não tem nenhuma. */
export const READY_PLAYLISTS: ReadonlyArray<{ id: string; title: string; mood: Mood }> = [
  { id: '37i9dQZF1DX76Wlfdnj7AP', title: 'Beast Mode', mood: 'Força' },
  { id: '37i9dQZF1DXdxcBWuJkbcy', title: 'Gym Hits', mood: 'Força' },
  { id: '37i9dQZF1DX9oh43oAzkyx', title: 'Beast Mode Hip-Hop', mood: 'Força' },
  { id: '37i9dQZF1DWUVpAXiEPK8P', title: 'Power Workout', mood: 'Força' },
  { id: '37i9dQZF1DX35oM5SPECmN', title: 'Run Wild', mood: 'Corrida' },
  { id: '37i9dQZF1DWSJHnPb1f0X3', title: t('Cardio'), mood: 'Corrida' },
  { id: '37i9dQZF1DWZq91oLsHZvy', title: 'Indie Running', mood: 'Corrida' },
  { id: '37i9dQZF1DXcBWIGoYBM5M', title: "Today's Top Hits", mood: 'Energia' },
  { id: '37i9dQZF1DX0XUsuxWHRQd', title: 'RapCaviar', mood: 'Energia' },
  { id: '37i9dQZF1DX4dyzvuaRJ0n', title: 'mint', mood: 'Energia' },
  { id: '37i9dQZF1DX10zKzsJ2jva', title: 'Viva Latino', mood: 'Energia' },
  { id: '37i9dQZF1DXaXB8fQg7xif', title: 'Dance Party', mood: 'Energia' },
  { id: '37i9dQZF1DWXRqgorJj26U', title: 'Rock Classics', mood: 'Energia' },
  { id: '37i9dQZF1DX1s9knjP51Oa', title: 'calm vibes', mood: 'Calma' },
  { id: '37i9dQZF1DX4sWSpwq3LiO', title: 'Peaceful Piano', mood: 'Calma' },
  { id: '37i9dQZF1DWZeKCadgRdKQ', title: 'Deep Focus', mood: 'Calma' },
];

export function readyLink(list: { id: string }): string {
  return `https://open.spotify.com/playlist/${list.id}`;
}

/** Onde abrir uma música na app de quem ouve. */
export function trackSearchLink(app: MusicApp, track: PlaylistTrack): string {
  return MUSIC_APPS[app].search(`${track.title} ${track.artist}`);
}

/**
 * As músicas, arrumadas: sem vazias, sem repetidas, no máximo cinquenta.
 *
 * Uma lista feita por um modelo repete-se às vezes com outra capitalização —
 * "Eye of the Tiger" e "Eye Of The Tiger" são a mesma música.
 */
export function normalizeTracks(tracks: PlaylistTrack[]): PlaylistTrack[] {
  const seen = new Set<string>();
  const out: PlaylistTrack[] = [];
  for (const track of tracks) {
    const title = (track.title ?? '').trim();
    const artist = (track.artist ?? '').trim();
    if (title === '' || artist === '') continue;
    const key = `${title.toLowerCase()}|${artist.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, artist });
    if (out.length === 50) break;
  }
  return out;
}
