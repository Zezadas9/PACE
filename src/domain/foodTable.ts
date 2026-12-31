/**
 * Os alimentos que a PACE já conhece, e como se procura um alimento.
 *
 * Arroz, ovos e bananas não têm rótulo, e por isso não aparecem bem numa base de
 * dados de rótulos. Estes vêm da tabela do USDA (SR28, domínio público): valores
 * medidos em laboratório, que funcionam sem rede.
 */

import type { Entity, Food } from '../core/types';
import { foodWords } from '../i18n';
import { FOOD_ROWS } from './foodTableData';

/** Um alimento antes de entrar na lista da pessoa. */
export type FoodValues = Omit<Food, keyof Entity>;

export interface TableFood {
  code: string;
  /** Outras palavras por que se procura o mesmo alimento. */
  also: string;
  food: FoodValues;
}

export const TABLE_FOODS: readonly TableFood[] = FOOD_ROWS.map(
  ([code, name, also, kcal, protein, carbs, fat, fiber, gramsPerUnit, gramsPerMl]) => ({
    code,
    also: foodWords(code)?.[1] ?? also,
    food: {
      name: foodWords(code)?.[0] ?? name,
      brand: null,
      kcalPer100g: kcal,
      proteinPer100g: protein,
      carbsPer100g: carbs,
      fatPer100g: fat,
      fiberPer100g: fiber,
      gramsPerMl,
      gramsPerUnit,
      barcode: null,
      source: 'table',
    },
  }),
);

/** Sem acentos nem maiúsculas: "Pão" e "pao" são a mesma procura. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').trim();
}

const SMALL_WORDS = new Set([
  'de', 'do', 'da', 'com', 'em', 'e', 'a', 'o', 'sem', 'ao',
  'of', 'with', 'and', 'the', 'in', 'without',
  'del', 'con', 'en', 'y', 'al', 'el', 'la', 'sin',
  'du', 'des', 'avec', 'et', 'au', 'aux', 'le', 'les', 'sans', 'd', 'l',
]);

/** As palavras de um texto, sem o "s" do plural: "ovos" encontra "ovo". */
function words(text: string): string[] {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0)
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word));
}

/**
 * Quão bem um alimento responde à procura. Mais baixo é melhor, `null` é não.
 *
 * Todas as palavras escritas têm de começar alguma palavra do alimento, para
 * "arr co" já encontrar "arroz cozido" a meio de o escrever.
 */
export function matchScore(query: string, name: string, also = ''): number | null {
  const typed = words(query);
  const wanted = typed.filter((word) => !SMALL_WORDS.has(word));
  const terms = wanted.length > 0 ? wanted : typed;
  if (terms.length === 0) return null;

  const inName = words(name);
  const inAlso = words(also);
  let missesInName = 0;
  for (const term of terms) {
    if (inName.some((word) => word.startsWith(term))) continue;
    if (!inAlso.some((word) => word.startsWith(term))) return null;
    missesInName += 1;
  }
  const startsWell = inName[0]?.startsWith(terms[0]!) ? 0 : 1;
  const wholeWord = inName.includes(terms[0]!) ? 0 : 1;
  return missesInName * 10 + startsWell * 3 + wholeWord + inName.length / 100;
}

/**
 * O alimento da tabela com este nome, e só com este.
 *
 * A procura serve quem está a escolher; aqui ninguém escolhe, e o melhor
 * resultado para "arroz" era arroz-doce.
 */
export function tableFoodNamed(name: string): FoodValues | null {
  const wanted = words(name).join(' ');
  return TABLE_FOODS.find(({ food }) => words(food.name).join(' ') === wanted)?.food ?? null;
}

/** Os melhores resultados primeiro; em caso de empate, a ordem em que vieram. */
export function rank<T>(
  query: string,
  items: readonly T[],
  textOf: (item: T) => { name: string; also?: string },
  limit: number,
): T[] {
  return items
    .map((item) => {
      const { name, also } = textOf(item);
      return { item, score: matchScore(query, name, also) };
    })
    .filter((entry): entry is { item: T; score: number } => entry.score != null)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function searchTable(query: string, limit = 8): TableFood[] {
  return rank(query, TABLE_FOODS, ({ food, also }) => ({ name: food.name, also }), limit);
}
