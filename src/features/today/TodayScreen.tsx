/**
 * Today — the dashboard.
 *
 * Everything it shows comes from `todayModel`; the screen only decides how it
 * looks. Completion is one tap on a row, everywhere.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { EVENT_CATEGORY_LABELS } from '../../core/constants';
import { fromMinutes } from '../../core/scheduling';
import type { Workout } from '../../core/types';
import * as format from '../../core/utils/format';
import { workoutFacts, workoutKind } from '../../domain/sport';
import { mediumDate } from '../../core/utils/date';
import {
  advanceHabit, isFirstRun, setHabitDone, toggleTask, todayModel, type TodayModel,
} from '../../services/dashboard';
import { addWater } from '../../services/nutrition';
import { startSession } from '../../services/training';
import { useApp, useFeedback, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Avatar } from '../../ui/Avatar';
import { EmptyState, Metric, ProgressBar, Ring, Row, Rows } from '../../ui/data';
import { Icon } from '../../ui/Icon';
import { GlyphMark, workoutGlyph } from '../../ui/sportGlyph';
import { MissionsCard } from '../rewards/MissionsCard';
import { QuickLogSheet } from '../rewards/QuickLogSheet';
import { perfectCard, streakCard, type ShareCard } from '../share/card';
import { ShareSheet } from '../share/ShareSheet';
import { QuickActions } from './QuickActions';
import { PerfectDayCard } from './PerfectDayCard';
import { useCelebrations } from './useCelebrations';
import { StreakCard } from './StreakCard';
import { TrialNotice } from '../subscription/TrialNotice';
import { AskPace } from '../assistant/AskPace';
import { SleepCard } from '../sleep/SleepCard';
import { BackupNudge } from './BackupNudge';
import { WeekCard } from './WeekCard';
import { FirstRunCard } from './FirstRunCard';

/** Um copo. É o que o botão da água regista de cada vez. */
const GLASS_ML = 250;

