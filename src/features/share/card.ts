/**
 * O que cabe numa imagem partilhada.
 *
 * Só o que a pessoa escolheu mostrar: o feito, e os números que o provam. O
 * nome, o peso, o percurso e as notas não entram — uma story é pública, e nada
 * ali devia ser uma surpresa para quem a publicou.
 */

import type { DistanceUnit, FlameColor } from '../../core/types';
import * as format from '../../core/utils/format';
import { MONTHS_LONG, monthOf } from '../../core/utils/date';
import type { MonthRecap } from '../../domain/month';
import type { Badge, Level } from '../../domain/rewards';
import type { SportId } from '../../domain/sport';
import type { StreakDay, StreakDetail } from '../../domain/streak';
import { paletteFor, type ArtName } from '../../ui/art';
import { streakIcon } from '../../ui/BrandIcon';
import { tintOf } from '../../ui/tints';
import { glyphOfSport } from '../../ui/sportGlyph';
import { badgeArt } from '../rewards/look';
import { t } from '../../i18n';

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
  /** Os dias de um mês, no lugar do desenho. */
  month?: MonthRecap['days'];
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

const days = (count: number): string => (count === 1 ? t('dia') : t('dias'));

export function streakCard(stats: StreakDetail, flame: FlameColor | undefined): ShareCard {
  return {
    art: streakIcon(stats.current) as ArtName,
    eyebrow: t('Sequência'),
    big: String(stats.current),
    unit: stats.current === 1 ? t('dia') : t('dias seguidos'),
    line: stats.current >= stats.best && stats.current > 1 ? t('O meu recorde.') : undefined,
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
    input.minutes ? { value: timeText(input.minutes), label: t('duração') } : null,
    input.distance ? { value: input.distance, label: t('distância') } : null,
    input.streak > 0
      ? { value: `${input.streak} ${days(input.streak)}`, label: t('sequência') }
      : null,
  ].filter((entry): entry is { value: string; label: string } => entry !== null);
  return {
    ...(glyph.brand ? { art: glyph.brand as ArtName } : { emoji: glyph.emoji }),
    eyebrow: t('Treino feito'),
    big: input.title,
    stats,
    tint: tintOf(input.sport),
  };
}

export function perfectCard(essentials: number, streak: number): ShareCard {
  return {
    art: 'dias-perfeitos',
    eyebrow: t('Hoje'),
    big: t('Dia perfeito'),
    line: t('{0} de {1} essenciais', essentials, essentials),
    stats: streak > 0 ? [{ value: `${streak} ${days(streak)}`, label: t('sequência') }] : undefined,
    tint: ['#FFC83D', '#D97706'],
  };
}

export function badgeCard(badge: Badge): ShareCard {
  return {
    art: badgeArt(badge) as ArtName, eyebrow: t('Conquista'), big: badge.title, line: badge.body,
    tint: ['#8B7CFF', '#4320A8'],
  };
}

export function levelCard(level: Level, points: number): ShareCard {
  return {
    art: 'melhor-sequencia',
    eyebrow: t('Nível {0}', level.level),
    big: level.name,
    line: t('{0} pontos', format.number(points, 0)),
    tint: ['#FFC83D', '#C2410C'],
  };
}

/** O mês numa imagem: os dias em que se fez alguma coisa, e os números maiores. */
export function monthCard(recap: MonthRecap, unit: DistanceUnit): ShareCard {
  const name = MONTHS_LONG[monthOf(recap.month)] ?? '';
  const { outings, workouts, sleep } = recap;
  const stats = [
    outings?.distanceM ? { value: format.distance(outings.distanceM, unit), label: t('distância') } : null,
    workouts ? { value: String(workouts.count), label: workouts.count === 1 ? t('treino') : t('treinos') } : null,
    recap.bestRun > 1 ? { value: String(recap.bestRun), label: t('dias seguidos') } : null,
    sleep?.goodNights ? { value: String(sleep.goodNights), label: t('noites de 7 h') } : null,
  ].filter((entry): entry is { value: string; label: string } => entry !== null);
  return {
    month: recap.days,
    eyebrow: t('O meu {0}', name),
    ...(recap.activeDays > 0
      ? { big: String(recap.activeDays), unit: recap.activeDays === 1 ? t('dia ativo') : t('dias ativos') }
      : { big: name.charAt(0).toUpperCase() + name.slice(1) }),
    stats,
    tint: ['#FF9F45', '#BE2437'],
  };
}
