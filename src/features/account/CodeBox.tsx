/** O código da conta, grande e com as maneiras de o tirar daqui. */

import type { ReactElement } from 'react';
import { useApp } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Button } from '../../ui/primitives';
import { t } from '../../i18n';

export function CodeBox({ code }: { code: string }): ReactElement {
  const { platform } = useApp();
  const { toast } = useUi();

  const copy = (): void => {
    void navigator.clipboard?.writeText(code)
      .then(() => toast(t('Código copiado.')))
      .catch(() => toast(t('Não consegui copiar. Escreve-o à mão.')));
  };

  const send = (): void => {
    void platform.share.text(t('O código da minha conta PACE: {0}', code))
      .then((opened) => { if (!opened) copy(); });
  };

  // Abre a app de email da pessoa, com tudo escrito. Não passa por servidor nenhum.
  const mail = (): void => {
    const subject = encodeURIComponent(t('A minha conta PACE'));
    const body = encodeURIComponent([
      t('O código da minha conta PACE: {0}', code),
      t('Para voltar a entrar: abrir a PACE, tocar em "Já tenho uma conta" e escrever o código. Quem o tiver vê os meus dados.'),
    ].join('\n\n'));
    window.location.assign(`mailto:?subject=${subject}&body=${body}`);
  };

  return (
    <div className="stack stack-3">
      <p className="account-code" aria-label={t('Código da conta')}>{code}</p>
      <div className="grid-2">
        <Button variant="outline" block label={t('Copiar')} onClick={copy} />
        <Button variant="outline" block icon="upload" label={t('Enviar')} onClick={send} />
      </div>
      <Button variant="outline" block label={t('Guardar no meu email')} onClick={mail} />
    </div>
  );
}
