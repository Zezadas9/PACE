/** Um mês em quadrados: cheio quando se fez alguma coisa nesse dia. */

import type { CSSProperties, ReactElement } from 'react';
import { fromKey } from '../../core/utils/date';
import type { MonthRecap } from '../../domain/month';
import { monthName } from './pages';
import { t } from '../../i18n';

export function MonthDots({ recap }: { recap: MonthRecap }): ReactElement {
  // A semana começa à segunda.
  const lead = ((fromKey(recap.month)?.getDay() ?? 1) + 6) % 7;
  return (
    <span
      className="month-dots" role="img"
      aria-label={t('{0} dias ativos em {1}', recap.activeDays, monthName(recap))}
    >
      {recap.days.map((day, index) => (
        <i
          key={day.date}
          data-on={String(day.active)}
          data-counts={String(day.counts)}
          style={{ '--i': index, ...(index === 0 ? { gridColumnStart: lead + 1 } : {}) } as CSSProperties}
        />
      ))}
    </span>
  );
}
