import { describeFailure } from '../services/report';
import { PaceMark } from '../ui/Logo';
import { t } from '../i18n';
import { ProblemScreen } from './ProblemScreen';

/** Shown while the store loads, and when boot fails. */

export function BootScreen({ error }: { error?: Error }): React.ReactElement {
  if (error) {
    return (
      <ProblemScreen
        title={t('A PACE não arrancou')}
        body={t('Tenta outra vez. Se continuar, envia o problema.')}
        failure={describeFailure(error)}
        onRetry={() => window.location.reload()}
      />
    );
  }
  return (
    <div className="boot" aria-busy="true">
      <PaceMark size={72} animated />
      <span className="visually-hidden">{t('A carregar')}</span>
    </div>
  );
}
