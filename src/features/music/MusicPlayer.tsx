/**
 * O leitor, encostado ao fundo de todos os ecrãs.
 *
 * É o leitor oficial do Spotify (ou do YouTube) dentro de uma moldura: não há
 * conta ligada à PACE, e a PACE não sabe o que se ouve. Só carrega depois de um
 * toque — antes disso nada é pedido a esses serviços.
 *
 * Encolher muda-lhe a altura e nunca o desmonta: desmontar parava a música.
 */

import { useState, type ReactElement } from 'react';
import { appOfLink, embedOf } from '../../domain/music';
import { Icon } from '../../ui/Icon';
import { openMusicLink } from './PlaylistSheet';
import { stopHere, useNowPlaying } from './player';

export function MusicPlayer(): ReactElement | null {
  const playing = useNowPlaying();
  const [tall, setTall] = useState(false);
  const embed = playing ? embedOf(playing.url) : null;
  if (!playing || !embed) return null;

  const app = appOfLink(playing.url);
  return (
    <aside className="player" aria-label="Música a tocar">
      <div className="player-top">
        <span className="player-title">{playing.title}</span>
        <button type="button" onClick={() => openMusicLink(playing.url)}>Abrir no {app}</button>
        {embed.tall ? (
          <button
            type="button" className="player-icon" data-open={String(tall)}
            aria-label={tall ? 'Encolher o leitor' : 'Ver as músicas'}
            onClick={() => setTall((value) => !value)}
          >
            <Icon name="chevron" size={18} />
          </button>
        ) : null}
        <button type="button" className="player-icon" aria-label="Parar a música" onClick={stopHere}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <iframe
        key={embed.src}
        title={`Leitor do ${app}`}
        src={embed.src}
        height={tall && embed.tall ? embed.tall : embed.height}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </aside>
  );
}
