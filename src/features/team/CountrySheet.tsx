/** Escolher o país. É o de quem escolhe: não muda o de mais ninguém. */

import { useMemo, useState, type ReactElement } from 'react';
import { countryLength, countryList } from '../../domain/countries';
import { longDistance } from '../../core/utils/format';
import { changeCountry } from '../../services/team';
import { useApp, usePreferences } from '../../app/providers/appContext';
import { Field } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { t } from '../../i18n';

export function CountrySheet({ current, onClose }: { current: string; onClose: () => void }): ReactElement {
  const { repos } = useApp();
  const unit = usePreferences().distanceUnit;
  const [country, setCountry] = useState(current);
  const list = useMemo(countryList, []);

  return (
    <Sheet
      title={t('O teu país')} subtitle={t('Serve para medir a meta. Só muda no teu ecrã.')} onClose={onClose}
      footer={(
        <Button
          variant="primary" block label={t('Guardar')}
          onClick={() => { changeCountry(repos, country); onClose(); }}
        />
      )}
    >
      <Field label={t('País')} hint={t('{0} de ponta a ponta, em linha reta.', longDistance(countryLength(country), unit))}>
        <select
          className="input" aria-label={t('País')} value={country}
          onChange={(event) => setCountry(event.target.value)}
        >
          {list.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </select>
      </Field>
    </Sheet>
  );
}
