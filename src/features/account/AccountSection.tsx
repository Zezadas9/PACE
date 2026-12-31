/** A conta, no Perfil: criar, entrar, ver o código, sair. */

import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useLocation } from 'react-router-dom';
import {
  accountOf, deleteAccount, leaveAccount, linkedEmail, reviveAccount, syncAccount, unlinkEmail,
  type SyncOutcome,
} from '../../services/account';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Card, SectionHeader } from '../../ui/primitives';
import { Row, Rows } from '../../ui/data';
import { Sheet } from '../../ui/Sheet';
import { CodeBox } from './CodeBox';
import { CreateAccountSheet } from './CreateAccountSheet';
import { EmailSheet } from './EmailSheet';
import { JoinAccountSheet } from './JoinAccountSheet';
import { useRecovery } from './useRecovery';
import { t } from '../../i18n';

const STATUS: Record<SyncOutcome | 'busy', string> = {
  busy: t('A guardar…'),
  off: '',
  ok: t('Tudo guardado na tua conta'),
  later: t('A guardar. Pode levar um minuto.'),
  offline: t('Sem ligação ao servidor. Guarda-se quando houver.'),
  missing: t('Esta conta foi apagada. Toca para a guardar outra vez.'),
  outdated: t('O outro telemóvel tem uma PACE mais recente. Fecha e volta a abrir a aplicação.'),
};

export function AccountSection(): ReactElement | null {
  const app = useApp();
  const { repos, platform } = app;
  const { confirm, toast } = useUi();
  const location = useLocation();
  useStoreVersion();

  const { code } = accountOf(repos);
  const [sheet, setSheet] = useState<'create' | 'join' | 'code' | 'email' | null>(
    (location.state as { conta?: boolean } | null)?.conta && !code ? 'create' : null,
  );
  const [status, setStatus] = useState<SyncOutcome | 'busy'>('busy');

  const recovery = useRecovery();
  /** Undefined enquanto não se sabe se há um email ligado. */
  const [email, setEmail] = useState<string | null | undefined>(undefined);

  // Volta a perguntar quando uma folha fecha: pode ter-se ligado um ao criar a conta.
  useEffect(() => {
    if (!code || !recovery || sheet !== null) return;
    void linkedEmail(app).then((answer) => setEmail(answer.state === 'ok' ? answer.email : undefined));
  }, [app, code, recovery, sheet]);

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
      title: t('Sair da conta?'),
      body: email
        ? t('Os dados ficam neste telemóvel e na conta, mas deixam de se atualizar um ao outro. Para voltares a entrar precisas do código, ou do email que ligaste.')
        : t('Os dados ficam neste telemóvel e na conta, mas deixam de se atualizar um ao outro. Para voltares a entrar precisas do código.'),
      confirmLabel: t('Sair'),
    });
    if (ok) leaveAccount(repos);
  };

  /** Com um email ligado, tocar é para o tirar. Trocar é tirar e voltar a ligar. */
  const openEmail = async (): Promise<void> => {
    if (!email) { setSheet('email'); return; }
    const ok = await confirm({
      title: t('Deixar de usar {0}?', email),
      body: t('O servidor apaga a cópia do teu código. A partir daí só entras noutro telemóvel com ele: confirma que o tens. Podes ligar outro email a seguir.'),
      confirmLabel: t('Tirar o email'),
    });
    if (!ok) return;
    if (await unlinkEmail(app)) { setEmail(null); toast(t('Email tirado da conta.')); }
    else toast(t('Não cheguei ao servidor. Tenta outra vez.'));
  };

  const remove = async (): Promise<void> => {
    const ok = await confirm({
      title: t('Apagar a conta?'),
      body: t('O que está guardado no servidor é apagado e não volta. Neste telemóvel fica tudo.{0}', repos.settings.get().licence.canManage
          ? t(' A assinatura continua: para a cancelares, vai a Assinatura.') : ''),
      confirmLabel: t('Apagar conta'),
      danger: true,
    });
    if (!ok) return;
    toast(await deleteAccount(app) ? t('Conta apagada.') : t('Não cheguei ao servidor. Tenta outra vez.'));
  };

  return (
    <section>
      <SectionHeader title={t('Conta')} />
      <Card variant="flush">
        {code ? (
          <Rows>
            <Row
              icon="repeat" title={t('Guardada')} sub={STATUS[status]}
              onClick={() => refresh(status === 'missing' ? reviveAccount(app) : syncAccount(app))}
            />
            <Row
              brand="cadeado" title={t('Ver o código')} sub={t('Para entrares noutro telemóvel')} chevron
              onClick={() => setSheet('code')}
            />
            {recovery && email !== undefined ? (
              <Row
                icon="mail" title={t('Recuperar por email')} chevron
                sub={email ?? t('Para voltares a entrar se perderes o código')}
                onClick={() => void openEmail()}
              />
            ) : null}
            <Row icon="close" title={t('Sair da conta')} sub={t('Só neste telemóvel')} onClick={() => void leave()} />
            <Row icon="trash" title={t('Apagar a conta')} sub={t('Apaga o que está no servidor')} onClick={() => void remove()} />
          </Rows>
        ) : (
          <Rows>
            <Row
              brand="perfil" title={t('Criar conta')} chevron
              sub={t('Se perderes o telemóvel, não perdes os teus dados')}
              onClick={() => setSheet('create')}
            />
            <Row
              brand="cadeado" title={t('Já tenho uma conta')} sub={t('Entrar com o código')} chevron
              onClick={() => setSheet('join')}
            />
          </Rows>
        )}
      </Card>

      {sheet === 'create' ? <CreateAccountSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'join' ? (
        <JoinAccountSheet
          hasData onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast(t('Entraste na conta.')); }}
        />
      ) : null}
      {sheet === 'email' ? (
        <EmailSheet
          mode="link" onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); toast(t('Email ligado à conta.')); }}
        />
      ) : null}
      {sheet === 'code' && code ? (
        <Sheet
          title={t('O código da tua conta')} subtitle={t('Quem o tiver vê os teus dados')}
          onClose={() => setSheet(null)}
        >
          <CodeBox code={code} />
        </Sheet>
      ) : null}
    </section>
  );
}
