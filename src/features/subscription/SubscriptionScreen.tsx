/**
 * PACE — a premium e a Max.
 *
 * A normal é grátis. A premium junta a IA, com uma semana a experimentar e
 * depois um preço por mês, e a Max dá mais IA. Este ecrã diz o que cada uma tem,
 * em que pé está a assinatura, leva ao pagamento ou à mudança de versão, e deixa
 * entrar quem já paga noutro telemóvel.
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
import { Link, useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, PRIVACY_PATH, TERMS_PATH } from '../../core/constants';
import type { LicenceSettings } from '../../core/types';
import { longDate } from '../../core/utils/date';
import { exportBackup } from '../../services/backup';
import { accountOf } from '../../services/account';
import {
  checkoutPending, hasPremium, manageUrl, MAX_PRICE, MAX_QUESTIONS, MAX_SIMPLE_QUESTIONS, planName,
  PREMIUM_QUESTIONS, PRICE, questionsText, redeemCode, startCheckout, syncLicence, trialDaysLeft,
} from '../../services/subscription';
import type { Plan } from '../../platform/types';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { Row, Rows } from '../../ui/data';
import type { BrandIconName } from '../../ui/BrandIcon';
import { CreateAccountSheet } from '../account/CreateAccountSheet';
import { JoinAccountSheet } from '../account/JoinAccountSheet';
import { t } from '../../i18n';

/** O que as duas juntam. Tudo isto é a IA, que custa dinheiro a cada pergunta. */
const FEATURES: ReadonlyArray<{ brand: BrandIconName; title: string; sub: string }> = [
  { brand: 'ia', title: t('Treinador com IA'), sub: t('Pergunta o que quiseres, com fotografias e ficheiros') },
  { brand: 'treinos', title: t('Treinos à tua medida'), sub: t('Dizes o que queres, e ele monta o treino') },
  { brand: 'corrida', title: t('Planos de corrida'), sub: t('Semana a semana, até à distância que queres') },
  { brand: 'refeicoes', title: t('Fotografia do prato'), sub: t('Uma estimativa das calorias, e tu confirmas as quantidades') },
  { brand: 'agenda', title: t('Horários por fotografia'), sub: t('Da escola ou do trabalho para a agenda') },
  { brand: 'estatisticas', title: t('Conselhos com os teus dados'), sub: t('Sono, treino e alimentação') },
];

const PLANS: Record<Plan, { name: string; price: string; body: string; extras: string[] }> = {
  premium: {
    name: t('PACE Premium'), price: PRICE, body: t('{0} perguntas à IA por mês.', PREMIUM_QUESTIONS), extras: [],
  },
  max: {
    name: t('PACE Max'),
    price: MAX_PRICE,
    body: t('Tudo o que a premium tem, e mais:'),
    // Os limites vão escritos: chamar "sem limites" a isto seria mentira.
    extras: [
      t('{0} perguntas por mês com a IA mais forte.', MAX_QUESTIONS),
      t('Depois dessas, continuas com uma IA mais simples, até {0} por dia.', MAX_SIMPLE_QUESTIONS),
      t('Todas as semanas, um resumo dos teus treinos, sono e alimentação, com o que mudar a seguir.'),
    ],
  },
};

/** O título e a frase de cada estado. Uma frase, a mais útil que há para dizer. */
function headline(
  state: LicenceSettings['state'], name: string, days: number | null, questions: string | null,
): { title: string; body: string } {
  if (state === 'lifetime') {
    return { title: t('A {0} é tua', name), body: questions ?? t('Para sempre, e sem pagar.') };
  }
  if (state === 'paid') {
    return { title: t('Tens a {0}', name), body: questions ?? t('Obrigado por assinares.') };
  }
  if (state === 'trial') {
    return {
      title: days === 1 ? t('Falta 1 dia de experiência') : t('Faltam {0} dias de experiência', days ?? 0),
      body: t('Depois ficas com a versão normal, que é grátis. {0}', questions ?? '').trim(),
    };
  }
  if (state === 'unmanaged') {
    return { title: t('Sem assinatura'), body: t('Esta cópia da PACE não tem pagamentos configurados.') };
  }
  return {
    title: t('Junta a IA à PACE'),
    body: t('Tens a versão normal, que é grátis. A premium junta-lhe um treinador com IA.'),
  };
}

/** O que vem depois: quando se paga, ou até quando dura o que já se pagou. */
function terms(licence: LicenceSettings): string {
  const date = (value: string): string => longDate(value.slice(0, 10));
  if (licence.state !== 'paid') {
    return t('IVA incluído. Cancelas quando quiseres, e ficas com o que já pagaste até ao fim do mês.');
  }
  if (licence.endsAt) return t('Cancelada. Podes usar até {0}.', date(licence.endsAt));
  return licence.renewsAt ? t('Renova a {0}.', date(licence.renewsAt)) : t('A assinatura está em dia.');
}

