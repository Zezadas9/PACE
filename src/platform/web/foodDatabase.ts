/**
 * A base de dados de alimentos, através do backend da PACE.
 *
 * O browser não fala com o Open Food Facts diretamente: o endpoint que sabe
 * procurar texto livre não devolve cabeçalhos de CORS, e o que os devolve
 * responde 503 à pesquisa. Passar pelo Worker resolve isso e tem um efeito
 * lateral que vale por si — o Open Food Facts nunca vê o IP de quem procura.
 *
 * Sem backend configurado, `isAvailable` é falso e os ecrãs escondem a procura.
 * A aplicação continua a funcionar com o que sempre teve: escrever à mão.
 */

import { language } from '../../i18n';
import type { BarcodeLookup, FoodDatabasePort, FoodResult } from '../types';

/** Mais do que o Worker espera pela base de dados, para ser ele a decidir. */
const TIMEOUT_MS = 14_000;

/** O que chega da rede é dados, não uma promessa: confirma-se a forma. */
function toResult(value: unknown): FoodResult | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const text = (key: string): string | null => {
    const found = raw[key];
    return typeof found === 'string' && found.trim() !== '' ? found.trim() : null;
  };
  // Um servidor mais antigo não manda os pesos: ficam por saber, e é tudo.
  const number = (key: string): number | null => {
    const found = raw[key];
    return typeof found === 'number' && Number.isFinite(found) && found >= 0 ? found : null;
  };
  const name = text('name');
  if (!name) return null;
  return {
    barcode: text('barcode'),
    name,
    brand: text('brand'),
    kcalPer100g: number('kcalPer100g'),
    proteinPer100g: number('proteinPer100g'),
    carbsPer100g: number('carbsPer100g'),
    fatPer100g: number('fatPer100g'),
    fiberPer100g: number('fiberPer100g'),
    gramsPerUnit: number('gramsPerUnit') || null,
    gramsPerMl: number('gramsPerMl') || null,
  };
}

export class RemoteFoodDatabase implements FoodDatabasePort {
  constructor(private readonly baseUrl: string) {}

  async isAvailable(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return this.baseUrl.trim() !== '';
  }

  /** `null` quando não houve resposta, para não passar por "não existe". */
  private async ask(params: string): Promise<FoodResult[] | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(
        `${this.baseUrl.replace(/\/+$/, '')}/api/foods?${params}${language() === 'pt' ? '' : `&lang=${language()}`}`,
        { signal: controller.signal },
      );
      if (!response.ok) return null;
      const payload: unknown = await response.json();
      const foods = (payload as { foods?: unknown })?.foods;
      if (!Array.isArray(foods)) return null;
      return foods.map(toResult).filter((food): food is FoodResult => food != null);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async search(query: string): Promise<FoodResult[] | null> {
    const term = query.trim();
    if (term.length < 2) return [];
    return this.ask(`q=${encodeURIComponent(term)}`);
  }

  async byBarcode(barcode: string): Promise<BarcodeLookup> {
    const code = barcode.replace(/[^0-9]/g, '');
    if (code.length < 8) return { kind: 'missing' };
    const foods = await this.ask(`barcode=${code}`);
    if (!foods) return { kind: 'offline' };
    return foods[0] ? { kind: 'found', food: foods[0] } : { kind: 'missing' };
  }
}

/** Quando não há backend: uma porta que diz honestamente que está fechada. */
export class UnavailableFoodDatabase implements FoodDatabasePort {
  async isAvailable(): Promise<boolean> {
    return false;
  }

  async search(): Promise<null> {
    return null;
  }

  async byBarcode(): Promise<BarcodeLookup> {
    return { kind: 'offline' };
  }
}
