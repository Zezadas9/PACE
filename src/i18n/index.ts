/**
 * PACE — as línguas.
 *
 * Os textos escrevem-se em português, onde são usados: `t('Guardar')`. O próprio
 * texto é a chave, e as outras línguas estão em `src/i18n/<língua>.json`. O que
 * lá faltar aparece em português, em vez de aparecer um código.
 *
 * O dicionário carrega-se antes de tudo o resto (ver `src/main.tsx`), porque há
 * textos em constantes que se leem uma vez, ao abrir. Mudar de língua é voltar a
 * abrir a aplicação.
 *
 * A língua é deste telemóvel, e por isso não vai na conta nem na cópia.
 */

import { Fragment, createElement, type ReactNode } from 'react';

export type Language = 'pt' | 'en' | 'es' | 'fr';

export const LANGUAGES: ReadonlyArray<{ id: Language; label: string; locale: string }> = [
  { id: 'pt', label: 'Português', locale: 'pt-PT' },
  { id: 'en', label: 'English', locale: 'en-GB' },
  { id: 'es', label: 'Español', locale: 'es-ES' },
  { id: 'fr', label: 'Français', locale: 'fr-FR' },
];

const KEY = 'pace.idioma';
const SNAPSHOT_KEY = 'pace.snapshot';

type Foreign = Exclude<Language, 'pt'>;

const DICTIONARIES: Record<Foreign, () => Promise<{ default: Record<string, string> }>> = {
  en: () => import('./en.json'),
  es: () => import('./es.json'),
  fr: () => import('./fr.json'),
};

/** Os alimentos vão à parte: "Laranja" também é uma cor. */
const FOODS: Record<Foreign, () => Promise<{ default: unknown }>> = {
  en: () => import('./foods.en.json'),
  es: () => import('./foods.es.json'),
  fr: () => import('./foods.fr.json'),
};

let current: Language = 'pt';
let words: Record<string, string> = {};
let foods: Record<string, readonly [string, string]> = {};

const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some((language) => language.id === value);

export const language = (): Language => current;
export const locale = (): string => LANGUAGES.find(({ id }) => id === current)!.locale;

/** Um número escrito à mão, com a vírgula ou o ponto da língua. */
export const comma = (number: string): string => (current === 'en' ? number : number.replace('.', ','));

/** O nome de um alimento da tabela e as outras palavras por que se procura. Em português, nada. */
export const foodWords = (code: string): readonly [name: string, also: string] | undefined => foods[code];

const HOLE = /\{(\d+)\}/g;

/** O texto na língua escolhida. `{0}`, `{1}` são os valores, pela ordem em que vêm. */
export function t(text: string, ...values: ReadonlyArray<string | number | null | undefined>): string {
  const found = words[text] ?? text;
  return values.length === 0 ? found : found.replace(HOLE, (_, index: string) => String(values[Number(index)]));
}

/** Como o `t`, quando entre as palavras há um ícone, um destaque ou outro elemento. */
export function tx(text: string, ...nodes: ReactNode[]): ReactNode {
  const parts = (words[text] ?? text).split(HOLE);
  return createElement(Fragment, null, ...parts.map((part, index) => (index % 2 ? nodes[Number(part)] : part)));
}

/** A primeira língua do telemóvel que a PACE fala. Sem nenhuma, inglês. */
export function guessLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const id = tag.slice(0, 2).toLowerCase();
    if (isLanguage(id)) return id;
  }
  return preferred.length > 0 ? 'en' : 'pt';
}

function savedLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (isLanguage(saved)) return saved;
    // Quem já usava a PACE usava-a em português. Para os outros vale a do
    // telemóvel, que se guarda: na próxima abertura já há dados.
    const first = window.localStorage.getItem(SNAPSHOT_KEY)
      ? 'pt' : guessLanguage(navigator.languages ?? [navigator.language]);
    window.localStorage.setItem(KEY, first);
    return first;
  } catch {
    return guessLanguage(navigator.languages ?? [navigator.language]);
  }
}

/** Põe a língua pronta. Sem conseguir o dicionário, a PACE abre em português. */
export async function startLanguage(wanted: Language = savedLanguage()): Promise<void> {
  current = 'pt';
  words = {};
  foods = {};
  if (wanted !== 'pt') {
    try {
      const [texts, names] = await Promise.all([DICTIONARIES[wanted](), FOODS[wanted]()]);
      words = texts.default;
      foods = names.default as typeof foods;
      current = wanted;
    } catch {
      /* Sem rede na primeira vez. Da próxima tenta-se outra vez. */
    }
  }
  if (typeof document !== 'undefined') document.documentElement.lang = locale();
}

export function chooseLanguage(wanted: Language): void {
  if (wanted === current) return;
  try {
    window.localStorage.setItem(KEY, wanted);
  } catch {
    return;
  }
  window.location.reload();
}
