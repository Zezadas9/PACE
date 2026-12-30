/** A conta, no Perfil: criar, entrar, ver o código, sair. */

import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useLocation } from 'react-router-dom';
import {
  accountOf, deleteAccount, leaveAccount, reviveAccount, syncAccount, type SyncOutcome,
} from '../../services/account';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Row, Rows } from '../../ui/data';
import { Sheet } from '../../ui/Sheet';
import { CodeBox } from './CodeBox';
import { CreateAccountSheet } from './CreateAccountSheet';
import { JoinAccountSheet } from './JoinAccountSheet';

const STATUS: Record<SyncOutcome | 'busy', string> = {
  busy: 'A guardar…',
  off: '',
  ok: 'Tudo guardado na tua conta',
  later: 'A guardar. Pode levar um minuto.',
  offline: 'Sem ligação ao servidor. Guarda-se quando houver.',
  missing: 'Esta conta foi apagada. Toca para a guardar outra vez.',
  outdated: 'O outro telemóvel tem uma PACE mais recente. Fecha e volta a abrir a aplicação.',
};

export function AccountSection(): ReactElement | null {
  const app = useApp();
  const { repos, platform } = app;
  const { confirm, toast } = useUi();
  const location = useLocation();
  useStoreVersion();

  const { code } = accountOf(repos);
  const [sheet, setSheet] = useState<'create' | 'join' | 'code' | null>(
    (location.state as { conta?: boolean } | null)?.conta && !code ? 'create' : null,
  );
  const [status, setStatus] = useState<SyncOutcome | 'busy'>('busy');

  const refresh = useCallback((work: Promise<SyncOutcome>) => {
    setStatus('busy');
    void work.then(setStatus);
  }, []);

  useEffect(() => {
    if (code) refresh(syncAccount(app));
  }, [app, code, refresh]);

  if (!platform.account.available()) return null;

  const leave = async (): Promise<void> => {
    const ok = await confirm({
      title: 'Sair da conta?',
      body: 'Os dados ficam neste telemóvel e na conta, mas deixam de se atualizar um ao outro. '
        + 'Para voltares a entrar precisas do código.',
      confirmLabel: 'Sair',
    });
    if (ok) leaveAccount(repos);
  };

  const remove = async (): Promise<void> => {
    const ok = await confirm({
      title: 'Apagar a conta?',
      body: `O que está guardado no servidor é apagado e não volta. Neste telemóvel fica tudo.${
        repos.settings.get().licence.canManage
          ? ' A assinatura continua: para a cancelares, vai a Assinatura.' : ''}`,
      confirmLabel: 'Apagar conta',
      danger: true,
    });
    if (!ok) return;
    toast(await deleteAccount(app) ? 'Conta apagada.' : 'Não cheguei ao servidor. Tenta outra vez.');
  };

  return (
    <section>
      <SectionHeader title="Conta" />
      <Card variant="flush">
        {code ? (
          <Rows>
            <Row
              icon="repeat" title="Guardada" sub={STATUS[status]}
              onClick={() => refresh(status === 'missing' ? reviveAccount(app) : syncAccount(app))}
            />
            <Row
              brand="cadeado" title="Ver o código" sub="Para entrares noutro telemóvel" chevron
              onClick={() => setSheet('code')}
            />
            <Row icon="close" title="Sair da conta" sub="Só neste telemóvel" onClick={() => void leave()} />
            <Row icon="trash" title="Apagar a conta" sub="Apaga o que está no servidor" onClick={() => void remove()} />
          </Rows>
        ) : (
          <Rows>
            <Row
              brand="perfil" title="Criar conta" chevron
              sub="Se perderes o telemóvel, não perdes os teus dados"
              onClick={() => setSheet('create')}
            />
            <Row
              brand="cadeado" title="Já tenho uma conta" sub="Entrar com o código" chevron
              onClick={() => setSheet('join')}
            />
          </Rows>
        )}
      </Card>

      {sheet === 'create' ? <CreateAccountSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'join' ? (
        <JoinAccountSheet
          hasData onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast('Entraste na conta.'); }}
        />
      ) : null}
      {sheet === 'code' && code ? (
        <Sheet
          title="O código da tua conta" subtitle="Quem o tiver vê os teus dados"
          onClose={() => setSheet(null)}
        >
          <CodeBox code={code} />
        </Sheet>
      ) : null}
    </section>
  );
}
