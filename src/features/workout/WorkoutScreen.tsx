/**
 * Treino — plans, today's session, history and progression.
 *
 * The screen is ordered by what you most likely opened it for: start today's
 * workout, then pick another plan, then look back.
 */

import { calendar } from '../../i18n/calendar';
import { useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Workout } from '../../core/types';
import { longDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { workoutFacts, workoutKind, type SportId } from '../../domain/sport';
import * as training from '../../domain/training';
import { quickSports } from '../../services/quickLog';
import {
  activeSession, archiveWorkout, draftFromWorkout, planSession, plannedForDay, saveWorkout,
  startSession, type WorkoutDraft,
} from '../../services/training';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { TrainingSwitch } from '../../app/navigation/TrainingSwitch';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { EmptyState, Metric, ProgressBar, Row, Rows } from '../../ui/data';
import { Fab } from '../../ui/Fab';
import { PageHeader } from '../../ui/page';
import { Icon } from '../../ui/Icon';
import { GlyphMark, glyphOfSport, workoutGlyph } from '../../ui/sportGlyph';
import { QuickLogSheet } from '../rewards/QuickLogSheet';
import { WeekSection } from './WeekSection';
import { WorkoutBuilder } from './WorkoutBuilder';
import { HistorySection } from './HistorySection';
import { AskPace } from '../assistant/AskPace';
import { t, tx } from '../../i18n';

/** "seg, qua, sex" — or nothing at all when the plan is not on a schedule. */
function describeWeekdays(weekdays: number[]): string | null {
  if (weekdays.length === 0) return null;
  if (weekdays.length === 7) return t('todos os dias');
  const names = calendar().weekdaysShort;
  return weekdays
    .slice()
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((day) => names[day])
    .join(', ');
}

/** "a partir de 04/01", enquanto esse dia não chega. */
function startsLater(workout: Workout, today: string): string | null {
  if (!workout.startDate || workout.startDate <= today) return null;
  return t('a partir de {0}/{1}', workout.startDate.slice(8), workout.startDate.slice(5, 7));
}

export function WorkoutScreen(): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();

  const [builder, setBuilder] = useState<{ draft?: WorkoutDraft } | null>(null);
  const [logging, setLogging] = useState<{ sport?: SportId; workout?: Workout } | null>(null);
  const today = todayKey();

  const data = useMemo(() => {
    const workouts = repos.workouts.where((workout) => !workout.archived);
    const sessions = repos.workoutSessions.all();
    return {
      workouts,
      sessions,
      planned: plannedForDay(repos, today),
      stats: training.trainingStats(sessions, repos.workouts.all(), today),
      weeks: training.weeklyFrequency(sessions, 8, today),
    };
  }, [repos, today, version]);

  const todayWorkout = data.planned.workout;
  const running = useMemo(() => activeSession(repos) !== null, [repos, version]);
  const favourites = useMemo(() => quickSports(repos).slice(0, 4), [repos, version]);

  const begin = (workout: Workout): void => {
    // O toque que começa o treino é o que deixa a voz falar no iPhone.
    if (repos.settings.get().feedback.voice) platform.voice.unlock();
    startSession(repos, workout.id, today);
    feedback.touch('medium');
    navigate('/treino/sessao');
  };

  return (
    <>
      <Screen>
        <PageHeader
          eyebrow={t('Força e movimento')}
          art="treinos"
          title={t('Treino')}
          subtitle={t('Planos, sessões e progressão.')}
        />
        <TrainingSwitch value="/treino" />

        <section>
          <SectionHeader title={t('Já treinaste?')} />
          <div className="quick-actions" role="group" aria-label={t('Registar um treino feito')}>
            {favourites.map((sport) => (
              <button
                key={sport.id} type="button" className="quick-action"
                onClick={() => setLogging({ sport: sport.id })}
              >
                <span className="quick-art">
                  <GlyphMark glyph={glyphOfSport(sport.id)} size={38} />
                </span>
                <span>{sport.label}</span>
              </button>
            ))}
            <button type="button" className="quick-action" onClick={() => setLogging({})}>
              <span className="quick-art"><Icon name="plus" size={24} /></span>
              <span>{t('Outro')}</span>
            </button>
          </div>
        </section>

        <TodayCard
          session={data.planned.session}
          workout={todayWorkout}
          onStart={() => todayWorkout && begin(todayWorkout)}
          onResume={() => navigate('/treino/sessao')}
          onDone={() => todayWorkout && setLogging({ workout: todayWorkout })}
        />

        <WeekSection />

        <section>
          <SectionHeader title={t('Planos')} actionLabel={String(data.workouts.length)} />
          {data.workouts.length === 0 ? (
            <EmptyState
              brand="planos"
              title={t('Sem planos de treino')}
              body={t('Cria o primeiro com o botão +.')}
            />
          ) : (
            <Card variant="flush">
              <Rows>
                {data.workouts.map((workout) => (
                  <div className="workout-row" key={workout.id}>
                  <Row
                    {...workoutGlyph(workout)}
                    hue={workout.type}
                    title={workout.title}
                    sub={[
                      workoutKind(workout),
                      ...workoutFacts(workout.blocks.length, workout.estimatedMin),
                      describeWeekdays(workout.weekdays),
                      startsLater(workout, today),
                      workout.timeOfDay,
                    ].filter(Boolean).join(' · ')}
                    onClick={() =>
                      setBuilder({ draft: draftFromWorkout(workout, repos.exercises.all()) })}
                  />
                  <button
                    type="button" className="workout-play" aria-label={t('Começar {0}', workout.title)}
                    onClick={() => (running ? navigate('/treino/sessao') : begin(workout))}
                  >
                    <Icon name="play" />
                  </button>
                  </div>
                ))}
              </Rows>
            </Card>
          )}
        </section>

        <FrequencySection stats={data.stats} weeks={data.weeks} />
        <HistorySection />
        <AskPace questions={[
          t('Cria-me um treino de 45 minutos'),
          t('Como está a minha evolução no treino?'),
          t('Que treino devo fazer hoje?'),
        ]} />
      </Screen>

      <Fab label={t('Novo treino')} onClick={() => setBuilder({})} />

      {logging ? (
        <QuickLogSheet
          sport={logging.sport} workout={logging.workout} onClose={() => setLogging(null)}
        />
      ) : null}

      {builder !== null ? (
        <WorkoutBuilder
          initial={builder.draft}
          onClose={() => setBuilder(null)}
          onSave={(draft) => {
            const workout = saveWorkout(repos, draft);
            setBuilder(null);
            toast(draft.id ? t('Treino atualizado.') : t('Treino criado.'));
            // Um treino com dias marcados aparece nos seus dias. Só um sem dia
            // nenhum fica para hoje.
            if (!draft.id && workout.weekdays.length === 0) planSession(repos, workout.id, today);
          }}
          onArchive={
            builder.draft?.id
              ? () => {
                  void (async () => {
                    const ok = await confirm({
                      title: t('Arquivar treino?'),
                      body: t('Sai da lista, mas o histórico das sessões fica intacto.'),
                      confirmLabel: t('Arquivar'),
                    });
                    if (!ok) return;
                    archiveWorkout(repos, builder.draft!.id!);
                    setBuilder(null);
                  })();
                }
              : undefined
          }
        />
      ) : null}
    </>
  );
}

