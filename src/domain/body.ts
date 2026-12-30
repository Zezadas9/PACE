/**
 * O peso ao longo do tempo.
 *
 * Só contas. Subir ou descer não é bom nem mau: quem sabe o que quer é a pessoa,
 * e por isso daqui sai uma diferença com sinal, e nunca um juízo.
 */

import type { DayKey } from '../core/types';
import { addDaysToKey } from '../core/utils/date';

export interface WeightPoint {
  date: DayKey;
  weightKg: number;
}

export const byDate = <T extends { date: DayKey }>(entries: T[]): T[] =>
  [...entries].sort((a, b) => a.date.localeCompare(b.date));

/** As medições dos últimos `days` dias, ou todas quando é null. */
export function within(points: WeightPoint[], days: number | null, today: DayKey): WeightPoint[] {
  if (days === null) return points;
  const from = addDaysToKey(today, -days);
  return points.filter((point) => point.date >= from);
}

export interface Scale {
  min: number;
  max: number;
  ticks: number[];
}

const STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100];

/**
 * A escala do gráfico, em números redondos.
 *
 * Nunca abaixo de dois quilos de altura: com menos do que isso, o copo de água
 * do almoço desenhava-se como uma montanha.
 */
export function scaleOf(values: number[]): Scale {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const middle = (low + high) / 2;
  const from = Math.min(low, middle - 1);
  const to = Math.max(high, middle + 1);
  const step = STEPS.find((candidate) => (to - from) / candidate <= 4) ?? 100;
  const min = Math.floor(from / step) * step;
  const max = Math.ceil(to / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step);
  return { min, max, ticks };
}
