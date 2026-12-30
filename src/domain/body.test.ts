import { describe, expect, it } from 'vitest';
import { byDate, scaleOf, within } from './body';

const at = (date: string, weightKg = 70) => ({ date, weightKg });

describe('o peso ao longo do tempo', () => {
  it('fica por ordem de dia, e um período só tem os seus dias', () => {
    const points = byDate([at('2026-12-20'), at('2026-10-01'), at('2026-12-01')]);
    expect(points.map((point) => point.date)).toEqual(['2026-10-01', '2026-12-01', '2026-12-20']);
    expect(within(points, 30, '2026-12-30')).toHaveLength(1 + 1);
    expect(within(points, null, '2026-12-30')).toHaveLength(3);
  });

  it('a escala é redonda, contém tudo e não exagera variações pequenas', () => {
    expect(scaleOf([70])).toEqual({ min: 69, max: 71, ticks: [69, 69.5, 70, 70.5, 71] });
    const small = scaleOf([70.1, 70.3]);
    expect(small.max - small.min).toBeGreaterThanOrEqual(2);
    for (const values of [[62.4, 71.9], [80, 81.2, 79.6], [55, 120]]) {
      const { min, max, ticks } = scaleOf(values);
      expect(min).toBeLessThanOrEqual(Math.min(...values));
      expect(max).toBeGreaterThanOrEqual(Math.max(...values));
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.at(-1)).toBeCloseTo(max);
    }
  });
});
