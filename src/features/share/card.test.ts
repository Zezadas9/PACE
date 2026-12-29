import { describe, expect, it } from 'vitest';
import { rewards } from '../../domain/rewards';
import { QUICK_SPORTS } from '../../services/quickLog';
import { FLAME_PALETTES, flameOfDays, hasArt, paletteFor } from '../../ui/art';
import { STREAK_STEPS } from '../../ui/BrandIcon';
import { badgeCard, workoutCard } from './card';

const empty = {
  habits: [], habitEntries: [], tasks: [], events: [], workouts: [], workoutSessions: [],
  activitySessions: [], meals: [],
};

describe('imagens de partilha', () => {
  it('cada desporto tem um desenho da casa ou um emoji', () => {
    for (const sport of QUICK_SPORTS) {
      const card = workoutCard({ title: sport.label, sport: sport.id, minutes: 30, streak: 2 });
      expect(card.emoji != null || hasArt(card.art ?? '')).toBe(true);
    }
  });

  it('cada conquista tem um desenho em vetor, que é o que a imagem sabe desenhar', () => {
    const { badges } = rewards({
      data: empty as never, water: [], sleep: [], accountStart: '2026-01-01', today: '2026-01-02',
    });
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) expect(hasArt(badgeCard(badge).art ?? '')).toBe(true);
  });

  it('não mostra uma distância que não foi medida', () => {
    const card = workoutCard({ title: 'Futebol', sport: 'football', minutes: 60, streak: 0 });
    expect(card.stats).toEqual([{ value: '1 h', label: 'duração' }]);
  });
});

describe('cor da chama', () => {
  it('muda em todos os marcos a partir dos sete dias', () => {
    const colours = STREAK_STEPS.filter((step) => step.days >= 7).map((step) => flameOfDays(step.days));
    expect(new Set(colours).size).toBe(colours.length);
  });

  it('a cor escolhida manda sobre a do marco', () => {
    expect(paletteFor('azul', 3)).toBe(FLAME_PALETTES.azul);
    expect(paletteFor('auto', 100)).toBe(FLAME_PALETTES.verde);
    expect(paletteFor(undefined, 1)).toBe(FLAME_PALETTES.laranja);
  });
});
