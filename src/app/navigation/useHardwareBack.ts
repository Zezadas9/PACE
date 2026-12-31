/**
 * O botão de voltar do Android.
 *
 * Fecha primeiro o que estiver aberto por cima, depois volta ao ecrã anterior, e
 * só no primeiro separador é que sai da aplicação. No site não faz nada: a porta
 * nunca chama isto.
 */

import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, TABS } from '../../core/constants';
import { closeTopOverlay } from '../../ui/overlay';
import { usePlatform } from '../providers/appContext';

/** Quem abriu a app por um aviso pode não ter ecrã anterior. O router conta-os. */
const hasPrevious = (): boolean => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;

/** O endereço muda antes de o ecrã acabar de trocar. Quem carrega duas vezes seguidas conta com ele. */
const currentPath = (): string => window.location.hash.slice(1).split('?')[0] || DEFAULT_PATH;

export function useHardwareBack(): void {
  const platform = usePlatform();
  const navigate = useNavigate();
  const go = useRef(navigate);
  useEffect(() => { go.current = navigate; }, [navigate]);

  // Ouve-se uma vez só, e não uma por ecrã: o telemóvel demora a esquecer quem
  // deixou de ouvir, e com dois à escuta um toque andava duas vezes para trás.
  useEffect(() => {
    return platform.device.onBackButton(() => {
      if (closeTopOverlay()) return;
      const path = currentPath();
      if (path === DEFAULT_PATH) {
        void platform.device.leave();
        return;
      }
      const isRootTab = TABS.some((tab) => tab.path === path || tab.also === path);
      if (!isRootTab && hasPrevious()) void go.current(-1);
      else void go.current(DEFAULT_PATH, { replace: true });
    });
  }, [platform]);
}
