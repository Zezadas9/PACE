/** O código da conta, grande e com as duas maneiras de o tirar daqui. */

import type { ReactElement } from 'react';
import { useApp } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Button } from '../../ui/primitives';

export function CodeBox({ code }: { code: string }): ReactElement {
  const { platform } = useApp();
  const { toast } = useUi();

  const copy = (): void => {
    void navigator.clipboard?.writeText(code)
      .then(() => toast('Código copiado.'))
      .catch(() => toast('Não consegui copiar. Escreve-o à mão.'));
  };

  const send = (): void => {
    void platform.share.text(`O código da minha conta PACE: ${code}`)
      .then((opened) => { if (!opened) copy(); });
  };

  return (
    <div className="stack stack-3">
      <p className="account-code" aria-label="Código da conta">{code}</p>
      <div className="grid-2">
        <Button variant="outline" block label="Copiar" onClick={copy} />
        <Button variant="outline" block icon="upload" label="Enviar" onClick={send} />
      </div>
    </div>
  );
}
