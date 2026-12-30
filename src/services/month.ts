/**
 * PACE — o resumo do mês, a partir do que está guardado.
 *
 * Faz-se tudo no telemóvel, sem IA e sem rede, e por isso é de toda a gente.
 */

import type { DayKey } from '../core/types';
import { addMonthsToKey, todayKey } from '../core/utils/date';
import type { Repositories } from '../data/repositories';
import {
  hasStory, monthRecap, monthsWithStory, monthToOffer, type MonthInput, type MonthRecap,
} from '../domain/month';
import { progressDataset } from './agenda';

function inputOf(repos: Repositories, today: DayKey): MonthInput {
  const user = repos.user.get();
  return {
    data: progressDataset(repos),
    water: repos.waterEntries.all(),
    sleep: repos.sleepEntries.all(),
    accountStart: user ? user.createdAt.slice(0, 10) : null,
    today,
  };
}

/** Um mês e o anterior, para comparar. Null quando não há nada para contar. */
export function monthStory(
  repos: Repositories, month: DayKey, today: DayKey = todayKey(),
): { recap: MonthRecap; previous: MonthRecap } | null {
  if (month > today) return null;
  const input = inputOf(repos, today);
  const recap = monthRecap(input, month);
  return hasStory(recap) ? { recap, previous: monthRecap(input, addMonthsToKey(month, -1)) } : null;
}

export function allMonths(repos: Repositories, today: DayKey = todayKey()): MonthRecap[] {
  return monthsWithStory(inputOf(repos, today));
}

/** O mês que acabou, enquanto ninguém o tiver aberto. */
export function pendingMonth(repos: Repositories, today: DayKey = todayKey()): MonthRecap | null {
  const recap = monthToOffer(inputOf(repos, today));
  return recap && repos.settings.get().celebration.month !== recap.month ? recap : null;
}

/** Já foi visto: sai do Hoje, e continua nas Conquistas. */
export function markMonthSeen(repos: Repositories, month: DayKey): void {
  const { celebration } = repos.settings.get();
  // Rever um mês antigo não apaga a memória de já se ter visto o mais novo.
  if (celebration.month === null || month > celebration.month) {
    repos.settings.updateCelebration({ month });
  }
}
