/**
 * Onboarding.
 *
 * Six questions, one per screen, so it never reads as a form. The chrome
 * (progress rail, back button, footer action) is constant; only the body and
 * the copy change.
 */

import { useCallback, useState, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, PRIVACY_PATH, TERMS_PATH } from '../../core/constants';
import { completeOnboarding } from '../../services/profile';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Button, IconButton } from '../../ui/primitives';
import { JoinAccountSheet } from '../account/JoinAccountSheet';
import {
  AboutStep, BodyStep, GoalsStep, NameStep, SummaryStep, ThemeStep, UnitsStep, WelcomeStep,
} from './steps';
import { STEP_COUNT, useOnboardingForm, type OnboardingForm } from './useOnboardingForm';
import { t, tx } from '../../i18n';

interface StepCopy {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  action: string;
  hint?: string;
}

const COPY: StepCopy[] = [
  { action: t('Começar'), hint: t('Demora menos de um minuto.') },
  { eyebrow: t('Passo 1 de 7'), title: t('Como te chamamos?'), action: t('Continuar') },
  {
    eyebrow: t('Passo 2 de 7'),
    title: t('Um pouco sobre ti'),
    subtitle: t('A idade ajuda a contextualizar as tuas métricas.'),
    action: t('Continuar'),
  },
  {
    eyebrow: t('Passo 3 de 7'),
    title: t('Que unidades preferes?'),
    subtitle: t('Podes mudar a qualquer momento no perfil.'),
    action: t('Continuar'),
  },
  {
    eyebrow: t('Passo 4 de 7'),
    title: t('Altura e peso'),
    subtitle: t('Só para estimar as tuas métricas iniciais.'),
    action: t('Continuar'),
  },
  {
    eyebrow: t('Passo 5 de 7'),
    title: t('O que queres alcançar?'),
    subtitle: t('Escolhe tudo o que se aplica.'),
    action: t('Continuar'),
  },
  {
    eyebrow: t('Passo 6 de 7'),
    title: t('Como preferes usar a PACE?'),
    subtitle: t('Escolhe o tema. Fica assim até tu quereres outra coisa.'),
    action: t('Continuar'),
  },
  { eyebrow: t('Passo 7 de 7'), title: t('As tuas métricas iniciais'), action: t('Entrar na PACE') },
];

function StepBody({ step, form }: { step: number; form: OnboardingForm }): ReactElement {
  switch (step) {
    case 0: return <WelcomeStep />;
    case 1: return <NameStep form={form} />;
    case 2: return <AboutStep form={form} />;
    case 3: return <UnitsStep form={form} />;
    case 4: return <BodyStep form={form} />;
    case 5: return <GoalsStep form={form} />;
    case 6: return <ThemeStep form={form} />;
    default: return <SummaryStep form={form} />;
  }
}

export function OnboardingScreen(): ReactElement {
  const form = useOnboardingForm();
  const { repos, store, platform } = useApp();
  const [joining, setJoining] = useState(false);
  const feedback = useFeedback();
  const { toast } = useUi();
  const navigate = useNavigate();

  const finish = useCallback(async () => {
    const { heightFeet: _feet, heightInches: _inches, ...draft } = form.draft;
    completeOnboarding(repos, draft);
    await store.flush();
    feedback.play('success');
    // Quem recebe é o tutorial, que já diz olá.
    navigate(DEFAULT_PATH, { replace: true });
  }, [form.draft, repos, store, feedback, navigate]);

  const copy = COPY[form.step]!;
  const isLast = form.step === STEP_COUNT;

  return (
    <div className="screen" data-state="entering">
      <div className="ob" data-step={form.step}>
        <div className="ob-top" style={{ visibility: form.step === 0 ? 'hidden' : 'visible' }}>
          <IconButton icon="chevronLeft" label={t('Voltar')} onClick={form.back} />
          <div className="ob-progress">
            <i style={{ width: `${Math.round(form.progress * 100)}%` }} />
          </div>
        </div>

        <div className="ob-step">
          <div className="ob-lede">
            {copy.eyebrow ? <p className="t-eyebrow">{copy.eyebrow}</p> : null}
            {copy.title ? <h1 className="t-title balance">{copy.title}</h1> : null}
            {copy.subtitle ? <p>{copy.subtitle}</p> : null}
          </div>
          {/* Keyed so each step animates in rather than swapping silently. */}
          <div className="ob-body stagger" key={form.step}>
            <StepBody step={form.step} form={form} />
          </div>
        </div>

        <div className="ob-foot">
          <Button
            variant="primary"
            block
            label={copy.action}
            onClick={isLast ? () => void finish() : form.next}
          />
          {copy.hint ? <p className="t-sm muted-2 center">{copy.hint}</p> : null}
          {form.step === 0 && platform.account.available() ? (
            <Button variant="ghost" block label={t('Já tenho uma conta')} onClick={() => setJoining(true)} />
          ) : null}
          {form.step === 0 ? (
            <p className="t-sm muted-2 center legal-links">
              {tx(
                'Ao continuar, aceitas os {0} e a {1}.',
                <Link to={TERMS_PATH}>{t('termos')}</Link>,
                <Link to={PRIVACY_PATH}>{t('política de privacidade')}</Link>,
              )}
            </p>
          ) : null}
        </div>
      </div>

      {joining ? (
        <JoinAccountSheet
          hasData={false}
          onClose={() => setJoining(false)}
          onDone={() => {
            navigate(DEFAULT_PATH, { replace: true });
            toast(t('Está tudo como deixaste.'));
          }}
        />
      ) : null}
    </div>
  );
}