function TodayCard({
  session, workout, onStart, onResume, onDone,
}: {
  session: import('../../core/types').WorkoutSession | null;
  workout: Workout | null;
  onStart: () => void;
  onResume: () => void;
  onDone: () => void;
}): ReactElement {
  if (!workout) {
    return (
      <section>
        <SectionHeader title={t('Hoje')} />
        <EmptyState
          brand="treinos"
          title={t('Sem treino marcado')}
          body={t('Escolhe um plano abaixo ou cria um novo.')}
        />
      </section>
    );
  }

  const progress = session
    ? training.sessionProgress(session, workout)
    : { ratio: 0, setsCompleted: 0, setsTotal: 0, blocksCompleted: 0, blocksTotal: 0 };
  const running = session != null && session.startedAt !== null && !session.completed;

  return (
    <section>
      <SectionHeader title={t('Hoje')} />
      <Card onClick={running ? onResume : onStart}>
        <div className="row row-between">
          <GlyphMark glyph={workoutGlyph(workout)} size={48} className="today-mark" />
          <div className="grow">
            <p className="t-eyebrow">{workoutKind(workout)}</p>
            <p className="t-h1" style={{ marginTop: '0.25rem' }}>{workout.title}</p>
            <p className="t-sm muted">
              {workoutFacts(workout.blocks.length, workout.estimatedMin).join(' · ')}
            </p>
          </div>
          <span className="today-cta">
            {session?.completed ? t('Feito') : running ? t('Continuar') : t('Começar')}
          </span>
        </div>
        {progress.setsTotal > 0 && (running || session?.completed) ? (
          <div style={{ marginTop: 'var(--s-4)' }}>
            <ProgressBar ratio={progress.ratio} />
            <p className="t-sm muted-2" style={{ marginTop: 'var(--s-2)' }}>
              {tx('{0} de {1} séries', progress.setsCompleted, progress.setsTotal)}
            </p>
          </div>
        ) : null}
      </Card>
      {running || session?.completed ? null : (
        <div style={{ marginTop: 'var(--s-3)' }}>
          <Button variant="outline" block icon="check" label={t('Já fiz este treino')} onClick={onDone} />
        </div>
      )}
    </section>
  );
}

function FrequencySection({
  stats, weeks,
}: {
  stats: training.TrainingStats;
  weeks: training.WeekBar[];
}): ReactElement | null {
  if (stats.totalSessions === 0) return null;
  const peak = Math.max(1, ...weeks.map((week) => week.sessions));

  return (
    <section>
      <SectionHeader title={t('Frequência')} />
      <Card variant="quiet">
        <div className="grid-2">
          <Metric label={t('Esta semana')} value={String(stats.last7)} />
          <Metric label={t('Por semana')} value={format.number(stats.perWeek, 1)} />
          <Metric
            label={t('Total')}
            value={String(stats.totalSessions)}
            suffix={stats.totalSessions === 1 ? t('sessão') : t('sessões')}
          />
          <Metric
            label={t('Último')}
            value={
              stats.daysSinceLast == null
                ? '—'
                : stats.daysSinceLast === 0
                  ? t('Hoje')
                  : t('há {0}d', stats.daysSinceLast)
            }
          />
        </div>
        <div className="freq-bars" style={{ marginTop: 'var(--s-5)' }} aria-hidden="true">
          {weeks.map((week) => (
            <span key={week.start} className="freq-bar" title={longDate(week.start)}>
              <i style={{ height: `${Math.round((week.sessions / peak) * 100)}%` }} />
            </span>
          ))}
        </div>
        <p className="t-sm muted-2" style={{ marginTop: 'var(--s-2)' }}>
          {t('Últimas 8 semanas')}
        </p>
      </Card>
    </section>
  );
}
