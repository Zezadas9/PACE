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
import { STARTER_PATH, SUBSCRIPTION_PATH } from '../../core/constants';
import { linksIn, MAX_LINKS } from '../../core/utils/links';
import {
  aiSettings, applyAction, ask, clearHistory, history, isDirect, markApplied, pendingWeek, replacedBy,
  runPlanView, summarizeWeek,
} from '../../services/coach';
import { hasMax, questionsText } from '../../services/subscription';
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
  ACCEPT_FILES, ACCEPT_MEDIA, AttachmentError, describePending, limitProblem, pendingLink, prepare,
  type PendingAttachment,
} from './attachment';
import { AttachSheet } from './AttachSheet';
import { Blocks } from './blocks';
import { canRetry, failureText, Waiting } from './reply';
import { ActionCard } from './ActionCard';
import { ReportAnswer } from './ReportAnswer';
import { t, tx } from '../../i18n';

/** Quando vale a pena dizer quantas perguntas restam. */
const FEW_QUESTIONS = 10;

const STARTERS = [
  t('O que faço hoje?'),
  t('Cria-me um treino de pernas de 45 minutos'),
  t('Este treino está equilibrado?'),
  t('Quero conseguir correr 10 km'),
  t('Quero caminhar mais'),
  t('Estou sem energia, o que faço?'),
  t('Como durmo melhor?'),
  t('Quero alongar mais'),
  t('Tenho consumido pouca proteína?'),
  t('Sugere ideias de refeições'),
  t('Sugere hábitos para melhorar a condição física'),
  t('Organiza a minha semana'),
];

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
  const mediaRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [attaching, setAttaching] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const settings = useMemo(() => aiSettings(repos), [repos, version]);
  const { licence } = repos.settings.get();
  const premium = usePremium();
  /** O que vem a seguir, para quem ficou sem perguntas. */
  const upgrade = licence.state === 'trial' ? t('Ver a premium')
    : licence.state === 'paid' && licence.plan !== 'max' && licence.canBuyMax ? t('Ver a Max') : null;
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
      setFailure({
        text: failureText(error, question, repos.settings.get().licence),
        question,
        retry: canRetry(error),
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
    // Os que se juntaram e os que vêm escritos na mensagem abrem-se da mesma maneira.
    const links = [...new Set([...attachments.flatMap((item) => item.url ?? []), ...linksIn(message)])];
    if (links.length > MAX_LINKS) {
      toast(t('Só consigo abrir {0} links de cada vez.', MAX_LINKS), 4000);
      return;
    }
    setDraft('');
    setPending([]);
    await run(message, () => ask(
      repos, platform, preferences, message,
      attachments.flatMap((item) => item.parts),
      describePending(attachments),
      links,
    ), { attachments });
  }, [repos, platform, preferences, run, preparing, pending, toast]);

  const sendWeek = useCallback(() => {
    void run(
      t('Resumo da semana'), () => summarizeWeek(repos, platform, preferences),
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
    if (searchParams.has('foto')) mediaRef.current?.click();
    // E quem tocou no resumo já o pediu.
    if (searchParams.has('semana') && week) sendWeek();
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams, sendWeek, week]);

  /** Junta ao que já lá está, se ainda couber. */
  const attach = useCallback((added: PendingAttachment[]) => {
    const next = [...pendingRef.current, ...added];
    const problem = limitProblem(next);
    if (problem) toast(problem, 4000);
    else setPending(next);
  }, [toast]);

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    void (async () => {
      setPreparing(true);
      const prepared: PendingAttachment[] = [];
      for (const file of files) {
        try {
          prepared.push(await prepare(file));
        } catch (error) {
          toast(
            error instanceof AttachmentError ? error.message : t('Não consegui ler um dos ficheiros.'), 4000,
          );
        }
      }
      setPreparing(false);
      if (prepared.length > 0) attach(prepared);
    })();
  }, [toast, attach]);

  const apply = useCallback((action: CoachAction, messageId: string, index: number) => {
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
        body: replacedBy(repos, action)
          ?? t('Confirmas? Isto escreve na tua aplicação — e nada mais é alterado.'),
        confirmLabel: t('Confirmar'),
        danger: action.kind === 'remove',
      });
      if (!ok) return;

      const result = applyAction(repos, action);
      if (!result.ok) {
        toast(result.message || t('Não consegui aplicar isso.'));
        return;
      }
      markApplied(repos, messageId, index);
      feedback.play('complete');
      toast(result.message);
      if (action.kind === 'create_playlist' && result.ref) setOpenPlaylist(result.ref);
    })();
  }, [repos, confirm, feedback, toast, navigate]);

  /** Um plano novo são cinco botões. Isto aceita-os de uma vez, e primeiro sai o que é para sair. */
  const applyAll = useCallback((waiting: Array<{ action: CoachAction; index: number }>, messageId: string) => {
    void (async () => {
      const order = [...waiting].sort((a, b) => (
        Number(b.action.kind === 'remove') - Number(a.action.kind === 'remove')));
      const warnings = order.flatMap(({ action }) => replacedBy(repos, action) ?? []);
      const ok = await confirm({
        title: t('Confirmar as {0} propostas?', order.length),
        body: [`${order.map(({ action }) => action.label).join(' · ')}.`, ...warnings].join(' '),
        confirmLabel: t('Aceitar tudo'),
      });
      if (!ok) return;
      let failed = 0;
      for (const { action, index } of order) {
        if (applyAction(repos, action).ok) markApplied(repos, messageId, index);
        else failed += 1;
      }
      if (failed < order.length) feedback.play('complete');
      toast(failed === 0 ? t('Está tudo na PACE.')
        : t('{0}. Pede outra vez.', failed === 1 ? t('Uma proposta veio incompleta') : t('{0} propostas vieram incompletas', failed)));
    })();
  }, [repos, confirm, feedback, toast]);

  return (
    <Screen>
      <header className="coach-head">
        <BrandIcon name="ia" size={44} float />
        <div className="grow">
          <p className="t-eyebrow">{t('Assistente')}</p>
          <h1 className="t-title">{t('Treinador')}</h1>
        </div>
        <button
          type="button"
          className="btn-icon"
          aria-label={t('O que posso ler')}
          onClick={() => navigate('/ia/dados')}
        >
          <BrandIcon name="cadeado" size={24} />
        </button>
      </header>

      {premium && !settings.enabled ? (
        <Card>
          <p className="t-h2">{t('Está desligado')}</p>
          <p className="t-sm muted" style={{ margin: '0.4rem 0 1rem' }}>
            {t('Sem autorização não leio nada — nem treinos, nem refeições, nem o teu perfil. Escolhes tu o que fica acessível, e podes desligar a qualquer momento.')}
          </p>
          <Button variant="primary" block label={t('Escolher o que posso ler')}
            onClick={() => navigate('/ia/dados')} />
        </Card>
      ) : null}

      {plan ? (
        <Card onClick={() => navigate('/atividade/plano')}>
          <div className="row row-between">
            <div className="grow">
              <p className="t-eyebrow">{t('Plano de corrida')}</p>
              <p className="t-h2" style={{ marginTop: '0.25rem' }}>{plan.plan.title}</p>
              <p className="t-sm muted">
                {tx('{0} de {1} sessões{2}', plan.doneCount, plan.total, plan.next ? t(' · a seguir {0}/{1}', plan.next.date.slice(8), plan.next.date.slice(5, 7)) : '')}
              </p>
            </div>
            <span className="today-cta">{t('Ver')}</span>
          </div>
        </Card>
      ) : null}

      <div className="coach-thread">
        {premium && messages.length === 0 ? (
          <div className="coach-empty">
            <p className="t-h2">{t('Pergunta-me qualquer coisa.')}</p>
            <p className="t-sm muted">
              {t('Leio os teus dados, faço as contas e proponho — sempre com a fonte à vista, e sem inventar o que não sei.')}
            </p>
          </div>
        ) : null}

        {messages.map((message) => (
          message.role === 'user' ? (
            <div key={message.id} className="coach-bubble">{message.text}</div>
          ) : (
            <div key={message.id} className="coach-turn">
              <Blocks blocks={(message.turn as CoachTurn | null)?.blocks ?? []} />
              <Proposals
                turn={message.turn as CoachTurn | null}
                busy={busy}
                onRun={(action, index) => apply(action, message.id, index)}
                onRunAll={(waiting) => applyAll(waiting, message.id)}
              />
              <ReportAnswer turn={message.turn as CoachTurn | null} />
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
                  {t('Tentar outra vez')}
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
            <span>{t('Resumo da minha semana')}</span>
          </button>
        ) : null}
        <button type="button" className="chip chip-strong" onClick={() => navigate(STARTER_PATH)}>
          <span>{t('Montar a minha semana')}</span>
        </button>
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
              title: t('Apagar a conversa?'), confirmLabel: t('Apagar'), danger: true,
            });
            if (ok) await clearHistory(repos, platform);
          })()}
        >
          {t('Apagar conversa')}
        </button>
      ) : null}
      <div ref={endRef} className="coach-end" />

      {premium ? (
      <div className="coach-dock">
        {pending.length > 0 || preparing ? (
          <div className="coach-attachments" role="list" aria-label={t('Anexos')}>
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
                  <span className="coach-attachment-doc" aria-hidden="true">
                    <Icon name={item.kind === 'link' ? 'link' : 'file'} size={18} />
                  </span>
                )}
                <span className="coach-attachment-label t-sm">{item.label}</span>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={t('Tirar {0}', item.label.toLowerCase())}
                  onClick={() => setPending((current) => current.filter((other) => other.id !== item.id))}
                >
                  <Icon name="close" />
                </button>
              </div>
            ))}
            {preparing ? (
              <div className="coach-attachment is-loading" role="status">
                <span className="coach-attachment-label t-sm muted">{t('A preparar…')}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <form
          className="coach-composer"
          onSubmit={(event) => { event.preventDefault(); void send(draft); }}
        >
          {([[mediaRef, ACCEPT_MEDIA], [filesRef, ACCEPT_FILES]] as const).map(([ref, accept]) => (
            <input
              key={accept}
              ref={ref}
              type="file"
              accept={accept}
              multiple
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                addFiles(files);
              }}
            />
          ))}
          <button
            type="button"
            className="btn-icon"
            aria-label={t('Juntar fotos, ficheiros ou um link')}
            onClick={() => setAttaching(true)}
          >
            <Icon name="plus" />
          </button>
          <input
            className="input"
            value={draft}
            placeholder={pending.length > 0 ? t('O que queres fazer com isto?') : t('Escreve aqui…')}
            onChange={(event) => setDraft(event.target.value)}
            aria-label={t('Mensagem')}
          />
          <button type="submit" className="btn-icon" aria-label={t('Enviar')} disabled={busy || preparing}>
            <Icon name="chevron" />
          </button>
        </form>
      </div>
      ) : null}

      {attaching ? (
        <AttachSheet
          onClose={() => setAttaching(false)}
          // O seletor abre dentro do toque: fora dele, o iPhone não o deixa abrir.
          onMedia={() => { mediaRef.current?.click(); setAttaching(false); }}
          onFiles={() => { filesRef.current?.click(); setAttaching(false); }}
          onLink={(url) => { attach([pendingLink(url)]); setAttaching(false); }}
        />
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
              toast(result.message || t('Não consegui pôr isso na agenda.'));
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
            const result = applyAction(repos, { kind: 'log_meal', label: t('Registar'), draft: edited });
            setMeal(null);
            if (!result.ok) {
              toast(result.message || t('Não consegui registar isso.'));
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
              label: t('Confirmar'),
              draft: edited,
            });
            setSchedule(null);
            if (!result.ok) {
              toast(result.message || t('Não consegui aplicar isso.'));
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

/** As propostas de uma resposta e, quando são várias por aceitar, um botão para todas. */
function Proposals({ turn, busy, onRun, onRunAll }: {
  turn: CoachTurn | null;
  busy: boolean;
  onRun: (action: CoachAction, index: number) => void;
  onRunAll: (waiting: Array<{ action: CoachAction; index: number }>) => void;
}): ReactElement {
  const actions = turn?.actions ?? [];
  const isDone = (index: number): boolean => turn?.applied?.includes(index) ?? false;
  const waiting = actions
    .map((action, index) => ({ action, index }))
    .filter(({ action, index }) => isDirect(action) && !isDone(index));

  return (
    <>
      {actions.map((action, index) => (
        <ActionCard
          key={index} action={action} busy={busy} done={isDone(index)}
          onRun={() => onRun(action, index)}
        />
      ))}
      {waiting.length > 1 ? (
        <Button
          variant="outline" block disabled={busy}
          label={t('Confirmar as {0} propostas', waiting.length)}
          onClick={() => onRunAll(waiting)}
        />
      ) : null}
    </>
  );
}
