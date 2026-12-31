/**
 * Treino — plans, today's session, history and progression.
 *
 * The screen is ordered by what you most likely opened it for: start today's
 * workout, then pick another plan, then look back.
 */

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
import { WorkoutBuilder } from './WorkoutBuilder';
import { HistorySection } from './HistorySection';
import { AskPace } from '../assistant/AskPace';

/** "seg, qua, sex" — or nothing at all when the plan is not on a schedule. */
function describeWeekdays(weekdays: number[]): string | null {
  if (weekdays.length === 0) return null;
  if (weekdays.length === 7) return 'todos os dias';
  const names = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  return weekdays
    .slice()
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((day) => names[day])
    .join(', ');
}

/** "a partir de 04/01", enquanto esse dia não chega. */
function startsLater(workout: Workout, today: string): string | null {
  if (!workout.startDate || workout.startDate <= today) return null;
  return `a partir de ${workout.startDate.slice(8)}/${workout.startDate.slice(5, 7)}`;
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
          eyebrow="Força e movimento"
          art="treinos"
          title="Treino"
          subtitle="Planos, sessões e progressão."
        />
        <TrainingSwitch value="/treino" />

        <section>
          <SectionHeader title="Já treinaste?" />
          <div className="quick-actions" role="group" aria-label="Registar um treino feito">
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
              <span>Outro</span>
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

        <section>
          <SectionHeader title="Planos" actionLabel={String(data.workouts.length)} />
          {data.workouts.length === 0 ? (
            <EmptyState
              brand="planos"
              title="Sem planos de treino"
              body="Cria o primeiro com o botão +."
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
                    type="button" className="workout-play" aria-label={`Começar ${workout.title}`}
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
          'Cria-me um treino de 45 minutos',
          'Como está a minha evolução no treino?',
          'Que treino devo fazer hoje?',
        ]} />
      </Screen>

      <Fab label="Novo treino" onClick={() => setBuilder({})} />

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
            toast(draft.id ? 'Treino atualizado.' : 'Treino criado.');
            // Um treino com dias marcados aparece nos seus dias. Só um sem dia
            // nenhum fica para hoje.
            if (!draft.id && workout.weekdays.length === 0) planSession(repos, workout.id, today);
          }}
          onArchive={
            builder.draft?.id
              ? () => {
                  void (async () => {
                    const ok = await confirm({
                      title: 'Arquivar treino?',
                      body: 'Sai da lista, mas o histórico das sessões fica intacto.',
                      confirmLabel: 'Arquivar',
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
        <SectionHeader title="Hoje" />
        <EmptyState
          brand="treinos"
          title="Sem treino marcado"
          body="Escolhe um plano abaixo ou cria um novo."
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
      <SectionHeader title="Hoje" />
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
            {session?.completed ? 'Feito' : running ? 'Continuar' : 'Começar'}
          </span>
        </div>
        {progress.setsTotal > 0 && (running || session?.completed) ? (
          <div style={{ marginTop: 'var(--s-4)' }}>
            <ProgressBar ratio={progress.ratio} />
            <p className="t-sm muted-2" style={{ marginTop: 'var(--s-2)' }}>
              {progress.setsCompleted} de {progress.setsTotal} séries
            </p>
          </div>
        ) : null}
      </Card>
      {running || session?.completed ? null : (
        <div style={{ marginTop: 'var(--s-3)' }}>
          <Button variant="outline" block icon="check" label="Já fiz este treino" onClick={onDone} />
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
      <SectionHeader title="Frequência" />
      <Card variant="quiet">
        <div className="grid-2">
          <Metric label="Esta semana" value={String(stats.last7)} />
          <Metric label="Por semana" value={format.number(stats.perWeek, 1)} />
          <Metric
            label="Total"
            value={String(stats.totalSessions)}
            suffix={stats.totalSessions === 1 ? 'sessão' : 'sessões'}
          />
          <Metric
            label="Último"
            value={
              stats.daysSinceLast == null
                ? '—'
                : stats.daysSinceLast === 0
                  ? 'Hoje'
                  : `há ${stats.daysSinceLast}d`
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
          Últimas 8 semanas
        </p>
      </Card>
    </section>
  );
}
