/**
 * Os lembretes da sequência dos próximos dias, para deixar marcados no telemóvel.
 *
 * Marcam-se com o que se sabe agora. O número só se promete onde é certo: hoje, e
 * amanhã se hoje já fechou. Daí para a frente, quem recebe o aviso é quem não
 * voltou a abrir a PACE, e a sequência dessa pessoa já não é esta.
 */

import type { ClockTime, DayKey } from '../core/types';
import { addDaysToKey } from '../core/utils/date';

export interface StreakAlert {
  at: Date;
  /** A quantos dias se chega. Null quando é para começar uma sequência nova. */
  reaches: number | null;
}

export function streakAlerts({ today, closed, time, streak, days, now }: {
  today: DayKey;
  /** Hoje já não há nada a avisar. */
  closed: boolean;
  time: ClockTime;
  streak: number;
  /** Quantos dias marcar, a contar de hoje. */
  days: number;
  now: Date;
}): StreakAlert[] {
  return Array.from({ length: days }, (_, ahead) => ({
    ahead,
    at: new Date(`${addDaysToKey(today, ahead)}T${time}:00`),
    reaches: streak > 0 && ahead === (closed ? 1 : 0) ? streak + 1 : null,
  }))
    .filter(({ ahead, at }) => !(closed && ahead === 0) && at.getTime() > now.getTime())
    .map(({ at, reaches }) => ({ at, reaches }));
}