function elsewhere(paid: boolean, hasAccount: boolean): string {
  if (paid) {
    return hasAccount
      ? t('A assinatura está na tua conta PACE. Entra com o teu código noutro telemóvel, e ela vai contigo.')
      : t('A assinatura está só neste telemóvel. Cria uma conta para não a perderes se mudares de telemóvel.');
  }
  return hasAccount
    ? t('Já assinaste noutro telemóvel com esta conta? A assinatura também serve aqui.')
    : t('Já assinaste noutro telemóvel? Entra na tua conta e a assinatura vem com ela.');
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
  const current: Plan = licence.plan ?? 'premium';
  const waiting = !paid && !lifetime && checkoutPending(licence);
  const hasAccount = accountOf(repos).code !== null;

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null);

  // Uma ida ao servidor sempre que este ecrã abre: é aqui que um pagamento
  // acabado de fazer deixa de ser uma promessa.
  // E ao voltar da página do Stripe, que no telemóvel abre por cima deste ecrã.
  useEffect(() => {
    const sync = (): void => { void syncLicence(repos, platform).catch(() => {}); };
    sync();
    return platform.device.onAppStateChange((next) => { if (next === 'active') sync(); });
  }, [repos, platform]);

  /** Uma coisa de cada vez, para um toque a mais não abrir dois pagamentos. */
  const run = useCallback((work: () => Promise<void>) => {
    setBusy(true);
    void work().finally(() => setBusy(false));
  }, []);

  // No mesmo separador, e não noutro: o pagamento volta para aqui, e um
  // separador aberto depois de esperar pelo servidor é bloqueado pelo iPhone.
  const buy = (plan: Plan): void => run(async () => {
    const result = await startCheckout(repos, platform, plan);
    if (typeof result === 'object') window.location.assign(result.url);
    else if (result === 'paid') toast(t('Já tens essa versão.'));
    else toast(t('Não consegui abrir o pagamento. Tenta daqui a pouco.'), 4000);
  });

  const manage = (): void => run(async () => {
    const url = await manageUrl(repos, platform);
    if (url) window.location.assign(url);
    else toast(t('Não consegui abrir a página do Stripe. Tenta daqui a pouco.'), 4000);
  });

  const check = (missing: string): void => run(async () => {
    const now = await syncLicence(repos, platform);
    toast(now.state === 'paid' ? t('Já tens a {0}. Obrigado!', planName(now)) : missing, 4000);
  });

  const redeem = (): void => run(async () => {
    const outcome = await redeemCode(repos, platform, code);
    if (outcome === 'ok') {
      toast(t('A {0} é tua.', planName(repos.settings.get().licence)));
      navigate(DEFAULT_PATH);
      return;
    }
    toast(outcome === 'invalid'
      ? t('Esse código não serve. Confirma se está bem escrito.')
      : t('Não cheguei ao servidor. Tenta outra vez daqui a pouco.'), 4000);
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

  const { title, body } = headline(state, planName(licence), days, questionsText(licence));
  // Sem loja configurada nao ha preco a anunciar nem codigo que sirva: mostrar
  // um preco a quem nao pode pagar e prometer uma porta que nao existe. Quem tem
  // a premium para sempre tambem nao tem nada a pagar.
  const selling = state !== 'unmanaged' && !lifetime;
  // A de quem paga primeiro. Quem tem a Max não precisa de ver a outra, e muda para
  // ela na página de gerir. Uma assinatura cancelada não muda de versão.
  const plans: Plan[] = !paid ? (licence.canBuyMax ? ['premium', 'max'] : ['premium'])
    : current === 'premium' && licence.canBuyMax && !licence.endsAt ? ['premium', 'max'] : [current];

  return (
    <Screen>
      <PageHeader eyebrow={t('Assinatura')} title={title} subtitle={body} art="ia" />

      {selling ? plans.map((plan) => {
        const { name, price, body: what, extras } = PLANS[plan];
        const mine = paid && plan === current;
        return (
          <Card key={plan}>
            <p className="t-eyebrow">{name}</p>
            <p className="t-h1" style={{ marginTop: '0.25rem' }}>{price}</p>
            <p className="t-sm muted" style={{ marginTop: '0.4rem' }}>{what}</p>
            {extras.length > 0 ? (
              <ul className="plan-extras t-sm">{extras.map((item) => <li key={item}>{item}</li>)}</ul>
            ) : null}
            {mine ? <p className="t-sm muted" style={{ marginTop: 'var(--s-3)' }}>{terms(licence)}</p> : null}
            {mine && licence.canManage ? (
              <div className="stack stack-3" style={{ marginTop: 'var(--s-4)' }}>
                <Button variant="outline" block disabled={busy} label={t('Gerir ou cancelar')} onClick={manage} />
                <p className="t-sm muted-2">{t('Abre a página do Stripe: cartão, faturas e cancelamento.')}</p>
              </div>
            ) : null}
            {!mine && licence.canBuy ? (
              <div style={{ marginTop: 'var(--s-4)' }}>
                <Button
                  variant={plan === 'premium' ? 'primary' : 'outline'}
                  block
                  disabled={busy}
                  label={t('{0} a {1}', paid ? t('Mudar para') : t('Assinar'), plan === 'max' ? t('Max') : 'premium')}
                  onClick={() => buy(plan)}
                />
                {paid ? (
                  <p className="t-sm muted-2" style={{ marginTop: 'var(--s-3)' }}>
                    {t('A página do Stripe diz quanto pagas agora, e só muda depois de confirmares lá.')}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Card>
        );
      }) : null}

      {selling && !paid ? (
        <div className="stack stack-3">
          {waiting ? (
            <Button
              variant="outline"
              block
              disabled={busy}
              label={t('Já paguei')}
              onClick={() => check(t('Ainda não vejo o pagamento. Espera um minuto e tenta outra vez.'))}
            />
          ) : null}
          <p className="t-sm muted-2">
            {licence.canBuy
              ? t('{0} Pagas na página do Stripe, e a PACE nunca vê o teu cartão. Se tiveres um código de desconto, é lá que o escreves.', terms(licence))
              : t('A loja ainda não está aberta. Assim que estiver, o botão aparece aqui.')}
          </p>
        </div>
      ) : null}

      {selling ? (
        <>
          <section>
            <SectionHeader title={paid ? t('O que tens') : plans.length > 1 ? t('O que as duas juntam') : t('O que a premium junta')} />
            <Card variant="flush">
              <Rows>{FEATURES.map((item) => <Row key={item.title} {...item} />)}</Rows>
            </Card>
          </section>
          {!paid ? (
            <section>
              <SectionHeader title={t('Na versão normal, grátis')} />
              <Card>
                <p className="t-sm muted">
                  {t('Agenda, hábitos e sequência. Treinos com figuras e voz. Corridas com GPS e mapa. Refeições com código de barras. Sono, conquistas e música. Conta e cópia de segurança.')}
                </p>
              </Card>
            </section>
          ) : null}
        </>
      ) : null}

      {selling && platform.account.available() ? (
        <section>
          <SectionHeader title={t('Noutro telemóvel')} />
          <Card>
            <div className="stack stack-4">
              <p className="t-sm muted">{elsewhere(paid, hasAccount)}</p>
              {paid && !hasAccount ? (
                <Button variant="outline" block label={t('Criar conta')} onClick={() => setSheet('create')} />
              ) : null}
              {!paid && !hasAccount ? (
                <Button variant="outline" block label={t('Entrar na minha conta')} onClick={() => setSheet('join')} />
              ) : null}
              {!paid && hasAccount ? (
                <Button
                  variant="outline" block disabled={busy} label={t('Procurar a assinatura')}
                  onClick={() => check(t('Esta conta ainda não tem uma assinatura.'))}
                />
              ) : null}
            </div>
          </Card>
        </section>
      ) : null}

      {/* Quem já tem a premium por código ainda pode escrever o da Max. */}
      {!paid && state !== 'unmanaged' && !(lifetime && current === 'max') ? (
        <section>
          <SectionHeader title={t('Tens um código de acesso?')} />
          <Card>
            <div className="stack stack-4">
              <Field label={t('Código')} hint={t('Só para quem recebeu um da PACE.')}>
                <Input value={code} placeholder={t('Escreve aqui')} maxLength={64} onChange={setCode} />
              </Field>
              <Button
                variant="outline"
                block
                disabled={busy || code.trim() === ''}
                label={t('Usar o código')}
                onClick={redeem}
              />
            </div>
          </Card>
        </section>
      ) : null}

      <section>
        <SectionHeader title={t('Os teus dados')} />
        <Card>
          <p className="t-sm muted">
            {t('Tudo o que escreveste está guardado neste telemóvel e continua teu, com assinatura ou sem ela. Podes levá-lo contigo a qualquer momento.')}
          </p>
          <div style={{ marginTop: 'var(--s-4)' }}>
            <Button variant="ghost" icon="download" label={t('Exportar cópia de segurança')} onClick={backup} />
          </div>
        </Card>
      </section>

      <p className="t-sm muted-2 center legal-links">
        <Link to={TERMS_PATH}>{t('Termos de utilização')}</Link> · <Link to={PRIVACY_PATH}>{t('Privacidade')}</Link>
      </p>

      <Button variant="ghost" block label={t('Voltar')} onClick={() => navigate(DEFAULT_PATH)} />

      {sheet === 'create' ? <CreateAccountSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'join' ? (
        <JoinAccountSheet
          hasData
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet(null);
            check(t('Entraste na conta, mas ela ainda não tem uma assinatura.'));
          }}
        />
      ) : null}
    </Screen>
  );
}
