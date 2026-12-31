/**
 * "Já treinei."
 *
 * Desporto, tempo, como correu — três toques e está. É a porta de quem não quer
 * montar um plano nem marcar séries, e só vem dizer que foi jogar à bola.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SESSION_DIFFICULTY_OPTIONS } from '../../core/constants';
import type { DayKey, SessionDifficulty, Workout } from '../../core/types';
import { addDaysToKey, mediumDate, todayKey } from '../../core/utils/date';
import { sportOf, type SportId } from '../../domain/sport';
import {
  QUICK_DURATIONS, quickSports, saveQuickLog, savePlannedAsDone,
} from '../../services/quickLog';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { Chip, Button } from '../../ui/primitives';
import { Field, Input, Segmented } from '../../ui/form';
import { Sheet } from '../../ui/Sheet';
import { GlyphMark, glyphOfSport } from '../../ui/sportGlyph';
import type { DoneInfo } from './DoneSheet';
import { t } from '../../i18n';

const DAYS = [{ id: 'today' as const, label: t('Hoje') }, { id: 'yesterday' as const, label: t('Ontem') }];
const MAX_MINUTES = 600;

export function QuickLogSheet({ sport: preset, workout, date: fixed, onClose }: {
  /** Já escolhido antes de a folha abrir. */
  sport?: SportId;
  /** Um treino do plano, para dar por feito tal como está. */
  workout?: Workout;
  /** O dia, quando quem abre já o sabe. Sem ele, pergunta-se: hoje ou ontem. */
  date?: DayKey;
  onClose: () => void;
}): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const navigate = useNavigate();
  const location = useLocation();

  const sports = useMemo(() => quickSports(repos), [repos]);
  const [sportId, setSportId] = useState<SportId | null>(preset ?? null);
  const [minutes, setMinutes] = useState<number | null>(workout?.estimatedMin ?? 45);
  const [custom, setCustom] = useState(
    workout?.estimatedMin != null && !QUICK_DURATIONS.includes(workout.estimatedMin as never),
  );
  const [difficulty, setDifficulty] = useState<SessionDifficulty | null>(null);
  const [day, setDay] = useState<'today' | 'yesterday'>('today');

  const sport = sports.find((entry) => entry.id === sportId) ?? null;
  const ready = (workout != null || sport != null) && minutes != null && minutes > 0;

  const save = (): void => {
    if (!ready || minutes == null) return;
    const date = fixed ?? (day === 'today' ? todayKey() : addDaysToKey(todayKey(), -1));
    const log = { minutes, difficulty, date };
    let done: DoneInfo;
    if (workout) {
      const { id } = savePlannedAsDone(repos, workout.id, log);
      done = { title: workout.title, sport: sportOf(workout), minutes, ref: { kind: 'treino', id } };
    } else if (sport) {
      const ref = saveQuickLog(repos, { ...log, sport });
      done = { title: sport.label, sport: sport.id, minutes, ref };
    } else return;
    feedback.play('workout');
    onClose();
    // A folha de "feito" vive na moldura da aplicação e abre com este estado.
    navigate(location.pathname, { replace: true, state: { done } });
  };

  return (
    <Sheet
      title={workout ? t('Já fiz este treino') : t('O que fizeste?')}
      subtitle={workout?.title ?? (fixed && fixed !== todayKey() ? mediumDate(fixed) : undefined)}
      onClose={onClose}
      footer={<Button variant="primary" block label={t('Registar')} disabled={!ready} onClick={save} />}
    >
      <div className="stack stack-5">
        {workout ? null : (
          <div className="sport-grid" role="group" aria-label={t('Desporto')}>
            {sports.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="sport-tile"
                aria-pressed={entry.id === sportId}
                onClick={() => { setSportId(entry.id); feedback.touch(); }}
              >
                <GlyphMark glyph={glyphOfSport(entry.id)} size={34} />
                <span>{entry.label}</span>
              </button>
            ))}
          </div>
        )}

        <Field label={t('Quanto tempo?')}>
          <div className="chips">
            {QUICK_DURATIONS.map((value) => (
              <Chip
                key={value}
                label={value < 60 ? `${value} min` : value === 60 ? '1 h' : '1 h 30'}
                pressed={!custom && minutes === value}
                onClick={() => { setCustom(false); setMinutes(value); }}
              />
            ))}
            <Chip label={t('Outro')} pressed={custom} onClick={() => setCustom(true)} />
          </div>
          {custom ? (
            <Input
              type="number"
              inputMode="numeric"
              unit="min"
              value={minutes == null ? '' : String(minutes)}
              onChange={(raw) => {
                const value = Math.round(Number(raw));
                setMinutes(raw.trim() === '' || !Number.isFinite(value) || value < 1
                  ? null : Math.min(MAX_MINUTES, value));
              }}
            />
          ) : null}
        </Field>

        <Field label={t('Como correu?')}>
          <div className="chips">
            {SESSION_DIFFICULTY_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                pressed={difficulty === option.id}
                onClick={() => setDifficulty(difficulty === option.id ? null : option.id)}
              />
            ))}
          </div>
        </Field>

        {fixed ? null : (
          <Field label={t('Quando?')}>
            <Segmented ariaLabel={t('Quando')} value={day} options={DAYS} onChange={setDay} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}
