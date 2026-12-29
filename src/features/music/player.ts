/**
 * O que está a tocar dentro da PACE.
 *
 * Vive fora dos ecrãs: a música não pode parar por se ter mudado de separador.
 * Nada disto se guarda — reabrir a aplicação não põe música a tocar sozinha.
 */

import { useSyncExternalStore } from 'react';
import { embedOf } from '../../domain/music';

export interface NowPlaying { url: string; title: string }

let current: NowPlaying | null = null;
const listeners = new Set<() => void>();

function set(next: NowPlaying | null): void {
  current = next;
  for (const listener of listeners) listener();
}

/** Abre o leitor. Falso quando essa música só toca na app dela. */
export function playHere(url: string, title: string): boolean {
  if (!embedOf(url)) return false;
  if (current?.url !== url) set({ url, title });
  return true;
}

export function stopHere(): void {
  set(null);
}

export function useNowPlaying(): NowPlaying | null {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => current,
  );
}
