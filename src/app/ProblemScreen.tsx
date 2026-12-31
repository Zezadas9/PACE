/**
 * "Algo correu mal", com duas saídas: tentar outra vez, e enviar o problema.
 *
 * Não usa nada da aplicação que possa ter falhado também: nem os dados, nem os
 * avisos, nem as folhas. Só a língua e os botões.
 */

import { useState, type ReactElement } from 'react';
import { canReport, details, sendReport, type ReportOutcome } from '../services/report';
import { Button } from '../ui/primitives';
import { language, t } from '../i18n';

const OUTCOMES: Record<ReportOutcome, string> = {
  sent: t('Enviado. Vamos ver o que se passou.'),
  email: '',
  limit: t('Hoje já não dá para enviar mais. Tenta amanhã.'),
  failed: t('Não consegui enviar. Vê se tens rede e tenta outra vez.'),
};

export function ProblemScreen({
  title = t('Algo correu mal'),
  body = t('Este ecrã não abriu. O que já registaste continua guardado.'),
  failure, onRetry, onHome,
}: {
  title?: string;
  body?: string;
  failure: string;
  onRetry: () => void;
  onHome?: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);
  const { build, place, device } = details();

  const send = (): void => {
    setBusy(true);
    void sendReport({ kind: 'erro', text, failure })
      .then(setOutcome)
      .finally(() => setBusy(false));
  };

  return (
    <div className="screen" data-state="entering">
      <div className="problem" role="alert">
        <h1 className="t-title balance">{title}</h1>
        <p className="muted">{body}</p>
        <div className="stack stack-3">
          <Button variant="primary" block label={t('Tentar outra vez')} onClick={onRetry} />
          {canReport() && !open ? (
            <Button variant="outline" block label={t('Enviar o problema')} onClick={() => setOpen(true)} />
          ) : null}
          {onHome ? <Button variant="ghost" block label={t('Ir para o Hoje')} onClick={onHome} /> : null}
        </div>

        {open ? (
          <div className="stack stack-4 problem-report">
            {outcome !== 'sent' ? (
              <>
                <label className="field">
                  <span>{t('O que estavas a fazer? (opcional)')}</span>
                  <textarea
                    className="input" rows={3} maxLength={1000} value={text}
                    onChange={(event) => setText(event.target.value)}
                  />
                </label>
                <details className="t-sm muted">
                  <summary>{t('Ver o que vai')}</summary>
                  <pre>{[failure, build, `${place} · ${language()}`, device].join('\n\n')}</pre>
                </details>
                <p className="t-sm muted">{t('Vai só isto. Os teus registos não vão.')}</p>
              </>
            ) : null}
            {outcome ? <p className="t-sm" role="status">{OUTCOMES[outcome]}</p> : null}
            {outcome !== 'sent' ? (
              <Button variant="outline" block disabled={busy} label={busy ? t('A enviar…') : t('Enviar')} onClick={send} />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
