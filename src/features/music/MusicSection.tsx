/**
 * Música, no perfil.
 *
 * Onde se ouve (decide para onde abrem as músicas das listas da IA), qual é a
 * playlist das corridas, e as playlists guardadas.
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { appOfLink } from '../../domain/music';
import {
  findNames, musicApp, playlistName, playlists, setMusicApp, setRunPlaylist,
} from '../../services/music';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Field, Segmented } from '../../ui/form';
import { Row, Rows } from '../../ui/data';
import { PlaylistField } from './PlaylistField';
import { MUSIC_APP_OPTIONS, PlaylistSheet } from './PlaylistSheet';
import { t } from '../../i18n';

export function MusicSection(): ReactElement {
  const { repos, platform } = useApp();
  const version = useStoreVersion();
  const list = useMemo(() => playlists(repos), [repos, version]);
  const app = useMemo(() => musicApp(repos), [repos, version]);
  const runId = useMemo(() => repos.settings.get().music.runPlaylistId, [repos, version]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { findNames(repos, platform.playlistCheck); }, [repos, platform]);

  return (
    <section>
      <SectionHeader title={t('Música')} />
      <Card>
        <div className="stack stack-5">
          <Field label={t('Onde ouves música')} hint={t('As músicas sugeridas pela IA abrem aqui.')}>
            <Segmented
              ariaLabel={t('App de música')}
              value={app}
              options={MUSIC_APP_OPTIONS}
              onChange={(next) => setMusicApp(repos, next)}
            />
          </Field>
          <PlaylistField
            label={t('Playlist das corridas e caminhadas')}
            value={runId}
            onChange={(id) => setRunPlaylist(repos, id)}
          />
        </div>
      </Card>

      {list.length > 0 ? (
        <div style={{ marginTop: 'var(--s-3)' }}>
          <Card variant="flush">
            <Rows>
              {list.map((playlist) => (
                <Row
                  key={playlist.id}
                  icon="music"
                  title={playlistName(repos, playlist)}
                  sub={[
                    playlist.tracks.length > 0 ? t('{0} músicas', playlist.tracks.length) : null,
                    playlist.url ? appOfLink(playlist.url) : null,
                    playlist.source === 'ai' ? t('da IA') : null,
                  ].filter(Boolean).join(' · ')}
                  chevron
                  onClick={() => setOpen(playlist.id)}
                />
              ))}
            </Rows>
          </Card>
        </div>
      ) : null}

      {open ? <PlaylistSheet playlistId={open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
