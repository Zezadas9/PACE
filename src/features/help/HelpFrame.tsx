/**
 * A moldura da ajuda e das páginas legais.
 *
 * Abrem-se sem perfil, de propósito: a privacidade lê-se antes de escrever o que
 * quer que seja, e quem não consegue entrar também tem de poder pedir ajuda. Por
 * isso não têm a barra de baixo, e trazem a seta para voltar.
 */

import type { ReactElement, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_PATH } from '../../core/constants';
import { Screen } from '../../app/navigation/Screen';
import { IconButton } from '../../ui/primitives';
import { t } from '../../i18n';

export function HelpFrame({
  title, subtitle, children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}): ReactElement {
  const navigate = useNavigate();
  const { key } = useLocation();
  // `default` é a primeira página que se abriu: não há para onde voltar.
  const back = (): void => {
    if (key === 'default') void navigate(DEFAULT_PATH, { replace: true });
    else void navigate(-1);
  };

  return (
    <Screen>
      <header className="help-head">
        <IconButton icon="chevronLeft" label={t('Voltar')} onClick={back} />
        <h1 className="t-title balance">{title}</h1>
        {subtitle ? <p className="t-sm muted">{subtitle}</p> : null}
      </header>
      {children}
    </Screen>
  );
}
