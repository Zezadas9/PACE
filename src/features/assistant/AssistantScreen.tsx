/**
 * PACE — a conversa com o assistente.
 *
 * Parece um chat, mas não é um chatbot: as respostas trazem propostas com
 * botão. É essa a diferença entre "podias fazer X" e X feito, com uma
 * confirmação pelo meio.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type {
  CoachAction, CoachTurn, EventsDraft, MealDraft, ScheduleDraft,
} from '../../domain/coach/types';
import { SUBSCRIPTION_PATH } from '../../core/constants';
import type { LicenceSettings } from '../../core/types';
import {
  aiSettings, applyAction, ask, clearHistory, history, pendingWeek, runPlanView, summarizeWeek,
} from '../../services/coach';
import { hasMax, PREMIUM_QUESTIONS, questionsText } from '../../services/subscription';
import {
  useApp, useFeedback, usePreferences, useStoreVersion,
} from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { BrandIcon } from '../../ui/BrandIcon';
import { SchedulePlanSheet } from './SchedulePlanSheet';
import { EventsPlanSheet } from './EventsPlanSheet';
import { MealPlanSheet } from './MealPlanSheet';
import { PlaylistSheet } from '../music/PlaylistSheet';
import { PremiumCard, usePremium } from '../subscription/PremiumInvite';
import { Button, Card } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import {
  ACCEPT, AttachmentError, describePending, limitProblem, prepare, type PendingAttachment,
} from './attachment';
import { screen } from '../../domain/coach/safety';
import { AssistantFailure } from '../../platform/web/remoteAssistant';
import { Blocks } from './blocks';
import { ActionCard } from './ActionCard';

/**
 * O que dizer quando a IA não respondeu.
 *
 * Cada motivo diz o que se pode fazer, ou que não há nada a fazer. Não vai
 * resposta nenhuma no lugar da que faltou.
 *
 * A exceção é uma pergunta com sinais de urgência: aí o 112 não pode esperar
 * que haja rede.
 */
function failureText(error: unknown, question: string, licence: LicenceSettings): string {
  const safety = screen(question);
  if (safety.level === 'emergency') return safety.message;

  switch (error instanceof AssistantFailure ? error.reason : null) {
    case 'sem-rede':
      return 'Sem ligação à internet. A IA precisa dela para responder.';
    case 'demorou':
      return 'A IA demorou de mais. A segunda tentativa costuma ser mais rápida.';
    case 'recusado':
      return error instanceof AssistantFailure && error.status === 429
        ? 'Foram muitos pedidos seguidos. Espera um minuto e tenta outra vez.'
        : 'O servidor da IA está com problemas. Não é do teu telemóvel.';
    case 'limite':
      return 'Chegaste ao limite de perguntas de hoje. Amanhã há mais.';
    case 'premium':
      return 'Esta pergunta não seguiu, porque já não tens a premium.';
    case 'sem-perguntas':
      if (licence.state === 'trial') {
        return `Já usaste as perguntas da experiência. Com a premium tens ${PREMIUM_QUESTIONS} por mês.`;
      }
      return licence.questions?.simple
        ? 'Já usaste as perguntas de hoje. Amanhã há mais.'
        : 'Já usaste as perguntas deste mês. No dia 1 há mais.';
    case 'max':
      return 'O resumo da semana faz parte da PACE Max.';
    case 'resumos-feitos':
      return 'Já fizeste o resumo desta semana. Segunda-feira há outro.';
    case 'formato':
      return 'A resposta da IA chegou estragada.';
    case 'sem-configuracao':
      return 'Esta cópia da aplicação não tem a IA ligada.';
    default:
      return 'Não consegui falar com a IA.';
  }
}

/** Quando vale a pena dizer quantas perguntas restam. */
const FEW_QUESTIONS = 10;

/** Quando tentar outra vez dá o mesmo. */
const FINAL = ['premium', 'sem-perguntas', 'max', 'resumos-feitos'];

