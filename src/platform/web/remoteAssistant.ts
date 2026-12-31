/**
 * PACE — o assistente.
 *
 * Fala com o Worker da PACE, e só com ele. A chave da Anthropic não existe
 * deste lado: o browser conhece um URL público e mais nada.
 *
 * Três coisas que este ficheiro leva a sério:
 *
 * 1. **Quem responde é a IA.** Havia aqui um motor de regras que respondia
 *    quando o servidor falhava, e uma resposta escrita de antemão passava por
 *    uma resposta pensada. Agora uma falha é uma falha: diz-se qual foi, e
 *    volta-se a perguntar.
 * 2. **Desconfiança.** O que volta do backend é validado outra vez aqui. Já foi
 *    validado lá, mas quem escreve o cliente não devia assumir isso.
 * 3. **Paciência.** Um plano grande demora, e desistir cedo é deitar fora uma
 *    resposta que vinha a caminho.
 */

import { accountCredentials } from './account';
import { cardHeaders } from './licence';
import type { CoachBlock, CoachTurn } from '../../domain/coach/types';
import type {
  AssistantAttachment, AssistantPort, AssistantReply, AssistantRequest, LinkOutcome, Questions,
} from '../types';
import { language, t } from '../../i18n';

/**
 * Quanto tempo esperar pelo modelo.
 *
 * Estavam aqui doze segundos, que é o tempo de uma conversa. Um treino
 * completo não é uma conversa: são alguns milhares de tokens de JSON, e o
 * modelo leva mais do que isso a escrevê-los. O `AbortController` cortava
 * antes de a resposta chegar, sempre, e a aplicação dizia que não tinha
 * chegado ao assistente — quando na verdade tinha desistido dele.
 *
 * Quarenta segundos também não chegavam. Medido a sério, um plano de corrida
 * de dez semanas demora quarenta e cinco: falhava sempre, e falhava por cinco
 * segundos. Agora espera-se mais do que o backend espera pelo modelo — assim é
 * ele que decide quando desistir, e a resposta que vem a caminho chega.
 */
const TIMEOUT_MS = 150_000;

/** Uma falha que chega depressa costuma ser passageira, e vale outra tentativa. */
const RETRY_WITHIN_MS = 15_000;
const RETRY_PAUSE_MS = 900;

/**
 * O tamanho maximo do pedido, com folga sobre o que o backend aceita.
 *
 * O corpo cresce com os dados do utilizador. Sem este corte, ao fim de uns
 * meses de uso o pedido passava o limite do backend, o backend recusava-o, e a
 * IA deixava de responder. Era um problema que so aparecia a quem usasse a
 * aplicacao a serio.
 */
const MAX_BODY_BYTES = 900 * 1024;

/**
 * A ordem por que o contexto se desfaz quando nao cabe.
 *
 * Do menos ao mais util para responder: mil registos de hábitos dizem o mesmo
 * que cem, e os planos e o perfil ficam sempre.
 */
const SHEDDABLE = [
  'habitEntries', 'water', 'meals', 'sessions', 'activities', 'foods', 'exercises',
] as const;

/** Corta o contexto ate o pedido caber, e diz o que cortou. */
function fit(body: Record<string, unknown>, attachments: AssistantAttachment[] = []): string {
  let json = JSON.stringify(body);
  // Os anexos juntam-se so no fim, depois de o contexto caber. Medidos com ele,
  // uma fotografia bastava para o contexto inteiro ser cortado — e a IA via a
  // fotografia sem saber nada de quem a tirou.
  const done = (): string => (
    attachments.length > 0 ? JSON.stringify({ ...body, attachments }) : json
  );
  if (json.length <= MAX_BODY_BYTES) return done();

  const context = body.context as Record<string, unknown>;
  for (const key of SHEDDABLE) {
    const rows = context[key];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    // Metade de cada vez, os mais recentes primeiro — o contexto ja vem
    // ordenado do mais novo para o mais velho.
    let kept = rows;
    while (kept.length > 0 && json.length > MAX_BODY_BYTES) {
      kept = kept.slice(0, Math.floor(kept.length / 2));
      context[key] = kept;
      json = JSON.stringify(body);
    }
    if (json.length <= MAX_BODY_BYTES) break;
  }
  return done();
}

