/**
 * PACE — o registo do peso.
 *
 * O peso do perfil é sempre o da medição mais recente: há um sítio só onde se
 * escreve, e as calorias e o IMC leem o mesmo número que o gráfico.
 */

import type { DayKey } from '../core/types';
import { toKey, todayKey } from '../core/utils/date';
import type { Repositories } from '../data/repositories';
import { byDate, type WeightPoint } from '../domain/body';
import { LIMITS } from '../domain/metrics';

export const validWeight = (kg: number | null): kg is number =>
  kg !== null && kg >= LIMITS.MIN_WEIGHT_KG && kg <= LIMITS.MAX_WEIGHT_KG;

/** O peso que se disse ao criar o perfil, antes de haver histórico. */
function firstWeight(repos: Repositories): WeightPoint | null {
  const user = repos.user.get();
  if (!user || user.body.weightKg === null) return null;
  return { date: toKey(new Date(user.body.measuredAt ?? user.createdAt)), weightKg: user.body.weightKg };
}

/** Todas as medições, da mais antiga para a mais nova. */
export function weights(repos: Repositories): WeightPoint[] {
  const entries = repos.bodyEntries.all();
  if (entries.length === 0) {
    const first = firstWeight(repos);
    return first ? [first] : [];
  }
  return byDate(entries).map(({ date, weightKg }) => ({ date, weightKg }));
}

function followLatest(repos: Repositories): void {
  const user = repos.user.get();
  const latest = weights(repos).at(-1);
  if (!user || !latest) return;
  repos.user.update({
    body: {
      ...user.body,
      weightKg: latest.weightKg,
      measuredAt: latest.date === todayKey() ? new Date().toISOString() : `${latest.date}T12:00:00.000Z`,
    },
  });
}

/** Regista ou corrige o peso de um dia. False quando não é um peso nem um dia possíveis. */
export function recordWeight(repos: Repositories, date: DayKey, weightKg: number | null): boolean {
  if (!validWeight(weightKg) || date > todayKey()) return false;
  const entries = repos.bodyEntries.all();
  if (entries.length === 0) {
    const first = firstWeight(repos);
    if (first && first.date !== date) repos.bodyEntries.create(first);
  }
  const existing = entries.find((entry) => entry.date === date);
  if (existing) repos.bodyEntries.update(existing.id, { weightKg });
  else repos.bodyEntries.create({ date, weightKg });
  followLatest(repos);
  return true;
}

/** Apaga a medição de um dia. A última que resta corrige-se, mas não se apaga. */
export function removeWeight(repos: Repositories, date: DayKey): void {
  const entries = repos.bodyEntries.all();
  if (entries.length < 2) return;
  for (const entry of entries) if (entry.date === date) repos.bodyEntries.remove(entry.id);
  followLatest(repos);
}
