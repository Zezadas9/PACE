/** Entrar numa equipa com um código, ou com o convite inteiro colado. */

import { useState, type ReactElement } from 'react';
import { firstName } from '../../core/utils/format';
import { NICK_MAX, showTeamCode } from '../../domain/team';
import { joinTeam } from '../../services/team';
import { useApp, useFeedback, useUser } from '../../app/providers/appContext';
import { Field, Input } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { PRIVACY, TEAM_PROBLEMS } from './words';
import { t } from '../../i18n';

export function JoinTeamSheet({ invite, onClose, onDone }: {
  /** O código que já veio num convite. */
  invite: string | null;
  onClose: () => void;
  onDone: () => void;
}): ReactElement {
  const app = useApp();
  const user = useUser();
  const feedback = useFeedback();
  const [code, setCode] = useState(invite ? showTeamCode(invite) : '');
  const [nick, setNick] = useState(firstName(user?.name).slice(0, NICK_MAX));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const join = (): void => {
    void (async () => {
      setBusy(true);
      setProblem(null);
      const failed = await joinTeam(app, { code, nick });
      setBusy(false);
      if (failed) { setProblem(TEAM_PROBLEMS[failed]); return; }
      feedback.play('success');
      onDone();
    })();
  };

  return (
    <Sheet
      title={t('Entrar numa equipa')} onClose={onClose}
      footer={(
        <>
          {problem ? <p className="t-sm team-problem" role="alert">{problem}</p> : null}
          <Button
            variant="primary" block disabled={busy || !code.trim() || !nick.trim()}
            label={busy ? t('A entrar…') : t('Entrar')} onClick={join}
          />
        </>
      )}
    >
      <div className="stack stack-5">
        <Field label={t('Código da equipa')} hint={t('Vem no convite. Também podes colar o convite inteiro.')}>
          <Input value={code} placeholder="ABCD-2345" maxLength={500} onChange={setCode} />
        </Field>
        <Field label={t('A tua alcunha')} hint={t('É o nome que a equipa vê.')}>
          <Input value={nick} maxLength={NICK_MAX} onChange={setNick} />
        </Field>
        <p className="t-sm muted">{PRIVACY}</p>
      </div>
    </Sheet>
  );
}
