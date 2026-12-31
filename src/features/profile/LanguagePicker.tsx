/** As línguas da PACE, cada uma com o seu nome na sua língua. */

import type { ReactElement } from 'react';
import { useApp } from '../../app/providers/appContext';
import { LANGUAGES, chooseLanguage, language, t } from '../../i18n';

export function LanguagePicker(): ReactElement {
  const { store } = useApp();
  const current = language();
  return (
    <div className="segmented languages" role="group" aria-label={t('Língua')}>
      {LANGUAGES.map(({ id, label }) => (
        <button
          key={id} type="button" lang={id} aria-pressed={id === current}
          // Mudar de língua volta a abrir a aplicação: primeiro guarda-se tudo.
          onClick={() => { void store.flush().then(() => chooseLanguage(id)); }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
