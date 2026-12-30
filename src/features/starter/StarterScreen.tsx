/**
 * A semana, montada pela IA: a primeira, ou outra quando apetecer mudar.
 *
 * Cinco perguntas, uma por ecrã, e no fim o pedido por extenso. A resposta vem
 * em propostas: lê-se tudo e guarda-se o que se quiser. Se a IA não responder,
 * diz-se porquê e tenta-se outra vez; não há semana nenhuma feita por regras.
 */

import { useRef, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, MEAL_LABELS } from '../../core/constants';
import type { CoachAction, CoachTurn, MealPlanDraft, WorkoutDraft } from '../../domain/coach/types';
import { aiSettings, applyAction, ask, grantedCount, replacedBy, setEnabled } from '../../services/coach';
import { goalsOf } from '../../services/profile';
import { useApp, useFeedback, usePreferences } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';
import { Field, Input } from '../../ui/form';
import { Button, Card, Chip, IconButton } from '../../ui/primitives';
import { ActionCard, amount, describeDays } from '../assistant/ActionCard';
import { Blocks } from '../assistant/blocks';
import { canRetry, failureText, Waiting } from '../assistant/reply';
import { portionText } from '../nutrition/foodRows';
import { PremiumCard, usePremium } from '../subscription/PremiumInvite';
import {
  answered, AVOID_MAX, DAYS, DIETS, LEVELS, MINUTES, NO_ANSWERS, PLACES, requestLines, requestText, STEPS,
  type Answers, type Choice,
} from './questions';

const COPY: ReadonlyArray<{ title: string; subtitle: string }> = [
  { title: 'Em que dias consegues treinar?', subtitle: 'Escolhe só os dias que vais mesmo cumprir. Dois já é bom.' },
  { title: 'Onde vais treinar?', subtitle: 'Os exercícios saem do que lá houver.' },
  { title: 'Quanto tempo tens por treino?', subtitle: 'Com o aquecimento incluído.' },
  { title: 'Há quanto tempo treinas?', subtitle: 'Para começar no sítio certo.' },
  { title: 'O que não comes?', subtitle: 'Se comes de tudo, segue em frente.' },
  { title: 'Está tudo certo?', subtitle: 'É isto que segue para a IA.' },
];

/** O que se guarda com um toque. O resto precisa de ser revisto, e fica na conversa. */
const SAVEABLE: ReadonlyArray<CoachAction['kind']> = [
  'create_workout', 'create_meal_plan', 'create_habits', 'create_run_plan',
];

