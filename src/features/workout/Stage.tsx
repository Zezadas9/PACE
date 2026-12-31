/**
 * O palco: o exercício, em grande.
 *
 * O mesmo sítio para os três momentos de uma série — preparar, fazer e
 * descansar — para os olhos não terem de procurar. No descanso já mostra o que
 * vem a seguir: é quando há tempo para ver como se faz.
 */

import { useState, type ReactElement, type ReactNode } from 'react';
import { countSignal } from '../../domain/guidance';
import { moveFor } from '../../domain/moves/catalog';
import { useFeedback } from '../../app/providers/appContext';
import { Icon } from '../../ui/Icon';
import { MoveFigure } from '../../ui/MoveFigure';
import { GlyphMark, type Glyph } from '../../ui/sportGlyph';
import { tintVars, type Tint } from '../../ui/tints';
import { clock } from './useTicker';
import { useCountdown } from './useCountdown';
import { t } from '../../i18n';

export interface StageExercise {
  name: string;
  bodyweight: boolean;
  /** "12 reps · 20 kg", "40 s". */
  target: string;
  /** Onde vai: "Exercício 2 de 6". */
  place: string;
  sets: ReadonlyArray<boolean>;
}

const MORE_REST_SEC = 15;

export function Stage({ exercise, glyph, tint, mode, onHow, children }: {
  exercise: StageExercise;
  /** O desenho do desporto, para os exercícios que não têm figura. */
  glyph: Glyph;
  tint: Tint;
  mode: 'work' | 'ready' | 'rest';
  onHow: () => void;
  /** O relógio, por cima da figura. */
  children?: ReactNode;
}): ReactElement {
  const move = moveFor(exercise.name, exercise.bodyweight);
  const next = exercise.sets.findIndex((done) => !done);

  return (
    <section className="stage" data-mode={mode} style={tintVars(tint)}>
      <div className="stage-top">
        <span className="t-eyebrow">{mode === 'rest' ? t('A seguir') : exercise.place}</span>
        <button type="button" className="stage-how" onClick={onHow}>
          <Icon name="play" size={14} />{' '}{t('Como se faz')}
        </button>
      </div>
      <button type="button" className="stage-art" onClick={onHow} aria-label={t('Como se faz: {0}', exercise.name)}>
        {move ? <MoveFigure figure={move.figure} /> : <GlyphMark glyph={glyph} size={116} />}
      </button>
      {children}
      <div className="stage-text">
        <h1>{exercise.name}</h1>
        <p>{exercise.target}</p>
        <div className="set-dots" role="img" aria-label={t('Série {0} de {1}', Math.max(0, next) + 1, exercise.sets.length)}>
          {exercise.sets.map((done, index) => (
            <i key={index} data-state={done ? 'done' : index === next ? 'now' : 'todo'} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** A preparação e o descanso acabam da mesma maneira: três apitos, e começa. */
export function Countdown({ seconds, resting, onAnnounce, onDone }: {
  seconds: number;
  resting: boolean;
  /** Chegou a altura de dizer o que vem a seguir. */
  onAnnounce: () => void;
  onDone: () => void;
}): ReactElement {
  const feedback = useFeedback();
  const { left, add, finish } = useCountdown({
    seconds,
    onSecond: (now) => {
      const signal = countSignal(now, seconds, resting);
      if (signal === 'count') feedback.beep('count');
      if (signal === 'next') onAnnounce();
    },
    onDone: () => { feedback.beep('go'); onDone(); },
  });

  if (!resting) {
    return (
      <div className="stage-count" role="timer" aria-label={t('Começa em {0}', left)}>
        <span className="t-eyebrow">{t('Prepara-te')}</span>
        <b key={left} data-hot={String(left <= 3)}>{left}</b>
        <button type="button" onClick={finish}>{t('Começar já')}</button>
      </div>
    );
  }
  return (
    <div className="stage-rest">
      <div className="stage-rest-clock" role="timer" aria-label={t('Descanso')}>
        <span className="t-eyebrow">{t('Descanso')}</span>
        <b className="t-num" key={left <= 3 ? left : 'rest'} data-hot={String(left <= 3)}>{clock(left)}</b>
      </div>
      <div className="stage-rest-bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, (left / seconds) * 100)}%` }} />
      </div>
      <div className="stage-rest-actions">
        <button type="button" onClick={() => add(MORE_REST_SEC)}>+{MORE_REST_SEC} s</button>
        <button type="button" onClick={finish}>{t('Saltar')}</button>
      </div>
    </div>
  );
}

/** Uma série por tempo: o relógio anda sozinho e, no fim, a série fica feita. */
export function WorkClock({ seconds, onDone }: {
  seconds: number;
  onDone: () => void;
}): ReactElement {
  const feedback = useFeedback();
  const [paused, setPaused] = useState(false);
  const { left } = useCountdown({
    seconds, running: !paused, onDone: () => { feedback.beep('end'); onDone(); },
  });
  return (
    <div className="work-clock">
      <span className="t-num" role="timer" aria-label={t('Tempo que falta')}>{clock(left)}</span>
      <button
        type="button" aria-label={paused ? t('Continuar') : t('Pausar')}
        onClick={() => setPaused((value) => !value)}
      >
        <Icon name={paused ? 'play' : 'pause'} size={22} />
      </button>
      <i aria-hidden="true" style={{ width: `${(left / seconds) * 100}%` }} />
    </div>
  );
}
