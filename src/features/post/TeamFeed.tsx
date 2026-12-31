/** O que a equipa publicou, no ecrã da equipa. */

import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { ACTIVITY_LABELS, POST_PATH } from '../../core/constants';
import { mediumDate } from '../../core/utils/date';
import type { TeamPost } from '../../domain/post';
import type { TeamView } from '../../domain/team';
import { history } from '../../domain/training';
import { sportOfActivity } from '../../services/quickLog';
import { cheerPost, loadPosts, removePost, reportPost, seePosts } from '../../services/posts';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { EmptyState, Row, Rows } from '../../ui/data';
import { Field, TextArea } from '../../ui/form';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { glyphOfSport, workoutGlyph, type Glyph } from '../../ui/sportGlyph';
import { PostCard } from './PostCard';
import { PUBLISH_PROBLEMS } from './PostScreen';
import { usePosts } from './usePosts';
import { t } from '../../i18n';

const FIRST = 4;

export function TeamFeed({ view }: { view: TeamView }): ReactElement | null {
  const app = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const { posts, problem } = usePosts(view.code);
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  const [reporting, setReporting] = useState<TeamPost | null>(null);
  const nick = view.members.find((member) => member.me)?.nick ?? '';

  useEffect(() => { void loadPosts(app); }, [app, view.code]);
  useEffect(() => { if (posts?.length) seePosts(app); }, [app, posts]);

  // Um servidor por atualizar não sabe o que isto é: não se mostra uma porta fechada.
  if (!posts && problem === 'unsupported') return null;

  const cheer = (post: TeamPost): void => {
    feedback.touch(post.cheered ? 'light' : 'medium');
    void cheerPost(app, post, nick).then((failed) => { if (failed) toast(PUBLISH_PROBLEMS[failed]); });
  };
  const remove = async (post: TeamPost): Promise<void> => {
    const ok = await confirm({
      title: t('Apagar a publicação?'), body: t('Desaparece para toda a equipa. O treino fica no teu histórico.'),
      confirmLabel: t('Apagar'), danger: true,
    });
    if (!ok) return;
    const failed = await removePost(app, post);
    toast(failed ? PUBLISH_PROBLEMS[failed] : t('Publicação apagada.'));
  };

  return (
    <section>
      <SectionHeader title={t('Publicações')} actionLabel={t('Publicar')} onAction={() => setPicking(true)} />
      {posts?.length ? (
        <div className="stack stack-5">
          {(all ? posts : posts.slice(0, FIRST)).map((post) => (
            <PostCard
              key={post.id} entry={post} members={view.members}
              onCheer={() => cheer(post)} onRemove={() => void remove(post)} onReport={() => setReporting(post)}
            />
          ))}
          {!all && posts.length > FIRST ? (
            <Button variant="outline" block label={t('Ver mais {0}', posts.length - FIRST)} onClick={() => setAll(true)} />
          ) : null}
        </div>
      ) : (
        <Card>
          <p className="t-sm muted">
            {posts ? t('Ainda não há nenhuma. Publica um treino, com fotografias ou vídeos, para a equipa o ver.')
              : problem ? PUBLISH_PROBLEMS[problem] : t('A ver o que há de novo…')}
          </p>
        </Card>
      )}
      {picking ? <PickSheet onClose={() => setPicking(false)} /> : null}
      {reporting ? <ReportSheet post={reporting} onClose={() => setReporting(null)} /> : null}
    </section>
  );
}

interface Choice { key: string; path: string; glyph: Glyph; title: string; date: string; at: string }

/** Que treino se quer publicar: os últimos, do mais novo para o mais antigo. */
function PickSheet({ onClose }: { onClose: () => void }): ReactElement {
  const { repos } = useApp();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const choices = useMemo<Choice[]>(() => [
    ...history(repos.workoutSessions.all(), repos.workouts.all(), 12).map((row) => ({
      key: row.session.id, path: `${POST_PATH}/treino/${row.session.id}`, title: row.title, date: row.session.date,
      glyph: workoutGlyph({ title: row.title, type: row.workout?.type ?? 'other' }), at: row.session.endedAt ?? '',
    })),
    ...repos.activitySessions.where((session) => session.endedAt !== null).map((session) => ({
      key: session.id, path: `${POST_PATH}/atividade/${session.id}`, title: ACTIVITY_LABELS[session.type], date: session.date,
      glyph: glyphOfSport(sportOfActivity(session.type)), at: session.endedAt ?? '',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 12), [repos, version]);

  return (
    <Sheet title={t('Que treino queres publicar?')} onClose={onClose}>
      {choices.length > 0 ? (
        <Rows>
          {choices.map((choice) => (
            <Row
              key={choice.key} {...choice.glyph} title={choice.title} sub={mediumDate(choice.date)} chevron
              onClick={() => void navigate(choice.path)}
            />
          ))}
        </Rows>
      ) : (
        <EmptyState brand="treinos" title={t('Ainda não há treinos')} body={t('Quando acabares o primeiro, aparece aqui.')} />
      )}
    </Sheet>
  );
}

function ReportSheet({ post, onClose }: { post: TeamPost; onClose: () => void }): ReactElement {
  const app = useApp();
  const { toast } = useUi();
  const [reason, setReason] = useState('');
  const send = (): void => {
    onClose();
    void reportPost(app, post, reason.trim()).then((failed) => {
      toast(failed ? t('Escondi-a, mas a denúncia não seguiu. Escreve-nos em Perfil, Ajuda.') : t('Denúncia enviada. Já não vês esta publicação.'), 4200);
    });
  };
  return (
    <Sheet
      title={t('Denunciar a publicação')} subtitle={t('De {0}', post.by.nick)} onClose={onClose}
      footer={<Button variant="danger" block label={t('Denunciar e esconder')} onClick={send} />}
    >
      <div className="stack stack-4">
        <p className="t-sm muted">{t('Chega a quem faz a PACE, com o texto e o título da publicação. A equipa não fica a saber.')}</p>
        <Field label={t('O que se passa? (opcional)')}>
          <TextArea value={reason} rows={3} maxLength={500} onChange={setReason} />
        </Field>
      </div>
    </Sheet>
  );
}
