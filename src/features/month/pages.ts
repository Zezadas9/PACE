/**
 * As páginas do resumo do mês.
 *
 * Só há página para o que foi registado, e só se compara com o mês anterior
 * quando os dois acabaram: metade de dezembro contra novembro inteiro dava
 * sempre a mesma notícia.
 */

import { MONTH_PATH } from '../../core/constants';
import type { DayKey, DistanceUnit } from '../../core/types';
import { MONTHS_LONG, monthOf } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import { distance as units } from '../../core/utils/units';
import type { Favourite, MonthRecap } from '../../domain/month';
import { streakIcon, type BrandIconName } from '../../ui/BrandIcon';
import { timeText } from '../share/card';

export interface MonthPage {
  id: string;
  tone: string;
  /** A capa tem o calendário no lugar do desenho. */
  art?: BrandIconName;
  eyebrow: string;
  /** Um número, que sobe até parar, ou palavras. */
  big: number | string;
  places?: number;
  unit?: string;
  line?: string;
  extras: string[];
}

/** O endereço do resumo de um mês. */
export const monthPath = (month: DayKey): string => `${MONTH_PATH}/${month.slice(0, 7)}`;

export function monthName(recap: MonthRecap): string {
  return MONTHS_LONG[monthOf(recap.month)] ?? '';
}
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const count = (value: number, one: string, many: string): string => `${format.number(value, 0)} ${value === 1 ? one : many}`;
const times = (favourite: Favourite): string => count(favourite.times, 'vez', 'vezes');

/** Uma comparação que diz o que foi, sem ralhar com quem fez menos. */
function against(
  now: number, before: number | null | undefined, name: string, write: (value: number) => string,
): string[] {
  if (!before) return [];
  const [first, second] = [write(now), write(before)];
  if (first === second) return [`O mesmo que em ${name}.`];
  if (now > before) return [`Mais ${write(now - before)} do que em ${name}.`];
  return [`Em ${name} ${/^1 /.test(second) ? 'foi' : 'foram'} ${second}.`];
}

const MARATHON_M = 42_195;
const LAP_M = 400;

/** Uma distância que se consegue imaginar. São contas, e não palpites. */
function picture(meters: number): string[] {
  const marathons = Math.floor(meters / MARATHON_M);
  if (marathons >= 2) return [`Dava para ${marathons} maratonas.`];
  if (marathons === 1) return ['Mais do que uma maratona inteira.'];
  if (meters >= MARATHON_M / 2) return ['Mais do que uma meia maratona.'];
  const laps = Math.floor(meters / LAP_M);
  return laps >= 3 ? [`São ${laps} voltas a uma pista de atletismo.`] : [];
}

