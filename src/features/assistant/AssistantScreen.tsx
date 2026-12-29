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
  CoachAction, CoachTurn, EventsDraft, ScheduleDraft,
} from '../../domain/coach/types';
import {
  aiSettings, applyAction, ask, clearHistory, history, runPlanView,
} from '../../services/coach';
import {
  useApp, useFeedback, usePreferences, useStoreVersion,
} from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { BrandIcon } from '../../ui/BrandIcon';
import { SchedulePlanSheet } from './SchedulePlanSheet';
import { EventsPlanSheet } from './EventsPlanSheet';
import { PlaylistSheet } from '../music/PlaylistSheet';
import { Button, Card } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import {
  ACCEPT, AttachmentError, describePending, limitProblem, prepare, type PendingAttachment,
} from './attachment';
import { Blocks } from './blocks';
import { ActionCard } from './ActionCard';

/**
 * O que dizer quando a resposta veio do motor local.
 *
 * A frase era sempre a mesma para causas que não têm nada a ver umas com as
 * outras, e por isso não ajudava ninguém: quem estava sem rede não sabia que
 * bastava esperar, e eu não sabia se o backend estava a recusar ou se estava
 * apenas a demorar. Cada motivo diz o que se pode fazer, ou que não há nada.
 */
function fallbackText(reason: string | undefined): string {
  const local = 'A resposta veio do motor que corre no telemóvel, que sabe menos '
    + 'e pode ter percebido mal o pedido.';

  switch (reason) {
    case 'sem-rede':
      return `Sem ligação à internet. ${local}`;
    case 'demorou':
      return `O assistente online demorou de mais a responder. ${local} `
        + 'Tenta outra vez — a segunda costuma ser mais rápida.';
    case 'recusado':
      return `O assistente online recusou o pedido. ${local} `
        + 'Se continuar assim, é do servidor e não do teu telemóvel.';
    case 'formato':
      return `O assistente online respondeu qualquer coisa que não percebi. ${local}`;
    case 'sem-configuracao':
      return `Esta cópia da aplicação não tem assistente online configurado. ${local}`;
    default:
      return `Não cheguei ao assistente online. ${local}`;
  }
}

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
   * O que correu mal da última vez, e o que se tinha escrito.
   *
   * Guarda-se a mensagem para o botão "Tentar outra vez" não obrigar ninguém a
   * escrever tudo de novo.
   */
  const [notice, setNotice] = useState<{ text: string; retry: string | null } | null>(null);
  /** A proposta de semana aberta para rever — aceitar, editar ou rejeitar. */
  const [schedule, setSchedule] = useState<ScheduleDraft | null>(null);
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
  const messages = useMemo(() => history(repos), [repos, version]);
  const plan = useMemo(() => runPlanView(repos), [repos, version]);

  const lastTurn = useMemo(() => {
    const last = [...messages].reverse().find((message) => message.role === 'coach');
    return (last?.turn ?? null) as CoachTurn | null;
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  /**
   * Uma pergunta trazida de outro ecrã ("Perguntar à PACE") entra no campo,
   * escrita mas por enviar: quem chega aqui ainda a pode mudar antes de a
   * fazer. O parâmetro é consumido de imediato para não voltar num refresh.
   */
  useEffect(() => {
    if (!searchParams.has('pergunta') && !searchParams.has('foto')) return;
    // Quem veio pelo atalho da fotografia abre logo o seletor: era esse o
    // gesto, e obrigá-lo a tocar outra vez no clipe não acrescenta nada.
    if (searchParams.has('foto')) fileRef.current?.click();
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const send = useCallback(async (text: string) => {
    const message = text.trim();
    if ((!message && pending.length === 0) || busy || preparing) return;
    const sending = pending;
    setDraft('');
    setPending([]);
    setBusy(true);
    setNotice(null);
    try {
      const result = await ask(
        repos, platform, preferences, message,
        sending.flatMap((item) => item.parts),
        describePending(sending),
      );
      feedback.touch();
      // Quando o backend falha, a resposta local sai à mesma — mas convém
      // dizê-lo, sem alarme e sem esconder.
      setNotice(result.fallback
        ? { text: fallbackText(result.fallbackReason), retry: message }
        : null);
    } catch {
      setNotice({
        text: 'Não consegui responder agora. Tenta outra vez daqui a pouco.',
        retry: message,
      });
    } finally {
      setBusy(false);
    }
  }, [repos, platform, preferences, feedback, busy, preparing, pending]);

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

  const run = useCallback((action: CoachAction) => {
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

      {!settings.enabled ? (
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
        {messages.length === 0 ? (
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
                <ActionCard key={index} action={action} onRun={run} busy={busy} />
              ))}
            </div>
          )
        ))}

        {busy ? <Waiting /> : null}

        {notice ? (
          <div className="coach-notice-line" role="status">
            <span>{notice.text}</span>
            {notice.retry ? (
              <button
                type="button"
                className="link"
                onClick={() => { const again = notice.retry; setNotice(null); if (again) void send(again); }}
              >
                Tentar outra vez
              </button>
            ) : null}
          </div>
        ) : null}

        <div ref={endRef} />
      </div>

      <div className="coach-suggestions">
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
