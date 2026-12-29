/** Que desenho leva cada missão e cada conquista. Os números vivem no domínio. */

import type { Badge, MissionId } from '../../domain/rewards';
import { streakIcon, type BrandIconName } from '../../ui/BrandIcon';

export const MISSION_ART: Record<MissionId, BrandIconName> = {
  move: 'treinos',
  kept: 'sequencia',
  minutes: 'relogio',
  habits: 'consistencia',
  water: 'hidratacao',
  meals: 'alimentacao',
  sleep: 'sono',
};

export function badgeArt(badge: Pick<Badge, 'kind' | 'goal'>): BrandIconName {
  switch (badge.kind) {
    case 'streak': return streakIcon(badge.goal);
    case 'movement': return 'treinos';
    case 'perfect': return 'dias-perfeitos';
    case 'distance': return 'corrida';
    case 'habit': return 'consistencia';
    case 'sleep': return 'sono';
    case 'water': return 'hidratacao';
    case 'mission': return 'objetivos';
  }
}