const STARTERS = [
  'O que faço hoje?',
  'Cria-me um treino de pernas de 45 minutos',
  'Este treino está equilibrado?',
  'Quero conseguir correr 10 km',
  'Quero caminhar mais',
  'Sinto-me cansado, o que faço?',
  'Como durmo melhor?',
  'Quero alongar mais',
  'Tenho consumido pouca proteína?',
  'Sugere ideias de refeições',
  'Sugere hábitos para melhorar a condição física',
  'Organiza a minha semana',
];

/**
 * O que se diz enquanto se espera.
 *
 * Um plano de dez semanas demora perto de um minuto a escrever, e três pontos a
 * piscar durante um minuto parecem uma aplicação parada. Não se finge saber em
 * que passo vai: diz-se só que demora, e que é normal.
 */
const WAITING: ReadonlyArray<{ after: number; text: string }> = [
  { after: 5, text: 'A pensar na resposta…' },
  { after: 15, text: 'Ainda a escrever. Treinos e planos demoram mais.' },
  { after: 40, text: 'Um plano grande pode levar até dois minutos. Deixa este ecrã aberto.' },
];

function Waiting(): ReactElement {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const text = WAITING.filter((step) => seconds >= step.after).pop()?.text;
  return (
    <div className="coach-waiting" role="status">
      <BrandIcon name="ia" size={34} />
      <div className="coach-typing"><span /><span /><span /></div>
      {text ? <p className="t-sm muted">{text}</p> : null}
    </div>
  );
}

