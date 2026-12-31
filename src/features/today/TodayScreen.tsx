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
import { mediumDate } from '../../core/utils/date';
import { proofOf } from '../../domain/proof';
import {
  advanceHabit, isFirstRun, setHabitDone, toggleTask, todayModel, type TodayModel,
} from '../../services/dashboard';
import { startSession } from '../../services/training';
import { useApp, useFeedback, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { Screen } from '../../app/navigation/Screen';
import { Card, SectionHeader } from '../../ui/primitives';
import { Avatar } from '../../ui/Avatar';
import { EmptyState, ProgressBar, Ring, Row, Rows } from '../../ui/data';
import { Icon } from '../../ui/Icon';
import { MissionsCard } from '../rewards/MissionsCard';
import { QuickLogSheet } from '../rewards/QuickLogSheet';
import { perfectCard, streakCard, type ShareCard } from '../share/card';
import { ShareSheet } from '../share/ShareSheet';
import { describeGoal } from '../activity/ActivityGoalForm';
import { describeNutritionGoal } from '../nutrition/NutritionGoalForm';
import { DayTiles } from './DayTiles';
import { QuickActions } from './QuickActions';
import { PerfectDayCard } from './PerfectDayCard';
import { useCelebrations } from './useCelebrations';
import { StreakCard } from './StreakCard';
import { TrialNotice } from '../subscription/TrialNotice';
import { AskPace } from '../assistant/AskPace';
import { BackupNudge } from './BackupNudge';
import { MonthInvite } from '../month/MonthCards';
import { WeekCard } from './WeekCard';
import { TeamPrompt, TeamToday } from '../team/TeamCards';
import { PROOF_HINT, useDrink, useProof } from '../agenda/useProof';
import { FirstRunCard } from './FirstRunCard';
import { t, tx } from '../../i18n';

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
  const drinkOn = useDrink();
  const proof = useProof();
  const [logging, setLogging] = useState<{ workout?: Workout } | null>(null);
  const [share, setShare] = useState<ShareCard | null>(null);
  const openRewards = (): void => { void navigate('/conquistas'); };

  const drink = (): void => drinkOn(model.date);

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
      <MonthInvite />
      {celebration.perfectDay ? (
        <PerfectDayCard
          essentials={model.essentials}
          streak={model.streak}
          milestone={celebration.milestone}
          onShare={() => setShare(perfectCard(model.essentials.length, model.streak.current))}
        />
      ) : null}
      {/*
        * A sequencia primeiro, e logo a seguir o dia em blocos: registar
        * qualquer coisa esta sempre a um toque do topo, sem procurar.
        *
        * No primeiro dia nao ha sequencia nem contas que mostrar — um por cento
        * de nada nao e uma medida —, e o cartao de arranque ocupa esse lugar.
        */}
      {primeiroDia ? null : (
        <StreakCard
          stats={model.streak}
          light={[
            { icon: 'hidratacao', tone: 'blue', label: t('Água'), onClick: drink },
            {
              icon: 'refeicoes', tone: 'green', label: t('Refeição'),
              onClick: () => navigate('/alimentacao', { state: { registar: true } }),
            },
            { icon: 'treinos', tone: 'coral', label: t('Treino'), onClick: () => setLogging({}) },
            { icon: 'sono', tone: 'violet', label: t('Sono'), onClick: () => navigate('/sono') },
          ]}
          onOpen={openRewards}
          onShare={() => setShare(streakCard(model.streak, preferences.flame))}
        />
      )}
      <TeamToday />
      {primeiroDia ? (
        <>
          <QuickActions
            actions={[
              { icon: 'treinos', tone: 'coral', label: t('Treinei'), onClick: () => setLogging({}) },
              { icon: 'hidratacao', tone: 'blue', label: t('Água'), onClick: drink },
              {
                icon: 'refeicoes', tone: 'green', label: t('Refeição'),
                onClick: () => navigate('/alimentacao', { state: { registar: true } }),
              },
              {
                icon: 'corrida', tone: 'teal', label: t('Correr'),
                onClick: () => navigate('/atividade/preparar/run'),
              },
              { icon: 'sono', tone: 'violet', label: t('Sono'), onClick: () => navigate('/sono') },
            ]}
          />
          <FirstRunCard name={model.user?.name ?? null} />
        </>
      ) : (
        <>
          <DayTiles
            model={model}
            onOpenWorkout={openWorkout}
            onLogWorkout={(workout) => setLogging(workout ? { workout } : {})}
            onDrink={drink}
          />
          <WeekCard />
          <SummaryCard model={model} />
          <HabitsSection
            model={model}
            onTap={(habitId) => {
              const item = model.habits.find((entry) => entry.habit.id === habitId);
              if (!item || proof.tapped(item.habit, model.date, item.done)) return;
              tap(() => {
                advanceHabit(repos, habitId, model.date);
                // Only the repetition that reaches the target counts as finishing.
                return !item.done && item.value + 1 >= Math.max(1, item.habit.target);
              });
            }}
            onFill={(habitId) => tap(() => {
              setHabitDone(repos, habitId, model.date, true);
              return true;
            })}
          />
          <TasksSection
            model={model}
            onTap={(taskId) => {
              const task = model.tasks.find((entry) => entry.id === taskId);
              const done = task?.status === 'done';
              if (!task || proof.tapped(task, model.date, done)) return;
              tap(() => { toggleTask(repos, taskId); return !done; });
            }}
          />
          <section>
            <SectionHeader title={t('Missões da semana')} actionLabel={t('Conquistas')} onAction={openRewards} />
            <MissionsCard rewards={model.rewards} onOpen={openRewards} />
          </section>
          <GoalsSection model={model} />
          <TrainingSection model={model} />
          <UpcomingSection model={model} />
        </>
      )}
      {primeiroDia ? null : <TeamPrompt />}
      <BackupNudge />
      {/* No primeiro dia, "como esta o meu dia?" e uma pergunta sobre nada.
          As perguntas de arranque pedem a PACE que crie o que ainda nao ha. */}
      <AskPace questions={primeiroDia ? [
        t('Organiza-me a semana'),
        t('Cria-me um treino para começar'),
        t('Que hábitos fazem sentido para mim?'),
      ] : [
        t('Como está o meu dia?'),
        t('O que me falta fazer hoje?'),
        t('Organiza-me o resto do dia'),
      ]} />
    </Screen>
    {logging ? <QuickLogSheet workout={logging.workout} onClose={() => setLogging(null)} /> : null}
    {proof.sheet}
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
        aria-label={t('Ver perfil')}
        onClick={() => navigate('/perfil')}
      >
        <Avatar name={model.user?.name ?? ''} avatar={model.user?.avatar} size={44} />
      </button>
    </header>
  );
}

