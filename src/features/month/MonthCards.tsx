/** Por onde se chega ao resumo do mês: um convite no Hoje, e a lista nas Conquistas. */

import { useMemo, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { allMonths, pendingMonth } from '../../services/month';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { SectionHeader } from '../../ui/primitives';
import { MonthDots } from './MonthDots';
import { monthName, monthPath } from './pages';
import { t, tx } from '../../i18n';

/** Só nos primeiros dias do mês, e até ser aberto. */
export function MonthInvite(): ReactElement | null {
  const { repos } = useApp();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const recap = useMemo(() => pendingMonth(repos), [repos, version]);
  if (!recap) return null;

  return (
    <button type="button" className="month-invite" onClick={() => void navigate(monthPath(recap.month))}>
      <MonthDots recap={recap} />
      <span>
        <span className="title">{tx('O teu {0} está pronto', monthName(recap))}</span>
        <span className="sub">{t('O que fizeste no mês todo, para ver e partilhar.')}</span>
      </span>
      <span className="today-cta">{t('Ver')}</span>
    </button>
  );
}

export function MonthsSection(): ReactElement | null {
  const { repos } = useApp();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const months = useMemo(() => allMonths(repos), [repos, version]);
  if (months.length === 0) return null;

  return (
    <section>
      <SectionHeader title={t('Os teus meses')} />
      <div className="months">
        {/* São no máximo doze: o nome do mês chega, sem o ano. */}
        {months.map((recap) => (
          <button
            key={recap.month} type="button" className="month-tile"
            onClick={() => void navigate(monthPath(recap.month))}
          >
            <span className="title">{monthName(recap)}</span>
            <MonthDots recap={recap} />
            <span className="sub">
              {recap.over ? (recap.activeDays === 1 ? t('1 dia ativo') : t('{0} dias ativos', recap.activeDays)) : t('A decorrer')}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
