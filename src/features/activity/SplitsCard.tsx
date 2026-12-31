/** O ritmo de cada quilómetro: quem foi mais depressa tem a barra maior. */

import type { ReactElement } from 'react';
import type { ActivitySession } from '../../core/types';
import * as format from '../../core/utils/format';
import { kmSplits } from '../../domain/activity';
import { Card } from '../../ui/primitives';
import { t } from '../../i18n';

export function SplitsCard({ session }: { session: ActivitySession }): ReactElement | null {
  const splits = kmSplits(session);
  const known = splits.filter((split): split is number => split !== null);
  if (splits.length < 2) return null;
  const best = Math.min(...known);
  return (
    <Card>
      <p className="t-eyebrow">{t('Ritmo por km')}</p>
      <ol className="splits">
        {splits.map((split, index) => (
          <li key={index} data-best={String(split === best)}>
            <span>{index + 1}</span>
            <i>{split === null ? null : <b style={{ width: `${(best / split) * 100}%` }} />}</i>
            <span className="t-num">{split === null ? '—' : format.pace(split, 'km')}</span>
          </li>
        ))}
      </ol>
      {known.length < splits.length ? (
        <p className="t-sm muted-2">{t('Fica sem ritmo o quilómetro em que o GPS falhou.')}</p>
      ) : null}
    </Card>
  );
}
