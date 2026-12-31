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
import { t } from '../../i18n';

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
const times = (favourite: Favourite): string => count(favourite.times, t('vez'), t('vezes'));

/** Uma comparação que diz o que foi, sem ralhar com quem fez menos. */
function against(
  now: number, before: number | null | undefined, name: string, write: (value: number) => string,
): string[] {
  if (!before) return [];
  const [first, second] = [write(now), write(before)];
  if (first === second) return [t('O mesmo que em {0}.', name)];
  if (now > before) return [t('Mais {0} do que em {1}.', write(now - before), name)];
  return [t('Em {0} {1} {2}.', name, /^1 /.test(second) ? t('foi') : t('foram'), second)];
}

const MARATHON_M = 42_195;
const LAP_M = 400;

/** Uma distância que se consegue imaginar. São contas, e não palpites. */
function picture(meters: number): string[] {
  const marathons = Math.floor(meters / MARATHON_M);
  if (marathons >= 2) return [t('Dava para {0} maratonas.', marathons)];
  if (marathons === 1) return [t('Mais do que uma maratona inteira.')];
  if (meters >= MARATHON_M / 2) return [t('Mais do que uma meia maratona.')];
  const laps = Math.floor(meters / LAP_M);
  return laps >= 3 ? [t('São {0} voltas a uma pista de atletismo.', laps)] : [];
}

export function monthPages(recap: MonthRecap, previous: MonthRecap | null, unit: DistanceUnit): MonthPage[] {
  const before = recap.over && previous ? previous : null;
  const last = before ? monthName(before) : '';
  const { outings, workouts, habits, meals, sleep, waterMl } = recap;

  const pages: MonthPage[] = [{
    id: 'capa',
    tone: 'orange',
    eyebrow: recap.over ? t('O teu mês na PACE') : t('O teu mês até hoje'),
    big: capital(monthName(recap)),
    line: recap.activeDays > 0
      ? t('Fizeste alguma coisa em {0} de {1}.', count(recap.activeDays, t('dia'), t('dias')), recap.countedDays)
      : undefined,
    extras: [],
  }];

  if (outings) {
    const { distanceM } = outings;
    const time = outings.minutes > 0 ? t('{0} ao todo', timeText(outings.minutes)) : null;
    pages.push(distanceM !== null ? {
      id: 'movimento', tone: 'teal', art: 'corrida', eyebrow: t('Movimento'),
      big: units.fromMeters(distanceM, unit) ?? 0, places: 1, unit,
      line: [count(outings.count, t('saída'), t('saídas')), time].filter(Boolean).join(', '),
      extras: [
        ...picture(distanceM),
        ...against(distanceM, before?.outings?.distanceM, last, (meters) => format.distance(meters, unit)),
      ],
    } : {
      id: 'movimento', tone: 'teal', art: 'corrida', eyebrow: t('Movimento'),
      big: outings.count, unit: outings.count === 1 ? t('saída') : t('saídas'), line: time ?? undefined, extras: [],
    });
  }

  if (workouts) {
    pages.push({
      id: 'treinos', tone: 'coral', art: 'treinos', eyebrow: t('Treinos'),
      big: workouts.count, unit: workouts.count === 1 ? t('treino feito') : t('treinos feitos'),
      line: workouts.minutes > 0 ? t('{0} ao todo', timeText(workouts.minutes)) : undefined,
      extras: [
        ...(workouts.favourite ? [t('O que mais fizeste: {0}, {1}.', workouts.favourite.title, times(workouts.favourite))] : []),
        ...against(workouts.count, before?.workouts?.count, last, (value) => count(value, t('treino'), t('treinos'))),
      ],
    });
  }

  if (recap.bestRun > 1) {
    pages.push({
      id: 'sequencia', tone: 'rose', art: streakIcon(recap.bestRun), eyebrow: t('A melhor sequência'),
      big: recap.bestRun, unit: t('dias seguidos'),
      // Mais dias do que o mês tem: sem isto parecia um engano.
      line: recap.bestRun > recap.days.length ? t('Já vinha de trás.') : undefined,
      extras: recap.perfectDays > 0
        ? [t('E {0}, com tudo o que era essencial feito.', count(recap.perfectDays, t('dia perfeito'), t('dias perfeitos')))] : [],
    });
  }

  if (habits) {
    pages.push(habits.favourite ? {
      id: 'habitos', tone: 'pink', art: 'consistencia', eyebrow: t('O teu hábito mais certo'),
      big: habits.favourite.title, line: times(habits.favourite),
      extras: habits.count > habits.favourite.times ? [t('Ao todo, {0}.', count(habits.count, t('hábito feito'), t('hábitos feitos')))] : [],
    } : {
      id: 'habitos', tone: 'pink', art: 'consistencia', eyebrow: t('Hábitos'),
      big: habits.count, unit: habits.count === 1 ? t('hábito feito') : t('hábitos feitos'), extras: [],
    });
  }

  const litres = waterMl === null ? null : waterMl / 1000;
  if (meals) {
    pages.push({
      id: 'refeicoes', tone: 'green', art: 'refeicoes', eyebrow: t('Alimentação'),
      big: meals.count, unit: meals.count === 1 ? t('refeição registada') : t('refeições registadas'),
      line: t('em {0}', count(meals.days, t('dia'), t('dias'))),
      extras: litres === null ? [] : [t('E {0} litros de água.', format.number(litres))],
    });
  } else if (litres !== null) {
    pages.push({
      id: 'agua', tone: 'blue', art: 'hidratacao', eyebrow: t('Água'),
      big: litres, places: 1, unit: t('litros'), extras: [],
    });
  }

  if (sleep) {
    const registered = t('em {0}', count(sleep.nights, t('noite registada'), t('noites registadas')));
    const average = sleep.averageMin === null ? null : timeText(sleep.averageMin);
    pages.push({
      id: 'sono', tone: 'violet', art: 'sono', eyebrow: t('Sono'),
      ...(sleep.goodNights > 0 ? {
        big: sleep.goodNights,
        unit: sleep.goodNights === 1 ? t('noite bem dormida') : t('noites bem dormidas'),
        line: t('7 horas ou mais, {0}', registered),
        extras: average ? [t('Em média, {0} por noite.', average)] : [],
      } : average ? {
        big: average, unit: t('por noite'), line: registered, extras: [],
      } : {
        big: sleep.nights, unit: sleep.nights === 1 ? t('noite registada') : t('noites registadas'), extras: [],
      }),
    });
  }

  return pages;
}

/** Os números da última página, num relance. */
export function monthTotals(recap: MonthRecap, unit: DistanceUnit): Array<{ value: string; label: string }> {
  const { outings, workouts, sleep, meals } = recap;
  return [
    recap.activeDays > 0 ? { value: String(recap.activeDays), label: recap.activeDays === 1 ? t('dia ativo') : t('dias ativos') } : null,
    outings?.distanceM ? { value: format.distance(outings.distanceM, unit), label: t('distância') } : null,
    workouts ? { value: String(workouts.count), label: workouts.count === 1 ? t('treino') : t('treinos') } : null,
    recap.bestRun > 1 ? { value: String(recap.bestRun), label: t('dias seguidos') } : null,
    sleep?.goodNights ? { value: String(sleep.goodNights), label: sleep.goodNights === 1 ? t('noite de 7 h') : t('noites de 7 h') } : null,
    meals ? { value: String(meals.count), label: meals.count === 1 ? t('refeição') : t('refeições') } : null,
  ].filter((entry): entry is { value: string; label: string } => entry !== null);
}