export function StarterScreen(): ReactElement {
  const { repos, platform } = useApp();
  const preferences = usePreferences();
  const feedback = useFeedback();
  const navigate = useNavigate();
  const premium = usePremium();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS);
  const [turn, setTurn] = useState<CoachTurn | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ text: string; retry: boolean } | null>(null);
  /** Um pedido de cada vez, mesmo antes de o ecrã se redesenhar. */
  const running = useRef(false);

  const goals = goalsOf(repos).map((goal) => goal.label);
  const last = step === STEPS - 1;
  const patch = (changes: Partial<Answers>): void => setAnswers((current) => ({ ...current, ...changes }));
  const next = (): void => setStep((current) => Math.min(STEPS - 1, current + 1));
  const leave = (): void => { void navigate(DEFAULT_PATH, { replace: true }); };

  const send = async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailure(null);
    const message = requestText(answers, goals);
    try {
      // O toque neste botão, com o pedido à vista, é a autorização para o enviar.
      // Não abre mais nada: as categorias ficam como estavam.
      if (!aiSettings(repos).enabled) setEnabled(repos, true);
      setTurn(await ask(repos, platform, preferences, message));
      feedback.play('success');
    } catch (error) {
      setFailure({ text: failureText(error, message, repos.settings.get().licence), retry: canRetry(error) });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  if (!premium) {
    return (
      <Frame back={leave} progress={0} title="A tua semana, feita pela IA" subtitle="Os treinos e as refeições, à tua medida.">
        <PremiumCard />
      </Frame>
    );
  }
  if (turn) return <Proposal turn={turn} careful={answers.diet.length > 0 || answers.avoid.trim() !== ''} onAgain={() => { setTurn(null); setStep(0); }} onLeave={leave} />;
  if (busy) {
    return (
      <Frame progress={1} title="A montar a tua semana" subtitle="Costuma demorar cerca de um minuto. Deixa a aplicação aberta.">
        <div className="starter-wait"><Waiting size={120} /></div>
      </Frame>
    );
  }

  const copy = COPY[step]!;
  return (
    <Frame
      back={step === 0 ? leave : () => { setFailure(null); setStep(step - 1); }}
      progress={(step + 1) / STEPS} eyebrow={last ? undefined : `Pergunta ${step + 1} de ${STEPS - 1}`}
      title={copy.title} subtitle={copy.subtitle}
      foot={(
        <>
          {failure ? <p className="starter-failure" role="alert">{failure.text}</p> : null}
          {last ? (
            <>
              {failure && !failure.retry ? null : (
                <Button variant="primary" block label={failure ? 'Tentar outra vez' : 'Montar a minha semana'} onClick={() => void send()} />
              )}
              <p className="t-sm muted-2 center">Conta como uma pergunta. Nada é guardado sem tu confirmares.</p>
            </>
          ) : step === 0 || answered(step, answers) ? (
            // Nas perguntas de uma resposta só, escolher já segue.
            <Button variant="primary" block label="Continuar" disabled={!answered(step, answers)} onClick={next} />
          ) : null}
        </>
      )}
    >
      <div className="stack stack-4" key={step}>
        {step === 0 ? (
          <div className="starter-days" role="group" aria-label="Dias da semana">
            {DAYS.map((day) => (
              <button
                key={day.value} type="button" aria-label={day.name} aria-pressed={answers.days.includes(day.value)}
                onClick={() => patch({
                  days: answers.days.includes(day.value)
                    ? answers.days.filter((value) => value !== day.value) : [...answers.days, day.value],
                })}
              >
                {day.label}
              </button>
            ))}
          </div>
        ) : null}
        {step === 1 ? <Choices options={PLACES} value={answers.place} onPick={(place) => { patch({ place }); next(); }} /> : null}
        {step === 2 ? <Choices options={MINUTES} value={answers.minutes} onPick={(minutes) => { patch({ minutes }); next(); }} /> : null}
        {step === 3 ? <Choices options={LEVELS} value={answers.level} onPick={(level) => { patch({ level }); next(); }} /> : null}
        {step === 4 ? (
          <>
            <div className="chips">
              {DIETS.map((diet) => (
                <Chip
                  key={diet} label={diet} pressed={answers.diet.includes(diet)}
                  onClick={() => patch({
                    diet: answers.diet.includes(diet)
                      ? answers.diet.filter((value) => value !== diet) : [...answers.diet, diet],
                  })}
                />
              ))}
            </div>
            <Field label="Mais alguma coisa" hint="Alergias, ou o que não gostas. Também segue para a IA.">
              <Input
                value={answers.avoid} maxLength={AVOID_MAX} placeholder="Ex.: amendoins, brócolos"
                onChange={(avoid) => patch({ avoid })}
              />
            </Field>
          </>
        ) : null}
        {last ? (
          <>
            <Card>
              <ul className="starter-request">
                {requestLines(answers, goals).map((line) => {
                  const [label, ...rest] = line.split(': ');
                  return <li key={label}><span>{label}</span><strong>{rest.join(': ')}</strong></li>;
                })}
              </ul>
            </Card>
            <p className="t-sm muted">
              {grantedCount(aiSettings(repos)).on > 0
                ? 'Vai também o que já autorizaste a IA a ler.'
                : 'Vai só isto. A IA fica ligada, e escolhes depois se ela pode ler mais alguma coisa.'}
            </p>
          </>
        ) : null}
      </div>
    </Frame>
  );
}

