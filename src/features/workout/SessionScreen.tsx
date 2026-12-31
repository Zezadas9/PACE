/**
 * The live session runner.
 *
 * One decision at a time: the exercise you are on, the set you are on, and one
 * button. Everything else is either a glance (elapsed, progress) or one tap
 * away. It gets its own route without the tab bar, because mid-set is the worst
 * possible moment to accidentally navigate away.
 *
 * A voz diz o que vem a seguir, três apitos avisam que está quase, e as séries
 * por tempo contam-se sozinhas — para o telemóvel poder ficar no chão entre
 * séries.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { hasSections, WORKOUT_SECTION_LABELS } from '../../core/constants';
import type { Workout, WorkoutSession } from '../../core/types';
import * as training from '../../domain/training';
import {
  READY_SEC, WORKOUT_DONE_CUE, nextCue, restCue, setCue, type SetInfo,
} from '../../domain/guidance';
import { moveFor, wantsLoad } from '../../domain/moves/catalog';
import {
  activeSession, completeNextSet, discardSession, logSet,
} from '../../services/training';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import type { Repositories } from '../../data/repositories';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/data';
import { Button } from '../../ui/primitives';
import { SessionSummarySheet } from './SessionSummarySheet';
import { ExerciseSheet } from './ExerciseSheet';
import { Countdown, Stage, WorkClock, type StageExercise } from './Stage';
import { clock, useTicker } from './useTicker';
import { useVoice } from '../guidance/useVoice';
import { useWakeLock } from '../guidance/useWakeLock';
import { sportOf, workoutKind } from '../../domain/sport';
import { MoveFigure } from '../../ui/MoveFigure';
import { GlyphMark, glyphOfSport, workoutGlyph } from '../../ui/sportGlyph';
import { tintOf } from '../../ui/tints';
import type { DoneInfo } from '../rewards/DoneSheet';
import { MusicButton } from '../music/MusicButton';
import { setWorkoutPlaylist } from '../../services/music';
import { comma, t, tx } from '../../i18n';

type NextSet = NonNullable<ReturnType<typeof training.nextSet>>;

/**
 * Em que momento da série se está.
 *
 * `waiting` é uma série por tempo à espera de um toque: quem volta a um treino
 * a meio não pode encontrar o relógio já a andar.
 */
type Phase =
  | { kind: 'ready' | 'rest'; seconds: number; key: number }
  | { kind: 'work' | 'waiting' };

/** Conta-se por tempo quando não há repetições a cumprir. */
const isTimed = (next: NextSet): boolean =>
  next.block.durationSec != null && next.block.reps == null;

