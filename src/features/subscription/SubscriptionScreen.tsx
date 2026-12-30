/**
 * PACE — a premium.
 *
 * A normal é grátis. A premium junta a IA, com uma semana a experimentar e
 * depois um preço por mês. Este ecrã diz o que cada uma tem, em que pé está a
 * assinatura, leva ao pagamento, e deixa entrar quem já paga noutro telemóvel.
 *
 * Não pressiona: sem contagens decrescentes ao segundo nem "última
 * oportunidade". E a cópia de segurança exporta-se sempre, porque os dados são
 * de quem os escreveu.
 *
 * Os códigos de desconto escrevem-se na página do Stripe. O que se escreve aqui
 * é um código de acesso, que só o servidor conhece: quem abrir o JavaScript da
 * aplicação não encontra nenhum.
 */

import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEFAULT_PATH } from '../../core/constants';
import type { LicenceSettings } from '../../core/types';
import { longDate } from '../../core/utils/date';
import { exportBackup } from '../../services/backup';
import { accountOf } from '../../services/account';
import {
  checkoutPending, hasPremium, manageUrl, PREMIUM_QUESTIONS, PRICE, questionsText, redeemCode,
  startCheckout, syncLicence, trialDaysLeft,
} from '../../services/subscription';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { Row, Rows } from '../../ui/data';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';
import { CreateAccountSheet } from '../account/CreateAccountSheet';
import { JoinAccountSheet } from '../account/JoinAccountSheet';

/** O que a premium junta. Tudo isto é a IA, que custa dinheiro a cada pergunta. */
const FEATURES: ReadonlyArray<{ brand: BrandIconName; title: string; sub: string }> = [
  { brand: 'ia', title: 'Treinador com IA', sub: `${PREMIUM_QUESTIONS} perguntas por mês, com fotografias e ficheiros` },
  { brand: 'treinos', title: 'Treinos à tua medida', sub: 'Dizes o que queres, e ele monta o treino' },
  { brand: 'corrida', title: 'Planos de corrida', sub: 'Semana a semana, até à distância que queres' },
  { brand: 'refeicoes', title: 'Fotografia do prato', sub: 'Com uma estimativa das calorias' },
  { brand: 'agenda', title: 'Horários por fotografia', sub: 'Da escola ou do trabalho para a agenda' },
  { brand: 'estatisticas', title: 'Conselhos com os teus dados', sub: 'Sono, treino e alimentação' },
];

/** O título e a frase de cada estado. Uma frase, a mais útil que há para dizer. */
function headline(
  state: LicenceSettings['state'], days: number | null, questions: string | null,
): { title: string; body: string } {
  if (state === 'lifetime') {
    return { title: 'A premium é tua', body: questions ?? 'Para sempre, e sem pagar.' };
  }
  if (state === 'paid') {
    return { title: 'Tens a premium', body: questions ?? 'Obrigado por assinares.' };
  }
  if (state === 'trial') {
    return {
      title: days === 1 ? 'Falta 1 dia de experiência' : `Faltam ${days ?? 0} dias de experiência`,
      body: `Depois ficas com a versão normal, que é grátis. ${questions ?? ''}`.trim(),
    };
  }
  if (state === 'unmanaged') {
    return { title: 'Sem assinatura', body: 'Esta cópia da PACE não tem pagamentos configurados.' };
  }
  return {
    title: 'Junta a IA à PACE',
    body: 'Tens a versão normal, que é grátis. A premium junta-lhe um treinador com IA.',
  };
}

/** O que vem depois: quando se paga, ou até quando dura o que já se pagou. */
function terms(licence: LicenceSettings): string {
  const date = (value: string): string => longDate(value.slice(0, 10));
  if (licence.state !== 'paid') {
    return 'IVA incluído. Cancelas quando quiseres, e ficas com o que já pagaste até ao fim do mês.';
  }
  if (licence.endsAt) return `Cancelada. Podes usar até ${date(licence.endsAt)}.`;
  return licence.renewsAt ? `Renova a ${date(licence.renewsAt)}.` : 'A assinatura está em dia.';
}

