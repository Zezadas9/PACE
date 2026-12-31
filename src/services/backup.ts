/**
 * PACE — copia de seguranca.
 *
 * A aplicacao guarda tudo numa unica chave de armazenamento, num unico
 * telemovel. Quem nao criou conta nao tem mais nada: uma limpeza
 * de dados do browser, um telemovel novo, ou o sistema a libertar espaco de uma
 * app que nao se abre ha uns dias levam meses de historico com eles.
 *
 * Isto e o que impede esse fim. Duas operacoes e nada mais: escrever um
 * ficheiro que o utilizador guarda onde quiser, e voltar a le-lo.
 *
 * O formato e o snapshot tal e qual — o mesmo objeto que ja e escrito no
 * armazenamento e o mesmo que uma sincronizacao futura enviaria. Nao ha aqui um
 * formato de exportacao proprio para manter em dia: ha um so, e as migracoes
 * que ja existem tratam de o ler quando for antigo.
 */

import { APP } from '../core/constants';
import { addDaysToKey, todayKey } from '../core/utils/date';
import { COLLECTION_KEYS, emptySnapshot, type Snapshot } from '../data/snapshot';
import type { Store } from '../data/store';
import type { Repositories } from '../data/repositories';
import type { Platform, ShareOutcome } from '../platform/types';

/** O que se sabe sobre a ultima copia feita. */
export interface BackupState {
  /** Quando foi, em ISO, ou null se nunca. */
  lastAt: string | null;
  /** Dias desde a ultima, para o ecra poder insistir sem ser chato. */
  daysSince: number | null;
  /** Quantos registos a copia levaria agora. */
  records: number;
}

export function backupState(store: Store, repos: Repositories): BackupState {
  const lastAt = repos.settings.get().backup?.lastExportAt ?? null;
  const snapshot = store.snapshot as unknown as Record<string, unknown[]>;

  return {
    lastAt,
    daysSince: lastAt == null
      ? null
      : Math.floor((Date.now() - new Date(lastAt).getTime()) / 86_400_000),
    records: COLLECTION_KEYS.reduce(
      (total, key) => total + (Array.isArray(snapshot[key]) ? snapshot[key].length : 0),
      0,
    ),
  };
}

/** O nome do ficheiro traz a data: duas copias nunca se sobrepoem. */
export function backupFilename(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `pace-${stamp}.json`;
}

export interface ExportResult {
  filename: string;
  json: string;
  bytes: number;
}

export function exportBackup(store: Store): ExportResult {
  // O código da conta abre os dados todos, os de hoje e os de amanhã. Um ficheiro
  // que se envia a alguém não o pode levar dentro.
  const snapshot = JSON.parse(store.exportJson()) as Snapshot;
  snapshot.settings.account = emptySnapshot().settings.account;
  // E a senha da equipa deixava falar em nome de quem fez a cópia.
  snapshot.settings.team = emptySnapshot().settings.team;
  const json = JSON.stringify(snapshot);
  return {
    filename: backupFilename(),
    json,
    bytes: new Blob([json]).size,
  };
}

/**
 * Guarda a copia fora da PACE e regista que foi feita.
 *
 * O registo da data e o que permite ao ecra dizer "ha 40 dias que nao fazes
 * copia" — uma copia que a pessoa se esquece de fazer nao e copia nenhuma. Fechar
 * o menu sem escolher onde a guardar tambem nao.
 */
export async function saveBackup(
  store: Store, repos: Repositories, platform: Platform,
): Promise<{ outcome: ShareOutcome; bytes: number }> {
  const { filename, json, bytes } = exportBackup(store);
  const outcome = await platform.share.save(new Blob([json], { type: 'application/json' }), filename);
  if (outcome === 'saved' || outcome === 'shared') {
    repos.settings.updateBackup({ lastExportAt: new Date().toISOString() });
  }
  return { outcome, bytes };
}

export type ImportProblem = 'unreadable' | 'not_pace' | 'too_new' | 'write_failed';

export interface ImportPreview {
  ok: true;
  /** Quantos registos entram, para a confirmacao poder ser especifica. */
  records: number;
  /** De que versao da aplicacao veio, quando o ficheiro o diz. */
  appVersion: string | null;
  savedAt: string | null;
  name: string | null;
}

/**
 * Le um ficheiro sem o aplicar.
 *
 * Substituir os dados de alguem e irreversivel, e uma confirmacao so vale
 * alguma coisa se disser o que vai entrar. Por isso a leitura vem antes da
 * escrita, e e ela que alimenta o dialogo.
 */
export function inspectBackup(json: string): ImportPreview | { ok: false; problem: ImportProblem } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, problem: 'unreadable' };
  }

  if (!parsed || typeof parsed !== 'object') return { ok: false, problem: 'unreadable' };
  const snapshot = parsed as Record<string, unknown>;

  // Um ficheiro da PACE tem sempre estes tres. Sem eles e outra coisa qualquer
  // com a extensao certa.
  if (typeof snapshot.schemaVersion !== 'number' || !('settings' in snapshot)) {
    return { ok: false, problem: 'not_pace' };
  }
  // De uma versao futura nao se sabe ler: as migracoes so andam para a frente.
  if (snapshot.schemaVersion > APP.schemaVersion) return { ok: false, problem: 'too_new' };

  const user = snapshot.user as { name?: unknown } | null;

  return {
    ok: true,
    records: COLLECTION_KEYS.reduce(
      (total, key) => total + (Array.isArray(snapshot[key]) ? (snapshot[key] as unknown[]).length : 0),
      0,
    ),
    appVersion: typeof snapshot.appVersion === 'string' ? snapshot.appVersion : null,
    savedAt: typeof snapshot.savedAt === 'string' ? snapshot.savedAt : null,
    name: user && typeof user.name === 'string' ? user.name : null,
  };
}

/**
 * Aplica a copia. Substitui tudo — quem chama ja perguntou.
 *
 * Menos a conta e a equipa: quem esta numa continua nela, e e para a conta que
 * vai o que se restaurou.
 */
export async function restoreBackup(store: Store, json: string): Promise<boolean> {
  try {
    const { account, team } = store.snapshot.settings;
    const snapshot = JSON.parse(json) as Snapshot;
    return await store.importJson(JSON.stringify({
      ...snapshot, settings: { ...snapshot.settings, account, team },
    }));
  } catch {
    return false;
  }
}

/** Antes disto, ainda não há histórico que custe perder. */
const WORTH_KEEPING = 15;
const STALE_DAYS = 30;
const SNOOZE_DAYS = 14;

/** Está na altura de insistir? Só com dados a sério, e sem conta nem cópia recente. */
export function backupDue(store: Store, repos: Repositories, today = todayKey()): boolean {
  const settings = repos.settings.get();
  if (settings.account.code) return false;
  if (settings.backup.snoozedUntil && settings.backup.snoozedUntil > today) return false;
  const { records, daysSince } = backupState(store, repos);
  return records >= WORTH_KEEPING && (daysSince === null || daysSince >= STALE_DAYS);
}

export function snoozeBackup(repos: Repositories, today = todayKey()): void {
  repos.settings.updateBackup({ snoozedUntil: addDaysToKey(today, SNOOZE_DAYS) });
}
