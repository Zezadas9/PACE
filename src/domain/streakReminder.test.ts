import { describe, expect, it } from 'vitest';
import type { ClockTime, DayKey } from '../core/types';
import { streakAlerts } from './streakReminder';

const plan = (over: Partial<Parameters<typeof streakAlerts>[0]> = {}) => streakAlerts({
  today: '2026-10-22' as DayKey,
  closed: false,
  time: '20:00' as ClockTime,
  streak: 11,
  days: 5,
  now: new Date('2026-10-22T09:00:00'),
  ...over,
});
const days = (alerts: ReturnType<typeof plan>): string[] => alerts.map(({ at, reaches }) => (
  `${at.getDate()} ${at.getHours()}:00 ${reaches}`
));

describe('os lembretes da sequência deixados no telemóvel', () => {
  it('hoje diz a quantos dias se chega; depois, quem falhou começa outra vez', () => {
    // A hora muda a 25 de outubro, e o aviso continua às oito.
    expect(days(plan())).toEqual(['22 20:00 12', '23 20:00 null', '24 20:00 null', '25 20:00 null', '26 20:00 null']);
  });

  it('com o dia fechado, cala-se hoje e amanhã conta a partir do de hoje', () => {
    expect(days(plan({ closed: true, streak: 12 }))).toEqual([
      '23 20:00 13', '24 20:00 null', '25 20:00 null', '26 20:00 null',
    ]);
  });

  it('a hora que já passou não se marca', () => {
    expect(days(plan({ now: new Date('2026-10-22T20:00:00') }))[0]).toBe('23 20:00 null');
  });

  it('sem sequência, não promete número nenhum', () => {
    expect(plan({ streak: 0 }).every(({ reaches }) => reaches === null)).toBe(true);
  });
});