export function TodayScreen(): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const preferences = usePreferences();
  const version = useStoreVersion();

  const primeiroDia = useMemo(() => isFirstRun(repos), [repos, version]);
  const model = useMemo(
    () => todayModel(repos, preferences),
    [repos, preferences, version],
  );
  const celebration = useCelebrations(model);
  const navigate = useNavigate();
  const { toast } = useUi();
  const [logging, setLogging] = useState<{ workout?: Workout } | null>(null);
  const [share, setShare] = useState<ShareCard | null>(null);
  const openRewards = (): void => { void navigate('/conquistas'); };

  const drink = (): void => {
    addWater(repos, GLASS_ML, model.date);
    feedback.play('complete');
    const total = repos.waterEntries.where((entry) => entry.date === model.date)
      .reduce((sum, entry) => sum + entry.ml, 0);
    toast(`Mais ${GLASS_ML} ml. Hoje vais em ${format.number(total, 0)} ml.`);
  };

  /** Um treino planeado ainda não tem sessão: é este toque que a cria. */
  const openWorkout = (view: NonNullable<TodayModel['workout']>): void => {
    if (view.completed) { navigate('/treino'); return; }
    if (!view.running && view.workout) {
      // O toque que começa o treino é o que deixa a voz falar no iPhone.
      if (repos.settings.get().feedback.voice) platform.voice.unlock();
      startSession(repos, view.workout.id, model.date);
      feedback.touch('medium');
    }
    navigate('/treino/sessao');
  };

  /**
    * Sound only on the tap that finishes something. Incrementing a counted
    * habit and undoing one are both felt, not heard.
    */
  const tap = (action: () => boolean): void => {
    if (action()) feedback.play('complete');
    else feedback.touch();
  };

  return (
    <>
    <Screen>
      <Hero model={model} />
      <TrialNotice />
      {celebration.perfectDay ? (
        <PerfectDayCard
          essentials={model.essentials}
          streak={model.streak}
          milestone={celebration.milestone}
          onShare={() => setShare(perfectCard(model.essentials.length, model.streak.current))}
        />
      ) : null}
      {/*
        * A sequencia primeiro, e logo a seguir a maneira de a manter: registar
        * qualquer coisa esta sempre a um toque do topo, sem procurar.
        *
        * No primeiro dia nao ha sequencia nem contas que mostrar — um por cento
        * de nada nao e uma medida —, e o cartao de arranque ocupa esse lugar.
        */}
      {primeiroDia ? null : (
        <StreakCard
          stats={model.streak}
          onOpen={openRewards}
          onShare={() => setShare(streakCard(model.streak, preferences.flame))}
        />
      )}
      <QuickActions
        actions={[
          { icon: 'treinos', label: 'Treinei', onClick: () => setLogging({}) },
          { icon: 'hidratacao', label: 'Água', onClick: drink },
          {
            icon: 'alimentacao', label: 'Refeição',
            onClick: () => navigate('/alimentacao', { state: { registar: true } }),
          },
          { icon: 'corrida', label: 'Correr', onClick: () => navigate('/atividade/preparar/run') },
          { icon: 'sono', label: 'Sono', onClick: () => navigate('/sono') },
        ]}
      />
      <BackupNudge />
      <WeekCard />
      {primeiroDia ? (
        <FirstRunCard name={model.user?.name ?? null} />
      ) : (
        <>
        <section>
          <SectionHeader title="Missões da semana" actionLabel="Conquistas" onAction={openRewards} />
          <MissionsCard rewards={model.rewards} onOpen={openRewards} />
        </section>
        <SummaryCard model={model} />
        <WorkoutSection
          model={model}
          onOpen={openWorkout}
          onDone={(workout) => setLogging({ workout })}
        />
        <HabitsSection
          model={model}
          onTap={(habitId) => tap(() => {
            const item = model.habits.find((entry) => entry.habit.id === habitId);
            if (!item || item.done) { advanceHabit(repos, habitId, model.date); return false; }
            advanceHabit(repos, habitId, model.date);
            // Only the repetition that reaches the target counts as finishing.
            return item.value + 1 >= Math.max(1, item.habit.target);
          })}
          onFill={(habitId) => tap(() => {
            setHabitDone(repos, habitId, model.date, true);
            return true;
          })}
        />
        <TasksSection
          model={model}
          onTap={(taskId) => tap(() => {
            const before = model.tasks.find((task) => task.id === taskId)?.status === 'done';
            toggleTask(repos, taskId);
            return !before;
          })}
        />
        <MovementSection model={model} />
        <NutritionSection model={model} />
        <SleepCard />
        <UpcomingSection model={model} />
        </>
      )}
      {/* No primeiro dia, "como esta o meu dia?" e uma pergunta sobre nada.
          As perguntas de arranque pedem a PACE que crie o que ainda nao ha. */}
      <AskPace questions={primeiroDia ? [
        'Organiza-me a semana',
        'Cria-me um treino para começar',
        'Que hábitos fazem sentido para mim?',
      ] : [
        'Como está o meu dia?',
        'O que me falta fazer hoje?',
        'Organiza-me o resto do dia',
      ]} />
    </Screen>
    {logging ? <QuickLogSheet workout={logging.workout} onClose={() => setLogging(null)} /> : null}
    {share ? <ShareSheet card={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

function Hero({ model }: { model: TodayModel }): ReactElement {
  const navigate = useNavigate();
  const name = format.firstName(model.user?.name);
  return (
    <header className="today-hero">
      <div>
        <p className="t-eyebrow">{model.longDate}</p>
        <h1 className="t-title" style={{ marginTop: '0.35rem' }}>
          {model.greeting}
          {name ? `, ${name}` : ''}
        </h1>
      </div>
      <button
        type="button"
        className="avatar-button"
        aria-label="Ver perfil"
        onClick={() => navigate('/perfil')}
      >
        <Avatar name={model.user?.name ?? ''} avatar={model.user?.avatar} size={44} />
      </button>
    </header>
  );
}

function headline(model: TodayModel): string {
  const { summary } = model;
  if (summary.isPerfectDay) return 'Dia perfeito.';
  if (summary.essentialTotal > 0) {
    const left = summary.essentialTotal - summary.essentialCompleted;
    return left === 1 ? 'Falta 1 essencial.' : `Faltam ${left} essenciais.`;
  }
  if (summary.score >= 0.6) return 'No teu ritmo.';
  if (summary.score > 0) return 'Já começaste.';
  return 'Um passo de cada vez.';
}

function SummaryCard({ model }: { model: TodayModel }): ReactElement {
  const s = model.summary;
  const done = s.habitsCompleted + s.tasksCompleted + (s.workoutCompleted ? 1 : 0);
  const total = s.habitsTotal + s.tasksTotal + (s.workoutPlanned ? 1 : 0);

  return (
    <Card>
      <div className="summary-card">
        <Ring
          size={92}
          stroke={8}
          progress={s.score}
          label={format.percent(s.score)}
          sublabel="hoje"
          ariaLabel={`Progresso de hoje: ${format.percent(s.score)}`}
        />
        <div className="copy">
          <p className="t-h2">{headline(model)}</p>
          <p className="t-sm muted">
            {total === 0
              ? 'Ainda não há nada planeado para hoje.'
              : `${done} de ${total} itens concluídos.`}
          </p>
          {s.essentialTotal > 0 ? (
            <div style={{ marginTop: '0.75rem' }}>
              <span className="streak-pill">
                <Icon name="star" />
                <span>
                  {s.essentialCompleted}/{s.essentialTotal} essenciais
                </span>
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function HabitsSection({
  model, onTap, onFill,
}: {
  model: TodayModel;
  onTap: (habitId: string) => void;
  /** Fills a counted habit straight to its target. */
  onFill: (habitId: string) => void;
}): ReactElement {
  const navigate = useNavigate();
  const done = model.habits.filter((item) => item.done).length;

  return (
    <section>
      <SectionHeader
        title="Hábitos"
        actionLabel={model.habits.length ? `${done}/${model.habits.length}` : undefined}
      />
      {model.habits.length === 0 ? (
        <EmptyState
          icon="repeat"
          title="Sem hábitos para hoje"
          body="Beber água, ler, alongar: o que quiseres repetir. Depois dás-lo por feito aqui, com um toque no círculo."
          actionLabel="Criar hábito"
          onAction={() => navigate('/agenda?criar=habito')}
        />
      ) : (
        <>
        {done === 0 ? (
          <p className="t-sm muted hint-line">Toca no círculo para dares um hábito por feito.</p>
        ) : null}
        <Card variant="flush">
          <Rows>
            {model.habits.map((item) => (
              <div key={item.habit.id} className="row-item" data-done={String(item.done)}>
                <button
                  type="button"
                  className="tick"
                  aria-pressed={item.done}
                  aria-label={item.done ? `Desmarcar ${item.habit.title}` : `Registar ${item.habit.title}`}
                  onClick={() => onTap(item.habit.id)}
                >
                  <Icon name="check" />
                </button>
                <span className="grow">
                  <span className="title">
                    {item.habit.title}
                    {item.habit.essential ? (
                      <i className="essential-dot" aria-label="essencial" />
                    ) : null}
                  </span>
                  <span className="sub">
                    {item.habit.kind === 'check'
                      ? item.habit.timeOfDay ?? 'Hoje'
                      : `${item.value} / ${item.habit.target}${item.habit.unit ? ` ${item.habit.unit}` : ''}`}
                  </span>
                  {item.ratio > 0 && item.ratio < 1 ? (
                    <span className="row-meter" aria-hidden="true">
                      <i style={{ width: `${Math.round(item.ratio * 100)}%` }} />
                    </span>
                  ) : null}
                </span>
                {/* Eight taps to log eight glasses is a chore. One tap here
                    fills the whole target. */}
                {item.habit.target > 1 && !item.done ? (
                  <button
                    type="button"
                    className="fill-all"
                    onClick={() => onFill(item.habit.id)}
                    aria-label={`Concluir tudo: ${item.habit.title}`}
                  >
                    Tudo
                  </button>
                ) : null}
              </div>
            ))}
          </Rows>
        </Card>
        </>
      )}
    </section>
  );
}

function TasksSection({
  model, onTap,
}: {
  model: TodayModel;
  onTap: (taskId: string) => void;
}): ReactElement | null {
  if (model.tasks.length === 0) return null;
  const done = model.tasks.filter((task) => task.status === 'done').length;

  return (
    <section>
      <SectionHeader title="Tarefas" actionLabel={`${done}/${model.tasks.length}`} />
      <Card variant="flush">
        <Rows>
          {model.tasks.map((task) => (
            <Row
              key={task.id}
              tick
              done={task.status === 'done'}
              title={task.title}
              sub={task.time}
              trail={task.essential ? '★' : null}
              onClick={() => onTap(task.id)}
            />
          ))}
        </Rows>
      </Card>
    </section>
  );
}

/**
 * Training on the dashboard: today's session first, then what is next, then
 * what just happened. The detail lives on the Treino tab; this is the glance.
 */
function WorkoutSection({ model, onOpen, onDone }: {
  model: TodayModel;
  onOpen: (workout: NonNullable<TodayModel['workout']>) => void;
  /** Dar o treino por feito sem passar pela sessão. */
  onDone: (workout: Workout) => void;
}): ReactElement {
  const navigate = useNavigate();
  const { next, recent, stats } = model.training;

  return (
    <section>
      <SectionHeader
        title="Treino"
        actionLabel="Ver tudo"
        onAction={() => navigate('/treino')}
      />
      <div className="stack stack-3">
        {model.workout ? (
          <>
          <Card onClick={() => onOpen(model.workout!)}>
            <div className="row row-between">
              <GlyphMark
                size={44}
                className="today-mark"
                glyph={workoutGlyph({
                  title: model.workout.title,
                  type: model.workout.workout?.type ?? 'other',
                  tags: model.workout.workout?.tags,
                })}
              />
              <div className="grow">
                <p className="t-eyebrow">Hoje</p>
                <p className="t-h2" style={{ marginTop: '0.2rem' }}>{model.workout.title}</p>
                <p className="t-sm muted">
                  {[
                    model.workout.workout ? workoutKind(model.workout.workout) : null,
                    ...workoutFacts(model.workout.blockCount, model.workout.estimatedMin),
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="today-cta">
                {model.workout.completed
                  ? 'Feito'
                  : model.workout.running
                    ? 'Continuar'
                    : 'Começar'}
              </span>
            </div>
            {model.workout.blockCount && (model.workout.running || model.workout.completed) ? (
              <div style={{ marginTop: 'var(--s-3)' }}>
                <ProgressBar ratio={model.workout.progress} />
              </div>
            ) : null}
          </Card>
          {model.workout.workout && !model.workout.completed && !model.workout.running ? (
            <Button
              variant="outline" block icon="check" label="Já fiz este treino"
              onClick={() => onDone(model.workout!.workout!)}
            />
          ) : null}
          </>
        ) : (
          <EmptyState
            brand="treinos"
            title="Sem treino planeado"
            body="Dia de descanso — ou ainda por planear."
          />
        )}

        {next || recent.length > 0 ? (
          <Card variant="flush">
            <Rows>
              {next ? (
                <Row
                  icon="calendar"
                  title={next.workout?.title ?? 'Treino'}
                  sub="Próximo treino"
                  trail={mediumDate(next.date)}
                  onClick={() => navigate('/treino')}
                />
              ) : null}
              {recent.map((row) => (
                <Row
                  key={row.session.id}
                  icon="clock"
                  title={row.title}
                  sub={mediumDate(row.session.date)}
                  trail={format.duration(row.durationSec)}
                />
              ))}
              {stats.totalSessions > 0 ? (
                <Row
                  icon="chart"
                  title="Frequência"
                  sub={`${stats.last7} esta semana · ${stats.perWeek}/semana`}
                  chevron
                  onClick={() => navigate('/treino')}
                />
              ) : null}
            </Rows>
          </Card>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Movement: today's activity and how the week's goals are going.
 *
 * The goals live on the Atividade tab but their progress belongs here — a goal
 * you have to go looking for is a goal you forget.
 */
function MovementSection({ model }: { model: TodayModel }): ReactElement | null {
  const navigate = useNavigate();
  const unit = model.preferences.distanceUnit;
  if (!model.activity && model.activityGoals.length === 0) return null;

  return (
    <section>
      <SectionHeader
        title="Atividade"
        actionLabel="Ver tudo"
        onAction={() => navigate('/atividade')}
      />
      <div className="stack stack-3">
        {model.activity ? (
          <Card variant="quiet">
            <div className="grid-2">
              <Metric label="Duração" value={format.duration(model.activity.durationSec)} />
              <Metric
                label="Distância"
                value={format.distance(model.activity.distanceM, unit)}
              />
            </div>
          </Card>
        ) : null}

        {model.activityGoals.map((progress) => (
          <button
            key={progress.goal.id}
            type="button"
            className="goal-card"
            data-complete={String(progress.complete)}
            onClick={() => navigate('/atividade')}
          >
            <div className="row row-between">
              <span className="title">{progress.goal.title}</span>
              <span className="t-num">{Math.round(progress.ratio * 100)}%</span>
            </div>
            <ProgressBar ratio={progress.ratio} />
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * Alimentação on the dashboard: what today has, and how the food and water
 * goals stand. A dash where a value is unknown, never a zero standing in for it.
 */
function NutritionSection({ model }: { model: TodayModel }): ReactElement | null {
  const navigate = useNavigate();
  if (!model.nutrition && model.nutritionGoals.length === 0) return null;

  const kcal = model.nutrition?.totals.values.kcal ?? null;

  return (
    <section>
      <SectionHeader
        title="Alimentação"
        actionLabel="Ver tudo"
        onAction={() => navigate('/alimentacao')}
      />
      <div className="stack stack-3">
        {model.nutrition ? (
          <Card variant="quiet">
            <div className="grid-2">
              <Metric
                label="Energia"
                value={kcal == null ? '—' : format.number(Math.round(kcal), 0)}
                suffix={kcal == null ? undefined : 'kcal'}
              />
              <Metric label="Refeições" value={String(model.nutrition.mealCount)} />
              <Metric
                label="Água"
                value={format.number(model.nutrition.waterMl, 0)}
                suffix="ml"
              />
              <Metric
                label="Proteína"
                value={model.nutrition.totals.values.protein == null
                  ? '—'
                  : format.number(Math.round(model.nutrition.totals.values.protein), 0)}
                suffix={model.nutrition.totals.values.protein == null ? undefined : 'g'}
              />
            </div>
          </Card>
        ) : null}

        {model.nutritionGoals.map((progress) => (
          <button
            key={progress.goal.id}
            type="button"
            className="goal-card"
            data-complete={String(progress.complete)}
            onClick={() => navigate('/alimentacao')}
          >
            <div className="row row-between">
              <span className="title">{progress.goal.title}</span>
              <span className="t-num">
                {progress.current == null ? '—' : `${Math.round(progress.ratio * 100)}%`}
              </span>
            </div>
            <ProgressBar ratio={progress.ratio} />
          </button>
        ))}
      </div>
    </section>
  );
}

function UpcomingSection({ model }: { model: TodayModel }): ReactElement | null {
  if (model.upcoming.length === 0) return null;

  return (
    <section>
      <SectionHeader title="Próximos eventos" />
      <Card variant="flush">
        <Rows>
          {model.upcoming.map(({ occurrence, dayOffset }) => (
            <Row
              key={`${occurrence.event.id}-${occurrence.date}`}
              icon="calendar"
              hue={occurrence.event.category}
              title={occurrence.event.title}
              sub={[
                dayOffset === 0 ? 'Hoje' : dayOffset === 1 ? 'Amanhã' : mediumDate(occurrence.date),
                EVENT_CATEGORY_LABELS[occurrence.event.category],
              ].join(' · ')}
              trail={
                occurrence.startMinutes != null
                  ? fromMinutes(occurrence.startMinutes)
                  : 'dia inteiro'
              }
            />
          ))}
        </Rows>
      </Card>
    </section>
  );
}
