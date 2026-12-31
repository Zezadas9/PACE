/** Uma publicação da equipa: quem, o quê, as fotografias, e a força que já teve. */

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { mediumDate, toKey } from '../../core/utils/date';
import { initials } from '../../core/utils/format';
import { isVideo, type PostFile, type TeamPost } from '../../domain/post';
import type { TeamMember } from '../../domain/team';
import { postFile } from '../../services/posts';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { Icon } from '../../ui/Icon';
import { Person } from '../team/Person';
import { listNames } from '../team/words';
import { describe } from './draw';
import { usePostImage, type Photo } from './usePostImage';
import { t } from '../../i18n';

/** "Há 5 min", "Há 3 h", e depois o dia. */
function ago(at: string, now = new Date()): string {
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return t('Agora mesmo');
  if (minutes < 60) return t('Há {0} min', minutes);
  if (minutes < 24 * 60) return t('Há {0} h', Math.round(minutes / 60));
  return mediumDate(toKey(new Date(at)));
}

/** Passa a verdade quando o cartão se aproxima do ecrã, e não volta atrás. */
function useNear(): [React.RefObject<HTMLElement | null>, boolean] {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, { rootMargin: '600px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);
  return [ref, near];
}

/** O endereço local de um ficheiro da equipa. `null`: a caminho; `false`: não veio. */
function useFile(author: string, file: PostFile | null, active: boolean): string | null | false {
  const app = useApp();
  const id = file?.id ?? null;
  const [url, setUrl] = useState<string | null | false>(null);
  useEffect(() => {
    if (!id || !active) return undefined;
    let made: string | null = null;
    let alive = true;
    void postFile(app, author, id).then((blob) => {
      if (!alive) return;
      made = blob ? URL.createObjectURL(blob) : null;
      setUrl(made ?? false);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [app, author, id, active]);
  return url;
}

function FileSlide({ author, file, active }: { author: string; file: PostFile; active: boolean }): ReactElement {
  const url = useFile(author, file, active);
  return (
    <div className="post-slide">
      {url === false ? <p className="t-sm muted">{t('Não consegui abrir este ficheiro.')}</p> : null}
      {url && isVideo(file) ? <video src={url} controls playsInline preload="metadata" /> : null}
      {url && !isVideo(file) ? <img src={url} alt="" /> : null}
    </div>
  );
}

/** O treino, por cima de uma cor, de uma fotografia ou de um vídeo. */
function MainSlide({ entry, active }: { entry: TeamPost; active: boolean }): ReactElement {
  const { distanceUnit, weightUnit } = usePreferences();
  const units = useMemo(() => ({ distance: distanceUnit, weight: weightUnit }), [distanceUnit, weightUnit]);
  const cover = entry.look.backdrop === 'media' ? entry.files[0] ?? null : null;
  const film = cover !== null && isVideo(cover);
  const url = useFile(entry.by.id, cover, active);
  const [photo, setPhoto] = useState<Photo | null>(null);

  useEffect(() => {
    if (!url || film) return undefined;
    let alive = true;
    const image = new Image();
    image.src = url;
    image.decode().then(() => {
      if (alive) setPhoto({ source: image, width: image.naturalWidth, height: image.naturalHeight });
    }).catch(() => {});
    return () => { alive = false; };
  }, [url, film]);

  // Sem a fotografia, os números vão na mesma, por cima da noite.
  const lost = cover !== null && url === false;
  const { image, source } = usePostImage({
    post: entry.post, units, photo, overlay: film && !lost,
    look: { format: 'post', layout: entry.look.layout, backdrop: lost ? 'night' : entry.look.backdrop },
    active: active && (cover === null || film || lost || photo !== null),
  });
  return (
    <div className="post-slide">
      {film && url ? <video src={url} autoPlay muted loop playsInline aria-hidden="true" /> : null}
      {image ? <img src={image.url} alt={describe(entry.post, units)} /> : null}
      {source}
    </div>
  );
}

export function PostCard({ entry, members, onCheer, onRemove, onReport }: {
  entry: TeamPost;
  members: readonly TeamMember[];
  onCheer: () => void;
  onRemove: () => void;
  onReport: () => void;
}): ReactElement {
  const [ref, near] = useNear();
  const index = members.findIndex((member) => member.id === entry.by.id);
  const member = members[index];
  const rest = entry.look.backdrop === 'media' ? entry.files.slice(1) : entry.files;
  const { cheers, cheered } = entry;

  return (
    <article className="post-card" ref={ref} aria-label={t('{0} publicou {1}', entry.by.nick, entry.post.title)}>
      <header>
        {member ? <Person member={{ ...member, done: false, paused: false }} index={index} />
          : <span className="person" aria-hidden="true">{initials(entry.by.nick)}</span>}
        <span className="grow">
          <span className="title">{entry.by.nick}{entry.by.me ? t(' (tu)') : ''}</span>
          <span className="sub">{ago(entry.at)}</span>
        </span>
        <button
          type="button" className="btn-icon" onClick={entry.by.me ? onRemove : onReport}
          aria-label={entry.by.me ? t('Apagar esta publicação') : t('Denunciar esta publicação')}
        >
          <Icon name={entry.by.me ? 'trash' : 'flag'} />
        </button>
      </header>
      <div className="post-slides" data-many={String(rest.length > 0)}>
        <MainSlide entry={entry} active={near} />
        {rest.map((file) => <FileSlide key={file.id} author={entry.by.id} file={file} active={near} />)}
      </div>
      {entry.text ? <p className="post-text">{entry.text}</p> : null}
      <footer>
        <button type="button" className="post-cheer" aria-pressed={cheered} onClick={onCheer}>
          <span aria-hidden="true">💪</span>
          <span>{cheers.length > 0 ? t('Força · {0}', cheers.length) : t('Dar força')}</span>
        </button>
        {cheers.length > 0 ? <span className="sub">{listNames(cheers)}</span> : null}
      </footer>
    </article>
  );
}
