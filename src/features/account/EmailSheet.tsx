/**
 * O email, em dois passos: escrevê-lo, e provar que é nosso com o código que lá
 * chega. Serve para o ligar à conta e para a recuperar sem o código dela.
 */

import { useState, type ReactElement } from 'react';
import { askLink, confirmLink, recoverAccount } from '../../services/account';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { t } from '../../i18n';

const OFFLINE = t('Não cheguei ao servidor. Tenta outra vez daqui a pouco.');

const ASKING = {
  email: t('Este email não parece estar bem escrito.'),
  limit: t('Já foram muitos pedidos hoje. Tenta amanhã.'),
  failed: t('Não consegui enviar o email. Tenta outra vez daqui a pouco.'),
};

const PROVING: Record<string, string> = {
  code: t('Esse código não serve. Confirma se é o último que chegou, e se não passou meia hora.'),
  limit: ASKING.limit,
  taken: t('Este email já recupera outra conta. Usa outro, ou tira-o primeiro da outra.'),
  unknown: t('Não encontro nenhuma conta com este email.'),
  outdated: t('O outro telemóvel tem uma PACE mais recente. Fecha e volta a abrir a aplicação.'),
};

export function EmailSheet({
  mode, hasData, offered, onClose, onDone,
}: {
  mode: 'link' | 'recover';
  /** Ao recuperar: já há registos neste telemóvel. */
  hasData?: boolean;
  /** Logo a seguir a criar a conta: é uma oferta, e diz-se que não. */
  offered?: boolean;
  onClose: () => void;
  /** Com o email disfarçado, quando se ligou um. */
  onDone: (email: string | null) => void;
}): ReactElement {
  const app = useApp();
  const feedback = useFeedback();
  const [email, setEmail] = useState('');
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const linking = mode === 'link';

  const run = (work: () => Promise<string | null>): void => {
    setBusy(true);
    setProblem(null);
    void work().then(setProblem, () => setProblem(OFFLINE)).finally(() => setBusy(false));
  };

  const ask = (): void => run(async () => {
    const answer = linking ? await askLink(app, email) : await app.platform.account.askRecovery(email);
    if (answer.state !== 'sent') return ASKING[answer.state];
    setTicket(answer.ticket);
    setCode('');
    return null;
  });

  const prove = (): void => run(async () => {
    const proof = { email, ticket: ticket ?? '', code };
    if (linking) {
      const answer = await confirmLink(app, proof);
      if (answer.state !== 'ok') return PROVING[answer.state] ?? OFFLINE;
      feedback.play('success');
      onDone(answer.email);
      return null;
    }
    const outcome = await recoverAccount(app, proof);
    if (outcome !== 'ok') return PROVING[outcome] ?? OFFLINE;
    feedback.play('success');
    onDone(null);
    return null;
  });

  const title = linking
    ? (offered ? t('Recuperar por email?') : t('Recuperar por email'))
    : t('Perdi o código');

  return (
    <Sheet
      title={title}
      subtitle={linking ? t('É opcional') : undefined}
      onClose={onClose}
      footer={(
        <div className="stack stack-2">
          {ticket === null ? (
            <Button
              variant="primary" block disabled={busy || !email.includes('@')}
              label={busy ? t('A enviar…') : t('Enviar código')} onClick={ask}
            />
          ) : (
            <Button
              variant="primary" block disabled={busy || code.trim() === ''}
              label={busy ? t('A confirmar…') : linking ? t('Ligar este email') : t('Entrar')} onClick={prove}
            />
          )}
          {ticket === null && offered ? (
            <Button variant="ghost" block label={t('Agora não')} onClick={onClose} />
          ) : null}
          {ticket !== null ? (
            <Button variant="ghost" block disabled={busy} label={t('Usar outro email')} onClick={() => { setTicket(null); setProblem(null); }} />
          ) : null}
        </div>
      )}
    >
      <div className="stack stack-5">
        {ticket === null ? (
          <>
            <p className="t-sm muted">
              {linking
                ? t('Se um dia perderes o código da conta, voltas a entrar com este email.')
                : t('Escreve o email que ligaste à tua conta. Mandamos para lá um código para voltares a entrar.')}
            </p>
            <Field label={t('Email')} error={problem ?? undefined}>
              <Input
                type="email" inputMode="email" autoComplete="email" value={email} maxLength={254}
                placeholder={t('nome@exemplo.pt')} invalid={problem !== null} onChange={setEmail}
              />
            </Field>
            {linking ? (
              <p className="t-sm muted">
                {t('Para isto funcionar, a PACE passa a guardar uma cópia cifrada do teu código, e consegue devolver-to. Sem email, só tu o tens. O endereço não fica guardado, e podes tirá-lo quando quiseres.')}
              </p>
            ) : null}
            {hasData ? (
              <p className="t-sm muted">
                {t('O que já registaste neste telemóvel junta-se ao que está na conta. O perfil fica o da conta.')}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="t-sm muted">
              {linking
                ? t('Mandámos um código para {0}. Pode demorar um minuto. Se não o vires, procura no spam.', email.trim())
                : t('Se {0} estiver ligado a uma conta, chega lá um código. Pode demorar um minuto. Se não o vires, procura no spam.', email.trim())}
            </p>
            <Field label={t('Código que veio no email')} error={problem ?? undefined}>
              <Input
                value={code} placeholder="ABCD-1234" maxLength={20} autoComplete="one-time-code"
                invalid={problem !== null} onChange={setCode}
              />
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}
