/** Escrever a quem faz a PACE, e as páginas legais. */

import { useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { DELETE_PATH, PRIVACY_PATH, TERMS_PATH } from '../../core/constants';
import { OWNER } from '../../legal/owner';
import { canReport, details, sendReport } from '../../services/report';
import { Row, Rows } from '../../ui/data';
import { Field, Input, TextArea } from '../../ui/form';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { t } from '../../i18n';
import { HelpFrame } from './HelpFrame';

const PROBLEMS = {
  email: t('Este email não parece estar bem escrito.'),
  limit: t('Hoje já não dá para enviar mais. Tenta amanhã.'),
  failed: t('Não consegui enviar. Vê se tens rede e tenta outra vez.'),
};

function MessageForm(): ReactElement {
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<'email' | 'limit' | 'failed' | null>(null);
  const { build, device } = details();

  const send = (): void => {
    setBusy(true);
    setProblem(null);
    void sendReport({ kind: 'mensagem', text, email })
      .then((outcome) => { if (outcome === 'sent') setSent(true); else setProblem(outcome); })
      .finally(() => setBusy(false));
  };

  if (sent) {
    return (
      <Card>
        <div className="stack stack-4" role="status">
          <div>
            <p className="t-h2">{t('Mensagem enviada')}</p>
            <p className="t-sm muted" style={{ marginTop: '0.3rem' }}>
              {email.trim() ? t('Se for preciso, respondemos para {0}.', email.trim()) : t('Lemos todas. Como não deixaste email, não podemos responder.')}
            </p>
          </div>
          <Button variant="outline" block label={t('Escrever outra')} onClick={() => { setSent(false); setText(''); }} />
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="stack stack-4">
        <Field label={t('Mensagem')}>
          <TextArea
            value={text} rows={5} maxLength={3000} onChange={setText}
            placeholder={t('Uma dúvida, uma ideia, ou algo que não funcionou')}
          />
        </Field>
        <Field
          label={t('O teu email (opcional)')} hint={t('Só para te respondermos.')}
          error={problem === 'email' ? PROBLEMS.email : undefined}
        >
          <Input
            type="email" inputMode="email" autoComplete="email" value={email} maxLength={254}
            placeholder={t('nome@exemplo.pt')} invalid={problem === 'email'} onChange={setEmail}
          />
        </Field>
        {problem && problem !== 'email' ? <p className="t-sm" role="alert">{PROBLEMS[problem]}</p> : null}
        <Button
          variant="primary" block disabled={busy || text.trim() === ''}
          label={busy ? t('A enviar…') : t('Enviar')} onClick={send}
        />
        <details className="t-sm muted report-details">
          <summary>{t('Vai também a versão da PACE e o tipo de telemóvel. Os teus registos não vão.')}</summary>
          <pre>{`${build}\n${device}`}</pre>
        </details>
      </div>
    </Card>
  );
}

export function HelpScreen(): ReactElement {
  const navigate = useNavigate();

  return (
    <HelpFrame title={t('Ajuda')} subtitle={canReport() ? t('Escreve a quem faz a PACE.') : undefined}>
      {canReport() ? <MessageForm /> : null}
      {OWNER.email ? (
        <p className="t-sm muted">
          {t('Também podes escrever para:')} <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
        </p>
      ) : null}
      <section>
        <SectionHeader title={t('Os teus dados')} />
        <Card variant="flush">
          <Rows>
            <Row icon="lock" title={t('Privacidade')} chevron onClick={() => void navigate(PRIVACY_PATH)} />
            <Row icon="file" title={t('Termos de utilização')} chevron onClick={() => void navigate(TERMS_PATH)} />
            <Row icon="trash" title={t('Apagar a conta e os dados')} chevron onClick={() => void navigate(DELETE_PATH)} />
          </Rows>
        </Card>
      </section>
    </HelpFrame>
  );
}
