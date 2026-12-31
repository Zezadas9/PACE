/**
 * Denunciar uma resposta da IA, sem sair daqui. A Google Play exige-o a todas as
 * apps que mostram texto feito por uma IA.
 */

import { useState, type ReactElement } from 'react';
import { answerText } from '../../domain/coach/answerText';
import type { CoachTurn } from '../../domain/coach/types';
import { canReport, sendReport } from '../../services/report';
import { useUi } from '../../app/providers/uiContext';
import { Sheet } from '../../ui/Sheet';
import { Field, TextArea } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { t } from '../../i18n';

export function ReportAnswer({ turn }: { turn: CoachTurn | null }): ReactElement | null {
  const [open, setOpen] = useState(false);
  const answer = turn ? answerText(turn) : '';
  if (!answer || !canReport()) return null;
  return (
    <>
      <button type="button" className="coach-report t-sm muted-2" onClick={() => setOpen(true)}>
        {t('Denunciar resposta')}
      </button>
      {open ? <ReportAnswerSheet answer={answer} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ReportAnswerSheet({ answer, onClose }: { answer: string; onClose: () => void }): ReactElement {
  const { toast } = useUi();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = (): void => {
    setBusy(true);
    setProblem(null);
    void sendReport({
      kind: 'mensagem', text: `Denúncia de uma resposta da IA. ${reason.trim()}`.trim(), failure: answer,
    }).then((outcome) => {
      if (outcome === 'sent') {
        toast(t('Denúncia enviada.'));
        onClose();
        return;
      }
      setBusy(false);
      setProblem(outcome === 'limit'
        ? t('Hoje já não dá para enviar mais. Tenta amanhã.')
        : t('Não consegui enviar. Vê se tens rede e tenta outra vez.'));
    });
  };

  return (
    <Sheet
      title={t('Denunciar a resposta da IA')} onClose={onClose}
      footer={<Button variant="danger" block label={busy ? t('A enviar…') : t('Denunciar')} disabled={busy} onClick={send} />}
    >
      <div className="stack stack-4">
        <p className="t-sm muted">
          {t('Se a resposta for ofensiva, perigosa ou errada, diz-nos. Chega a quem faz a PACE, com a resposta da IA. A tua pergunta não vai.')}
        </p>
        <Field label={t('O que se passa? (opcional)')}>
          <TextArea value={reason} rows={3} maxLength={500} onChange={setReason} />
        </Field>
        <details className="t-sm muted report-details">
          <summary>{t('Ver o que vai')}</summary>
          <pre>{answer}</pre>
        </details>
        {problem ? <p className="coach-notice-line" role="alert">{problem}</p> : null}
      </div>
    </Sheet>
  );
}