function headline(model: TodayModel): string {
  const { summary } = model;
  if (summary.isPerfectDay) return t('Dia perfeito.');
  if (summary.essentialTotal > 0) {
    const left = summary.essentialTotal - summary.essentialCompleted;
    return left === 1 ? t('Falta 1 essencial.') : t('Faltam {0} essenciais.', left);
  }
  if (summary.score >= 0.6) return t('No teu ritmo.');
  if (summary.score > 0) return t('Já começaste.');
  return t('Um passo de cada vez.');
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
          sublabel={t('hoje')}
          ariaLabel={t('Progresso de hoje: {0}', format.percent(s.score))}
        />
        <div className="copy">
          <p className="t-h2">{headline(model)}</p>
          <p className="t-sm muted">
            {total === 0
              ? t('Ainda não há nada planeado para hoje.')
              : t('{0} de {1} itens concluídos.', done, total)}
          </p>
          {s.essentialTotal > 0 ? (
            <div style={{ marginTop: '0.75rem' }}>
              <span className="streak-pill">
                <Icon name="star" />
                <span>
                  {tx('{0}/{1} essenciais', s.essentialCompleted, s.essentialTotal)}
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
        title={t('Hábitos')}
        actionLabel={model.habits.length ? `${done}/${model.habits.length}` : undefined}
      />
      {model.habits.length === 0 ? (
        <EmptyState
          icon="repeat"
          title={t('Sem hábitos para hoje')}
          body={t('Beber água, ler, alongar: o que quiseres repetir. Depois dás-lo por feito aqui, com um toque no círculo.')}
          actionLabel={t('Criar hábito')}
          onAction={() => navigate('/agenda?criar=habito')}
        />
      ) : (
        <>
          {done === 0 ? (
            <p className="t-sm muted hint-line">{t('Toca no círculo para dares um hábito por feito.')}</p>
          ) : null}
          <Card variant="flush">
            <Rows>
              {model.habits.map((item) => (
                <div key={item.habit.id} className="row-item" data-done={String(item.done)}>
                  <button
                    type="button"
                    className="tick"
                    aria-pressed={item.done}
                    aria-label={item.done ? t('Desmarcar {0}', item.habit.title) : t('Registar {0}', item.habit.title)}
                    onClick={() => onTap(item.habit.id)}
                  >
                    <Icon name="check" />
                  </button>
                  <span className="grow">
                    <span className="title">
                      {item.habit.title}
                      {item.habit.essential ? (
                        <i className="essential-dot" aria-label={t('essencial')} />
                      ) : null}
                    </span>
                    <span className="sub">
                      {habitLine(item)}
                    </span>
                    {item.ratio > 0 && item.ratio < 1 ? (
                      <span className="row-meter" aria-hidden="true">
                        <i style={{ width: `${Math.round(item.ratio * 100)}%` }} />
                      </span>
                    ) : null}
                  </span>
                  {/* Eight taps to log eight glasses is a chore. One tap here
                      fills the whole target. */}
                  {item.habit.target > 1 && !item.done && !proofOf(item.habit) ? (
                    <button
                      type="button"
                      className="fill-all"
                      onClick={() => onFill(item.habit.id)}
                      aria-label={t('Concluir tudo: {0}', item.habit.title)}
                    >
                      {t('Tudo')}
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

/** O registo que falta, dito onde se ia tocar. */
function waitingFor(item: Parameters<typeof proofOf>[0], done: boolean): string | null {
  const kind = done ? null : proofOf(item);
  return kind && PROOF_HINT[kind];
}

function habitLine({ habit, value, done }: TodayModel['habits'][number]): string {
  const waiting = waitingFor(habit, done);
  const where = habit.kind === 'check'
    ? habit.timeOfDay ?? (waiting ? null : t('Hoje'))
    : `${value} / ${habit.target}${habit.unit ? ` ${habit.unit}` : ''}`;
  return [where, waiting].filter(Boolean).join(' · ');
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
      <SectionHeader title={t('Tarefas')} actionLabel={`${done}/${model.tasks.length}`} />
      <Card variant="flush">
        <Rows>
          {model.tasks.map((task) => (
            <Row
              key={task.id}
              tick
              done={task.status === 'done'}
              title={task.title}
              sub={[task.time, waitingFor(task, task.status === 'done')].filter(Boolean).join(' · ') || null}
              trail={task.essential ? '★' : null}
              onClick={() => onTap(task.id)}
            />
          ))}
        </Rows>
      </Card>
    </section>
  );
}

/** O próximo treino e os últimos. O de hoje já está nos blocos do dia. */
function TrainingSection({ model }: { model: TodayModel }): ReactElement | null {
  const navigate = useNavigate();
  const { next, recent, stats } = model.training;
  if (!next && recent.length === 0) return null;

  return (
    <section>
      <SectionHeader title={t('Treinos')} actionLabel={t('Ver tudo')} onAction={() => navigate('/treino')} />
      <Card variant="flush">
        <Rows>
          {next ? (
            <Row
              icon="calendar"
              title={next.workout?.title ?? t('Treino')}
              sub={t('Próximo treino')}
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
              title={t('Frequência')}
              sub={t('{0} esta semana · {1}/semana', stats.last7, stats.perWeek)}
              chevron
              onClick={() => navigate('/treino')}
            />
          ) : null}
        </Rows>
      </Card>
    </section>
  );
}

/** As metas que já se vêem nos blocos do dia, e por isso não se repetem aqui. */
const ON_TILES = ['calories', 'water'];

/**
 * Como vão as metas.
 *
 * Vivem nas suas áreas, mas o avanço delas é daqui: uma meta que é preciso ir
 * procurar é uma meta que se esquece.
 */
function GoalsSection({ model }: { model: TodayModel }): ReactElement | null {
  const navigate = useNavigate();
  const rows = [
    ...model.activityGoals.map((item) => ({
      id: item.goal.id, title: item.goal.title || describeGoal(item.goal, model.preferences.distanceUnit),
      ratio: item.ratio, complete: item.complete, known: true, tone: 'teal', path: '/atividade',
    })),
    ...model.nutritionGoals
      .filter(({ goal }) => goal.period !== 'day' || !ON_TILES.includes(goal.metric))
      .map((item) => ({
        id: item.goal.id, title: item.goal.title || describeNutritionGoal(item.goal),
        ratio: item.ratio, complete: item.complete, known: item.current !== null, tone: 'green', path: '/alimentacao',
      })),
  ];
  if (rows.length === 0) return null;

  return (
    <section>
      <SectionHeader title={t('As tuas metas')} />
      <div className="stack stack-3">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className="goal-card"
            data-tone={row.tone}
            data-complete={String(row.complete)}
            onClick={() => navigate(row.path)}
          >
            <div className="row row-between">
              <span className="title">{row.title}</span>
              <span className="t-num">{row.known ? `${Math.round(row.ratio * 100)}%` : '—'}</span>
            </div>
            <ProgressBar ratio={row.ratio} />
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
      <SectionHeader title={t('Próximos eventos')} />
      <Card variant="flush">
        <Rows>
          {model.upcoming.map(({ occurrence, dayOffset }) => (
            <Row
              key={`${occurrence.event.id}-${occurrence.date}`}
              icon="calendar"
              hue={occurrence.event.category}
              title={occurrence.event.title}
              sub={[
                dayOffset === 0 ? t('Hoje') : dayOffset === 1 ? t('Amanhã') : mediumDate(occurrence.date),
                EVENT_CATEGORY_LABELS[occurrence.event.category],
              ].join(' · ')}
              trail={
                occurrence.startMinutes != null
                  ? fromMinutes(occurrence.startMinutes)
                  : t('dia inteiro')
              }
            />
          ))}
        </Rows>
      </Card>
    </section>
  );
}
