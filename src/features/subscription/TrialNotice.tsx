/**
 * O aviso de que a experiência está a acabar.
 *
 * Aparece nos últimos três dias, e não antes: uma contagem decrescente ligada
 * desde o primeiro dia transforma uma semana a experimentar numa semana a ser
 * cobrada. E some-se assim que a assinatura existir.
 *
 * Diz o que falta e o que acontece depois, e mais nada. Sem "última
 * oportunidade", sem vermelho: quem não quiser a premium fica com a normal.
 */

import { useMemo, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { SUBSCRIPTION_PATH } from '../../core/constants';
import { PRICE, trialDaysLeft } from '../../services/subscription';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Card } from '../../ui/primitives';
import { t, tx } from '../../i18n';

/** A partir de quantos dias a faltar é que vale a pena dizer alguma coisa. */
const WARN_DAYS = 3;

export function TrialNotice(): ReactElement | null {
  const { repos } = useApp();
  const version = useStoreVersion();
  const navigate = useNavigate();

  const licence = useMemo(() => repos.settings.get().licence, [repos, version]);
  const days = trialDaysLeft(licence);
  if (days == null || days > WARN_DAYS) return null;

  return (
    <Card onClick={() => navigate(SUBSCRIPTION_PATH)}>
      <div className="row row-between">
        <div className="grow">
          <p className="t-eyebrow">{t('Experiência da premium')}</p>
          <p className="t-h1" style={{ marginTop: '0.25rem' }}>
            {days === 0 ? t('Acaba hoje') : days === 1 ? t('Falta 1 dia') : t('Faltam {0} dias', days)}
          </p>
          <p className="t-sm muted">
            {tx('Depois ficas com a versão normal, que é grátis. A premium são {0}.', PRICE)}
          </p>
        </div>
        <span className="today-cta">{t('Ver')}</span>
      </div>
    </Card>
  );
}
