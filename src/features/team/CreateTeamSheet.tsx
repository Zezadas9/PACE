/** Criar a equipa: o nome, a alcunha e a primeira viagem. */

import { useState, type ReactElement } from 'react';
import { firstName } from '../../core/utils/format';
import { NICK_MAX, TEAM_NAME_MAX } from '../../domain/team';
import { TRIPS } from '../../domain/trips';
import { createTeam } from '../../services/team';
import { useApp, useFeedback, useUser } from '../../app/providers/appContext';
import { Field, Input } from '../../ui/form';
import { Button } from '../../ui/primitives';
import { Sheet } from '../../ui/Sheet';
import { TripPicker } from './TripPicker';
import { TEAM_PROBLEMS } from './words';

export function CreateTeamSheet({ onClose, onDone }: {
  onClose: () => void; onDone: () => void;
}): ReactElement {
  const app = useApp();
  const user = useUser();
  const feedback = useFeedback();
  const [name, setName] = useState('');
  const [nick, setNick] = useState(firstName(user?.name).slice(0, NICK_MAX));
  const [trip, setTrip] = useState(TRIPS[0]!.id);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const create = (): void => {
    void (async () => {
      setBusy(true);
      setProblem(null);
      const failed = await createTeam(app, { name, nick, trip });
      setBusy(false);
      if (failed) { setProblem(TEAM_PROBLEMS[failed]); return; }
      feedback.play('success');
      onDone();
    })();
  };

  return (
    <Sheet
      title="Criar equipa" subtitle="De 2 a 6 pessoas" onClose={onClose}
      footer={(
        <>
          {problem ? <p className="t-sm team-problem" role="alert">{problem}</p> : null}
          <Button
            variant="primary" block disabled={busy || !name.trim() || !nick.trim()}
            label={busy ? 'A criar…' : 'Criar equipa'} onClick={create}
          />
        </>
      )}
    >
      <div className="stack stack-5">
        <Field label="Nome da equipa">
          <Input value={name} placeholder="Passo a passo" maxLength={TEAM_NAME_MAX} onChange={setName} />
        </Field>
        <Field label="A tua alcunha" hint="É o nome que a equipa vê.">
          <Input value={nick} maxLength={NICK_MAX} onChange={setNick} />
        </Field>
        <Field label="Primeira viagem" hint="Anda com os km de toda a gente. Podem mudar quando quiserem.">
          <TripPicker value={trip} onChange={setTrip} />
        </Field>
      </div>
    </Sheet>
  );
}
