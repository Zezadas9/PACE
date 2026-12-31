/**
 * A língua, o tema, a cor da chama e o movimento.
 *
 * O tema tem duas opções, e só duas. "Seguir o sistema" foi retirado: a escolha é feita no
 * primeiro arranque e vive aqui a partir daí.
 */

import type { ReactElement } from 'react';
import { THEME_OPTIONS } from '../../core/constants';
import type { MotionPreference } from '../../core/types';
import { updatePreferences } from '../../services/profile';
import { useApp, useFeedback, usePreferences } from '../../app/providers/appContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Field, Segmented } from '../../ui/form';
import { systemWantsCalm } from '../../ui/motion';
import { FlamePicker } from '../rewards/FlamePicker';
import { LanguagePicker } from './LanguagePicker';
import { t } from '../../i18n';

const MOTION_OPTIONS: ReadonlyArray<{ id: MotionPreference; label: string }> = [
  { id: 'system', label: t('Automático') }, { id: 'always', label: t('Sempre') }, { id: 'never', label: t('Nunca') },
];

export function AppearanceSection(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const preferences = usePreferences();
  const motion = preferences.motion ?? 'system';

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
        <div className="stack stack-2" style={{ marginTop: 'var(--s-5)' }}>
          <Field label={t('Animações')}>
            <Segmented
              ariaLabel={t('Animações')}
              value={motion}
              options={MOTION_OPTIONS}
              onChange={(next) => {
                updatePreferences(repos, { motion: next });
                feedback.touch();
              }}
            />
          </Field>
          {motion === 'system' ? (
            <p className="t-sm muted">
              {systemWantsCalm()
                ? t('O teu telemóvel tem "Reduzir movimento" ligado, e por isso os ícones estão parados. Escolhe "Sempre" para os veres mexer.')
                : t('Segue o telemóvel: param se ligares "Reduzir movimento" nas definições dele.')}
            </p>
          ) : null}
        </div>
      </Card>
    </section>
  );
}
