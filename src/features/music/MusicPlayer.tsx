/**
 * O leitor, encostado ao fundo de todos os ecrãs.
 *
 * É o leitor oficial do Spotify (ou do YouTube) dentro de uma moldura: não há
 * conta ligada à PACE, e a PACE não sabe o que se ouve. Só carrega depois de um
 * toque — antes disso nada é pedido a esses serviços.
 *
 * Encolher muda-lhe a altura e nunca o desmonta: desmontar parava a música.
 */

import { useEffect, useState, type ReactElement } from 'react';
import { appOfLink, embedOf } from '../../domain/music';
import { checkPlaylist } from '../../services/music';
import { useApp } from '../../app/providers/appContext';
import { Icon } from '../../ui/Icon';
import { openMusicLink } from './PlaylistSheet';
import { stopHere, useNowPlaying } from './player';
import { t, tx } from '../../i18n';

export function MusicPlayer(): ReactElement | null {
  const playing = useNowPlaying();
  const { repos, platform } = useApp();
  const [tall, setTall] = useState(false);
  /** O link que o Spotify recusou. Guarda-se o link: a resposta pode vir tarde. */
  const [refused, setRefused] = useState<string | null>(null);
  const url = playing?.url ?? null;

  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    void checkPlaylist(repos, platform.playlistCheck, url).then((result) => {
      if (current) setRefused(result.state === 'blocked' ? url : null);
    });
    return () => { current = false; };
  }, [url, repos, platform]);

  const embed = playing ? embedOf(playing.url) : null;
  if (!playing || !embed) return null;

  const app = appOfLink(playing.url);
  const blocked = refused === playing.url;
  return (
    <aside className="player" aria-label={t('Música a tocar')}>
      <div className="player-top">
        <span className="player-title">{playing.title}</span>
        <button type="button" onClick={() => openMusicLink(playing.url)}>{tx('Abrir no {0}', app)}</button>
        {embed.tall && !blocked ? (
          <button
            type="button" className="player-icon" data-open={String(tall)}
            aria-label={tall ? t('Encolher o leitor') : t('Ver as músicas')}
            onClick={() => setTall((value) => !value)}
          >
            <Icon name="chevron" size={18} />
          </button>
        ) : null}
        <button type="button" className="player-icon" aria-label={t('Parar a música')} onClick={stopHere}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {blocked ? (
        <p className="player-refused" role="alert">
          {tx('O {0} não deixa ouvir esta playlist fora da app dele. Costuma ser por estar privada: torna-a pública para tocar aqui, ou abre-a no {1} e volta, que a música continua.', app, app)}
        </p>
      ) : <iframe
        key={embed.src}
        title={t('Leitor do {0}', app)}
        src={embed.src}
        height={tall && embed.tall ? embed.tall : embed.height}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />}
    </aside>
  );
}
