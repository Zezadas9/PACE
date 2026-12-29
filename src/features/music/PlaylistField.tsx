/**
 * Escolher a música de um treino (ou das corridas).
 *
 * Há umas prontas, para quem não quer procurar; as guardadas aparecem como
 * opções; e uma nova entra colando o link que a app de música dá em "Partilhar". Não há ligação à conta de ninguém —
 * ver `domain/music.ts` —, por isso o link é a ponte.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { READY_PLAYLISTS, readyLink } from '../../domain/music';
import { checkPlaylist, playlistFromLink, playlists } from '../../services/music';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Button, Chip } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { ReadyPlaylists } from './ReadyPlaylists';

const READY = new Set(READY_PLAYLISTS.map(readyLink));

export function PlaylistField({
  value, onChange, label = 'Música',
}: {
  value: string | null;
  onChange: (playlistId: string | null) => void;
  label?: string;
}): ReactElement {
  const { repos, platform } = useApp();
  const version = useStoreVersion();
  const list = useMemo(() => playlists(repos), [repos, version]);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  const current = list.find((playlist) => playlist.id === value) ?? null;
  const selected = current?.url ?? null;
  const own = list.filter((playlist) => !playlist.url || !READY.has(playlist.url));

  const pickReady = (url: string, title: string): void => {
    const result = playlistFromLink(repos, url, title);
    if (result.ok) onChange(result.playlist.id);
  };

  const add = (): void => {
    const result = playlistFromLink(repos, link);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setLink('');
    onChange(result.playlist.id);
    if (result.playlist.url) void checkPlaylist(repos, platform.playlistCheck, result.playlist.url);
  };

  return (
    <Field label={label}>
      <div className="stack stack-3">
        <div className="chips">
          <Chip label="Sem música" pressed={value == null} onClick={() => onChange(null)} />
          {own.map((playlist) => (
            <Chip
              key={playlist.id}
              label={playlist.title}
              pressed={value === playlist.id}
              onClick={() => onChange(playlist.id)}
            />
          ))}
        </div>
        {current?.url && current.playsHere === false ? (
          <p className="t-sm muted" role="status">
            O Spotify não deixa ouvir “{current.title}” fora da app dele. Costuma ser por
            estar privada: torna-a pública lá, ou ouve-a na app do Spotify.
          </p>
        ) : null}
        <ReadyPlaylists selected={selected} onPick={pickReady} />
        <Field
          error={error ?? undefined}
          hint={error ? undefined : 'Ou a tua: na app de música, Partilhar › Copiar link, e cola aqui.'}
        >
          <div className="row" style={{ gap: 'var(--s-2)' }}>
            <div className="grow">
              <Input
                value={link}
                placeholder="Link da playlist"
                maxLength={400}
                invalid={!!error}
                onChange={(next) => { setLink(next); setError(null); }}
              />
            </div>
            <Button variant="outline" label="Juntar" disabled={link.trim() === ''} onClick={add} />
          </div>
        </Field>
      </div>
    </Field>
  );
}