export function monthPages(recap: MonthRecap, previous: MonthRecap | null, unit: DistanceUnit): MonthPage[] {
  const before = recap.over && previous ? previous : null;
  const last = before ? monthName(before) : '';
  const { outings, workouts, habits, meals, sleep, waterMl } = recap;

  const pages: MonthPage[] = [{
    id: 'capa',
    tone: 'orange',
    eyebrow: recap.over ? 'O teu mês na PACE' : 'O teu mês até hoje',
    big: capital(monthName(recap)),
    line: recap.activeDays > 0
      ? `Fizeste alguma coisa em ${count(recap.activeDays, 'dia', 'dias')} de ${recap.countedDays}.`
      : undefined,
    extras: [],
  }];

  if (outings) {
    const { distanceM } = outings;
    const time = outings.minutes > 0 ? `${timeText(outings.minutes)} ao todo` : null;
    pages.push(distanceM !== null ? {
      id: 'movimento', tone: 'teal', art: 'corrida', eyebrow: 'Movimento',
      big: units.fromMeters(distanceM, unit) ?? 0, places: 1, unit,
      line: [count(outings.count, 'saída', 'saídas'), time].filter(Boolean).join(', '),
      extras: [
        ...picture(distanceM),
        ...against(distanceM, before?.outings?.distanceM, last, (meters) => format.distance(meters, unit)),
      ],
    } : {
      id: 'movimento', tone: 'teal', art: 'corrida', eyebrow: 'Movimento',
      big: outings.count, unit: outings.count === 1 ? 'saída' : 'saídas', line: time ?? undefined, extras: [],
    });
  }

  if (workouts) {
    pages.push({
      id: 'treinos', tone: 'coral', art: 'treinos', eyebrow: 'Treinos',
      big: workouts.count, unit: workouts.count === 1 ? 'treino feito' : 'treinos feitos',
      line: workouts.minutes > 0 ? `${timeText(workouts.minutes)} ao todo` : undefined,
      extras: [
        ...(workouts.favourite ? [`O que mais fizeste: ${workouts.favourite.title}, ${times(workouts.favourite)}.`] : []),
        ...against(workouts.count, before?.workouts?.count, last, (value) => count(value, 'treino', 'treinos')),
      ],
    });
  }

  if (recap.bestRun > 1) {
    pages.push({
      id: 'sequencia', tone: 'rose', art: streakIcon(recap.bestRun), eyebrow: 'A melhor sequência',
      big: recap.bestRun, unit: 'dias seguidos',
      // Mais dias do que o mês tem: sem isto parecia um engano.
      line: recap.bestRun > recap.days.length ? 'Já vinha de trás.' : undefined,
      extras: recap.perfectDays > 0
        ? [`E ${count(recap.perfectDays, 'dia perfeito', 'dias perfeitos')}, com tudo o que era essencial feito.`] : [],
    });
  }

  if (habits) {
    pages.push(habits.favourite ? {
      id: 'habitos', tone: 'pink', art: 'consistencia', eyebrow: 'O teu hábito mais certo',
      big: habits.favourite.title, line: times(habits.favourite),
      extras: habits.count > habits.favourite.times ? [`Ao todo, ${count(habits.count, 'hábito feito', 'hábitos feitos')}.`] : [],
    } : {
      id: 'habitos', tone: 'pink', art: 'consistencia', eyebrow: 'Hábitos',
      big: habits.count, unit: habits.count === 1 ? 'hábito feito' : 'hábitos feitos', extras: [],
    });
  }

  const litres = waterMl === null ? null : waterMl / 1000;
  if (meals) {
    pages.push({
      id: 'refeicoes', tone: 'green', art: 'refeicoes', eyebrow: 'Alimentação',
      big: meals.count, unit: meals.count === 1 ? 'refeição registada' : 'refeições registadas',
      line: `em ${count(meals.days, 'dia', 'dias')}`,
      extras: litres === null ? [] : [`E ${format.number(litres)} litros de água.`],
    });
  } else if (litres !== null) {
    pages.push({
      id: 'agua', tone: 'blue', art: 'hidratacao', eyebrow: 'Água',
      big: litres, places: 1, unit: 'litros', extras: [],
    });
  }

  if (sleep) {
    const registered = `em ${count(sleep.nights, 'noite registada', 'noites registadas')}`;
    const average = sleep.averageMin === null ? null : timeText(sleep.averageMin);
    pages.push({
      id: 'sono', tone: 'violet', art: 'sono', eyebrow: 'Sono',
      ...(sleep.goodNights > 0 ? {
        big: sleep.goodNights,
        unit: sleep.goodNights === 1 ? 'noite bem dormida' : 'noites bem dormidas',
        line: `7 horas ou mais, ${registered}`,
        extras: average ? [`Em média, ${average} por noite.`] : [],
      } : average ? {
        big: average, unit: 'por noite', line: registered, extras: [],
      } : {
        big: sleep.nights, unit: sleep.nights === 1 ? 'noite registada' : 'noites registadas', extras: [],
      }),
    });
  }

  return pages;
}

/** Os números da última página, num relance. */
export function monthTotals(recap: MonthRecap, unit: DistanceUnit): Array<{ value: string; label: string }> {
  const { outings, workouts, sleep, meals } = recap;
  return [
    recap.activeDays > 0 ? { value: String(recap.activeDays), label: recap.activeDays === 1 ? 'dia ativo' : 'dias ativos' } : null,
    outings?.distanceM ? { value: format.distance(outings.distanceM, unit), label: 'distância' } : null,
    workouts ? { value: String(workouts.count), label: workouts.count === 1 ? 'treino' : 'treinos' } : null,
    recap.bestRun > 1 ? { value: String(recap.bestRun), label: 'dias seguidos' } : null,
    sleep?.goodNights ? { value: String(sleep.goodNights), label: sleep.goodNights === 1 ? 'noite de 7 h' : 'noites de 7 h' } : null,
    meals ? { value: String(meals.count), label: meals.count === 1 ? 'refeição' : 'refeições' } : null,
  ].filter((entry): entry is { value: string; label: string } => entry !== null);
}
