/** A cor da chama. "Automática" vai mudando com os marcos; as outras ficam. */

import type { ReactElement } from 'react';
import type { FlameColor } from '../../core/types';
import { updatePreferences } from '../../services/profile';
import { useApp, useFeedback, usePreferences } from '../../app/providers/appContext';
import { Art, FLAME_LABELS, FLAME_PALETTES, flameVars } from '../../ui/art';
import { t } from '../../i18n';

const CHOICES = Object.keys(FLAME_LABELS) as FlameColor[];
const AUTO = ['laranja', 'roxo', 'azul'] as const;

export function FlamePicker(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const current = usePreferences().flame ?? 'auto';

  return (
    <div className="flame-picker" role="group" aria-label={t('Cor da chama')}>
      {CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          className="flame-choice"
          aria-pressed={choice === current}
          onClick={() => { updatePreferences(repos, { flame: choice }); feedback.touch(); }}
        >
          <span className="flame-swatch" aria-hidden="true">
            {choice === 'auto'
              ? AUTO.map((name) => (
                <Art key={name} name="sequencia" size={24} style={flameVars(FLAME_PALETTES[name])} />
              ))
              : <Art name="sequencia" size={36} style={flameVars(FLAME_PALETTES[choice])} />}
          </span>
          <span>{FLAME_LABELS[choice]}</span>
        </button>
      ))}
    </div>
  );
}
