/** As duas cores de cada desporto, clara e escura: no palco do treino e nas imagens. */

import type { CSSProperties } from 'react';
import type { SportId } from '../domain/sport';

export type Tint = readonly [string, string];

const TINTS: Partial<Record<SportId, Tint>> = {
  strength: ['#FF6A4D', '#A8141F'],
  running: ['#FF7A5C', '#C2185B'],
  cycling: ['#35C6E8', '#0A5FA6'],
  walking: ['#34D39E', '#0B6E54'],
  basketball: ['#FF9A3D', '#C2410C'],
  football: ['#4ADE80', '#15703A'],
  tennis: ['#C4DE2A', '#5F8A0A'],
  volleyball: ['#FFC93D', '#1C49C9'],
  swimming: ['#4FC3FF', '#1447B8'],
  surf: ['#4FC3FF', '#0E7490'],
  dance: ['#FF74B1', '#7A2BD0'],
  yoga: ['#B07CFF', '#4C1D95'],
};

export const DEFAULT_TINT: Tint = ['#FF8A34', '#C2261A'];

export function tintOf(sport: SportId): Tint {
  return TINTS[sport] ?? DEFAULT_TINT;
}

export function tintVars(tint: Tint): CSSProperties {
  return { '--tint-a': tint[0], '--tint-b': tint[1] } as CSSProperties;
}
