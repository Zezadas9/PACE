/**
 * O que cabe numa imagem partilhada.
 *
 * Só o que a pessoa escolheu mostrar: o feito, e os números que o provam. O
 * nome, o peso, o percurso e as notas não entram — uma story é pública, e nada
 * ali devia ser uma surpresa para quem a publicou.
 */

import type { FlameColor } from '../../core/types';
import * as format from '../../core/utils/format';
import type { Badge, Level } from '../../domain/rewards';
import type { SportId } from '../../domain/sport';
import type { StreakDay, StreakDetail } from '../../domain/streak';
import { paletteFor, type ArtName } from '../../ui/art';
import { streakIcon } from '../../ui/BrandIcon';
import { tintOf } from '../../ui/tints';
import { glyphOfSport } from '../../ui/sportGlyph';
import { badgeArt } from '../rewards/look';

export interface ShareCard {
  /** Um desenho da casa, ou um emoji do sistema. */
  art?: ArtName;
  emoji?: string;
  eyebrow: string;
  /** O que se lê ao longe: um número, ou uma ou duas palavras. */
  big: string;
  unit?: string;
  line?: string;
  stats?: ReadonlyArray<{ value: string; label: string }>;
  week?: ReadonlyArray<Pick<StreakDay, 'weekday' | 'kept' | 'rested'>>;
  /** As duas cores da imagem, clara e escura. */
  tint: readonly [string, string];
  /** A cor escolhida para a chama, quando o desenho é uma. */
  flame?: FlameColor;
}

/** "45 min", "1 h 30". Numa imagem sem contexto, "45m" lê-se como metros. */
export function timeText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}

const days = (count: number): string => (count === 1 ? 'dia' : 'dias');

export function streakCard(stats: StreakDetail, flame: FlameColor | undefined): ShareCard {
  return {
    art: streakIcon(stats.current) as ArtName,
    eyebrow: 'Sequência',
    big: String(stats.current),
    unit: stats.current === 1 ? 'dia' : 'dias seguidos',
    line: stats.current >= stats.best && stats.current > 1 ? 'O meu recorde.' : undefined,
    week: stats.recent,
    tint: paletteFor(flame, stats.current).outer,
    flame,
  };
}

export function workoutCard(input: {
  title: string;
  sport: SportId;
  minutes: number | null;
  /** Já escrito na unidade da pessoa. Ausente quando não foi medida. */
  distance?: string | null;
  streak: number;
}): ShareCard {
  const glyph = glyphOfSport(input.sport);
  const stats = [
    input.minutes ? { value: timeText(input.minutes), label: 'duração' } : null,
    input.distance ? { value: input.distance, label: 'distância' } : null,
    input.streak > 0
      ? { value: `${input.streak} ${days(input.streak)}`, label: 'sequência' }
      : null,
  ].filter((entry): entry is { value: string; label: string } => entry !== null);
  return {
    ...(glyph.brand ? { art: glyph.brand as ArtName } : { emoji: glyph.emoji }),
    eyebrow: 'Treino feito',
    big: input.title,
    stats,
    tint: tintOf(input.sport),
  };
}

export function perfectCard(essentials: number, streak: number): ShareCard {
  return {
    art: 'dias-perfeitos',
    eyebrow: 'Hoje',
    big: 'Dia perfeito',
    line: `${essentials} de ${essentials} essenciais`,
    stats: streak > 0 ? [{ value: `${streak} ${days(streak)}`, label: 'sequência' }] : undefined,
    tint: ['#FFC83D', '#D97706'],
  };
}

export function badgeCard(badge: Badge): ShareCard {
  return {
    art: badgeArt(badge) as ArtName, eyebrow: 'Conquista', big: badge.title, line: badge.body,
    tint: ['#8B7CFF', '#4320A8'],
  };
}

export function levelCard(level: Level, points: number): ShareCard {
  return {
    art: 'melhor-sequencia',
    eyebrow: `Nível ${level.level}`,
    big: level.name,
    line: `${format.number(points, 0)} pontos`,
    tint: ['#FFC83D', '#C2410C'],
  };
}