/** "12 reps · 20 kg", "40 s", "2 min". */
function targetText(next: NextSet): string {
  const reps = next.set.reps ?? next.block.reps;
  const seconds = next.set.durationSec ?? next.block.durationSec;
  const load = next.set.loadKg ?? next.block.loadKg;
  const amount = reps != null ? t('{0} reps', reps)
    : seconds == null ? null
      : seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`;
  return [amount, load ? `${comma(String(load))} kg` : null].filter(Boolean).join(' · ')
    || t('Ao teu ritmo');
}

/** O que a voz precisa de saber sobre uma série. */
function setInfo(
  repos: Repositories,
  session: WorkoutSession,
  workout: Workout | null,
  next: NextSet,
): SetInfo {
  return {
    exercise: repos.exercises.byId(next.block.exerciseId)?.name ?? t('Exercício'),
    // So se diz a seccao quando ela muda alguma coisa: "aquecimento" ajuda,
    // repetir o nome da parte principal antes de cada serie e ruido.
    section: workout && hasSections(workout.type) && next.block.section !== 'main'
      ? WORKOUT_SECTION_LABELS[next.block.section]
      : null,
    setIndex: next.set.setIndex,
    setsTotal: training.setsFor(session, next.block).length,
    reps: next.set.reps ?? next.block.reps ?? null,
    durationSec: next.set.durationSec ?? next.block.durationSec ?? null,
    loadKg: next.set.loadKg ?? next.block.loadKg ?? null,
  };
}

export function SessionScreen(): ReactElement {
  const { repos, platform } = useApp();
  const feedback = useFeedback();
  const { confirm } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const voice = useVoice();

  const [phase, setPhase] = useState<Phase>({ kind: 'work' });
  const [finishing, setFinishing] = useState(false);
  const [showing, setShowing] = useState<{ name: string; bodyweight: boolean; note: string | null } | null>(null);

  const session = useMemo(() => activeSession(repos), [repos, version]);
  const workout = useMemo(
    () => (session?.workoutId ? repos.workouts.byId(session.workoutId) : null),
    [repos, session, version],
  );

  const now = useTicker(!!session && !finishing);
  useWakeLock(!!session && !finishing);

  const progress = useMemo(
    () => (session ? training.sessionProgress(session, workout) : null),
    [session, workout, version],
  );
  const current = useMemo(
    () => (session ? training.nextSet(session, workout) : null),
    [session, workout, version],
  );

  // Uma aula de dança ou um jogo de ténis não têm séries: têm tempo.
  const free = progress?.setsTotal === 0;

  // Uma chave nova por contagem: dois descansos de 60 s seguidos são dois
  // descansos, e o segundo tem de recomeçar do início.
  const count = useCallback((kind: 'ready' | 'rest', seconds: number) => {
    setPhase((before) => ({ kind, seconds, key: 'key' in before ? before.key + 1 : Date.now() }));
  }, []);

  // A primeira frase e os primeiros apitos, só num treino acabado de começar.
  // Voltar a um treino a meio não o anuncia de novo.
  const announced = useRef(false);
  useEffect(() => {
    if (announced.current || !session || !current) return;
    announced.current = true;
    if ((progress?.setsCompleted ?? 0) === 0) {
      voice.say(setCue(setInfo(repos, session, workout, current)));
      count('ready', READY_SEC);
    } else if (isTimed(current)) {
      setPhase({ kind: 'waiting' });
    }
  }, [repos, session, workout, current, progress, voice, count]);

  const complete = useCallback(() => {
    if (!session || !current) return;
    completeNextSet(repos, session.id);

    // Rest only makes sense when there is something left to rest before.
    const updated = repos.workoutSessions.byId(session.id) ?? session;
    const after = training.nextSet(updated, workout);
    const rest = current.block.restSec ?? 0;

    // Only the set that ends the workout makes a sound; the rest are felt.
    if (after) feedback.touch('medium');
    else feedback.play('workout');

    if (!after) {
      setPhase({ kind: 'work' });
      voice.say(WORKOUT_DONE_CUE, true);
      return;
    }
    const info = setInfo(repos, updated, workout, after);
    if (rest > 0) {
      count('rest', rest);
      voice.say(restCue(rest, info), true);
      return;
    }
    voice.say(setCue(info), true);
    // Sem descanso, a contagem é o tempo de mudar de exercício. Entre duas
    // séries do mesmo, contadas à mão, não há nada para preparar.
    if (after.block.id !== current.block.id || isTimed(after)) count('ready', READY_SEC);
    else setPhase({ kind: 'work' });
  }, [repos, session, current, workout, feedback, voice, count]);

  const announce = useCallback(() => {
    const latest = repos.workoutSessions.byId(session?.id ?? '');
    const next = latest ? training.nextSet(latest, workout) : null;
    if (latest && next) voice.say(nextCue(setInfo(repos, latest, workout, next)), true);
  }, [repos, session?.id, workout, voice]);

  const leave = useCallback(async () => {
    if (!session) { navigate('/treino', { replace: true }); return; }
    const ok = await confirm({
      title: t('Sair do treino?'),
      body: free
        ? t('O tempo que já contou perde-se e o treino volta a ficar por fazer.')
        : t('As séries que já registaste são apagadas e o treino volta a ficar por fazer.'),
      confirmLabel: t('Sair'),
      danger: true,
    });
    if (!ok) return;
    platform.voice.cancel();
    discardSession(repos, session.id);
    navigate('/treino', { replace: true });
  }, [confirm, navigate, repos, platform, session, free]);

  if (!session) {
    return (
      <div className="screen session-screen">
        <div className="day-empty">
          <p className="t-h2">{t('Nenhum treino a decorrer')}</p>
          <Button variant="outline" label={t('Voltar')} onClick={() => navigate('/treino')} />
        </div>
      </div>
    );
  }

  const elapsed = training.elapsedSeconds(session, now);
  const finished = current === null;
  const sport = workout ? sportOf(workout) : 'generic';
  const tint = tintOf(sport);
  const counting = phase.kind === 'ready' || phase.kind === 'rest';

  const exercise = current ? repos.exercises.byId(current.block.exerciseId) : null;
  const stage: StageExercise | null = current ? {
    name: exercise?.name ?? t('Exercício'),
    bodyweight: !(current.set.loadKg ?? current.block.loadKg),
    target: targetText(current),
    place: [
      workout && hasSections(workout.type) && current.block.section !== 'main'
        ? WORKOUT_SECTION_LABELS[current.block.section] : null,
      t('Exercício {0} de {1}', current.blockIndex + 1, workout?.blocks.length ?? 1),
    ].filter(Boolean).join(' · '),
    sets: training.setsFor(session, current.block).map((set) => set.completed),
  } : null;

  return (
    <div className="screen session-screen" data-state="entering">
      <header className="session-top">
        <button type="button" className="btn-icon" aria-label={t('Sair')} onClick={() => void leave()}>
          <Icon name="close" />
        </button>
        <div className="session-title">
          <span className="t-eyebrow">{workout ? workoutKind(workout) : t('Treino')}</span>
          <span className="t-h2">{workout?.title ?? t('Treino')}</span>
        </div>
        {free ? null : <span className="session-clock t-num">{clock(elapsed)}</span>}
        {voice.supported && !free ? (
          <button
            type="button"
            className="btn-icon"
            aria-label={voice.on ? t('Desligar a voz') : t('Ligar a voz')}
            aria-pressed={voice.on}
            onClick={voice.toggle}
          >
            <Icon name={voice.on ? 'volume' : 'volumeOff'} />
          </button>
        ) : null}
      </header>

      {free ? null : (
        <div
          className="segments" role="progressbar" aria-label={t('Séries feitas')}
          aria-valuemin={0} aria-valuemax={progress?.setsTotal ?? 0}
          aria-valuenow={progress?.setsCompleted ?? 0}
        >
          {(workout?.blocks ?? []).map((block) => {
            const sets = training.setsFor(session, block);
            const done = sets.filter((set) => set.completed).length;
            return (
              <span key={block.id} data-now={String(block.id === current?.block.id)}>
                <i style={{ width: `${(done / sets.length) * 100}%` }} />
              </span>
            );
          })}
        </div>
      )}

      {free ? (
        <FreeSession workout={workout} elapsedSec={elapsed} />
      ) : finished ? (
        <div className="session-done">
          <span className="glyph" aria-hidden="true"><Icon name="check" /></span>
          <p className="t-title">{t('Treino completo')}</p>
          <p className="t-sm muted">{tx('{0} · {1} séries', clock(elapsed), progress?.setsCompleted)}</p>
        </div>
      ) : stage && current ? (
        <>
          <Stage
            exercise={stage}
            glyph={workout ? workoutGlyph(workout) : glyphOfSport('generic')}
            tint={tint}
            mode={phase.kind === 'waiting' ? 'work' : phase.kind}
            onHow={() => setShowing({
              name: stage.name, bodyweight: stage.bodyweight, note: current.block.note,
            })}
          >
            {phase.kind === 'ready' || phase.kind === 'rest' ? (
              <Countdown
                key={phase.key}
                seconds={phase.seconds}
                resting={phase.kind === 'rest'}
                onAnnounce={announce}
                onDone={() => setPhase({ kind: 'work' })}
              />
            ) : phase.kind === 'work' && isTimed(current) ? (
              <WorkClock
                key={`${current.block.id}-${current.set.setIndex}`}
                seconds={current.set.durationSec ?? current.block.durationSec ?? 0}
                onDone={complete}
              />
            ) : null}
          </Stage>
          <SetEditor
            current={current}
            weighted={exercise?.isBodyweight !== true && wantsLoad(stage.name)}
            onEdit={(patch) =>
              logSet(repos, session.id, current.block.id, current.set.setIndex, patch)}
          />
          {current.block.note ? <p className="t-sm muted">{current.block.note}</p> : null}
        </>
      ) : null}

      <div className="session-actions">
        {finished ? (
          <Button variant="accent" block label={t('Terminar treino')} onClick={() => setFinishing(true)} />
        ) : phase.kind === 'waiting' ? (
          <Button variant="accent" block icon="play" label={t('Começar')} onClick={() => count('ready', 3)} />
        ) : counting ? null : (
          <Button variant="accent" block icon="check" label={t('Concluir série')} onClick={complete} />
        )}
      </div>

      {workout ? (
        <MusicButton
          playlistId={workout.playlistId ?? null}
          pickTitle={t('Música do treino')}
          onAttach={(id) => setWorkoutPlaylist(repos, workout.id, id)}
        />
      ) : null}

      <BlockList
        session={session} workout={workout} currentBlockId={current?.block.id ?? null}
        onShow={setShowing}
      />
      {finished ? null : (
        <Button variant="ghost" block label={t('Terminar agora')} onClick={() => setFinishing(true)} />
      )}

      {showing ? <ExerciseSheet {...showing} tint={tint} onClose={() => setShowing(null)} /> : null}

      {finishing ? (
        <SessionSummarySheet
          session={session}
          workout={workout}
          elapsedSec={elapsed}
          onClose={() => setFinishing(false)}
          onDone={() => {
            platform.voice.cancel();
            const done: DoneInfo = {
              title: workout?.title ?? t('Treino'),
              sport,
              minutes: Math.max(1, Math.round(elapsed / 60)),
              ref: { kind: 'treino', id: session.id },
            };
            navigate('/treino', { replace: true, state: { done } });
          }}
        />
      ) : null}
    </div>
  );
}

/** Um treino sem exercícios: o desporto, o relógio, e quanto falta se havia um tempo. */
function FreeSession({ workout, elapsedSec }: {
  workout: Workout | null;
  elapsedSec: number;
}): ReactElement {
  const goalMin = workout?.estimatedMin ?? null;
  const left = goalMin ? goalMin * 60 - elapsedSec : null;
  return (
    <div className="session-free">
      {workout ? <GlyphMark glyph={workoutGlyph(workout)} size={84} /> : null}
      <span className="live-value t-num">{clock(elapsedSec)}</span>
      {goalMin && left !== null ? (
        <div className="session-progress">
          <ProgressBar ratio={Math.min(1, elapsedSec / (goalMin * 60))} />
          <span className="t-sm muted-2 center">
            {left > 0 ? t('Faltam {0} para os {1} min', clock(left), goalMin) : t('Os {0} min já estão', goalMin)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Repetições e carga, editáveis no sítio: o que se planeou e o que se levantou
 * afastam-se a toda a hora, e obrigar a sair da série para o dizer é como os
 * registos deixam de ser verdade.
 */
function SetEditor({ current, weighted, onEdit }: {
  current: NextSet;
  /** Sem carga nenhuma no plano, a carga só aparece se a quiserem juntar. */
  weighted: boolean;
  onEdit: (patch: Partial<import('../../core/types').SetLog>) => void;
}): ReactElement | null {
  const [adding, setAdding] = useState(false);
  const timed = isTimed(current);
  const load = current.set.loadKg ?? current.block.loadKg;
  const showLoad = weighted || adding || load != null;
  if (timed && !showLoad) return null;

  return (
    <div className="set-editor">
      {timed ? null : (
        <Stepper
          label={t('Reps')} value={current.set.reps ?? current.block.reps ?? 0} step={1}
          onChange={(reps) => onEdit({ reps })}
        />
      )}
      {showLoad ? (
        <Stepper
          label={t('Carga')} unit="kg" value={load ?? 0} step={2.5}
          onChange={(loadKg) => onEdit({ loadKg })}
        />
      ) : (
        <button type="button" className="target target-add" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} />{' '}{t('Carga')}
        </button>
      )}
    </div>
  );
}

function Stepper({
  label, value, step, unit, onChange,
}: {
  label: string;
  value: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}): ReactElement {
  const bump = (delta: number): void => {
    const next = Math.max(0, Math.round((value + delta) * 100) / 100);
    onChange(next);
  };
  return (
    <div className="target">
      <span className="cell-label">{label}</span>
      <div className="stepper">
        <button type="button" aria-label={t('Menos {0}', label)} onClick={() => bump(-step)}>
          <Icon name="minus" />
        </button>
        <span className="value t-num">
          {value}
          {unit ? <span className="unit">{unit}</span> : null}
        </span>
        <button type="button" aria-label={t('Mais {0}', label)} onClick={() => bump(step)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

/** The rest of the plan, so the shape of the session is never a surprise. */
function BlockList({
  session, workout, currentBlockId, onShow,
}: {
  session: WorkoutSession;
  workout: Workout | null;
  currentBlockId: string | null;
  onShow: (exercise: { name: string; bodyweight: boolean; note: string | null }) => void;
}): ReactElement | null {
  const { repos } = useApp();
  if (!workout || workout.blocks.length === 0) return null;

  return (
    <ol className="session-blocks">
      {workout.blocks.map((block, index) => {
        const sets = training.setsFor(session, block);
        const done = sets.filter((set) => set.completed).length;
        const state = done === sets.length ? 'done' : block.id === currentBlockId ? 'current' : 'todo';
        const exercise = repos.exercises.byId(block.exerciseId);
        const name = exercise?.name ?? t('Exercício');
        const bodyweight = !block.loadKg;
        const move = moveFor(name, bodyweight);
        return (
          <li key={block.id}>
          <button
            type="button" className="session-block" data-state={state}
            aria-label={t('Como se faz: {0}', name)}
            onClick={() => onShow({ name, bodyweight, note: block.note })}
          >
            <span className="block-thumb" aria-hidden="true">
              {state === 'done' ? <Icon name="check" size={20} />
                : move ? <MoveFigure figure={move.figure} playing={false} floor={false} />
                  : index + 1}
            </span>
            <span className="grow">
              <span className="title">{name}</span>
              <span className="sub">
                {sets.length} x {block.reps ?? block.durationSec ?? '—'}
                {block.reps != null ? '' : 's'}
                {block.loadKg != null ? ` · ${block.loadKg} kg` : ''}
              </span>
            </span>
            <span className="trail t-num">{done}/{sets.length}</span>
          </button>
          </li>
        );
      })}
    </ol>
  );
}
