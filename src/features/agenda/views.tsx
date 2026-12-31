/** The four agenda scales. Each receives a ready-made view-model. */

import type { ReactElement } from 'react';
import { MONTHS_LONG } from '../../core/utils/date';
import type { DayKey } from '../../core/types';
import { Card } from '../../ui/primitives';
import { MonthGrid, WeekStrip, YearGrid } from '../../ui/calendar';
import type {
  MonthAgenda, WeekAgenda, YearAgenda,
} from '../../services/agenda';
import { t, tx } from '../../i18n';

export function WeekView({
  week, selected, onSelect,
}: {
  week: WeekAgenda;
  selected: DayKey;
  onSelect: (date: DayKey) => void;
}): ReactElement {
  return (
    <div className="stack stack-5">
      <WeekStrip days={week.days} selected={selected} onSelect={onSelect} />
      <Card variant="flush">
        <div className="rows">
          {week.days.map((day) => (
            <button
              key={day.date}
              type="button"
              className="row-item"
              onClick={() => onSelect(day.date)}
            >
              <span className="agenda-time">{day.label}{day.day}</span>
              <span className="grow">
                <span className="title">{describeCounts(day)}</span>
                <span className="sub">
                  {day.isPerfectDay
                    ? t('Dia perfeito')
                    : day.essentialTotal > 0
                      ? t('{0} essenciais', day.essentialTotal)
                      : t('Sem essenciais')}
                </span>
              </span>
              <span className="trail" data-state={day.state}>
                {day.state === 'perfect' ? '🔥' : `${Math.round(day.score * 100)}%`}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}

function describeCounts(day: {
  eventCount: number;
  taskCount: number;
  habitCount: number;
}): string {
  const parts: string[] = [];
  if (day.eventCount) parts.push(day.eventCount === 1 ? t('1 evento') : t('{0} eventos', day.eventCount));
  if (day.taskCount) parts.push(day.taskCount === 1 ? t('1 tarefa') : t('{0} tarefas', day.taskCount));
  if (day.habitCount) parts.push(day.habitCount === 1 ? t('1 hábito') : t('{0} hábitos', day.habitCount));
  return parts.length > 0 ? parts.join(' · ') : t('Nada marcado');
}

export function MonthView({
  month, selected, onSelect,
}: {
  month: MonthAgenda;
  selected: DayKey;
  onSelect: (date: DayKey) => void;
}): ReactElement {
  return (
    <div className="stack stack-5">
      <MonthGrid weeks={month.weeks} selected={selected} onSelect={onSelect} />
      <Card variant="quiet">
        <div className="row row-between">
          <span className="t-sm muted">
            {MONTHS_LONG[month.month]} · {month.perfectDays === 1
              ? t('1 dia perfeito') : t('{0} dias perfeitos', month.perfectDays)}
          </span>
          <span className="legend" aria-hidden="true">
            <i className="mark mark-event" />{' '}{tx('evento{0} tarefa{1} hábito', <i className="mark mark-task" />, <i className="mark mark-habit" />)}
          </span>
        </div>
      </Card>
    </div>
  );
}

export function YearView({
  year, onSelectMonth,
}: {
  year: YearAgenda;
  onSelectMonth: (anchor: DayKey) => void;
}): ReactElement {
  return (
    <div className="stack stack-5">
      <Card variant="quiet">
        <div className="grid-2">
          <div className="metric">
            <div className="value">{year.perfectDays}</div>
            <div className="label">{t('Dias perfeitos')}</div>
          </div>
          <div className="metric">
            <div className="value">{year.activeDays}</div>
            <div className="label">{t('Dias com essenciais')}</div>
          </div>
        </div>
      </Card>
      <YearGrid months={year.months} onSelectMonth={onSelectMonth} />
    </div>
  );
}
