/**
 * O lembrete de que os dados só existem aqui.
 *
 * Aparece quando já há o que perder, e cala-se duas semanas com um toque. Quem
 * tem conta, ou fez uma cópia há pouco, nunca o vê.
 */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { backupDue, snoozeBackup } from '../../services/backup';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Button, Card } from '../../ui/primitives';
import { BrandIcon } from '../../ui/BrandIcon';
import { t } from '../../i18n';

export function BackupNudge(): ReactElement | null {
  const { repos, store, platform } = useApp();
  const navigate = useNavigate();
  useStoreVersion();

  if (!backupDue(store, repos)) return null;
  const accounts = platform.account.available();

  return (
    <Card>
      <div className="row">
        <BrandIcon name="cadeado" size={40} />
        <div className="grow">
          <p className="t-h2">{t('Guarda os teus dados')}</p>
          <p className="t-sm muted" style={{ marginTop: '0.2rem' }}>
            {t('Só existem neste telemóvel. Se o perderes, perdes tudo.')}
          </p>
        </div>
      </div>
      <div className="grid-2" style={{ marginTop: 'var(--s-4)' }}>
        <Button variant="ghost" block label={t('Agora não')} onClick={() => snoozeBackup(repos)} />
        <Button
          variant="primary" block label={accounts ? t('Criar conta') : t('Fazer cópia')}
          onClick={() => navigate('/perfil', { state: { conta: accounts } })}
        />
      </div>
    </Card>
  );
}
