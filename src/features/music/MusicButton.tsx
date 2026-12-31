/**
 * A música, a um toque, dentro de uma sessão.
 *
 * Com link do Spotify ou do YouTube, toca aqui mesmo; com link de outra app,
 * abre-a, e quem volta à PACE encontra a sessão onde a deixou. Sem link, abre a
 * lista de músicas. Sem playlist nenhuma, deixa escolher uma ali mesmo, sem sair do
 * treino.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { appOfLink } from '../../domain/music';
import { checkPlaylist, playlistName, playlistOf, playsHere } from '../../services/music';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { PlaylistField } from './PlaylistField';
import { PlaylistSheet, openMusicLink } from './PlaylistSheet';
import { playHere } from './player';
import { t } from '../../i18n';

export function MusicButton({
  playlistId, onAttach, pickTitle,
}: {
  playlistId: string | null;
  onAttach: (playlistId: string | null) => void;
  /** O título da folha de escolha: "Música do treino", "Música para correr". */
  pickTitle: string;
}): ReactElement {
  const { repos, platform } = useApp();
  const version = useStoreVersion();
  const playlist = useMemo(() => playlistOf(repos, playlistId), [repos, playlistId, version]);
  const [open, setOpen] = useState<'view' | 'pick' | null>(null);

  const here = playsHere(playlist);
  const name = playlist ? playlistName(repos, playlist) : null;

  const tap = (): void => {
    if (playlist?.url) {
      if (here && playHere(playlist.url, name ?? '')) return;
      openMusicLink(playlist.url);
      // Quem a tornou pública entretanto encontra-a a tocar aqui da próxima vez.
      void checkPlaylist(repos, platform.playlistCheck, playlist.url);
      return;
    }
    setOpen(playlist ? 'view' : 'pick');
  };

  return (
    <div className="music-bar">
      <button type="button" className="music-pill" onClick={tap}>
        <span className="music-glyph" aria-hidden="true"><Icon name="music" size={18} /></span>
        <span className="grow">
          <span className="music-title">{name ?? t('Pôr música')}</span>
          <span className="music-sub">
            {playlist?.url
              ? here
                ? t('Toca aqui, pelo {0}', appOfLink(playlist.url))
                : t('Abre no {0} · volta aqui, a música continua', appOfLink(playlist.url))
              : playlist
                ? t('{0} músicas para abrir na tua app', playlist.tracks.length)
                : t('Escolhe uma playlist para esta sessão')}
          </span>
        </span>
        <Icon name={playlist?.url ? 'play' : 'chevron'} size={18} />
      </button>
      {playlist ? (
        <button type="button" className="music-change link t-sm" onClick={() => setOpen('pick')}>
          {t('Trocar')}
        </button>
      ) : null}

      {open === 'view' && playlist ? (
        <PlaylistSheet playlistId={playlist.id} onClose={() => setOpen(null)} />
      ) : null}

      {open === 'pick' ? (
        <Sheet
          title={pickTitle}
          onClose={() => setOpen(null)}
          footer={here ? (
            <Button
              variant="primary" icon="play" label={t('Ouvir')}
              onClick={() => { setOpen(null); tap(); }}
            />
          ) : <Button variant="primary" label={t('Feito')} onClick={() => setOpen(null)} />}
        >
          <PlaylistField value={playlistId} onChange={onAttach} label={t('Playlist')} />
        </Sheet>
      ) : null}
    </div>
  );
}
