/**
 * Mantém a conta em dia sem ninguém dar por isso.
 *
 * Guarda pouco depois de se mexer nalguma coisa, e volta a olhar quando a
 * aplicação regressa ao ecrã, que é quando outro telemóvel pode ter mudado. Sem
 * conta não faz nada. Sem rede fica para a próxima.
 */

import { useEffect, useRef } from 'react';
import { accountOf, syncAccount } from '../services/account';
import { useApp, useStoreVersion } from './providers/appContext';

const SETTLE_MS = 20_000;
/** O armazenamento do servidor conta as escritas: um treino inteiro são poucas. */
const MIN_GAP_MS = 3 * 60_000;

export function useAccountSync(): void {
  const { repos, store, platform } = useApp();
  const version = useStoreVersion();
  const last = useRef(0);

  useEffect(() => {
    const run = (): void => {
      if (!accountOf(repos).code) return;
      last.current = Date.now();
      void syncAccount({ repos, store, platform });
    };
    run();
    return platform.device.onAppStateChange(run);
  }, [repos, store, platform]);

  useEffect(() => {
    if (!accountOf(repos).code) return;
    const wait = Math.max(SETTLE_MS, last.current + MIN_GAP_MS - Date.now());
    const id = window.setTimeout(() => {
      last.current = Date.now();
      void syncAccount({ repos, store, platform });
    }, wait);
    return () => window.clearTimeout(id);
  }, [repos, store, platform, version]);
}