function Frame({ back, progress, eyebrow, title, subtitle, children, foot }: {
  back?: () => void;
  progress: number;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactElement;
  foot?: ReactElement;
}): ReactElement {
  return (
    <div className="screen" data-state="entering">
      <div className="ob starter">
        <div className="ob-top">
          {back ? <IconButton icon="chevronLeft" label="Voltar" onClick={back} /> : null}
          <div className="ob-progress"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        </div>
        <div className="ob-step">
          <div className="ob-lede">
            {eyebrow ? <p className="t-eyebrow">{eyebrow}</p> : null}
            <h1 className="t-title balance">{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <div className="ob-body">{children}</div>
        </div>
        {foot ? <div className="ob-foot">{foot}</div> : null}
      </div>
    </div>
  );
}

function Choices<T extends string | number>({ options, value, onPick }: {
  options: ReadonlyArray<Choice<T>>;
  value: T | null;
  onPick: (value: T) => void;
}): ReactElement {
  return (
    <div className="starter-choices" role="group">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onPick(option.value)}>
          {option.art ? <BrandIcon name={option.art} size={40} /> : null}
          <span>
            <span className="title">{option.label}</span>
            {option.sub ? <span className="sub">{option.sub}</span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

/** O que a IA propôs, por inteiro, para se guardar tudo ou só uma parte. */
function Proposal({ turn, careful, onAgain, onLeave }: {
  turn: CoachTurn;
  /** Há coisas que a pessoa não come, e a IA pode enganar-se num ingrediente. */
  careful: boolean;
  onAgain: () => void;
  onLeave: () => void;
}): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const [saved, setSaved] = useState<ReadonlySet<CoachAction>>(new Set());
  /** Já havia treinos marcados antes desta proposta. */
  const [kept] = useState(() => repos.workouts.all().some((workout) => workout.weekdays.length > 0));

  const offered = turn.actions.filter((action) => SAVEABLE.includes(action.kind));
  const pending = offered.filter((action) => !saved.has(action));

  const save = async (actions: CoachAction[]): Promise<boolean> => {
    const replaced = actions.map((action) => replacedBy(repos, action)).filter(Boolean).join(' ');
    // Já se leu tudo neste ecrã; só se pergunta outra vez se for trocar alguma coisa.
    if (replaced && !await confirm({ title: 'Trocar o plano?', body: replaced, confirmLabel: 'Trocar' })) return false;
    const done = actions.filter((action) => applyAction(repos, action).ok);
    setSaved((current) => new Set([...current, ...done]));
    if (done.length < actions.length) toast('Uma das propostas veio incompleta e não foi guardada.');
    else feedback.play('complete');
    return done.length === actions.length;
  };

  if (offered.length === 0) {
    return (
      <Frame
        progress={1} title="A resposta da IA"
        foot={(
          <>
            <Button variant="primary" block label="Continuar na conversa" onClick={() => void navigate('/ia', { replace: true })} />
            <Button variant="ghost" block label="Mudar as respostas" onClick={onAgain} />
          </>
        )}
      >
        <Blocks blocks={turn.blocks} />
      </Frame>
    );
  }

  return (
    <Frame
      progress={1} title="A tua semana"
      foot={pending.length === 0 ? <Button variant="primary" block label="Ir para o Hoje" onClick={onLeave} /> : (
        <div className="starter-actions">
          <Button variant="outline" label={saved.size > 0 ? 'Fica assim' : 'Agora não'} onClick={onLeave} />
          <Button
            variant="primary" label={saved.size > 0 ? 'Guardar o resto' : 'Guardar tudo'}
            onClick={() => void save(pending).then((ok) => { if (ok) { toast('A tua semana está pronta.'); onLeave(); } })}
          />
        </div>
      )}
    >
      <div className="stack stack-4">
        <Blocks blocks={turn.blocks} />
        {careful && offered.some((action) => action.kind === 'create_meal_plan') ? (
          <p className="starter-failure">Se tens alergias, confirma os ingredientes: a IA pode enganar-se.</p>
        ) : null}
        {offered.map((action, index) => {
          const props = { done: saved.has(action), onSave: () => void save([action]) };
          if (action.kind === 'create_workout') return <WorkoutCard key={index} draft={action.draft} {...props} />;
          if (action.kind === 'create_meal_plan') return <MealsCard key={index} draft={action.draft} {...props} />;
          return <ActionCard key={index} action={action} busy={false} done={props.done} onRun={props.onSave} />;
        })}
        <p className="t-sm muted">
          {kept ? 'Os treinos que já tinhas ficam como estão. ' : ''}
          Isto fica também na conversa com o treinador, onde podes pedir mudanças.
        </p>
      </div>
    </Frame>
  );
}

interface SaveProps {
  done: boolean;
  onSave: () => void;
}

function OfferHead({ art, title, sub }: { art: BrandIconName; title: string; sub: string }): ReactElement {
  return (
    <div className="starter-offer-head">
      <BrandIcon name={art} size={52} />
      <div>
        <h2 className="t-h2">{title}</h2>
        <p className="t-sm">{sub}</p>
      </div>
    </div>
  );
}

function OfferSave({ label, done, onSave }: SaveProps & { label: string }): ReactElement {
  return <Button variant="outline" block label={done ? 'Guardado' : label} disabled={done} onClick={onSave} />;
}

function WorkoutCard({ draft, ...save }: { draft: WorkoutDraft } & SaveProps): ReactElement {
  const days = draft.weekdays.length > 0 ? `${describeDays(draft.weekdays)} · ` : '';
  return (
    <section className="starter-offer" data-tone="coral">
      <OfferHead art="treinos" title={draft.title} sub={`${days}${draft.estimatedMin} minutos`} />
      <ul>
        {draft.blocks.map((block, index) => (
          <li key={index} className="row row-between"><span>{block.exerciseName}</span><span className="amount">{amount(block)}</span></li>
        ))}
      </ul>
      <OfferSave label="Guardar só este treino" {...save} />
    </section>
  );
}

function MealsCard({ draft, ...save }: { draft: MealPlanDraft } & SaveProps): ReactElement {
  return (
    <section className="starter-offer" data-tone="green">
      <OfferHead art="alimentacao" title={draft.title} sub="Repete-se todas as semanas, até mudares" />
      <ul>
        {draft.entries.map((entry, index) => (
          <li key={index}>
            <strong>{MEAL_LABELS[entry.type]}</strong> <span className="amount">{describeDays(entry.weekdays)}</span>
            <p>{entry.items.map((item) => `${item.foodName} ${portionText(item).replace(' ', '\u00a0')}`).join(', ')}</p>
          </li>
        ))}
      </ul>
      <OfferSave label="Guardar só as refeições" {...save} />
    </section>
  );
}