function elsewhere(paid: boolean, hasAccount: boolean): string {
  if (paid) {
    return hasAccount
      ? 'A assinatura está na tua conta PACE. Entra com o teu código noutro telemóvel, e ela vai contigo.'
      : 'A assinatura está só neste telemóvel. Cria uma conta para não a perderes se mudares de telemóvel.';
  }
  return hasAccount
    ? 'Já assinaste noutro telemóvel com esta conta? A assinatura também serve aqui.'
    : 'Já assinaste noutro telemóvel? Entra na tua conta e a assinatura vem com ela.';
}

export function SubscriptionScreen(): ReactElement {
  const { repos, platform, store } = useApp();
  const version = useStoreVersion();
  const { toast } = useUi();
  const navigate = useNavigate();

  const licence = useMemo(() => repos.settings.get().licence, [repos, version]);
  const days = trialDaysLeft(licence);
  // Uma experiência que acabou sem rede ainda está guardada como experiência.
  const state = hasPremium(licence) ? licence.state : 'free';
  const paid = state === 'paid';
  const lifetime = state === 'lifetime';
  const waiting = !paid && !lifetime && checkoutPending(licence);
  const hasAccount = accountOf(repos).code !== null;

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null);

  // Uma ida ao servidor sempre que este ecrã abre: é aqui que um pagamento
  // acabado de fazer deixa de ser uma promessa.
  useEffect(() => {
    void syncLicence(repos, platform).catch(() => {});
  }, [repos, platform]);

  /** Uma coisa de cada vez, para um toque a mais não abrir dois pagamentos. */
  const run = useCallback((work: () => Promise<void>) => {
    setBusy(true);
    void work().finally(() => setBusy(false));
  }, []);

  // No mesmo separador, e não noutro: o pagamento volta para aqui, e um
  // separador aberto depois de esperar pelo servidor é bloqueado pelo iPhone.
  const buy = (): void => run(async () => {
    const result = await startCheckout(repos, platform);
    if (typeof result === 'object') window.location.assign(result.url);
    else if (result === 'paid') toast('Já tens a premium.');
    else toast('Não consegui abrir o pagamento. Tenta daqui a pouco.', 4000);
  });

  const manage = (): void => run(async () => {
    const url = await manageUrl(repos, platform);
    if (url) window.location.assign(url);
    else toast('Não consegui abrir a página do Stripe. Tenta daqui a pouco.', 4000);
  });

  const check = (missing: string): void => run(async () => {
    const now = await syncLicence(repos, platform);
    toast(now.state === 'paid' ? 'Já tens a premium. Obrigado!' : missing, 4000);
  });

  const redeem = (): void => run(async () => {
    const outcome = await redeemCode(repos, platform, code);
    if (outcome === 'ok') {
      toast('A premium é tua.');
      navigate(DEFAULT_PATH);
      return;
    }
    toast(outcome === 'invalid'
      ? 'Esse código não serve. Confirma se está bem escrito.'
      : 'Não cheguei ao servidor. Tenta outra vez daqui a pouco.', 4000);
  });

  const backup = useCallback(() => {
    const result = exportBackup(store, repos);
    const url = URL.createObjectURL(new Blob([result.json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename;
    link.click();
    URL.revokeObjectURL(url);
  }, [store, repos]);

  const { title, body } = headline(state, days, questionsText(licence));
  // Sem loja configurada nao ha preco a anunciar nem codigo que sirva: mostrar
  // um preco a quem nao pode pagar e prometer uma porta que nao existe. Quem tem
  // a premium para sempre tambem nao tem nada a pagar.
  const selling = state !== 'unmanaged' && !lifetime;

  return (
    <Screen>
      <PageHeader eyebrow="PACE Premium" title={title} subtitle={body} />

      {selling ? (
      <Card>
        <div className="row" style={{ gap: 'var(--s-4)', alignItems: 'center' }}>
          <BrandIcon name={paid ? 'cadeado' : 'planos'} size={44} float={!paid} />
          <div className="grow">
            <p className="t-h1">{PRICE}</p>
            <p className="t-sm muted">{terms(licence)}</p>
          </div>
        </div>

        {!paid && licence.canBuy ? (
          <div className="stack stack-3" style={{ marginTop: 'var(--s-4)' }}>
            <Button
              variant="primary"
              block
              disabled={busy}
              label={waiting ? 'Continuar o pagamento' : 'Assinar a premium'}
              onClick={buy}
            />
            {waiting ? (
              <Button
                variant="outline"
                block
                disabled={busy}
                label="Já paguei"
                onClick={() => check('Ainda não vejo o pagamento. Espera um minuto e tenta outra vez.')}
              />
            ) : null}
            <p className="t-sm muted-2">
              Pagas na página do Stripe, e a PACE nunca vê o teu cartão. Se tiveres um código
              de desconto, é lá que o escreves.
            </p>
          </div>
        ) : null}

        {!paid && !licence.canBuy ? (
          <p className="t-sm muted-2" style={{ marginTop: 'var(--s-4)' }}>
            A loja ainda não está aberta. Assim que estiver, o botão aparece aqui.
          </p>
        ) : null}

        {paid && licence.canManage ? (
          <div className="stack stack-3" style={{ marginTop: 'var(--s-4)' }}>
            <Button variant="outline" block disabled={busy} label="Gerir ou cancelar" onClick={manage} />
            <p className="t-sm muted-2">Abre a página do Stripe: cartão, faturas e cancelamento.</p>
          </div>
        ) : null}
      </Card>
      ) : null}

      {selling ? (
        <>
          <section>
            <SectionHeader title={paid ? 'O que tens' : 'O que a premium junta'} />
            <Card variant="flush">
              <Rows>{FEATURES.map((item) => <Row key={item.title} {...item} />)}</Rows>
            </Card>
          </section>
          {!paid ? (
            <section>
              <SectionHeader title="Na versão normal, grátis" />
              <Card>
                <p className="t-sm muted">
                  Agenda, hábitos e sequência. Treinos com figuras e voz. Corridas com GPS e mapa.
                  Refeições com código de barras. Sono, conquistas e música. Conta e cópia de
                  segurança.
                </p>
              </Card>
            </section>
          ) : null}
        </>
      ) : null}

      {selling && platform.account.available() ? (
        <section>
          <SectionHeader title="Noutro telemóvel" />
          <Card>
            <div className="stack stack-4">
              <p className="t-sm muted">{elsewhere(paid, hasAccount)}</p>
              {paid && !hasAccount ? (
                <Button variant="outline" block label="Criar conta" onClick={() => setSheet('create')} />
              ) : null}
              {!paid && !hasAccount ? (
                <Button variant="outline" block label="Entrar na minha conta" onClick={() => setSheet('join')} />
              ) : null}
              {!paid && hasAccount ? (
                <Button
                  variant="outline" block disabled={busy} label="Procurar a assinatura"
                  onClick={() => check('Esta conta ainda não tem uma assinatura.')}
                />
              ) : null}
            </div>
          </Card>
        </section>
      ) : null}

      {!paid && selling ? (
        <section>
          <SectionHeader title="Tens um código de acesso?" />
          <Card>
            <div className="stack stack-4">
              <Field label="Código" hint="Só para quem recebeu um da PACE.">
                <Input value={code} placeholder="Escreve aqui" maxLength={64} onChange={setCode} />
              </Field>
              <Button
                variant="outline"
                block
                disabled={busy || code.trim() === ''}
                label="Usar o código"
                onClick={redeem}
              />
            </div>
          </Card>
        </section>
      ) : null}

      <section>
        <SectionHeader title="Os teus dados" />
        <Card>
          <p className="t-sm muted">
            Tudo o que escreveste está guardado neste telemóvel e continua teu, com a premium
            ou sem ela. Podes levá-lo contigo a qualquer momento.
          </p>
          <div style={{ marginTop: 'var(--s-4)' }}>
            <Button variant="ghost" icon="download" label="Exportar cópia de segurança" onClick={backup} />
          </div>
        </Card>
      </section>

      <Button variant="ghost" block label="Voltar" onClick={() => navigate(DEFAULT_PATH)} />

      {sheet === 'create' ? <CreateAccountSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'join' ? (
        <JoinAccountSheet
          hasData
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet(null);
            check('Entraste na conta, mas ela ainda não tem uma assinatura.');
          }}
        />
      ) : null}
    </Screen>
  );
}