export function AssistantScreen(): ReactElement {
  const { repos, platform } = useApp();
  const preferences = usePreferences();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();

  const [searchParams, setSearchParams] = useSearchParams();
  const [draft, setDraft] = useState(() => searchParams.get('pergunta') ?? '');
  const [busy, setBusy] = useState(false);
  /**
   * O que correu mal da última vez, e a pergunta inteira — com os anexos — para
   * "Tentar outra vez" não obrigar ninguém a escrever nem a fotografar de novo.
   */
  const [failure, setFailure] = useState<{
    text: string; question: string; attachments: PendingAttachment[]; retry: boolean;
    /** Era o resumo da semana, e não uma pergunta. */
    week?: boolean;
  } | null>(null);
  /** Um pedido de cada vez, mesmo antes de o ecrã se redesenhar. */
  const running = useRef(false);
  /** A proposta de semana aberta para rever — aceitar, editar ou rejeitar. */
  const [schedule, setSchedule] = useState<ScheduleDraft | null>(null);
  /** Uma refeição por confirmar, com as quantidades à mão de emendar. */
  const [meal, setMeal] = useState<MealDraft | null>(null);
  /** A playlist acabada de guardar, aberta para se ouvir logo. */
  const [openPlaylist, setOpenPlaylist] = useState<string | null>(null);
  /** Um horario para rever antes de entrar na agenda. */
  const [timetable, setTimetable] = useState<{ label: string; draft: EventsDraft } | null>(null);
  /**
   * As fotografias, os vídeos e os ficheiros que seguem com a próxima mensagem.
   *
   * Ficam visíveis antes de serem enviados, e cada um sai com um toque —
   * ninguém deve descobrir depois que enviou uma fotografia sem querer.
   */
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  /** Um vídeo demora uns segundos a preparar: diz-se, em vez de parecer parado. */
  const [preparing, setPreparing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const settings = useMemo(() => aiSettings(repos), [repos, version]);
  const { licence } = repos.settings.get();
  const premium = usePremium();
  /** O que vem a seguir, para quem ficou sem perguntas. */
  const upgrade = licence.state === 'trial' ? 'Ver a premium'
    : licence.state === 'paid' && licence.plan !== 'max' && licence.canBuyMax ? 'Ver a Max' : null;
  const messages = useMemo(() => history(repos), [repos, version]);
  const plan = useMemo(() => runPlanView(repos), [repos, version]);
  const week = useMemo(
    () => (hasMax(repos.settings.get().licence) ? pendingWeek(repos) : null), [repos, version],
  );

  const lastTurn = useMemo(() => {
    const last = [...messages].reverse().find((message) => message.role === 'coach');
    return (last?.turn ?? null) as CoachTurn | null;
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy, failure]);

  /** Um pedido à IA, do princípio ao fim: a espera, a resposta, ou o que correu mal. */
  const run = useCallback(async (
    question: string, work: () => Promise<unknown>,
    again: { attachments: PendingAttachment[]; week?: boolean },
  ) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await work();
      feedback.touch();
    } catch (error) {
      const reason = error instanceof AssistantFailure ? error.reason : null;
      setFailure({
        text: failureText(error, question, repos.settings.get().licence),
        question,
        retry: reason === null || !FINAL.includes(reason),
        ...again,
      });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [repos, feedback]);

  const send = useCallback(async (text: string, attachments = pending) => {
    const message = text.trim();
    if ((!message && attachments.length === 0) || running.current || preparing) return;
    setDraft('');
    setPending([]);
    await run(message, () => ask(
      repos, platform, preferences, message,
      attachments.flatMap((item) => item.parts),
      describePending(attachments),
    ), { attachments });
  }, [repos, platform, preferences, run, preparing, pending]);

  const sendWeek = useCallback(() => {
    void run(
      'Resumo da semana', () => summarizeWeek(repos, platform, preferences),
      { attachments: [], week: true },
    );
  }, [repos, platform, preferences, run]);

  /**
   * Uma pergunta trazida de outro ecrã ("Perguntar à PACE") entra no campo,
   * escrita mas por enviar: quem chega aqui ainda a pode mudar antes de a
   * fazer. O parâmetro é consumido de imediato para não voltar num refresh.
   */
  useEffect(() => {
    if (!['pergunta', 'foto', 'semana'].some((key) => searchParams.has(key))) return;
    // Quem veio pelo atalho da fotografia abre logo o seletor: era esse o
    // gesto, e obrigá-lo a tocar outra vez no clipe não acrescenta nada.
    if (searchParams.has('foto')) fileRef.current?.click();
    // E quem tocou no resumo já o pediu.
    if (searchParams.has('semana') && week) sendWeek();
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams, sendWeek, week]);

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    void (async () => {
      setPreparing(true);
      const prepared: PendingAttachment[] = [];
      for (const file of files) {
        try {
          prepared.push(await prepare(file));
        } catch (error) {
          toast(error instanceof AttachmentError ? error.message : 'Não consegui ler um dos ficheiros.');
        }
      }
      setPreparing(false);
      if (prepared.length === 0) return;

      const next = [...pendingRef.current, ...prepared];
      const problem = limitProblem(next);
      if (problem) {
        toast(problem, 4000);
        return;
      }
      setPending(next);
    })();
  }, [toast]);

  const apply = useCallback((action: CoachAction) => {
    void (async () => {
      if (action.kind === 'open') {
        navigate(action.path);
        return;
      }
      // A proposta de semana não cabe num "confirmas?": abre-se para ser lida,
      // mudada linha a linha, e só depois aceite.
      if (action.kind === 'apply_schedule') {
        setSchedule(action.draft);
        return;
      }
      // Um horario lido de uma fotografia tambem: e ler que se erra.
      if (action.kind === 'create_events') {
        setTimetable({ label: action.label, draft: action.draft });
        return;
      }
      // As quantidades de uma refeicao sao uma estimativa: confirmam-se uma a uma.
      if (action.kind === 'log_meal') {
        setMeal(action.draft);
        return;
      }
      const ok = await confirm({
        title: action.label,
        body: 'Confirmas? Isto escreve na tua aplicação — e nada mais é alterado.',
        confirmLabel: 'Confirmar',
      });
      if (!ok) return;

      const result = applyAction(repos, action);
      if (!result.ok) {
        toast(result.message || 'Não consegui aplicar isso.');
        return;
      }
      feedback.play('complete');
      toast(result.message);
      if (action.kind === 'create_playlist' && result.ref) setOpenPlaylist(result.ref);
    })();
  }, [repos, confirm, feedback, toast, navigate]);

  return (
    <Screen>
      <header className="coach-head">
        <BrandIcon name="ia" size={44} float />
        <div className="grow">
          <p className="t-eyebrow">Assistente</p>
          <h1 className="t-title">Treinador</h1>
        </div>
        <button
          type="button"
          className="btn-icon"
          aria-label="O que posso ler"
          onClick={() => navigate('/ia/dados')}
        >
          <BrandIcon name="cadeado" size={24} />
        </button>
      </header>

      {premium && !settings.enabled ? (
        <Card>
          <p className="t-h2">Está desligado</p>
          <p className="t-sm muted" style={{ margin: '0.4rem 0 1rem' }}>
            Sem autorização não leio nada — nem treinos, nem refeições, nem o teu perfil.
            Escolhes tu o que fica acessível, e podes desligar a qualquer momento.
          </p>
          <Button variant="primary" block label="Escolher o que posso ler"
            onClick={() => navigate('/ia/dados')} />
        </Card>
      ) : null}

      {plan ? (
        <Card onClick={() => navigate('/atividade/plano')}>
          <div className="row row-between">
            <div className="grow">
              <p className="t-eyebrow">Plano de corrida</p>
              <p className="t-h2" style={{ marginTop: '0.25rem' }}>{plan.plan.title}</p>
              <p className="t-sm muted">
                {plan.doneCount} de {plan.total} sessões
                {plan.next ? ` · a seguir ${plan.next.date.slice(8)}/${plan.next.date.slice(5, 7)}` : ''}
              </p>
            </div>
            <span className="today-cta">Ver</span>
          </div>
        </Card>
      ) : null}

      <div className="coach-thread">
        {premium && messages.length === 0 ? (
          <div className="coach-empty">
            <p className="t-h2">Pergunta-me qualquer coisa.</p>
            <p className="t-sm muted">
              Leio os teus dados, faço as contas e proponho — sempre com a fonte à vista,
              e sem inventar o que não sei.
            </p>
          </div>
        ) : null}

        {messages.map((message) => (
          message.role === 'user' ? (
            <div key={message.id} className="coach-bubble">{message.text}</div>
          ) : (
            <div key={message.id} className="coach-turn">
              <Blocks blocks={(message.turn as CoachTurn | null)?.blocks ?? []} />
              {((message.turn as CoachTurn | null)?.actions ?? []).map((action, index) => (
                <ActionCard key={index} action={action} onRun={apply} busy={busy} />
              ))}
            </div>
          )
        ))}

        {busy ? <Waiting /> : null}

        {failure ? (
          <>
            {failure.question ? <div className="coach-bubble">{failure.question}</div> : null}
            <div className="coach-notice-line" role="alert">
              <span>{failure.text}</span>
              {failure.retry ? (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    if (failure.week) sendWeek();
                    else void send(failure.question, failure.attachments);
                  }}
                >
                  Tentar outra vez
                </button>
              ) : null}
              {!failure.retry && premium && upgrade ? (
                <button type="button" className="link" onClick={() => navigate(SUBSCRIPTION_PATH)}>
                  {upgrade}
                </button>
              ) : null}
            </div>
          </>
        ) : null}

        {/* As conversas antigas ficam à vista, e as propostas delas ainda se aplicam. */}
        {!premium ? <PremiumCard /> : null}
      </div>

      {premium ? (
      <div className="coach-suggestions">
        {week ? (
          <button type="button" className="chip chip-strong" onClick={sendWeek}>
            <span>Resumo da minha semana</span>
          </button>
        ) : null}
        {(lastTurn?.followUps?.length ? lastTurn.followUps : STARTERS).map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className="chip"
            onClick={() => void send(suggestion)}
          >
            <span className="dot" />
            <span>{suggestion}</span>
          </button>
        ))}
      </div>
      ) : null}

      {premium && licence.questions && licence.questions.left <= FEW_QUESTIONS ? (
        <p className="coach-left t-sm muted-2">{questionsText(licence)}</p>
      ) : null}

      {messages.length > 0 ? (
        <button
          type="button"
          className="coach-clear t-sm muted-2"
          onClick={() => void (async () => {
            const ok = await confirm({
              title: 'Apagar a conversa?', confirmLabel: 'Apagar', danger: true,
            });
            if (ok) clearHistory(repos);
          })()}
        >
          Apagar conversa
        </button>
      ) : null}
      <div ref={endRef} className="coach-end" />

      {premium ? (
      <div className="coach-dock">
        {pending.length > 0 || preparing ? (
          <div className="coach-attachments" role="list" aria-label="Anexos">
            {pending.map((item) => (
              <div key={item.id} className="coach-attachment" role="listitem">
                {item.preview ? (
                  <span className="coach-attachment-thumb" aria-hidden="true">
                    <img src={item.preview} alt="" />
                    {item.kind === 'video' ? (
                      <span className="coach-attachment-badge"><Icon name="video" /></span>
                    ) : null}
                  </span>
                ) : (
                  <span className="coach-attachment-doc" aria-hidden="true"><Icon name="file" size={18} /></span>
                )}
                <span className="coach-attachment-label t-sm">{item.label}</span>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={`Tirar ${item.label.toLowerCase()}`}
                  onClick={() => setPending((current) => current.filter((other) => other.id !== item.id))}
                >
                  <Icon name="close" />
                </button>
              </div>
            ))}
            {preparing ? (
              <div className="coach-attachment is-loading" role="status">
                <span className="coach-attachment-label t-sm muted">A preparar…</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <form
          className="coach-composer"
          onSubmit={(event) => { event.preventDefault(); void send(draft); }}
        >
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              addFiles(files);
            }}
          />
          <button
            type="button"
            className="btn-icon"
            aria-label="Juntar fotos, vídeos ou ficheiros"
            onClick={() => fileRef.current?.click()}
          >
            <Icon name="camera" />
          </button>
          <input
            className="input"
            value={draft}
            placeholder={pending.length > 0 ? 'O que queres fazer com isto?' : 'Escreve aqui…'}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Mensagem"
          />
          <button type="submit" className="btn-icon" aria-label="Enviar" disabled={busy || preparing}>
            <Icon name="chevron" />
          </button>
        </form>
      </div>
      ) : null}

      {openPlaylist ? (
        <PlaylistSheet playlistId={openPlaylist} onClose={() => setOpenPlaylist(null)} />
      ) : null}
      {timetable ? (
        <EventsPlanSheet
          draft={timetable.draft}
          onClose={() => setTimetable(null)}
          onView={(path) => { setTimetable(null); navigate(path); }}
          onConfirm={(edited) => {
            const result = applyAction(repos, {
              kind: 'create_events',
              label: timetable.label,
              draft: edited,
            });
            if (!result.ok) {
              setTimetable(null);
              toast(result.message || 'Não consegui pôr isso na agenda.');
              return null;
            }
            feedback.play('complete');
            // A folha fica aberta a dizer o que ficou marcado: sem isso, um
            // horario inteiro entra na agenda sem nada no ecra a dize-lo.
            return { path: result.path };
          }}
        />
      ) : null}
      {meal ? (
        <MealPlanSheet
          draft={meal}
          onClose={() => setMeal(null)}
          onConfirm={(edited) => {
            const result = applyAction(repos, { kind: 'log_meal', label: 'Registar', draft: edited });
            setMeal(null);
            if (!result.ok) {
              toast(result.message || 'Não consegui registar isso.');
              return;
            }
            feedback.play('complete');
            toast(result.message);
          }}
        />
      ) : null}
      {schedule ? (
        <SchedulePlanSheet
          draft={schedule}
          onClose={() => setSchedule(null)}
          onConfirm={(edited) => {
            const result = applyAction(repos, {
              kind: 'apply_schedule',
              label: 'Confirmar',
              draft: edited,
            });
            setSchedule(null);
            if (!result.ok) {
              toast(result.message || 'Não consegui aplicar isso.');
              return;
            }
            feedback.play('complete');
            toast(result.message);
          }}
        />
      ) : null}
    </Screen>
  );
}
