/**
 * PACE — o plano de corrida, sessão a sessão.
 *
 * Depois de cada sessão a pergunta é sempre a mesma: como correu? É daí que
 * sai o ajuste. Duas sessões difíceis seguidas e o plano baixa; duas fáceis e
 * sobe — e sobe dentro do mesmo travão de 10% com que foi construído.
 */

import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RunPlanSession, SessionDifficulty } from '../../core/types';
import { mediumDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { completeRunSession, endRunPlan, runPlanView, skipRunSession } from '../../services/coach';
import {
  useApp, useFeedback, usePreferences, useStoreVersion,
} from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { Button, Card, Chip, SectionHeader } from '../../ui/primitives';
import { EmptyState, ProgressBar, Row, Rows } from '../../ui/data';
import { Sheet } from '../../ui/Sheet';
import { Field, Input } from '../../ui/form';
import { t } from '../../i18n';

export function describeSession(session: RunPlanSession, unit: 'km' | 'mi'): string {
  if (session.kind === 'walk_run') {
    const first = session.segments[0];
    if (!first) return t('Corrida e caminhada');
    return t('{0}× ({1} a correr / {2} a caminhar)', first.repeats, format.shortDuration(first.runSec), format.shortDuration(first.walkSec));
  }
  if (session.targetDistanceM == null) return t('Descanso');
  return format.distance(session.targetDistanceM, unit);
}

export function RunPlanScreen(): ReactElement {
  const { repos } = useApp();
  const preferences = usePreferences();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();

  const view = useMemo(() => runPlanView(repos), [repos, version]);
  const [feedbackFor, setFeedbackFor] = useState<RunPlanSession | null>(null);

  const finish = useCallback((
    session: RunPlanSession,
    difficulty: SessionDifficulty,
    rpe: number | null,
    note: string | null,
  ) => {
    const result = completeRunSession(repos, session.id, { difficulty, rpe, note });
    feedback.play('complete');
    setFeedbackFor(null);
    const adjustment = result?.lastAdjustment;
    toast(adjustment && adjustment.fromSessionIndex === session.index + 1
      ? adjustment.reason
      : t('Sessão registada.'));
  }, [repos, feedback, toast]);

  if (!view) {
    return (
      <Screen>
        <PageHeader eyebrow={t('Atividade')} title={t('Plano de corrida')} />
        <EmptyState
          brand="corrida"
          title={t('Sem plano ativo')}
          body={t('Diz-me a distância que queres alcançar e eu monto a progressão.')}
          actionLabel={t('Falar com o assistente')}
          onAction={() => navigate('/ia')}
        />
      </Screen>
    );
  }

  const { plan, next, doneCount, total } = view;
  const today = todayKey();
  const unit = preferences.distanceUnit;
  const upcoming = plan.sessions.filter((session) => session.status === 'planned').slice(0, 8);
  const past = plan.sessions.filter((session) => session.status !== 'planned').slice(-6).reverse();

  return (
    <>
      <Screen>
        <PageHeader
          eyebrow={t('Atividade')}
          title={plan.title}
          subtitle={t('{0} de {1} sessões concluídas', doneCount, total)}
        />

        <Card>
          <ProgressBar ratio={total > 0 ? doneCount / total : 0} />
          {next ? (
            <div style={{ marginTop: '1rem' }}>
              <p className="t-eyebrow">
                {next.date === today ? t('Hoje') : mediumDate(next.date)}
              </p>
              <p className="t-h1" style={{ marginTop: '0.25rem' }}>
                {describeSession(next, unit)}
              </p>
              {next.note ? <p className="t-sm muted">{next.note}</p> : null}
              <div style={{ marginTop: '1rem' }}>
                <Button
                  variant="primary"
                  block
                  icon="run"
                  label={t('Começar corrida')}
                  onClick={() => navigate(`/atividade/preparar/run?plano=${next.id}`)}
                />
              </div>
              <div className="row" style={{ gap: 'var(--s-2)', marginTop: 'var(--s-2)' }}>
                <Button variant="outline" label={t('Já corri')} onClick={() => setFeedbackFor(next)} />
                <Button
                  variant="outline"
                  label={t('Saltar')}
                  onClick={() => void (async () => {
                    const ok = await confirm({
                      title: t('Saltar esta sessão?'),
                      body: t('Fica marcada como não feita e o plano segue em frente.'),
                      confirmLabel: t('Saltar'),
                    });
                    if (ok) skipRunSession(repos, next.id);
                  })()}
                />
              </div>
            </div>
          ) : (
            <p className="t-sm muted" style={{ marginTop: '1rem' }}>
              {t('Plano concluído. Se quiseres uma distância maior, é só pedires.')}
            </p>
          )}
        </Card>

        {view.lastAdjustment ? (
          <Card variant="quiet">
            <p className="t-eyebrow">{t('Último ajuste')}</p>
            <p className="t-sm" style={{ marginTop: '0.35rem' }}>{view.lastAdjustment.reason}</p>
          </Card>
        ) : null}

        <section>
          <SectionHeader title={t('A seguir')} />
          <Card variant="flush">
            <Rows>
              {upcoming.map((session) => (
                <Row
                  key={session.id}
                  icon="run"
                  title={describeSession(session, unit)}
                  sub={t('Semana {0} · {1}', session.weekIndex + 1, mediumDate(session.date))}
                  trail={session.kind === 'long_run' ? t('longa') : undefined}
                />
              ))}
            </Rows>
          </Card>
        </section>

        {past.length > 0 ? (
          <section>
            <SectionHeader title={t('Feito')} />
            <Card variant="flush">
              <Rows>
                {past.map((session) => (
                  <Row
                    key={session.id}
                    icon={session.status === 'done' ? 'check' : 'close'}
                    title={describeSession(session, unit)}
                    sub={mediumDate(session.date)}
                    trail={session.feedback
                      ? { easy: t('fácil'), right: t('no ponto'), hard: t('difícil') }[session.feedback.difficulty]
                      : t('saltada')}
                  />
                ))}
              </Rows>
            </Card>
          </section>
        ) : null}

        <Button
          variant="outline"
          block
          label={t('Terminar plano')}
          onClick={() => void (async () => {
            const ok = await confirm({
              title: t('Terminar o plano?'),
              body: t('Deixa de aparecer, e o histórico das sessões fica.'),
              confirmLabel: t('Terminar'),
              danger: true,
            });
            if (ok) { endRunPlan(repos); navigate('/atividade'); }
          })()}
        />
      </Screen>

      {feedbackFor ? (
        <FeedbackSheet
          session={feedbackFor}
          unit={unit}
          onClose={() => setFeedbackFor(null)}
          onSave={(difficulty, rpe, note) => finish(feedbackFor, difficulty, rpe, note)}
        />
      ) : null}
    </>
  );
}

/** A pergunta do fim: dificuldade primeiro, o resto é opcional. */
function FeedbackSheet({
  session, unit, onSave, onClose,
}: {
  session: RunPlanSession;
  unit: 'km' | 'mi';
  onSave: (difficulty: SessionDifficulty, rpe: number | null, note: string | null) => void;
  onClose: () => void;
}): ReactElement {
  const [difficulty, setDifficulty] = useState<SessionDifficulty>('right');
  const [rpe, setRpe] = useState<number | null>(null);
  const [note, setNote] = useState('');

  return (
    <Sheet
      title={t('Como correu?')}
      subtitle={describeSession(session, unit)}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label={t('Cancelar')} onClick={onClose} />
          <Button
            variant="primary"
            label={t('Guardar')}
            onClick={() => onSave(difficulty, rpe, note.trim() || null)}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <Field label={t('Dificuldade')}>
          <div className="chips">
            {([
              ['easy', t('Fácil')], ['right', t('No ponto')], ['hard', t('Difícil')],
            ] as Array<[SessionDifficulty, string]>).map(([id, label]) => (
              <Chip
                key={id}
                label={label}
                pressed={difficulty === id}
                onClick={() => setDifficulty(id)}
              />
            ))}
          </div>
        </Field>

        <Field label={t('Esforço (1 a 10)')} hint={t('Opcional. É o que dá para medir a carga.')}>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={rpe ?? ''}
            onChange={(value) => {
              const parsed = Number(value);
              setRpe(Number.isFinite(parsed) && parsed >= 1 && parsed <= 10 ? parsed : null);
            }}
          />
        </Field>

        <Field label={t('Nota')}>
          <Input
            value={note}
            placeholder={t('Opcional')}
            maxLength={160}
            onChange={setNote}
          />
        </Field>
      </div>
    </Sheet>
  );
}
