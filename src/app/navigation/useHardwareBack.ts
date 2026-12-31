/**
 * O botão de voltar do Android.
 *
 * Fecha primeiro o que estiver aberto por cima, depois volta ao ecrã anterior, e
 * só no primeiro separador é que sai da aplicação. No site não faz nada: a porta
 * nunca chama isto.
 */

import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, TABS } from '../../core/constants';
import { closeTopOverlay } from '../../ui/overlay';
import { usePlatform } from '../providers/appContext';

/** Quem abriu a app por um aviso pode não ter ecrã anterior. O router conta-os. */
const hasPrevious = (): boolean => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;

export function useHardwareBack(): void {
  const platform = usePlatform();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    return platform.device.onBackButton(() => {
      if (closeTopOverlay()) return;
      if (location.pathname === DEFAULT_PATH) {
        void platform.device.leave();
        return;
      }
      const isRootTab = TABS.some((tab) => tab.path === location.pathname || tab.also === location.pathname);
      if (!isRootTab && hasPrevious()) void navigate(-1);
      else void navigate(DEFAULT_PATH, { replace: true });
    });
  }, [platform, navigate, location.pathname]);
}
