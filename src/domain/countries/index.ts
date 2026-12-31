/**
 * Os países, e quantas vezes já se percorreram de ponta a ponta.
 *
 * O comprimento é a linha reta entre os dois pontos mais afastados, sem as ilhas
 * que ficam longe. Os números vêm de `lengths.ts` e os contornos de
 * `shapes.json`, os dois gerados. Os contornos pesam, e só se vão buscar quando
 * há um mapa para mostrar.
 */

import { APP } from '../../core/constants';
import { COUNTRY_KM } from './lengths';

/** Metros de ponta a ponta. Zero num país que não se conhece. */
export function countryLength(code: string): number {
  return (COUNTRY_KM[code] ?? 0) * 1000;
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([APP.locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Todos, por ordem alfabética de quem lê. */
export function countryList(): Array<{ code: string; name: string }> {
  return Object.keys(COUNTRY_KM)
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, APP.locale));
}

/* --- O país de quem usa ------------------------------------------------------------- */

/** O de quem fala a língua, quando nem a região nem o fuso dizem mais nada. */
const OF_LANGUAGE: Record<string, string> = { pt: 'PT', es: 'ES', fr: 'FR', en: 'GB' };

function countryOfZone(zone: string): string | null {
  try {
    return Object.keys(COUNTRY_KM).find((code) => {
      const locale = new Intl.Locale(`und-${code}`) as Intl.Locale & {
        getTimeZones?: () => string[] | undefined; timeZones?: string[];
      };
      return (locale.getTimeZones?.() ?? locale.timeZones)?.includes(zone);
    }) ?? null;
  } catch {
    return null;
  }
}

/**
 * Um palpite, até alguém o corrigir.
 *
 * Primeiro o fuso horário: há muita gente com o telemóvel em inglês dos Estados
 * Unidos sem nunca lá ter ido. Depois a região da língua, e por fim a língua.
 */
export function guessCountry(zone: string | null, languages: readonly string[]): string {
  const fromZone = zone ? countryOfZone(zone) : null;
  if (fromZone) return fromZone;
  const regions = languages.map((tag) => /-([A-Z]{2})\b/.exec(tag)?.[1]);
  return regions.find((code) => code && COUNTRY_KM[code])
    ?? OF_LANGUAGE[(languages[0] ?? '').slice(0, 2)] ?? 'PT';
}

/* --- A meta --------------------------------------------------------------------------- */

export interface Crossing {
  /** Metros de ponta a ponta. */
  length: number;
  /** Quantas vezes já se percorreu inteiro. */
  times: number;
  /** Quanto já se fez da vez que está a decorrer, de 0 a 1. */
  ratio: number;
  /** Metros que faltam para esta vez acabar. */
  left: number;
}

/** O que `metres` dão para andar num país. Null num que não se conhece. */
export function crossing(code: string, metres: number): Crossing | null {
  const length = countryLength(code);
  if (length === 0) return null;
  const done = Math.max(0, metres);
  const times = Math.floor(done / length);
  const now = done - times * length;
  return { length, times, ratio: now / length, left: length - now };
}

/* --- O mapa ----------------------------------------------------------------------------- */

export const MAP_WIDTH = 360;
export const MAP_HEIGHT = 320;

export interface CountryShape {
  land: string;
  /** As duas pontas, da de baixo para a de cima. */
  ends: [{ x: number; y: number }, { x: number; y: number }];
}

type Packed = Record<string, [string, number, number, number, number]>;

export async function countryShape(code: string): Promise<CountryShape | null> {
  const { default: shapes } = await import('./shapes.json');
  const found = (shapes as unknown as Packed)[code];
  if (!found) return null;
  const [land, x0, y0, x1, y1] = found;
  return { land, ends: [{ x: x0, y: y0 }, { x: x1, y: y1 }] };
}
