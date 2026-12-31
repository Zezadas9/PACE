/** Entrar numa conta que já existe, com o código. */

import { useState, type ReactElement } from 'react';
import { joinAccount, type JoinOutcome } from '../../services/account';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { EmailSheet } from './EmailSheet';
import { useRecovery } from './useRecovery';
import { t } from '../../i18n';

const PROBLEMS: Record<Exclude<JoinOutcome, 'ok'>, string> = {
  invalid: t('O código tem 20 letras e números, depois de PACE.'),
  unknown: t('Não encontro nenhuma conta com esse código.'),
  offline: t('Não cheguei ao servidor. Tenta outra vez daqui a pouco.'),
  outdated: t('O outro telemóvel tem uma PACE mais recente. Fecha e volta a abrir a aplicação.'),
};

export function JoinAccountSheet({
  hasData, onClose, onDone,
}: {
  /** Já há registos neste telemóvel, e a pessoa tem de saber o que lhes acontece. */
  hasData: boolean;
  onClose: () => void;
  onDone: () => void;
}): ReactElement {
  const app = useApp();
  const feedback = useFeedback();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const recovery = useRecovery();

  const join = (): void => {
    void (async () => {
      setBusy(true);
      setProblem(null);
      const outcome = await joinAccount(app, code);
      setBusy(false);
      if (outcome !== 'ok') { setProblem(PROBLEMS[outcome]); return; }
      feedback.play('success');
      onDone();
    })();
  };

  if (lost) return <EmailSheet key="email" mode="recover" hasData={hasData} onClose={() => setLost(false)} onDone={onDone} />;

  return (
    <Sheet
      title={t('Entrar na conta')}
      onClose={onClose}
      footer={(
        <div className="stack stack-2">
          <Button
            variant="primary" block disabled={busy || code.trim() === ''}
            label={busy ? t('A entrar…') : t('Entrar')} onClick={join}
          />
          {recovery ? (
            <Button variant="ghost" block disabled={busy} label={t('Perdi o código')} onClick={() => setLost(true)} />
          ) : null}
        </div>
      )}
    >
      <div className="stack stack-5">
        <Field label={t('Código da conta')} hint={problem ?? t('Está no outro telemóvel, em Perfil, na conta.')}>
          <Input
            value={code} placeholder="PACE-…" maxLength={40} invalid={problem !== null}
            onChange={setCode}
          />
        </Field>
        {hasData ? (
          <p className="t-sm muted">
            {t('O que já registaste neste telemóvel junta-se ao que está na conta. O perfil fica o da conta.')}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
