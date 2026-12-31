/**
 * Uma playlist, aberta.
 *
 * Com link, é um botão que a abre na app de música. Sem link — a lista que a
 * IA sugeriu — é uma lista de músicas, cada uma a abrir na app de quem ouve. E
 * há sempre sítio para colar o link, que é o que transforma uma lista de
 * sugestões numa playlist a sério, com um toque.
 */

import { useMemo, useState, type ReactElement } from 'react';
import type { MusicApp } from '../../core/types';
import { MUSIC_APPS, appOfLink, trackSearchLink } from '../../domain/music';
import {
  checkPlaylist, deletePlaylist, isUnnamed, musicApp, playlistName, playlistOf, playsHere, renamePlaylist,
  setMusicApp, setPlaylistLink,
} from '../../services/music';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input, Segmented } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { playHere } from './player';
import { t, tx } from '../../i18n';

export const MUSIC_APP_OPTIONS: Array<{ id: MusicApp; label: string }> = [
  { id: 'spotify', label: MUSIC_APPS.spotify.label },
  { id: 'apple', label: MUSIC_APPS.apple.label },
  { id: 'youtube', label: MUSIC_APPS.youtube.label },
];

/** Um link, e não `window.open`: esse não diz se abriu, e tentar outra vez abria a música duas vezes. */
export function openMusicLink(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.click();
}

export function PlaylistSheet({
  playlistId, onClose,
}: {
  playlistId: string;
  onClose: () => void;
}): ReactElement | null {
  const { repos, platform } = useApp();
  const version = useStoreVersion();
  const { confirm, toast } = useUi();

  const playlist = useMemo(() => playlistOf(repos, playlistId), [repos, playlistId, version]);
  const app = useMemo(() => musicApp(repos), [repos, version]);
  const [name, setName] = useState(playlist && !isUnnamed(playlist) ? playlist.title : '');
  const [link, setLink] = useState(playlist?.url ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!playlist) return null;
  const title = playlistName(repos, playlist);

  const saveLink = (): void => {
    const result = setPlaylistLink(repos, playlist.id, link);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    toast(link.trim() ? t('Link guardado.') : t('Link tirado.'));
    if (result.playlist.url) void checkPlaylist(repos, platform.playlistCheck, result.playlist.url);
  };

  const remove = (): void => {
    void (async () => {
      const ok = await confirm({
        title: t('Apagar “{0}”?', title),
        body: t('Sai também dos treinos onde estava. A playlist na tua app de música fica.'),
        confirmLabel: t('Apagar'),
        danger: true,
      });
      if (!ok) return;
      deletePlaylist(repos, playlist.id);
      onClose();
    })();
  };

  const count = playlist.tracks.length;

  return (
    <Sheet
      title={title}
      subtitle={[
        count > 0 ? `${count} ${count === 1 ? t('música') : t('músicas')}` : null,
        playlist.source === 'ai' ? t('sugerida pela IA') : null,
        playlist.url ? appOfLink(playlist.url) : null,
      ].filter(Boolean).join(' · ') || undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" label={t('Apagar')} onClick={remove} />
          {playlist.url && playsHere(playlist) ? (
            <Button
              variant="primary" icon="play" label={t('Ouvir aqui')}
              onClick={() => { playHere(playlist.url as string, title); onClose(); }}
            />
          ) : playlist.url ? (
            <Button
              variant="primary"
              icon="play"
              label={t('Abrir no {0}', appOfLink(playlist.url))}
              onClick={() => openMusicLink(playlist.url as string)}
            />
          ) : (
            <Button variant="primary" label={t('Fechar')} onClick={onClose} />
          )}
        </>
      }
    >
      <div className="stack stack-5">
        {playlist.note ? <p className="t-sm muted">{playlist.note}</p> : null}

        {count > 0 ? (
          <>
            <Field label={t('Onde ouves música')}>
              <Segmented
                ariaLabel={t('App de música')}
                value={app}
                options={MUSIC_APP_OPTIONS}
                onChange={(next) => setMusicApp(repos, next)}
              />
            </Field>

            <p className="t-sm muted">
              {tx('Toca numa música para a abrires no {0}. Para ficares com a playlist lá, cria-a na app, junta estas músicas e cola o link em baixo — a partir daí, abre com um toque.', MUSIC_APPS[app].label)}
            </p>

            <ol className="playlist-tracks">
              {playlist.tracks.map((track, index) => (
                <li key={`${track.title}-${track.artist}`}>
                  <a
                    className="playlist-track"
                    href={trackSearchLink(app, track)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="playlist-n t-num">{index + 1}</span>
                    <span className="grow">
                      <span className="playlist-title">{track.title}</span>
                      <span className="playlist-artist">{track.artist}</span>
                    </span>
                    <Icon name="play" size={16} />
                  </a>
                </li>
              ))}
            </ol>
          </>
        ) : null}

        <Field label={t('Nome')}>
          <Input
            value={name} placeholder={title} maxLength={80}
            onChange={(next) => { setName(next); renamePlaylist(repos, playlist.id, next); }}
          />
        </Field>

        <Field
          label={t('Link da playlist')}
          error={error ?? undefined}
          hint={error ? undefined : playlist.url && playlist.playsHere === false
            ? t('O Spotify não a deixa ouvir fora da app dele. Se for tua, torna-a pública lá.')
            : t('Na app de música: Partilhar › Copiar link.')}
        >
          <div className="row" style={{ gap: 'var(--s-2)' }}>
            <div className="grow">
              <Input
                value={link}
                placeholder="https://open.spotify.com/playlist/…"
                maxLength={400}
                invalid={!!error}
                onChange={(next) => { setLink(next); setError(null); }}
              />
            </div>
            <Button
              variant="outline"
              label={t('Guardar')}
              disabled={link.trim() === (playlist.url ?? '')}
              onClick={saveLink}
            />
          </div>
        </Field>
      </div>
    </Sheet>
  );
}
