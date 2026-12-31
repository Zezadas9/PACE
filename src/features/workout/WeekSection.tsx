/**
 * A semana: que treino é em cada dia.
 *
 * Sete linhas, de segunda a domingo. Tocar num dia abre-o para escolher os
 * treinos desse dia da semana.
 */

import { useMemo, useState, type ReactElement } from 'react';
import type { DayKey } from '../../core/types';
import { addDaysToKey, longDate, mediumDate, todayKey } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { workoutFacts, workoutKind } from '../../domain/sport';
import { setWorkoutDay, trainingWeek, type DayTraining, type TrainingDay } from '../../services/trainingWeek';
import { calendar } from '../../i18n/calendar';
import { useApp, useFeedback, usePreferences, useStoreVersion } from '../../app/providers/appContext';
import { Icon } from '../../ui/Icon';
import { Button, Card, IconButton } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { GlyphMark, glyphOfSport } from '../../ui/sportGlyph';
import { Switch } from '../../ui/Switch';
import { t } from '../../i18n';

const STATES: Record<DayTraining['state'], string | null> = {
  done: t('Feito'), running: t('A decorrer'), planned: null, missed: t('Ficou por fazer'),
};

/** Quantas semanas se pode andar para cada lado. */
const REACH = 8;

function weekTitle(offset: number, first: DayKey): string {
  if (offset === 0) return t('Esta semana');
  if (offset === 1) return t('Próxima semana');
  if (offset === -1) return t('Semana passada');
  return t('Semana de {0}', mediumDate(first));
}

export function WeekSection(): ReactElement {
  const { repos } = useApp();
  const version = useStoreVersion();
  const today = todayKey();
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<DayKey | null>(null);
  const days = useMemo(
    () => trainingWeek(repos, addDaysToKey(today, offset * 7), today), [repos, version, today, offset],
  );
  const chosen = days.find((day) => day.date === open) ?? null;

  return (
    <section>
      <div className="section-head week-head">
        <h2 className="t-h2" aria-live="polite">{weekTitle(offset, days[0]!.date)}</h2>
        <span className="week-arrows">
          <IconButton
            icon="chevronLeft" label={t('Semana anterior')} hidden={offset <= -REACH}
            onClick={() => setOffset(offset - 1)}
          />
          <IconButton
            icon="chevron" label={t('Semana seguinte')} hidden={offset >= REACH} onClick={() => setOffset(offset + 1)}
          />
        </span>
      </div>
      <Card variant="flush">
        <ul className="train-week">
          {days.map((day) => <li key={day.date}><DayRow day={day} onOpen={() => setOpen(day.date)} /></li>)}
        </ul>
      </Card>
      {chosen ? <DaySheet day={chosen} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

function DayRow({ day, onOpen }: { day: TrainingDay; onOpen: () => void }): ReactElement {
  const { distanceUnit } = usePreferences();
  return (
    <button
      type="button" className="train-day" data-today={String(day.isToday)} data-empty={String(day.items.length === 0)}
      onClick={onOpen}
    >
      <span className="train-date">
        <b>{calendar().weekdaysShort[day.weekday]}</b>
        <span>{Number(day.date.slice(8))}</span>
      </span>
      <span className="train-items">
        {day.items.map((item) => (
          <span className="train-item" key={item.key} data-state={item.state}>
            <GlyphMark glyph={glyphOfSport(item.sport)} size={30} />
            <span className="grow">
              <span className="title">{item.title}</span>
              <span className="sub">{[
                STATES[item.state],
                item.distanceM ? format.distance(item.distanceM, distanceUnit) : null,
                // Numa corrida, a distância e o ritmo já dizem o tempo.
                item.distanceM && item.paceSecPerKm ? format.pace(item.paceSecPerKm, distanceUnit)
                  : item.minutes ? `${item.minutes} min` : null,
              ].filter(Boolean).join(' · ')}</span>
            </span>
            {item.state === 'done' ? <i><Icon name="check" /></i> : null}
          </span>
        ))}
        {day.items.length === 0 ? <span className="train-rest">{t('Descanso')}</span> : null}
      </span>
    </button>
  );
}

function DaySheet({ day, onClose }: { day: TrainingDay; onClose: () => void }): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const version = useStoreVersion();
  const workouts = useMemo(() => repos.workouts.where((workout) => !workout.archived), [repos, version]);

  return (
    <Sheet
      title={longDate(day.date)} subtitle={t('Que treinos fazes neste dia da semana?')} onClose={onClose}
      footer={<Button variant="primary" block label={t('Pronto')} onClick={onClose} />}
    >
      {workouts.length > 0 ? (
        <div className="stack stack-3">
          {workouts.map((workout) => (
            <Switch
              key={workout.id} title={workout.title}
              subtitle={[
                workoutKind(workout), ...workoutFacts(workout.blocks.length, workout.estimatedMin),
              ].join(' · ')}
              checked={workout.weekdays.includes(day.weekday)}
              onChange={(on) => { setWorkoutDay(repos, workout, day.weekday, on); feedback.touch(); }}
            />
          ))}
          <p className="t-sm muted">{t('O que escolheres aqui vale para todas as semanas.')}</p>
        </div>
      ) : <p className="t-sm muted">{t('Ainda não tens planos de treino. Cria o primeiro com o botão +.')}</p>}
    </Sheet>
  );
}
