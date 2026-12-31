/**
 * A assinatura, no Perfil.
 *
 * É daqui que se volta a ela depois de pagar: quem quer mudar o cartão ou
 * cancelar tem de encontrar onde. Sem loja configurada não aparece.
 */

import { type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { SUBSCRIPTION_PATH } from '../../core/constants';
import type { LicenceSettings } from '../../core/types';
import { longDate } from '../../core/utils/date';
import { hasPremium, planName, trialDaysLeft } from '../../services/subscription';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Row } from '../../ui/data';
import { t } from '../../i18n';

function summary(licence: LicenceSettings): string {
  if (licence.state === 'lifetime') return t('Tua para sempre');
  if (!hasPremium(licence)) return t('Tens a versão normal. Vê o que as pagas juntam');
  if (licence.state === 'paid') {
    return licence.endsAt
      ? t('Cancelada. Podes usar até {0}', longDate(licence.endsAt.slice(0, 10)))
      : t('Ativa. Gerir ou cancelar');
  }
  const days = trialDaysLeft(licence);
  if (days === null) return t('Ver como funciona');
  return days === 1 ? t('Falta 1 dia de experiência') : t('Faltam {0} dias de experiência', days);
}

export function SubscriptionSection(): ReactElement | null {
  const { repos } = useApp();
  useStoreVersion();
  const navigate = useNavigate();

  const { licence } = repos.settings.get();
  if (licence.state === null || licence.state === 'unmanaged') return null;

  return (
    <section>
      <SectionHeader title={t('Assinatura')} />
      <Card variant="flush">
        <Row
          brand="planos" title={planName(licence) === 'Max' ? t('PACE Max') : t('PACE Premium')}
          sub={summary(licence)} chevron
          onClick={() => navigate(SUBSCRIPTION_PATH)}
        />
      </Card>
    </section>
  );
}
