/**
 * Fazer uma publicação de um treino.
 *
 * A pré-visualização é a imagem a sério, e não uma imitação: o que se vê é o que
 * sai. Daqui vai para o menu do telemóvel (Instagram, WhatsApp, onde se quiser),
 * para as fotografias, ou para a equipa, dentro da PACE.
 */

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { DEFAULT_PATH, TEAM_PATH } from '../../core/constants';
import {
  HIDDEN_ENDS_M, NOTE_MAX, partsOf, postOfActivity, postOfWorkout, without, type Post, type PostBackdrop,
  type PostLayout, type PostPart,
} from '../../domain/post';
import { sportOfActivity } from '../../services/quickLog';
import { useApp, useFeedback, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { ProgressBar } from '../../ui/data';
import { Field, Segmented, TextArea } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { Button, Card, Chip, IconButton } from '../../ui/primitives';
import { Switch } from '../../ui/Switch';
import { tintOf } from '../../ui/tints';
import { useTeam } from '../team/useTeam';
import { TEAM_PROBLEMS } from '../team/words';
import { describe, FORMATS, overlayCanvas, type Format } from './draw';
import { MAX_MEDIA, openMedia, type PostMedia } from './media';
import { newPostId, publish, type PublishProblem } from './publish';
import { usePostImage } from './usePostImage';
import { makeVideo, VideoError } from './video';
import { PART_LABELS } from './words';
import { t } from '../../i18n';

const LAYOUTS: ReadonlyArray<{ id: PostLayout; label: string }> = [
  { id: 'art', label: t('Desenho') }, { id: 'number', label: t('Número') }, { id: 'corner', label: t('Canto') },
];
const FORMAT_OPTIONS: ReadonlyArray<{ id: Format; label: string }> = [
  { id: 'story', label: t('Story') }, { id: 'post', label: t('Publicação') },
];
type Plain = Exclude<PostBackdrop, 'media'>;
const BACKDROPS: ReadonlyArray<{ id: Plain; label: string }> = [
  { id: 'night', label: t('Noite') }, { id: 'color', label: t('Cor') },
  { id: 'light', label: t('Claro') }, { id: 'none', label: t('Transparente') },
];

export const PUBLISH_PROBLEMS: Record<PublishProblem, string> = {
  ...TEAM_PROBLEMS,
  unsupported: t('As publicações ainda não estão ligadas no servidor. Tenta mais tarde.'),
  unreadable: t('Não consegui preparar um dos ficheiros. Tira-o e tenta outra vez.'),
  cancelled: t('Parou a meio. Não foi publicado nada.'),
};

const VIDEO_PROBLEMS: Record<VideoError['reason'], string> = {
  unsupported: t('Este telemóvel não consegue juntar os números a um vídeo. Usa uma fotografia, ou o fundo transparente.'),
  unreadable: t('Não consegui preparar este vídeo. Experimenta outro.'),
  cancelled: t('Parou a meio.'),
};

/** O treino ou a atividade de que se fala no endereço. */
function usePost(hideEnds: boolean): Post | null {
  const { repos } = useApp();
  const version = useStoreVersion();
  const { kind, id = '' } = useParams<{ kind: string; id: string }>();
  return useMemo(() => {
    if (kind === 'atividade') {
      const session = repos.activitySessions.byId(id);
      return session ? postOfActivity(session, sportOfActivity(session.type), hideEnds ? HIDDEN_ENDS_M : 0) : null;
    }
    const session = repos.workoutSessions.byId(id);
    if (!session) return null;
    const workout = session.workoutId ? repos.workouts.byId(session.workoutId) : null;
    return postOfWorkout(session, workout, repos.exercises.all());
  }, [repos, version, kind, id, hideEnds]);
}

export function PostScreen(): ReactElement {
  const navigate = useNavigate();
  const { key } = useLocation();
  const [hideEnds, setHideEnds] = useState(true);
  const post = usePost(hideEnds);
  const back = (): void => {
    if (key === 'default') void navigate(DEFAULT_PATH, { replace: true });
    else void navigate(-1);
  };

  return (
    <Screen>
      <header className="post-head">
        <IconButton icon="chevronLeft" label={t('Voltar')} onClick={back} />
        <h1 className="t-h1">{t('Publicar')}</h1>
      </header>
      {post ? <PostEditor post={post} hideEnds={hideEnds} onHideEnds={setHideEnds} />
        : <Card variant="quiet"><p className="t-sm muted">{t('Este treino já não existe.')}</p></Card>}
    </Screen>
  );
}

function PostEditor({ post, hideEnds, onHideEnds }: {
  post: Post; hideEnds: boolean; onHideEnds: (on: boolean) => void;
}): ReactElement {
  const app = useApp();
  const { platform } = app;
  const { distanceUnit, weightUnit } = usePreferences();
  const units = useMemo(() => ({ distance: distanceUnit, weight: weightUnit }), [distanceUnit, weightUnit]);
  const feedback = useFeedback();
  const { toast } = useUi();
  const navigate = useNavigate();
  const { team, view } = useTeam();

  const [format, setFormat] = useState<Format>('story');
  const [layout, setLayout] = useState<PostLayout>('art');
  /** Uma cor, ou o id de uma fotografia ou de um vídeo. */
  const [ground, setGround] = useState<string>('night');
  const [media, setMedia] = useState<PostMedia[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<PostPart>>(new Set());
  const [note, setNote] = useState('');
  const [opening, setOpening] = useState(false);
  /** O que se está a fazer, e quanto já se fez. */
  const [work, setWork] = useState<{ what: 'video' | 'publish'; share: number } | null>(null);
  const [video, setVideo] = useState<Blob | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  // Um só id por publicação: tentar outra vez não publica duas.
  const postId = useRef(newPostId());

  const cover = media.find((item) => item.id === ground) ?? null;
  const shown = useMemo(() => without(post, hidden), [post, hidden]);
  const look = { format, layout, backdrop: cover ? 'media' as const : ground as Plain };
  const photo = useMemo(
    () => (cover ? { source: cover.still, width: cover.width, height: cover.height } : null), [cover],
  );
  const { image, failed, source } = usePostImage({ post: shown, look, units, photo, overlay: cover?.kind === 'video' });

  // Um vídeo preparado deixa de servir assim que se muda alguma coisa nele.
  useEffect(() => { setVideo(null); }, [shown, format, layout, ground, units]);
  // Sair a meio pára o que se estava a fazer, e larga a memória dos ficheiros.
  const opened = useRef<PostMedia[]>([]);
  opened.current = media;
  useEffect(() => () => {
    abort.current?.abort();
    for (const item of opened.current) URL.revokeObjectURL(item.url);
  }, []);

  const add = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    setOpening(true);
    const room = MAX_MEDIA - media.length;
    const results = await Promise.allSettled(files.slice(0, room).map(openMedia));
    setOpening(false);
    const fresh = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    if (fresh.length < Math.min(files.length, room)) toast(t('Não consegui abrir um dos ficheiros.'));
    else if (files.length > room) toast(t('Cabem {0} de cada vez.', MAX_MEDIA));
    if (fresh.length === 0) return;
    setMedia((current) => [...current, ...fresh]);
    setGround(fresh[0]!.id);
    // Com uma fotografia, o desenho passa para o canto: quem manda é ela.
    if (media.length === 0) setLayout('corner');
  };

  const drop = (item: PostMedia): void => {
    setMedia((current) => current.filter((other) => other.id !== item.id));
    if (ground === item.id) setGround('night');
    URL.revokeObjectURL(item.url);
  };

  const toggle = (part: PostPart): void => setHidden((current) => {
    const next = new Set(current);
    if (!next.delete(part)) next.add(part);
    return next;
  });

  const prepare = async (): Promise<void> => {
    if (!cover) return;
    abort.current = new AbortController();
    setWork({ what: 'video', share: 0 });
    try {
      const [width, height] = FORMATS[format];
      const { blob, muted } = await makeVideo(cover.blob, {
        width, height, overlay: await overlayCanvas({ post: shown, look, units }), signal: abort.current.signal,
        onProgress: (share) => setWork({ what: 'video', share }),
      });
      setVideo(blob);
      feedback.touch('medium');
      if (muted) toast(t('O vídeo ficou sem som neste telemóvel.'));
    } catch (error) {
      const reason = error instanceof VideoError ? error.reason : 'unreadable';
      if (reason !== 'cancelled') toast(VIDEO_PROBLEMS[reason], 4600);
    } finally {
      setWork(null);
    }
  };

  const ready = cover?.kind === 'video' ? video : image?.blob ?? null;
  const send = (how: 'image' | 'save'): void => {
    if (!ready) return;
    feedback.touch();
    const type = ready.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
    void platform.share[how](ready, `pace.${type}`).then((outcome) => {
      if (outcome === 'saved') toast(ready.type.startsWith('video/') ? t('Vídeo guardado.') : t('Imagem guardada.'));
      if (outcome === 'failed') toast(t('Não consegui abrir o menu de partilha. Tenta outra vez.'));
    });
  };

  const publishHere = async (): Promise<void> => {
    abort.current = new AbortController();
    setWork({ what: 'publish', share: 0 });
    // A primeira é a que se vê por trás dos números.
    const ordered = cover ? [cover, ...media.filter((item) => item !== cover)] : media;
    const problem = await publish(app, {
      id: postId.current, post: shown, text: note.trim(), media: ordered,
      look: { layout, backdrop: look.backdrop === 'none' ? 'night' : look.backdrop },
    }, (share) => setWork({ what: 'publish', share }), abort.current.signal);
    setWork(null);
    if (problem) {
      if (problem !== 'cancelled') toast(PUBLISH_PROBLEMS[problem], 4200);
      return;
    }
    feedback.play('success');
    toast(t('Publicado na equipa.'));
    void navigate(TEAM_PATH, { replace: true });
  };

  const parts = partsOf(post);
  const tint = tintOf(post.sport);
  const busy = work !== null;

  return (
    <>
      <div className="post-stage">
        <div className="post-preview" data-format={format} data-clear={String(look.backdrop === 'none')}>
          {cover?.kind === 'video' ? (
            <video src={cover.url} autoPlay muted loop playsInline aria-hidden="true" />
          ) : null}
          {image ? <img src={image.url} alt={describe(shown, units)} /> : null}
          {failed ? <p className="t-sm muted">{t('Não consegui criar a imagem.')}</p> : null}
        </div>
      </div>

      <div className="stack stack-4">
        <div className="post-grounds" role="group" aria-label={t('Fundo da imagem')}>
          {media.length < MAX_MEDIA ? (
            <button type="button" className="post-ground post-add" disabled={opening || busy} onClick={() => picker.current?.click()}>
              <span className="post-swatch"><Icon name="plus" /></span>
              <span>{opening ? t('A abrir…') : t('Foto ou vídeo')}</span>
            </button>
          ) : null}
          {media.map((item, index) => (
            <span className="post-ground" key={item.id}>
              <button
                type="button" className="post-swatch" aria-pressed={ground === item.id} disabled={busy}
                aria-label={item.kind === 'video' ? t('Vídeo {0}', index + 1) : t('Fotografia {0}', index + 1)}
                onClick={() => setGround(item.id)}
              >
                {item.kind === 'video'
                  ? <><video src={item.url} muted playsInline preload="metadata" /><i><Icon name="play" /></i></>
                  : <img src={item.url} alt="" />}
              </button>
              <button type="button" className="post-drop" disabled={busy} onClick={() => drop(item)}>{t('Tirar')}</button>
            </span>
          ))}
          {BACKDROPS.map((option) => (
            <button
              key={option.id} type="button" className="post-ground" aria-pressed={ground === option.id} disabled={busy}
              onClick={() => setGround(option.id)}
            >
              <span className="post-swatch" data-ground={option.id} style={option.id === 'color' ? { background: `linear-gradient(150deg, ${tint[0]}, ${tint[1]})` } : undefined} />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
        <input
          ref={picker} type="file" accept="image/*,video/*" multiple hidden aria-label={t('Escolher fotografias ou vídeos')}
          onChange={(event) => {
            const files = [...event.target.files ?? []];
            event.target.value = '';
            void add(files);
          }}
        />
        <Segmented ariaLabel={t('O que se destaca')} value={layout} options={LAYOUTS} onChange={setLayout} />
        <Segmented ariaLabel={t('Formato')} value={format} options={FORMAT_OPTIONS} onChange={setFormat} />
      </div>

      <div className="stack stack-3">
        <h2 className="t-h2">{t('O que aparece')}</h2>
        <div className="chips">
          {parts.map((part) => (
            <Chip key={part} label={PART_LABELS[part]} pressed={!hidden.has(part)} onClick={() => toggle(part)} />
          ))}
        </div>
        {post.route && !hidden.has('route') ? (
          <Switch
            checked={hideEnds} onChange={onHideEnds} title={t('Esconder o início e o fim')}
            subtitle={t('Corta até 200 metros em cada ponta, para não se ver onde moras.')}
          />
        ) : null}
      </div>

      {work ? (
        <Card>
          <div className="stack stack-3" role="status">
            <p className="title">{work.what === 'video' ? t('A preparar o vídeo…') : t('A publicar…')}</p>
            <ProgressBar ratio={work.share} />
            <Button variant="ghost" label={t('Parar')} onClick={() => abort.current?.abort()} />
          </div>
        </Card>
      ) : (
        <div className="stack stack-3">
          {cover?.kind === 'video' && !video ? (
            <Button variant="primary" block icon="video" label={t('Preparar o vídeo')} onClick={() => void prepare()} />
          ) : (
            <div className="grid-2">
              <Button variant="outline" block icon="download" label={t('Guardar')} disabled={!ready} onClick={() => send('save')} />
              <Button variant="primary" block icon="upload" label={t('Partilhar')} disabled={!ready} onClick={() => send('image')} />
            </div>
          )}
          <p className="t-sm muted">{look.backdrop === 'none'
            ? t('Guarda a imagem e cola-a por cima de uma story tua.')
            : t('Partilhar abre o menu do telemóvel: Instagram, WhatsApp, ou onde quiseres.')}</p>
        </div>
      )}

      {platform.team.available() ? (
        <Card>
          <div className="stack stack-4">
            <div>
              <h2 className="t-h2">{t('Na equipa')}</h2>
              <p className="t-sm muted">
                {team.code
                  ? t('Só quem está em {0} vê, durante 30 dias.', view?.name ?? t('A tua equipa'))
                  : t('Com uma equipa, quem lá está vê os teus treinos aqui na PACE e pode dar-te força.')}
              </p>
            </div>
            {team.code ? (
              <>
                <Field label={t('Queres dizer alguma coisa? (opcional)')}>
                  <TextArea value={note} rows={2} maxLength={NOTE_MAX} placeholder={t('Como correu?')} onChange={setNote} />
                </Field>
                <Button variant="primary" block label={t('Publicar na equipa')} disabled={busy || opening} onClick={() => void publishHere()} />
              </>
            ) : <Button variant="outline" block label={t('Ver as equipas')} onClick={() => void navigate(TEAM_PATH)} />}
          </div>
        </Card>
      ) : null}
      {source}
    </>
  );
}
