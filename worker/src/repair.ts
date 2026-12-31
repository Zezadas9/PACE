/**
 * Aproveitar o que veio bem.
 *
 * O modelo escreve um treino de doze exercícios e engana-se num: uma nota com
 * 170 letras em vez de 160, um músculo que não existe na lista. Antes, isso
 * deitava fora a resposta inteira e a pessoa lia "não cheguei ao assistente".
 *
 * Aqui cada bloco e cada ação valem por si. O que está a mais corta-se, o que
 * não se percebe sai, e o resto chega ao ecrã. O Zod continua a ter a última
 * palavra: nada passa daqui sem caber no schema.
 *
 * O que nunca se faz é adivinhar um valor. Um alimento com calorias impossíveis
 * sai da lista — não fica com outras calorias.
 */

import type { z } from 'zod';
import { NOTICES, type Language } from './linguas';
import {
  MAX_ACTIONS, MAX_BLOCKS, MAX_FOLLOW_UPS, actionSchema, blockSchema,
  type CoachTurnOutput,
} from './schema';

type Issue = z.core.$ZodIssue;
type Path = ReadonlyArray<PropertyKey>;

/** Quantas voltas de conserto. Um conserto pode destapar outro problema. */
const MAX_PASSES = 6;

/** Só nestes se encosta um número ao limite: descansos, séries, semanas. */
const CLAMP_NUMBERS = new Set(['create_workout', 'create_run_plan']);

export interface Repaired {
  turn: CoachTurnOutput;
  /** Havia propostas e nenhuma se aproveitou. */
  lostActions: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Às vezes o modelo escreve um objeto como texto: `"draft": "{\"title\":…}"`.
 * O conteúdo está certo, só vem embrulhado.
 */
function unwrap(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text.startsWith('{') && !text.startsWith('[')) return value;
  try {
    return JSON.parse(text);
  } catch {
    return value;
  }
}

function list(value: unknown): unknown[] {
  const open = unwrap(value);
  return Array.isArray(open) ? open.map(unwrap) : [];
}

function at(root: unknown, path: Path): unknown {
  let value = root;
  for (const key of path) {
    if (value == null || typeof value !== 'object') return undefined;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return value;
}

function assign(root: unknown, path: Path, value: unknown): boolean {
  const parent = at(root, path.slice(0, -1));
  const key = path[path.length - 1];
  if (parent == null || typeof parent !== 'object' || key === undefined) return false;
  (parent as Record<PropertyKey, unknown>)[key] = value;
  return true;
}

/** Encosta um valor ao limite, quando isso não muda o que ele quer dizer. */
function trim(root: unknown, issue: Issue, clampNumbers: boolean): boolean {
  const value = at(root, issue.path);
  if (issue.code === 'too_big') {
    const max = Number(issue.maximum);
    if (typeof value === 'string' || Array.isArray(value)) {
      return assign(root, issue.path, value.slice(0, max));
    }
    if (clampNumbers && typeof value === 'number') return assign(root, issue.path, max);
  }
  if (issue.code === 'too_small' && clampNumbers && typeof value === 'number') {
    return assign(root, issue.path, Number(issue.minimum));
  }
  // 12,5 repetições não existem; 13 é o que se queria dizer.
  if (issue.code === 'invalid_type' && clampNumbers
    && typeof value === 'number' && Number.isFinite(value) && !Number.isInteger(value)) {
    return assign(root, issue.path, Math.round(value));
  }
  return false;
}

/** Onde está o elemento de lista mais próximo do problema. */
function nearestItem(path: Path): { list: Path; index: number } | null {
  for (let i = path.length - 1; i >= 0; i -= 1) {
    const key = path[i];
    if (typeof key === 'number') return { list: path.slice(0, i), index: key };
  }
  return null;
}

/** Tira os elementos que não se aproveitam, e devolve-os. */
function drop(root: unknown, issues: Issue[]): unknown[] {
  const targets = new Map<string, { list: Path; indexes: Set<number> }>();
  for (const issue of issues) {
    const item = nearestItem(issue.path);
    if (!item) continue;
    const key = item.list.map(String).join('/');
    const target = targets.get(key) ?? { list: item.list, indexes: new Set<number>() };
    target.indexes.add(item.index);
    targets.set(key, target);
  }

  const dropped: unknown[] = [];
  for (const { list: path, indexes } of targets.values()) {
    const items = at(root, path);
    if (!Array.isArray(items)) continue;
    // De trás para a frente, para os índices de quem fica não mudarem.
    for (const index of [...indexes].sort((a, b) => b - a)) {
      dropped.push(...items.splice(index, 1));
    }
  }
  return dropped;
}

/**
 * Uma aula que sai do horário não pode sair calada: fica dito qual foi, no
 * mesmo sítio onde o modelo escreve o que não conseguiu ler.
 */
function noteDroppedEvents(action: Record<string, unknown>, dropped: unknown[]): void {
  if (action.kind !== 'create_events' || !isRecord(action.draft)) return;
  const titles = dropped
    .filter(isRecord)
    .map((item) => item.title)
    .filter((title): title is string => typeof title === 'string' && title.trim() !== '');
  if (titles.length === 0) return;
  const unreadable = Array.isArray(action.draft.unreadable) ? action.draft.unreadable : [];
  action.draft.unreadable = [
    ...titles.map((title) => `${title.slice(0, 80)}: a hora ou o dia não bateram certo`),
    ...unreadable,
  ];
}

function repairAction(input: unknown): CoachTurnOutput['actions'][number] | null {
  if (!isRecord(input)) return null;
  const action = structuredClone(input);
  if ('draft' in action) action.draft = unwrap(action.draft);
  if ('drafts' in action) action.drafts = list(action.drafts);
  const clampNumbers = CLAMP_NUMBERS.has(String(action.kind));

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const parsed = actionSchema.safeParse(action);
    if (parsed.success) return parsed.data;

    const stubborn = parsed.error.issues.filter((issue) => !trim(action, issue, clampNumbers));
    const dropped = drop(action, stubborn);
    noteDroppedEvents(action, dropped);
    // Nada mudou nesta volta: não é por insistir que se resolve.
    if (stubborn.length === parsed.error.issues.length && dropped.length === 0) return null;
  }
  return null;
}

