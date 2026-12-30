/**
 * Mantem a assinatura em dia, sem dar nas vistas.
 *
 * Uma pergunta ao servidor quando a aplicacao abre e quando volta ao ecra, e
 * so quando vale a pena — o cartao vale dias, e perguntar a cada abertura era
 * ruido. Sem rede nao acontece nada: fica o cartao que ja estava, e a
 * aplicacao continua a abrir ate ele expirar.
 *
 * Entrar numa conta pergunta logo, porque a assinatura pode vir com ela; e
 * criar uma tambem, para a assinatura ficar la escrita.
 */

import { useEffect, useRef } from 'react';
import { accountOf } from '../services/account';
import { shouldSync, syncLicence } from '../services/subscription';
import { useApp, useStoreVersion } from './providers/appContext';

export function useLicenceSync(): void {
  const { repos, platform } = useApp();
  useStoreVersion();

  useEffect(() => {
    const sync = (): void => {
      if (!shouldSync(repos.settings.get().licence)) return;
      void syncLicence(repos, platform).catch(() => {});
    };

    sync();
    return platform.device.onAppStateChange((state) => {
      if (state === 'active') sync();
    });
  }, [repos, platform]);

  // So depois de a conta estar guardada: antes disso o servidor nao a conhece.
  const { code, version } = accountOf(repos);
  const account = version === null ? null : code;
  const known = useRef(account);
  useEffect(() => {
    if (known.current === account) return;
    known.current = account;
    if (account) void syncLicence(repos, platform).catch(() => {});
  }, [repos, platform, account]);
}
