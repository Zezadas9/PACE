/**
 * Quem abre um convite.
 *
 * Quem já usa a PACE aqui vai direito à equipa. Quem não usa vê primeiro ao que
 * vem; o código fica guardado, e está à espera quando o perfil estiver feito.
 *
 * No iPhone, uma ligação abre no browser e nunca na PACE que está no ecrã
 * principal. Por isso o código está à vista: é escrevê-lo lá.
 */

import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ONBOARDING_PATH, TEAM_PATH } from '../../core/constants';
import { readTeamCode, showTeamCode } from '../../domain/team';
import { keepInvite, teamOf } from '../../services/team';
import { useApp, useUser } from '../../app/providers/appContext';
import { BrandIcon } from '../../ui/BrandIcon';
import { Button } from '../../ui/primitives';
import { PRIVACY } from './words';
import { t } from '../../i18n';

export function InviteScreen(): ReactElement | null {
  const { repos } = useApp();
  const user = useUser();
  const navigate = useNavigate();
  const code = readTeamCode(useParams().code ?? '');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (code && teamOf(repos).code !== code) keepInvite(repos, code);
    setReady(true);
  }, [repos, code]);

  if (!code) return <Navigate to={user?.onboardingCompleted ? TEAM_PATH : ONBOARDING_PATH} replace />;
  // O convite tem de estar guardado antes de se abrir a equipa: é ela que o lê.
  if (!ready) return null;
  if (user?.onboardingCompleted) return <Navigate to={TEAM_PATH} replace />;

  return (
    <div className="screen" data-state="entering">
      <div className="team-invite">
        <BrandIcon name="equipa" size={132} />
        <h1 className="t-title balance">{t('Tens lugar numa equipa PACE')}</h1>
        <p>
          {t('Uma chama em comum, que cresce quando toda a gente faz alguma coisa no dia, e os km de cada pessoa a somar para a mesma meta.')}
        </p>
        <p className="t-sm muted">{PRIVACY}</p>
        <Button
          variant="primary" block label={t('Começar')}
          onClick={() => void navigate(ONBOARDING_PATH, { replace: true })}
        />
        <p className="t-sm muted">
          {t('Já tens a PACE no ecrã principal? Abre-a, vai a Perfil, Equipa, e escreve este código:')}
        </p>
        <p className="team-code">{showTeamCode(code)}</p>
      </div>
    </div>
  );
}
