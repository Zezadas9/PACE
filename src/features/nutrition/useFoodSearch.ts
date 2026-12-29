/**
 * A procura nos rótulos do Open Food Facts, enquanto se escreve.
 *
 * Uma resposta que chega fora de horas é deitada fora: quem já vai em "arroz
 * integral" não quer ver os resultados de "arr".
 */

import { useEffect, useState } from 'react';
import type { FoodResult } from '../../platform/types';
import { useApp } from '../../app/providers/appContext';

/** Tempo de sossego antes de perguntar. Uma letra de cada vez não é procura. */
const DEBOUNCE_MS = 450;

export type LabelSearch =
  /** Sem servidor configurado, ou ainda nada para procurar. */
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'results'; foods: FoodResult[] }
  | { kind: 'offline' };

export function useFoodSearch(query: string): LabelSearch {
  const { platform } = useApp();
  const [state, setState] = useState<LabelSearch>({ kind: 'idle' });
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) {
      setState({ kind: 'idle' });
      return undefined;
    }
    let stale = false;
    setState({ kind: 'searching' });
    const timer = setTimeout(() => {
      void (async () => {
        const can = await platform.foodDatabase.isAvailable();
        const foods = can ? await platform.foodDatabase.search(term) : null;
        if (stale) return;
        setState(foods ? { kind: 'results', foods } : { kind: 'offline' });
      })();
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [term, platform]);

  return state;
}
