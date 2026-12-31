/**
 * The switch that decides whether an item counts for the perfect day.
 *
 * Given its own component because the wording matters more than the control:
 * users need to understand that this is a promise, not a priority.
 */

import type { ReactElement } from 'react';
import { Switch } from '../../../ui/Switch';
import { t } from '../../../i18n';

export function EssentialToggle({
  value, onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}): ReactElement {
  return (
    <div className="essential-box">
      <Switch
        checked={value}
        onChange={onChange}
        title={t('Essencial para o dia perfeito')}
        subtitle={t('O dia é perfeito quando os essenciais ficam todos feitos. A chama acende com qualquer registo.')}
      />
    </div>
  );
}
