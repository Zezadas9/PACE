/**
 * Bottom navigation.
 *
 * Link renders an anchor whose click the router intercepts — it never lets
 * the WebView perform a top-level navigation, which inside a Capacitor shell
 * would tear down the app.
 *
 * Cada separador leva o icone ilustrado que lhe corresponde na folha da marca.
 * O que nao esta ativo fica esbatido, para a barra continuar calma e o sitio
 * onde estas ser o unico a cores.
 */

import { Link, useLocation } from 'react-router-dom';
import type { ReactElement } from 'react';
import { TABS } from '../../core/constants';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';
import { useFeedback } from '../providers/appContext';
import { t } from '../../i18n';

const within = (path: string, base: string | undefined): boolean =>
  base !== undefined && (path === base || path.startsWith(`${base}/`));

export function TabBar({ inert }: { inert?: boolean }): ReactElement {
  const feedback = useFeedback();
  const { pathname } = useLocation();

  return (
    <nav className="nav" aria-label={t('Navegação principal')} inert={inert}>
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          to={tab.path}
          className="nav-item"
          aria-current={
            within(pathname, tab.path) || within(pathname, tab.also) ? 'page' : undefined
          }
          onClick={() => feedback.touch()}
        >
          <BrandIcon name={tab.brand as BrandIconName} size={26} />
          <span className="label">{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