/**
 * O schema da ferramenta é mais frouxo do que o do domínio — tem de ser, porque
 * os seis tipos de bloco partilham um objeto só. Aqui cada bloco fica reduzido
 * aos campos que o seu tipo pode ter.
 */
function shapeBlock(input: unknown): unknown {
  if (typeof input === 'string') return { kind: 'text', text: input };
  if (!isRecord(input)) return input;
  switch (input.kind) {
    case 'text': return { kind: 'text', text: input.text };
    case 'caveat': return { kind: 'caveat', text: input.text };
    case 'notice': return { kind: 'notice', tone: input.tone ?? 'info', text: input.text };
    case 'references': return { kind: 'references', ids: list(input.ids) };
    case 'list': return { kind: 'list', items: list(input.items), ordered: input.ordered };
    case 'metrics': return { kind: 'metrics', items: list(input.items) };
    default: return input;
  }
}

function repairBlock(input: unknown): CoachTurnOutput['blocks'][number] | null {
  const block = shapeBlock(input);
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const parsed = blockSchema.safeParse(block);
    if (parsed.success) return parsed.data;
    const stubborn = parsed.error.issues.filter((issue) => !trim(block, issue, false));
    const dropped = drop(block, stubborn);
    if (stubborn.length === parsed.error.issues.length && dropped.length === 0) return null;
  }
  return null;
}

/** A resposta com tudo o que se aproveita, ou null quando não sobra nada. */
export function repairTurn(input: unknown, language: Language = 'pt'): Repaired | null {
  const raw = unwrap(input);
  if (!isRecord(raw)) return null;

  const blocks = list(raw.blocks)
    .map(repairBlock)
    .filter((block) => block != null)
    .slice(0, MAX_BLOCKS);

  const proposed = list(raw.actions);
  const actions = proposed
    .map(repairAction)
    .filter((action) => action != null)
    .slice(0, MAX_ACTIONS);

  const followUps = list(raw.followUps)
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    .map((entry) => entry.trim().slice(0, 120))
    .slice(0, MAX_FOLLOW_UPS);

  if (blocks.length === 0) {
    if (actions.length === 0) return null;
    // Uma proposta sem texto continua a ser uma resposta.
    blocks.push({ kind: 'text', text: NOTICES[language].onlyAction });
  }

  return {
    turn: { blocks, actions, followUps },
    lostActions: proposed.length > 0 && actions.length === 0,
  };
}
