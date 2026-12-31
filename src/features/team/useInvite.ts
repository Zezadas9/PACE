import { useApp } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { inviteText } from './words';

/** Abre o menu de partilha com o convite. Sem menu, o convite fica copiado. */
export function useInvite(): (code: string) => void {
  const { platform } = useApp();
  const { toast } = useUi();
  return (code) => {
    const text = inviteText(code);
    void platform.share.text(text).then(async (opened) => {
      if (opened) return;
      await navigator.clipboard.writeText(text);
      toast('Convite copiado. Agora é só colar.');
    }).catch(() => toast('Não consegui abrir o convite. Envia o código à mão.'));
  };
}
