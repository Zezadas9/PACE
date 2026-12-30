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

function summary(licence: LicenceSettings): string {
  if (licence.state === 'lifetime') return 'Tua para sempre';
  if (!hasPremium(licence)) return 'Tens a versão normal. Vê o que as pagas juntam';
  if (licence.state === 'paid') {
    return licence.endsAt
      ? `Cancelada. Podes usar até ${longDate(licence.endsAt.slice(0, 10))}`
      : 'Ativa. Gerir ou cancelar';
  }
  const days = trialDaysLeft(licence);
  if (days === null) return 'Ver como funciona';
  return days === 1 ? 'Falta 1 dia de experiência' : `Faltam ${days} dias de experiência`;
}

export function SubscriptionSection(): ReactElement | null {
  const { repos } = useApp();
  useStoreVersion();
  const navigate = useNavigate();

  const { licence } = repos.settings.get();
  if (licence.state === null || licence.state === 'unmanaged') return null;

  return (
    <section>
      <SectionHeader title="Assinatura" />
      <Card variant="flush">
        <Row
          brand="planos" title={planName(licence) === 'Max' ? 'PACE Max' : 'PACE Premium'}
          sub={summary(licence)} chevron
          onClick={() => navigate(SUBSCRIPTION_PATH)}
        />
      </Card>
    </section>
  );
}