/**
 * Porque é que a resposta não veio do modelo.
 *
 * O `catch` que engolia tudo custou caro: "não cheguei ao assistente online"
 * dizia-se em cinco situações diferentes — sem rede, sem backend configurado,
 * demorou de mais, o backend recusou, o formato não bateu certo — e nenhuma
 * delas se distinguia das outras, nem para quem usa nem para quem corrige.
 * Passar a saber qual foi custa um campo.
 */
export type FailureReason =
  | 'sem-configuracao'
  | 'sem-rede'
  | 'demorou'
  | 'recusado'
  /** O limite diário por rede ou por conta. Ver worker/src/uso.ts. */
  | 'limite'
  /** O servidor não viu a premium neste telemóvel. */
  | 'premium'
  /** As perguntas da premium, ou da experiência, acabaram. */
  | 'sem-perguntas'
  /** O resumo da semana é da Max. */
  | 'max'
  /** Já se fizeram os resumos desta semana. */
  | 'resumos-feitos'
  | 'formato'
  | 'desconhecido';

/** Os erros do servidor que o ecrã distingue pelo nome. */
const REFUSALS: Record<string, FailureReason> = {
  daily_limit: 'limite',
  licence_required: 'premium',
  question_limit: 'sem-perguntas',
  max_required: 'max',
  summary_limit: 'resumos-feitos',
};

/** O erro traz o motivo colado, para o ecrã poder dizer o que fazer. */
export class AssistantFailure extends Error {
  constructor(readonly reason: FailureReason, readonly status?: number) {
    super(reason);
    this.name = 'AssistantFailure';
  }
}

const BLOCK_KINDS = ['text', 'list', 'metrics', 'notice', 'references', 'caveat'];

/** As mesmas do servidor. Um teste do Worker le esta lista e compara-as. */
const ACTION_KINDS = [
  'create_workout', 'create_habits', 'create_run_plan', 'apply_schedule',
  'log_meal', 'create_meal_plan', 'create_foods', 'create_events', 'create_playlist',
  'remove', 'open',
];

/**
 * Para onde uma ação "open" pode levar.
 *
 * A mesma lista que o backend impõe, repetida aqui de propósito. O destino vem
 * de texto gerado, e este é o último sítio antes de o utilizador ser levado
 * para lá — se as duas listas divergirem, ganha a mais restritiva.
 */
const OPEN_PATHS = new Set([
  '/hoje', '/agenda', '/treino', '/atividade', '/atividade/historico',
  '/alimentacao', '/sono', '/ia', '/ia/corrida', '/atividade/plano', '/ia/dados', '/perfil',
]);

const MAX_ACTIONS = 6;

/**
 * Uma ação bem formada.
 *
 * Não é uma revalidação campo a campo — isso é do backend, com o Zod. É a
 * verificação de que a forma é reconhecível antes de virar um botão que
 * escreve na aplicação do utilizador.
 */
function isAction(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const action = value as { kind?: string; label?: unknown; path?: unknown; draft?: unknown; drafts?: unknown };
  if (!action.kind || !ACTION_KINDS.includes(action.kind)) return false;
  if (typeof action.label !== 'string' || action.label.trim() === '') return false;

  if (action.kind === 'open') return typeof action.path === 'string' && OPEN_PATHS.has(action.path);
  if (action.kind === 'create_playlist') {
    const tracks = (action.draft as { tracks?: unknown } | undefined)?.tracks;
    return Array.isArray(tracks) && tracks.length > 0;
  }
  if (action.kind === 'create_meal_plan') {
    const entries = (action.draft as { entries?: unknown } | undefined)?.entries;
    return Array.isArray(entries) && entries.length > 0;
  }
  if (action.kind === 'create_events') {
    const items = (action.draft as { items?: unknown } | undefined)?.items;
    return Array.isArray(items) && items.length > 0;
  }
  if (action.kind === 'create_habits' || action.kind === 'create_foods') {
    return Array.isArray(action.drafts) && action.drafts.length > 0;
  }
  return !!action.draft && typeof action.draft === 'object';
}

/**
 * O que se aproveita do que chegou. Não substitui a validação do backend —
 * repete-a.
 *
 * Um bloco ou uma ação que não se reconhece sai, e o resto fica. Recusar tudo
 * por causa de um botão deixava a pessoa sem a resposta, que estava boa.
 */
function readTurn(value: unknown): CoachTurn | null {
  if (!value || typeof value !== 'object') return null;
  const turn = value as Partial<CoachTurn>;
  const blocks = (Array.isArray(turn.blocks) ? turn.blocks : [])
    .filter((block: CoachBlock) => BLOCK_KINDS.includes(block?.kind));
  if (blocks.length === 0) return null;
  return {
    ...turn,
    blocks,
    actions: (Array.isArray(turn.actions) ? turn.actions : []).filter(isAction).slice(0, MAX_ACTIONS),
    followUps: Array.isArray(turn.followUps) ? turn.followUps : [],
  } as CoachTurn;
}

