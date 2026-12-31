/**
 * O ecrã não adormece enquanto uma sessão decorre.
 *
 * Com o ecrã apagado, o telemóvel suspende a página — e a voz, o relógio e o
 * GPS param com ela. Uma corrida guiada que fica muda ao fim de trinta
 * segundos não guia ninguém.
 */

import { useEffect } from 'react';
import { usePlatform } from '../../app/providers/appContext';

export function useWakeLock(active: boolean): void {
  const { device } = usePlatform();
  useEffect(() => (active ? device.keepAwake() : undefined), [active, device]);
}
