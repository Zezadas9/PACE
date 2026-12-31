import { PaceMark } from '../ui/Logo';
import { t } from '../i18n';

/** Shown while the store loads, and when boot fails. */

export function BootScreen({ error }: { error?: Error }): React.ReactElement {
  if (error) {
    return (
      <div className="boot" role="alert">
        <h1 className="t-h1">{t('A PACE não arrancou')}</h1>
        <p className="t-sm muted">{error.message}</p>
      </div>
    );
  }
  return (
    <div className="boot" aria-busy="true">
      <PaceMark size={72} animated />
      <span className="visually-hidden">{t('A carregar')}</span>
    </div>
  );
}
