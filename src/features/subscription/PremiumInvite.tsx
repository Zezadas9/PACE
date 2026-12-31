/**
 * O convite para a premium, onde a IA apareceria.
 *
 * Quem está na versão normal vê o que falta e onde se arranja, uma vez por
 * ecrã e sem nada a tapar o caminho. Tudo o resto continua a funcionar.
 */

import { type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { SUBSCRIPTION_PATH } from '../../core/constants';
import { hasPremium, PRICE } from '../../services/subscription';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Button, Card } from '../../ui/primitives';
import { BrandIcon } from '../../ui/BrandIcon';
import { t, tx } from '../../i18n';

export function usePremium(): boolean {
  const { repos } = useApp();
  useStoreVersion();
  return hasPremium(repos.settings.get().licence);
}

/** Uma linha, para os ecrãs onde a IA era só um atalho. */
export function PremiumRow({ title }: { title: string }): ReactElement {
  const navigate = useNavigate();
  return (
    <Card variant="quiet" onClick={() => navigate(SUBSCRIPTION_PATH)}>
      <div className="row">
        <BrandIcon name="ia" size={30} />
        <div className="grow" style={{ marginLeft: 'var(--s-3)' }}>
          <p className="t-eyebrow">{title}</p>
          <p className="t-sm muted" style={{ marginTop: '0.2rem' }}>{t('Faz parte da PACE Premium.')}</p>
        </div>
        <span className="today-cta">{t('Ver')}</span>
      </div>
    </Card>
  );
}

/** No lugar da conversa, para quem abriu o treinador sem ter a premium. */
export function PremiumCard(): ReactElement {
  const navigate = useNavigate();
  return (
    <Card>
      <p className="t-h2">{t('O treinador faz parte da PACE Premium')}</p>
      <p className="t-sm muted" style={{ margin: '0.4rem 0 1rem' }}>
        {tx('Faz-te treinos e planos de corrida, vê uma refeição por uma fotografia e responde com base nos teus dados. São {0}. O resto da PACE é grátis.', PRICE)}
      </p>
      <Button variant="primary" block label={t('Ver a premium')} onClick={() => navigate(SUBSCRIPTION_PATH)} />
    </Card>
  );
}
