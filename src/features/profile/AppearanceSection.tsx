/**
 * A língua, o tema e a cor da chama.
 *
 * O tema tem duas opções, e só duas. "Seguir o sistema" foi retirado: a escolha é feita no
 * primeiro arranque e vive aqui a partir daí.
 */

import type { ReactElement } from 'react';
import { THEME_OPTIONS } from '../../core/constants';
import { updatePreferences } from '../../services/profile';
import { useApp, useFeedback, usePreferences } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Field, Segmented } from '../../ui/form';
import { FlamePicker } from '../rewards/FlamePicker';
import { LanguagePicker } from './LanguagePicker';
import { t } from '../../i18n';

export function AppearanceSection(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const preferences = usePreferences();

  return (
    <section>
      <SectionHeader title={t('Língua e aspeto')} />
      <Card>
        <div style={{ marginBottom: 'var(--s-5)' }}>
          <Field label={t('Língua')}><LanguagePicker /></Field>
        </div>
        <Field label={t('Tema')}>
          <Segmented
            ariaLabel={t('Tema')}
            value={preferences.theme}
            options={THEME_OPTIONS}
            onChange={(theme) => {
              updatePreferences(repos, { theme });
              feedback.touch();
            }}
          />
        </Field>
        <div style={{ marginTop: 'var(--s-5)' }}>
          <Field label={t('Cor da chama')}><FlamePicker /></Field>
        </div>
      </Card>
    </section>
  );
}
