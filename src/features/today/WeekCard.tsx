/**
 * O resumo da semana que passou, por fazer.
 *
 * Só aparece a quem tem a Max, quando há registos para contar, e some-se depois
 * de feito. É o toque que o pede: a IA nunca lê a semana de ninguém sozinha.
 */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { pendingWeek } from '../../services/coach';
import { hasMax } from '../../services/subscription';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Card } from '../../ui/primitives';
import { BrandIcon } from '../../ui/BrandIcon';

export function WeekCard(): ReactElement | null {
  const { repos } = useApp();
  const navigate = useNavigate();
  useStoreVersion();

  const label = hasMax(repos.settings.get().licence) ? pendingWeek(repos) : null;
  if (!label) return null;

  return (
    <Card onClick={() => navigate('/ia?semana=1')}>
      <div className="row">
        <BrandIcon name="ia" size={40} />
        <div className="grow" style={{ marginLeft: 'var(--s-3)' }}>
          <p className="t-eyebrow">Semana de {label}</p>
          <p className="t-h2" style={{ marginTop: '0.2rem' }}>O resumo da tua semana</p>
          <p className="t-sm muted">Não gasta perguntas.</p>
        </div>
        <span className="today-cta">Fazer</span>
      </div>
    </Card>
  );
}
