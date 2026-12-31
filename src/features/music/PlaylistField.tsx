/**
 * Escolher a música de um treino (ou das corridas).
 *
 * Há umas prontas, para quem não quer procurar; as guardadas aparecem numa
 * lista, e é ali mesmo que se lhes muda o nome ou se apagam; e uma nova entra
 * colando o link que a app de música dá em "Partilhar". Não há ligação à conta
 * de ninguém — ver `domain/music.ts` —, por isso o link é a ponte.
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { READY_PLAYLISTS, appOfLink, readyLink } from '../../domain/music';
import {
  checkPlaylist, findNames, playlistFromLink, playlistName, playlists,
} from '../../services/music';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Button } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { PlaylistSheet } from './PlaylistSheet';
import { ReadyPlaylists } from './ReadyPlaylists';
import { t, tx } from '../../i18n';

const READY = new Set(READY_PLAYLISTS.map(readyLink));

export function PlaylistField({
  value, onChange, label = t('Música'),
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
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => { findNames(repos, platform.playlistCheck); }, [repos, platform]);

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
        <div className="own-lists" role="group" aria-label={t('As tuas playlists')}>
          <button
            type="button" className="own-list" aria-pressed={value == null} onClick={() => onChange(null)}
          >
            <span className="music-title grow">{t('Sem música')}</span>
            {value == null ? <Icon name="check" size={18} /> : null}
          </button>
          {own.map((playlist) => {
            const name = playlistName(repos, playlist);
            return (
              <div className="own-list-row" key={playlist.id}>
                <button
                  type="button" className="own-list" aria-pressed={value === playlist.id}
                  onClick={() => onChange(playlist.id)}
                >
                  <span className="grow">
                    <span className="music-title">{name}</span>
                    <span className="music-sub">
                      {playlist.url ? appOfLink(playlist.url) : t('{0} músicas, da IA', playlist.tracks.length)}
                    </span>
                  </span>
                  {value === playlist.id ? <Icon name="check" size={18} /> : null}
                </button>
                <button
                  type="button" className="music-change link t-sm" aria-label={t('Editar ou apagar {0}', name)}
                  onClick={() => setEditing(playlist.id)}
                >
                  {t('Editar')}
                </button>
              </div>
            );
          })}
        </div>
        {current?.url && current.playsHere === false ? (
          <p className="t-sm muted" role="status">
            {tx('O Spotify não deixa ouvir “{0}” fora da app dele. Costuma ser por estar privada: torna-a pública lá, ou ouve-a na app do Spotify.', playlistName(repos, current))}
          </p>
        ) : null}
        <ReadyPlaylists selected={selected} onPick={pickReady} />
        <Field
          error={error ?? undefined}
          hint={error ? undefined : t('Ou a tua: na app de música, Partilhar › Copiar link, e cola aqui.')}
        >
          <div className="row" style={{ gap: 'var(--s-2)' }}>
            <div className="grow">
              <Input
                value={link}
                placeholder={t('Link da playlist')}
                maxLength={400}
                invalid={!!error}
                onChange={(next) => { setLink(next); setError(null); }}
              />
            </div>
            <Button variant="outline" label={t('Juntar')} disabled={link.trim() === ''} onClick={add} />
          </div>
        </Field>
      </div>
      {editing ? <PlaylistSheet playlistId={editing} onClose={() => setEditing(null)} /> : null}
    </Field>
  );
}
