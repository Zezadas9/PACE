/**
 * Quanto se mexe a aplicação.
 *
 * Por omissão segue o telemóvel: quem ligou "Reduzir movimento" vê tudo parado.
 * Mas há quem o tenha ligado por outra razão, ou nem saiba que está ligado, e
 * por isso a escolha também se faz no Perfil.
 *
 * As folhas de estilo leem `data-calm` na raiz; o que se anima por código
 * pergunta a `lessMotion`.
 */

import type { MotionPreference } from '../core/types';

const QUERY = '(prefers-reduced-motion: reduce)';

/** O telemóvel pede menos movimento. */
export const systemWantsCalm = (): boolean => window.matchMedia?.(QUERY).matches ?? false;

export const lessMotion = (): boolean => document.documentElement.dataset.calm === 'true';

/** Aplica a escolha, e acompanha o telemóvel se ele mudar de ideias. */
export function applyMotion(preference: MotionPreference = 'system'): () => void {
  const write = (): void => {
    const calm = preference === 'never' || (preference === 'system' && systemWantsCalm());
    document.documentElement.dataset.calm = String(calm);
  };
  write();
  const query = window.matchMedia?.(QUERY);
  query?.addEventListener?.('change', write);
  return () => query?.removeEventListener?.('change', write);
}
