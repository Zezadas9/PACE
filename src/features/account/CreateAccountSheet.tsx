/**
 * Criar a conta.
 *
 * O código aparece antes de a conta existir, e só se avança a dizer que ele está
 * guardado. É o único momento em que se pode garantir isso: depois de o
 * telemóvel se perder, já não há a quem perguntar.
 */

import { useState, type ReactElement } from 'react';
import { createAccount, newCode } from '../../services/account';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip } from '../../ui/primitives';
import { CodeBox } from './CodeBox';

export function CreateAccountSheet({ onClose }: { onClose: () => void }): ReactElement {
  const app = useApp();
  const feedback = useFeedback();
  const { toast } = useUi();
  const [code] = useState(newCode);
  const [kept, setKept] = useState(false);
  const [busy, setBusy] = useState(false);

  const create = (): void => {
    void (async () => {
      setBusy(true);
      const ok = await createAccount(app, code);
      setBusy(false);
      if (!ok) {
        toast('Não cheguei ao servidor. Tenta outra vez daqui a pouco.', 4000);
        return;
      }
      feedback.play('success');
      toast('Conta criada. Os teus dados estão guardados.');
      onClose();
    })();
  };

  return (
    <Sheet
      title="Criar conta"
      subtitle="A tua conta é este código"
      onClose={onClose}
      footer={(
        <Button
          variant="primary" block disabled={!kept || busy}
          label={busy ? 'A guardar…' : 'Criar conta'} onClick={create}
        />
      )}
    >
      <div className="stack stack-5">
        <CodeBox code={code} />
        <p className="t-sm muted">
          Com ele entras noutro telemóvel e encontras tudo como deixaste. Não precisas de
          email nem de palavra-passe.
        </p>
        <p className="t-sm muted">
          Os teus dados saem daqui cifrados, e só este código os abre. Nem a PACE os
          consegue ler. Por isso, <strong>se o perderes, ninguém o recupera</strong>.
        </p>
        <Chip label="Já guardei o código" pressed={kept} onClick={() => setKept(!kept)} />
      </div>
    </Sheet>
  );
}
