/**
 * O peso ao longo do tempo.
 *
 * O eixo é o calendário, e não a ordem das medições: três dias seguidos e um mês
 * sem se pesar não ocupam o mesmo espaço. Arrastar o dedo escolhe uma medição, e
 * o valor aparece por cima do gráfico, onde o dedo não o tapa.
 */

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import type { DayKey } from '../../core/types';
import { fromKey, shortDate } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { scaleOf } from '../../domain/body';
import { t } from '../../i18n';

export interface ChartPoint {
  date: DayKey;
  /** Já na unidade em que se mostra. */
  value: number;
}

/** Com mais do que isto, os pontos tocavam-se e a linha chega. */
const MAX_DOTS = 24;

export function WeightChart({ points, unit, selected, onSelect }: {
  points: ChartPoint[];
  unit: string;
  selected: DayKey | null;
  onSelect: (date: DayKey | null) => void;
}): ReactElement {
  const plot = useRef<HTMLDivElement>(null);
  const { min, max, ticks } = scaleOf(points.map((point) => point.value));
  const start = fromKey(points[0]!.date)!.getTime();
  const end = fromKey(points.at(-1)!.date)!.getTime();

  const placed = points.map((point) => ({
    ...point,
    x: end === start ? 50 : ((fromKey(point.date)!.getTime() - start) / (end - start)) * 100,
    y: (1 - (point.value - min) / (max - min)) * 100,
  }));
  const at = Math.max(0, placed.findIndex((point) => point.date === (selected ?? points.at(-1)!.date)));
  const current = placed[at]!;
  const last = placed.length - 1;

  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const box = plot.current!.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 100;
    const nearest = placed.reduce((best, point) => (Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best));
    onSelect(nearest.date);
  };
  const onKey = (event: KeyboardEvent): void => {
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect(placed[Math.min(last, Math.max(0, next))]!.date);
  };

  return (
    <div className="weight-chart">
      <div className="weight-plot">
        {ticks.map((tick) => (
          <span key={tick} className="weight-tick" style={{ top: `${(1 - (tick - min) / (max - min)) * 100}%` }}>
            {format.number(tick)}
          </span>
        ))}
        <div
          ref={plot} className="weight-area" tabIndex={0} role="slider"
          aria-label={t('Peso ao longo do tempo')} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at}
          aria-valuetext={`${shortDate(current.date)}: ${format.number(current.value)} ${unit}`}
          onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => onSelect(null)} onKeyDown={onKey}
          onBlur={() => onSelect(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {placed.length > 1 ? <polyline points={placed.map((point) => `${point.x},${point.y}`).join(' ')} /> : null}
          </svg>
          {selected ? <i className="weight-cross" style={{ left: `${current.x}%` }} /> : null}
          {placed.map((point, index) => (
            placed.length <= MAX_DOTS || index === at || index === last ? (
              <i
                key={point.date} className="weight-dot" data-on={String(index === at)}
                style={{ left: `${point.x}%`, top: `${point.y}%` } as CSSProperties}
              />
            ) : null
          ))}
        </div>
      </div>
      <div className="weight-dates" aria-hidden="true">
        <span>{shortDate(points[0]!.date)}</span>
        {last > 0 ? <span>{shortDate(points.at(-1)!.date)}</span> : null}
      </div>
    </div>
  );
}
