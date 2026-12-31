/**
 * Mantém a equipa a par.
 *
 * Diz-lhe o que mudou pouco depois de mudar, e volta a perguntar quando a
 * aplicação regressa ao ecrã, que é quando os outros já fizeram alguma coisa.
 */

import { useEffect } from 'react';
import { loadTeam, syncTeam, teamOf } from '../services/team';
import { useApp, useStoreVersion } from './providers/appContext';

const DEBOUNCE_MS = 2500;

export function useTeamSync(): void {
  const { repos, store, platform } = useApp();
  const version = useStoreVersion();

  useEffect(() => {
    const run = (): void => { void syncTeam({ repos, store, platform }); };
    void loadTeam({ repos, store, platform }).then(run);
    return platform.device.onAppStateChange((state) => { if (state === 'active') run(); });
  }, [repos, store, platform]);

  useEffect(() => {
    if (!teamOf(repos).code) return;
    const id = window.setTimeout(() => { void syncTeam({ repos, store, platform }, true); }, DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [repos, store, platform, version]);
}
