/**
 * Juntar os dados de dois telemóveis.
 *
 * Quando os dois mudaram, nenhum dos lados ganha por inteiro: ficam os registos
 * de ambos, e de um registo que exista nos dois fica a versão mais recente.
 *
 * O preço é conhecido: uma coisa apagada num telemóvel volta, se o outro ainda a
 * tinha e também mudou. Voltar a apagar é um toque; recuperar um treino perdido
 * não é nenhum.
 */

import type { BodyEntry, HabitEntry, TeamSettings } from '../core/types';
import { COLLECTION_KEYS, type Snapshot } from './snapshot';

interface Dated {
  id: string;
  updatedAt?: string;
  completedAt?: string | null;
}

function stamp(record: Dated): string {
  return record.updatedAt ?? record.completedAt ?? '';
}

function newest<T extends Dated>(mine: T, theirs: T): T {
  return stamp(mine) >= stamp(theirs) ? mine : theirs;
}

function union<T extends Dated>(mine: T[], theirs: T[], keyOf: (record: T) => string): T[] {
  const records = new Map<string, T>();
  for (const record of theirs) records.set(keyOf(record), record);
  for (const record of mine) {
    const other = records.get(keyOf(record));
    records.set(keyOf(record), other ? newest(record, other) : record);
  }
  return [...records.values()];
}

/** Um hábito marcado nos dois telemóveis no mesmo dia é um hábito, e não dois. */
const habitDay = (entry: HabitEntry): string => `${entry.habitId}|${entry.date}`;

/** O peso é um por dia: o do mesmo dia nos dois telemóveis é o mais recente. */
const bodyDay = (entry: BodyEntry): string => entry.date;

/**
 * A equipa não se junta, escolhe-se: vale a do telemóvel que entrou ou saiu por
 * último. Sem isto, um telemóvel sem equipa apagava a do outro.
 */
function lastTeam(mine: TeamSettings, theirs: TeamSettings | undefined): TeamSettings {
  if (!theirs || (mine.at ?? '') >= (theirs.at ?? '')) return mine;
  return { ...theirs, invite: mine.invite ?? theirs.invite };
}

/**
 * `joining`: este telemóvel acabou de entrar numa conta que já existia. O perfil
 * e as definições são os da conta, porque os daqui acabaram de ser estreados.
 */
export function mergeSnapshots(mine: Snapshot, theirs: Snapshot, joining = false): Snapshot {
  const merged: Snapshot = { ...mine };

  for (const key of COLLECTION_KEYS) {
    const keyOf = key === 'habitEntries'
      ? (record: Dated) => habitDay(record as unknown as HabitEntry)
      : key === 'bodyEntries'
        ? (record: Dated) => bodyDay(record as unknown as BodyEntry)
        : (record: Dated) => record.id;
    (merged as unknown as Record<string, Dated[]>)[key] = union(
      mine[key] as unknown as Dated[],
      theirs[key] as unknown as Dated[],
      keyOf,
    );
  }

  merged.user = mine.user && theirs.user && !joining
    ? newest(mine.user, theirs.user)
    : theirs.user ?? mine.user;
  merged.settings = {
    ...(joining ? theirs.settings : mine.settings),
    team: lastTeam(mine.settings.team, theirs.settings.team),
  };
  return merged;
}