/** Falhas que uma segunda tentativa costuma resolver. */
function passing(error: unknown): boolean {
  if (!(error instanceof AssistantFailure)) return false;
  if (error.reason === 'sem-rede') return true;
  return error.reason === 'recusado' && (error.status ?? 0) >= 500 && error.status !== 503;
}

export class RemoteAssistantPort implements AssistantPort {
  readonly engine = t('Claude, através do backend da PACE');

  constructor(private readonly baseUrl: string) {}

  async isAvailable(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return this.baseUrl.trim() !== '';
  }

  isRemote(): boolean {
    return true;
  }

  /**
   * Pede, e volta a pedir uma vez se a falha foi rápida.
   *
   * O telemóvel que sai do wifi para os dados perde um pedido e mais nenhum.
   * Uma falha lenta já não se repete: quem esperou não espera outra vez.
   */
  async respond(request: AssistantRequest): Promise<AssistantReply> {
    if (!await this.isAvailable()) throw new AssistantFailure('sem-rede');
    const started = Date.now();
    try {
      return await this.ask(request);
    } catch (error) {
      if (!passing(error) || Date.now() - started > RETRY_WITHIN_MS) throw error;
      await new Promise((resolve) => { setTimeout(resolve, RETRY_PAUSE_MS); });
      return this.ask(request);
    }
  }

  private async ask(request: AssistantRequest): Promise<AssistantReply> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(`${this.baseUrl.replace(/\/+$/, '')}/api/coach`, {
        method: 'POST',
        // O cartao prova que ha premium: e ele que o Worker verifica antes de
        // chamar o modelo.
        headers: { 'content-type': 'application/json', ...cardHeaders() },
        signal: controller.signal,
        body: fit({
          // Uma fotografia sem texto é um pedido inteiro, mas o servidor recusa
          // uma mensagem vazia. Isto é a pergunta que ficou por escrever.
          message: request.message.trim() || t('Vê o que enviei e diz-me o que faço com isto.'),
          context: request.context,
          history: request.history ?? [],
          week: request.week,
          links: request.links ?? [],
          carried: request.carried ?? 0,
          account: accountCredentials(),
          language: language(),
        }, request.attachments ?? []),
      });

      if (!response.ok) {
        const { error } = await response.json().catch(() => ({})) as { error?: unknown };
        throw new AssistantFailure(REFUSALS[String(error)] ?? 'recusado', response.status);
      }

      const payload = await response.json().catch(() => {
        // Cortada a meio pelo relógio ou pela rede não é um formato errado.
        if (controller.signal.aborted) throw new AssistantFailure('demorou');
        throw new AssistantFailure('formato');
      }) as { turn?: unknown; error?: unknown; questions?: Questions; links?: LinkOutcome[] } | null;
      // Uma resposta demorada começa a chegar antes de se saber como acaba, e
      // por isso um erro pode vir com o código 200. Ver worker/src/slow.ts.
      if (payload?.error) throw new AssistantFailure('recusado', 200);
      const turn = readTurn(payload?.turn);
      if (!turn) throw new AssistantFailure('formato');

      return {
        turn,
        elapsedMs: Date.now() - started,
        engine: this.engine,
        remote: true,
        questions: payload?.questions ?? undefined,
        links: Array.isArray(payload?.links) ? payload.links : undefined,
      };
    } catch (error) {
      if (error instanceof AssistantFailure) throw error;
      // Perguntar ao sinal, e não ao erro: o nome do erro de um `fetch`
      // cortado muda com o motor, e o sinal sabe sempre se fomos nós a cortar.
      // Tudo o resto que o `fetch` rejeita é rede que não chegou lá.
      throw new AssistantFailure(controller.signal.aborted ? 'demorou' : 'sem-rede');
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Sem endereço de servidor não há IA nenhuma, e diz-se isso em vez de fingir. */
export class UnavailableAssistantPort implements AssistantPort {
  readonly engine = 'nenhum';

  async isAvailable(): Promise<boolean> {
    return false;
  }

  isRemote(): boolean {
    return false;
  }

  async respond(): Promise<AssistantReply> {
    throw new AssistantFailure('sem-configuracao');
  }
}
