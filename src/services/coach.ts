/**
 * PACE — o serviço do assistente.
 *
 * Duas responsabilidades, e nenhuma delas é decidir o que dizer:
 *
 * 1. **Montar o contexto** a partir das autorizações. Uma categoria desligada
 *    não chega ao motor vazia por acaso — chega vazia por construção, e é por
 *    isso que a resposta consegue dizer honestamente que não sabe.
 * 2. **Aplicar o que o utilizador aceitar.** Nenhuma ação corre sozinha: cada
 *    uma vem de um toque num botão que mostra exatamente o que vai acontecer.
 */

import { createId } from '../core/utils/id';
import { createFood } from '../core/factories';
import { addDaysToKey, startOfWeekKey, todayKey, weekLabel } from '../core/utils/date';
import { hostOf } from '../core/utils/links';
import { age } from '../domain/metrics';
import { durationOf } from '../domain/sleep';
import { weekLines } from '../domain/week';
import type {
  AiDataCategory, AiSettings, CoachMessage, DayKey, Food, Habit, RunPlan, RunSessionFeedback,
  UserPreferences, Workout,
} from '../core/types';
import type {
  CoachBlock, CoachContext, CoachTurn, EventsDraft, FoodDraft, HabitDraft, MealDraft, MealPlanDraft, PlaylistDraft,
  RemoveDraft, RemoveTarget, RunPlanDraft, ScheduleDraft, WorkoutDraft,
} from '../domain/coach/types';
import { archiveHabit, progressDataset } from './agenda';
import { createPlaylistFromDraft } from './music';
import { activePlan as activeMealPlan, nutritionDigest, switchPlan } from './nutrition';
import { tableFoodNamed } from '../domain/foodTable';
import { eventsFromDraft } from '../domain/timetable';
import type { CoachAction } from '../domain/coach/types';
import { AssistantFailure } from '../platform/web/remoteAssistant';
import { carry, goneNote } from './chatFiles';
import { hasPremium, rememberQuestions, syncLicence } from './subscription';
import { archiveWorkout } from './training';
import { adapt, applyAdaptation } from '../domain/coach/running';
import type {
  AssistantAttachment, AssistantRequest, ChatFiles, LinkFailure, LinkOutcome, Platform, WeekDigest,
} from '../platform/types';
import type { Repositories } from '../data/repositories';
import { t } from '../i18n';

const EMPTY_CONTEXT_SLICES = {
  goals: [], workouts: [], exercises: [], sessions: [], activities: [],
  habits: [], habitEntries: [], meals: [], foods: [], water: [], nutrition: null, sleep: [],
};

export function aiSettings(repos: Repositories): AiSettings {
  return repos.settings.get().ai;
}

export function setEnabled(repos: Repositories, enabled: boolean): AiSettings {
  const current = repos.settings.get();
  const ai: AiSettings = {
    ...current.ai,
    enabled,
    acceptedAt: enabled ? new Date().toISOString() : current.ai.acceptedAt,
  };
  repos.settings.updateAi(ai);
  return ai;
}

/**
 * Liga o assistente e todas as categorias de uma vez.
 *
 * Existe porque oito interruptores seguidos sao oito decisoes iguais tomadas
 * uma a uma, e quem ja decidiu confiar nao ganha nada em repeti-la. O que nao
 * muda e o que esta em jogo: o ecra pede confirmacao antes de chamar isto, e
 * qualquer categoria continua a poder ser desligada depois, sozinha.
 */
export function grantAll(repos: Repositories): AiSettings {
  const current = repos.settings.get().ai;
  const categories = { ...current.categories };
  for (const key of Object.keys(categories) as AiDataCategory[]) {
    categories[key] = true;
  }
  const ai: AiSettings = {
    ...current,
    enabled: true,
    categories,
    acceptedAt: new Date().toISOString(),
  };
  repos.settings.updateAi(ai);
  return ai;
}

/** Quantas categorias estao ligadas, e quantas podiam estar. */
export function grantedCount(settings: AiSettings): { on: number; total: number } {
  const keys = Object.keys(settings.categories) as AiDataCategory[];
  return {
    on: settings.enabled ? keys.filter((key) => settings.categories[key]).length : 0,
    total: keys.length,
  };
}

export function setCategory(
  repos: Repositories,
  category: AiDataCategory,
  value: boolean,
): AiSettings {
  const current = repos.settings.get().ai;
  const ai: AiSettings = {
    ...current,
    categories: { ...current.categories, [category]: value },
  };
  repos.settings.updateAi(ai);
  return ai;
}

/**
 * O retrato que o motor vai ler.
 *
 * Cada fatia é entregue só se a categoria estiver ligada. É deliberadamente
 * chato de escrever: assim vê-se, linha a linha, o que é que cada autorização
 * abre.
 */
export function buildContext(
  repos: Repositories,
  preferences: UserPreferences,
  today = todayKey(),
): CoachContext {
  const settings = aiSettings(repos);
  const can = (category: AiDataCategory): boolean =>
    settings.enabled && settings.categories[category];

  const user = repos.user.get();

  return {
    today,
    settings,
    preferences,
    profile: can('profile') && user
      ? {
        name: user.name,
        ageYears: age(user.birthDate),
        gender: user.gender,
        heightCm: user.body.heightCm,
        weightKg: user.body.weightKg,
      }
      : null,
    ...EMPTY_CONTEXT_SLICES,
    goals: can('goals') ? repos.goals.all() : [],
    workouts: can('training') ? repos.workouts.all() : [],
    exercises: can('training') ? repos.exercises.all() : [],
    sessions: can('training') ? recent(repos.workoutSessions.all(), today, 120) : [],
    activities: can('activity') ? recent(repos.activitySessions.all(), today, 180) : [],
    habits: can('habits') ? repos.habits.all() : [],
    habitEntries: can('habits') ? recent(progressDataset(repos).habitEntries, today, 60) : [],
    meals: can('nutrition') ? recent(repos.meals.all(), today, 30) : [],
    // Os alimentos vão dentro das refeições, em `nutrition`. A lista toda não dizia
    // nada ao modelo, e passava do limite do servidor em quem regista há meses.
    foods: [],
    water: can('nutrition') ? recent(repos.waterEntries.all(), today, 30) : [],
    nutrition: can('nutrition') ? nutritionDigest(repos, today) : null,
    runPlan: can('activity') ? activePlan(repos) : null,
    // Com a duração já feita: muitas noites só têm as horas de deitar e de acordar.
    sleep: can('sleep')
      ? recent(repos.sleepEntries.all(), today, 60)
        .map((night) => ({ ...night, durationMin: durationOf(night) }))
      : [],
  };
}

/**
 * Só o que é recente.
 *
 * Não é uma otimização: é o que faz o assistente funcionar de todo. O pedido
 * viaja num corpo com limite, e o histórico cresce todos os dias — ao fim de
 * uns meses de uso o pedido passava do limite, e o backend recusava-o.
 *
 * Cortar também melhora a resposta. Dois mil registos de hábitos não dizem mais
 * do que os dos últimos dois meses; dizem o mesmo, com mais ruído pelo meio.
 */
function recent<T extends { date: DayKey }>(rows: T[], today: DayKey, days: number): T[] {
  const from = addDaysToKey(today, -days);
  return rows
    .filter((row) => row.date >= from)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function activePlan(repos: Repositories): RunPlan | null {
  return repos.runPlans.where((plan) => plan.active)[0] ?? null;
}

/* --- A conversa ------------------------------------------------------------------ */

export function history(repos: Repositories): CoachMessage[] {
  return repos.coachMessages
    .all()
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function clearHistory(repos: Repositories, platform: Platform): Promise<void> {
  for (const message of repos.coachMessages.all()) repos.coachMessages.remove(message.id);
  await platform.chatFiles.clear();
}

/** Quantas mensagens acompanham o pedido: as que o servidor aceita. */
const HISTORY_TURNS = 10;
const HISTORY_CHARS = 1200;

/**
 * A conversa, reduzida ao que vale a pena enviar.
 *
 * As respostas do assistente viram a soma dos seus blocos de texto, com um
 * resumo do que propuseram: "mas só de superiores" só faz sentido para quem se
 * lembra do treino que acabou de escrever. Tudo o que exceda o limite é cortado,
 * e nada do snapshot vai aqui — isso já viaja no `context`.
 *
 * Uma mensagem que levou ficheiros diz onde é que eles estão agora, ou que já
 * não vêm: só com o nome, a IA concluía que a PACE não os sabia mandar.
 */
export function compactHistory(
  messages: CoachMessage[],
  notes: ReadonlyMap<string, string> = new Map(),
): Array<{ role: 'user' | 'assistant'; text: string }> {
  return messages
    .slice(-HISTORY_TURNS)
    .map((message) => {
      const text = message.role === 'user'
        ? message.text
        : textOf(message.turn as CoachTurn | null);
      const note = message.role === 'user' ? notes.get(message.id) ?? goneNote(message.text) : null;
      return {
        role: message.role === 'user' ? ('user' as const) : ('assistant' as const),
        text: note
          ? `${text.slice(0, HISTORY_CHARS - note.length - 1)} ${note}` : text.slice(0, HISTORY_CHARS),
      };
    })
    .filter((entry) => entry.text.trim() !== '');
}

/** Uma proposta numa linha, com o que chega para a corrigir. */
function describeAction(action: CoachAction): string {
  switch (action.kind) {
    case 'create_workout':
      return `${action.draft.title}, ${action.draft.estimatedMin} min: ${action.draft.blocks
        .map((block) => `${block.exerciseName} ${block.sets}x${block.reps ?? `${block.durationSec ?? '?'}s`}`)
        .join(', ')}`;
    case 'create_run_plan':
      return `${action.draft.title}, ${action.draft.weeks} semanas, ${action.draft.sessions.length} sessões`;
    case 'create_habits':
    case 'create_foods':
      return action.drafts.map((draft) => ('title' in draft ? draft.title : draft.name)).join(', ');
    case 'create_playlist':
      return `${action.draft.title}: ${action.draft.tracks.map((track) => track.title).join(', ')}`;
    case 'apply_schedule':
    case 'create_events':
      return action.draft.items
        .map((item) => ('label' in item ? item.label : item.title)).join(', ');
    case 'create_meal_plan':
      return `${action.draft.title}: ${action.draft.entries
        .map((entry) => `${entry.type} (dias ${entry.weekdays.join(',')}) ${entry.items
          .map((item) => `${item.foodName} ${item.quantity} ${item.unit}`).join(' + ')}`)
        .join('; ')}`;
    case 'remove':
      return `tirar ${(action.draft.targets ?? []).map((target) => target.title).join(', ')}`;
    case 'log_meal':
      // Com as quantidades: "o arroz eram 200" muda uma e deixa as outras.
      return action.draft.items
        .map((item) => `${item.foodName} ${item.quantity} ${item.unit}`).join(', ');
    default:
      return action.label;
  }
}

function textOf(turn: CoachTurn | null): string {
  if (!turn) return '';
  const proposals = (turn.actions ?? []).map((action, index) => {
    const word = turn.applied?.includes(index) ? 'Proposta já aceite' : 'Proposta';
    // Uma conversa antiga pode ter uma proposta incompleta, e isso não pode
    // impedir a pergunta seguinte.
    try { return `[${word}: ${describeAction(action)}]`; } catch { return `[${word}: ${action.label}]`; }
  });
  return [...proposals, blocksText(turn)].join('\n').trim();
}

function blocksText(turn: CoachTurn): string {
  return turn.blocks
    .map((block) => {
      if (block.kind === 'text' || block.kind === 'notice' || block.kind === 'caveat') {
        return block.text;
      }
      if (block.kind === 'list') return block.items.join(' · ');
      return '';
    })
    .filter((line) => line !== '')
    .join('\n');
}

/**
 * Pergunta à IA e guarda a resposta.
 *
 * Se ela não responder, a pergunta sai da conversa e o erro sobe com o motivo:
 * quem volta a tentar não fica com a mesma pergunta duas vezes, e nada na
 * conversa foi escrito por outra coisa que não a IA.
 */
export async function ask(
  repos: Repositories,
  platform: Platform,
  preferences: UserPreferences,
  message: string,
  attachments: AssistantAttachment[] = [],
  /** Como os anexos ficam escritos na conversa: "2 fotos e horario.pdf". */
  attachmentSummary = '',
  /** Os links da mensagem, para o servidor os abrir. */
  links: string[] = [],
): Promise<CoachTurn> {
  const previousMessages = history(repos);
  const carried = carry(await keptFiles(platform, previousMessages), { parts: attachments, links });

  // A mensagem guardada diz que houve um anexo, mas nao guarda o anexo: uma
  // fotografia por mensagem encheria o armazenamento local em dias. O que ela
  // levou fica à parte, e só enquanto a conversa precisar. Ver `chatFiles.ts`.
  const resumo = attachments.length === 0
    ? attachmentSummary
    : attachmentSummary || (attachments.length === 1 ? t('um anexo') : t('{0} anexos', attachments.length));
  const text = resumo && message.trim() === ''
    ? `(${resumo})`
    : resumo ? `${message.trim()} (${resumo})` : message.trim();
  return converse(repos, platform, text, {
    message,
    context: buildContext(repos, preferences),
    history: compactHistory(previousMessages, carried.notes),
    attachments: [...carried.parts, ...attachments],
    carried: carried.parts.length,
    links: [...carried.links, ...links],
  }, { parts: attachments, links });
}

/** O que as mensagens que ainda acompanham o pedido levaram. O resto deita-se fora. */
async function keptFiles(platform: Platform, messages: CoachMessage[]): Promise<ChatFiles[]> {
  const order = messages.slice(-HISTORY_TURNS).map((message) => message.id);
  const kept: ChatFiles[] = [];
  for (const files of await platform.chatFiles.list()) {
    if (order.includes(files.messageId)) kept.push(files);
    else await platform.chatFiles.remove(files.messageId);
  }
  return kept.sort((a, b) => order.indexOf(a.messageId) - order.indexOf(b.messageId));
}

const WHY_NOT: Record<LinkFailure, string> = {
  invalid: t('o endereço não é de uma página pública.'),
  login: t('pede início de sessão, ou não está partilhado com toda a gente.'),
  refused: t('o site não deixa entrar programas.'),
  missing: t('a página não existe.'),
  too_large: t('o ficheiro tem mais de 4 MB.'),
  unsupported: t('não é uma página, um PDF nem uma imagem.'),
  empty: t('a página não traz texto para ler.'),
  slow: t('o site demorou demasiado a responder.'),
  unreachable: t('o site não respondeu.'),
};

/**
 * O que a pessoa tem de saber sobre os links que mandou.
 *
 * É a aplicação a dizê-lo, e não a IA: quem sabe se uma página abriu é quem a
 * tentou abrir. Uma resposta escrita sem a página tem de se notar.
 */
function linkNotices(sent: string[], outcomes: LinkOutcome[] | undefined): CoachBlock[] {
  if (sent.length === 0) return [];
  const notice = (text: string): CoachBlock => ({ kind: 'notice', tone: 'info', text });
  if (!outcomes) {
    return [notice(t('O servidor da PACE ainda não sabe abrir links. Esta resposta foi escrita sem ver a página.'))];
  }
  return outcomes
    .filter((outcome) => outcome.failure !== null)
    .map(({ url, failure }) => notice(
      t('Não consegui abrir {0}: {1}', hostOf(url), WHY_NOT[failure as LinkFailure] ?? WHY_NOT.unreachable),
    ));
}

/** Faz o pedido e guarda na conversa o que se perguntou e o que veio. */
async function converse(
  repos: Repositories, platform: Platform, text: string, request: AssistantRequest,
  /** O que esta mensagem traz de novo, sem o que veio das anteriores. */
  fresh: { parts: AssistantAttachment[]; links: string[] } = { parts: [], links: [] },
): Promise<CoachTurn> {
  const question = repos.coachMessages.create({ role: 'user', text, turn: null });
  try {
    const reply = await platform.assistant.respond(request).catch(async (error: unknown) => {
      if (!(error instanceof AssistantFailure) || error.reason !== 'premium') throw error;
      // O cartão pode ter chegado ao fim, ou ainda não ter chegado nenhum. Pede-se
      // outro, e só quem não tem mesmo a premium é que fica sem resposta.
      if (!hasPremium(await syncLicence(repos, platform))) throw error;
      return platform.assistant.respond(request);
    });
    if (reply.questions) rememberQuestions(repos, reply.questions);
    // De um link que já vinha de trás, ficou dito na altura se abriu.
    const again = request.links?.filter((link) => !fresh.links.includes(link)) ?? [];
    const notices = linkNotices(
      fresh.links, reply.links?.filter(({ url }) => !again.includes(url)),
    );
    const turn = pinRemovals(repos, notices.length > 0
      ? { ...reply.turn, blocks: [...notices, ...reply.turn.blocks] } : reply.turn);
    repos.coachMessages.create({ role: 'coach', text: '', turn });
    const opened = fresh.links.filter((link) => (
      reply.links?.some(({ url, failure }) => url === link && failure === null)));
    if (fresh.parts.length > 0 || opened.length > 0) {
      await platform.chatFiles.save({ messageId: question.id, parts: fresh.parts, links: opened });
    }
    return turn;
  } catch (error) {
    if (error instanceof AssistantFailure && error.reason === 'sem-perguntas') {
      const { questions } = repos.settings.get().licence;
      if (questions) {
        const { simple } = questions;
        rememberQuestions(repos, {
          ...questions, left: 0, ...(simple ? { simple: { ...simple, left: 0 } } : {}),
        });
      }
    }
    repos.coachMessages.remove(question.id);
    throw error;
  }
}

/* --- O resumo da semana ------------------------------------------------------------ */

/** A semana que acabou, e a anterior para comparar. Null quando não há o que contar. */
export function lastWeek(
  repos: Repositories, today: DayKey = todayKey(),
): { monday: DayKey; digest: WeekDigest } | null {
  const settings = aiSettings(repos);
  if (!settings.enabled) return null;
  const monday = addDaysToKey(startOfWeekKey(today), -7);
  const data = {
    workouts: repos.workouts.all(),
    sessions: repos.workoutSessions.all(),
    activities: repos.activitySessions.all(),
    sleep: repos.sleepEntries.all(),
    meals: repos.meals.all(),
    foods: repos.foods.all(),
    nutritionGoals: repos.nutritionGoals.all(),
    water: repos.waterEntries.all(),
    habits: repos.habits.all(),
    habitEntries: progressDataset(repos).habitEntries,
  };
  const read = (from: DayKey): string[] =>
    weekLines(data, from, (category) => settings.categories[category]);
  const lines = read(monday);
  if (lines.length === 0) return null;
  return {
    monday, digest: { label: weekLabel(monday), lines, previous: read(addDaysToKey(monday, -7)) },
  };
}

/** O nome da semana por resumir, ou null se já foi resumida ou não há nada a dizer. */
export function pendingWeek(repos: Repositories, today: DayKey = todayKey()): string | null {
  const week = lastWeek(repos, today);
  return week && aiSettings(repos).lastWeek !== week.monday ? week.digest.label : null;
}

/**
 * Pede à IA o resumo da semana que acabou.
 *
 * Fica na conversa, como qualquer resposta: é lá que se pergunta o que vem a
 * seguir. Vai sem a conversa anterior, que não tem nada a ver com a semana.
 */
export async function summarizeWeek(
  repos: Repositories, platform: Platform, preferences: UserPreferences, today: DayKey = todayKey(),
): Promise<CoachTurn | null> {
  const week = lastWeek(repos, today);
  if (!week) return null;
  const turn = await converse(repos, platform, t('Resumo da semana: {0}', week.digest.label), {
    message: t('Faz o resumo da minha semana.'),
    context: buildContext(repos, preferences, today),
    week: week.digest,
  });
  repos.settings.updateAi({ lastWeek: week.monday });
  return turn;
}

/* --- Aplicar o que foi aceite ----------------------------------------------------- */

export interface ApplyResult {
  ok: boolean;
  message: string;
  /** Para onde levar o utilizador a ver o que acabou de acontecer. */
  path: string | null;
  /** O que foi criado, quando o ecra o quer abrir a seguir. */
  ref?: string | null;
}

/**
 * Uma proposta que se pode mesmo aplicar.
 *
 * O backend já valida cada campo com Zod, e o cliente já verifica a forma. Isto
 * é a terceira barreira, e existe porque é a última antes de escrever nos dados
 * do utilizador: um treino sem exercícios ou um plano sem sessões não é um erro
 * que se corrige depois — é lixo guardado com o nome de uma coisa boa.
 */
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

function usable(action: CoachAction): boolean {
  switch (action.kind) {
    case 'create_playlist':
      return !!action.draft?.title?.trim()
        && (action.draft.tracks?.length ?? 0) >= 3
        && action.draft.tracks.every((track) => !!track?.title?.trim() && !!track?.artist?.trim());
    case 'create_events':
      return (action.draft?.items?.length ?? 0) > 0
        && action.draft.items.every((item) => !!item?.title?.trim()
          && CLOCK.test(item.startTime)
          && (item.endTime == null || CLOCK.test(item.endTime))
          && Array.isArray(item.weekdays) && item.weekdays.length > 0
          && item.weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6));
    case 'create_workout':
      return (action.draft?.blocks?.length ?? 0) > 0
        && action.draft.blocks.every((block) => !!block?.exerciseName && block.sets > 0);
    case 'create_habits':
      return (action.drafts?.length ?? 0) > 0
        && action.drafts.every((draft) => !!draft?.title);
    case 'create_run_plan':
      return (action.draft?.sessions?.length ?? 0) > 0 && !!action.draft.startDate;
    case 'apply_schedule':
      return (action.draft?.items?.length ?? 0) > 0;
    case 'move_workout':
      return !!action.workoutId;
    case 'log_meal':
      return (action.draft?.items?.length ?? 0) > 0
        && action.draft.items.every((item) => !!item?.foodName && item.quantity > 0);
    case 'create_meal_plan':
      return (action.draft?.entries?.length ?? 0) > 0
        && action.draft.entries.every((entry) => (entry?.weekdays?.length ?? 0) > 0
          && entry.weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
          && (entry.time == null || CLOCK.test(entry.time))
          && (entry.items?.length ?? 0) > 0
          && entry.items.every((item) => !!item?.foodName?.trim() && item.quantity > 0));
    case 'create_foods':
      return (action.drafts?.length ?? 0) > 0 && action.drafts.every((draft) => !!draft?.name);
    case 'remove':
      return (action.draft?.targets?.length ?? 0) > 0;
    case 'open':
      return action.path.startsWith('/');
    default:
      return false;
  }
}

export function applyAction(repos: Repositories, action: CoachAction): ApplyResult {
  if (!usable(action)) {
    return { ok: false, message: t('Essa proposta veio incompleta. Pede outra vez.'), path: null };
  }

  switch (action.kind) {
    case 'create_workout': return createWorkout(repos, action.draft);
    case 'create_habits': return createHabits(repos, action.drafts);
    case 'create_run_plan': return createRunPlan(repos, action.draft);
    case 'apply_schedule': return applySchedule(repos, action.draft);
    case 'move_workout': return moveWorkout(repos, action.workoutId, action.from, action.to);
    case 'log_meal': return logMeal(repos, action.draft);
    case 'create_meal_plan': return createWeekOfMeals(repos, action.draft);
    case 'create_foods': return createFoods(repos, action.drafts);
    case 'create_events': return createEvents(repos, action.draft);
    case 'create_playlist': return createPlaylist(repos, action.draft);
    case 'remove': return removeItems(repos, action.draft);
    case 'open': return { ok: true, message: '', path: action.path };
    default: return { ok: false, message: t('Ação desconhecida.'), path: null };
  }
}

function createWorkout(repos: Repositories, draft: WorkoutDraft): ApplyResult {
  const workout = repos.workouts.create({
    title: draft.title,
    type: draft.type,
    weekdays: draft.weekdays,
    startDate: draft.startDate && draft.startDate > todayKey() ? draft.startDate : null,
    estimatedMin: draft.estimatedMin,
    tags: [t('Proposto pelo assistente')],
    blocks: draft.blocks.map((block) => ({
      id: createId(),
      section: block.section,
      // Reutiliza o exercício se ele já existir: o histórico de cargas é do
      // movimento, e um duplicado partia-o em dois.
      exerciseId: resolveExercise(repos, block.exerciseName, block.muscleGroups, block.isBodyweight),
      sets: block.sets,
      reps: block.reps,
      loadKg: null,
      durationSec: block.durationSec,
      restSec: block.restSec,
      note: block.note,
    })),
  });
  return { ok: true, message: t('"{0}" adicionado aos treinos.', workout.title), path: '/treino' };
}

function resolveExercise(
  repos: Repositories,
  name: string,
  muscleGroups: WorkoutDraft['blocks'][number]['muscleGroups'],
  isBodyweight: boolean,
): string {
  const existing = repos.exercises
    .all()
    .find((exercise) => exercise.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  return repos.exercises.create({ name, muscleGroups, isBodyweight }).id;
}

/**
 * Regista uma refeicao.
 *
 * Os alimentos sao reaproveitados pelo nome: o historico nutricional e do
 * alimento, e dois registos com o mesmo nome parti-lo-iam em dois. Um alimento
 * que ainda nao exista nasce aqui, sempre marcado como estimativa — os valores
 * vieram de um modelo, nao de um rotulo.
 */
function logMeal(repos: Repositories, draft: MealDraft): ApplyResult {
  const items = draft.items.map((item) => ({
    id: createId(),
    foodId: resolveFood(repos, item.foodName, item.food),
    quantity: item.quantity,
    unit: item.unit,
  }));

  repos.meals.create({
    date: draft.date,
    type: draft.type,
    time: draft.time,
    items,
    notes: draft.notes,
    planEntryId: null,
  });

  return {
    ok: true,
    message: items.length === 1 ? t('Refeição registada.') : t('{0} alimentos registados.', items.length),
    path: '/alimentacao',
  };
}

const foodNamed = (repos: Repositories, name: string): Food | undefined => repos.foods
  .all()
  .find((food) => food.name.toLowerCase() === name.toLowerCase());

/** O alimento com que uma linha da proposta vai ficar, pelas regras de `resolveFood`. */
export function proposedFood(repos: Repositories, item: MealDraft['items'][number]): Food {
  const existing = foodNamed(repos, item.foodName);
  if (!existing) return createFood({ ...item.food, name: item.foodName });
  return existing.kcalPer100g == null && item.food?.kcalPer100g != null
    ? { ...existing, ...item.food, name: existing.name }
    : existing;
}

function resolveFood(repos: Repositories, name: string, values: FoodDraft | null): string {
  const existing = foodNamed(repos, name);

  if (existing) {
    // Um alimento que ja existe sem valores ganha os que vierem, e passa a
    // dizer que sao estimados. Um que ja os tinha fica como esta: o que o
    // utilizador escreveu vale mais do que um palpite.
    if (values && existing.kcalPer100g == null && values.kcalPer100g != null) {
      repos.foods.update(existing.id, { ...values, name: existing.name, source: 'ai_estimate' });
    }
    return existing.id;
  }

  return repos.foods.create({
    name,
    brand: values?.brand ?? null,
    kcalPer100g: values?.kcalPer100g ?? null,
    proteinPer100g: values?.proteinPer100g ?? null,
    carbsPer100g: values?.carbsPer100g ?? null,
    fatPer100g: values?.fatPer100g ?? null,
    fiberPer100g: values?.fiberPer100g ?? null,
    gramsPerUnit: values?.gramsPerUnit ?? null,
    gramsPerMl: values?.gramsPerMl ?? null,
    barcode: null,
    source: values?.kcalPer100g != null ? 'ai_estimate' : 'manual',
  }).id;
}

/**
 * Guarda o plano alimentar e passa a usá-lo.
 *
 * O plano que havia fica guardado, e volta-se a ele na Alimentação. Um alimento
 * que a pessoa ainda não tem fica com os valores da tabela, que são medidos; se
 * a tabela não o tem, com os da IA, marcados como estimativa.
 */
function createWeekOfMeals(repos: Repositories, draft: MealPlanDraft): ApplyResult {
  const values = new Map((draft.foods ?? []).map((food) => [food.name.toLowerCase(), food]));
  const foodIdOf = (name: string): string => {
    const estimate = values.get(name.toLowerCase()) ?? null;
    const measured = foodNamed(repos, name) ? null : tableFoodNamed(name);
    if (!measured) return resolveFood(repos, name, estimate);
    return (foodNamed(repos, measured.name) ?? repos.foods.create({
      ...measured,
      // Quanto pesa uma unidade não está na tabela para todos, e sem isso "1 fatia" não tem calorias.
      gramsPerUnit: measured.gramsPerUnit ?? estimate?.gramsPerUnit ?? null,
      gramsPerMl: measured.gramsPerMl ?? estimate?.gramsPerMl ?? null,
    })).id;
  };

  const plan = repos.mealPlans.create({
    title: draft.title,
    entries: draft.entries.flatMap((entry) => {
      const items = entry.items.map((item) => ({
        foodId: foodIdOf(item.foodName), quantity: item.quantity, unit: item.unit,
      }));
      return [...new Set(entry.weekdays)].map((weekday) => ({
        id: createId(), weekday, type: entry.type, time: entry.time, notes: null,
        items: items.map((item) => ({ ...item, id: createId() })),
      }));
    }),
  });
  switchPlan(repos, plan.id);
  return { ok: true, message: t('"{0}" está na Alimentação.', plan.title), path: '/alimentacao' };
}

/* --- Tirar ------------------------------------------------------------------------ */

/** O mesmo nome, sem ligar a maiúsculas, acentos nem espaços a mais. */
const plain = (title: string): string => title
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function targetsOf(repos: Repositories, draft: RemoveDraft): RemoveTarget[] {
  const named = <T extends { id: string; title: string; archived: boolean }>(
    kind: RemoveTarget['kind'], records: T[], titles: string[] | undefined,
  ): RemoveTarget[] => {
    const wanted = new Set((titles ?? []).map(plain));
    return records
      .filter((record) => !record.archived && wanted.has(plain(record.title)))
      .map(({ id, title }) => ({ kind, id, title }));
  };
  const plan = draft.runPlan ? activePlan(repos) : null;
  return [
    ...named('workout', repos.workouts.all(), draft.workouts),
    ...named('habit', repos.habits.all(), draft.habits),
    ...(plan ? [{ kind: 'run_plan' as const, id: plan.id, title: plan.title }] : []),
  ];
}

/**
 * Liga cada nome ao registo que ele tem agora, mal a resposta chega.
 *
 * Um nome que não existe não vira botão: diz-se que não se encontrou.
 */
function pinRemovals(repos: Repositories, turn: CoachTurn): CoachTurn {
  let missed = false;
  const actions = turn.actions.flatMap((action): CoachAction[] => {
    if (action.kind !== 'remove') return [action];
    const targets = targetsOf(repos, action.draft);
    if (targets.length > 0) return [{ ...action, draft: { ...action.draft, targets } }];
    missed = true;
    return [];
  });
  if (!missed) return { ...turn, actions };
  return {
    ...turn,
    actions,
    blocks: [...turn.blocks, {
      kind: 'notice', tone: 'info',
      text: t('Não encontrei na PACE o que era para tirar. Diz-me o nome como aparece no ecrã.'),
    }],
  };
}

function removeItems(repos: Repositories, draft: RemoveDraft): ApplyResult {
  const targets = draft.targets ?? [];
  for (const { kind, id } of targets) {
    if (kind === 'workout') archiveWorkout(repos, id);
    else if (kind === 'habit') archiveHabit(repos, id);
    else repos.runPlans.update(id, { active: false });
  }
  return {
    ok: true,
    message: targets.length === 1 ? t('"{0}" já não está na lista.', targets[0]!.title)
      : t('{0} coisas tiradas da lista.', targets.length),
    path: '/treino',
  };
}

/** Guarda que uma proposta já foi aceite, para o botão não a repetir. */
export function markApplied(repos: Repositories, messageId: string, index: number): void {
  const turn = repos.coachMessages.byId(messageId)?.turn as CoachTurn | null | undefined;
  if (!turn || turn.applied?.includes(index)) return;
  repos.coachMessages.update(messageId, { turn: { ...turn, applied: [...turn.applied ?? [], index] } });
}

/** As que se aceitam com um toque. As outras abrem para se rever antes. */
export function isDirect(action: CoachAction): boolean {
  return !['open', 'apply_schedule', 'create_events', 'log_meal'].includes(action.kind);
}

/** O que uma proposta deixa de lado, para se dizer antes de confirmar. */
export function replacedBy(repos: Repositories, action: CoachAction): string | null {
  if (action.kind === 'remove') {
    return t('Sai: {0}. O histórico do que já fizeste fica guardado.', (action.draft.targets ?? []).map((target) => target.title).join(', '));
  }
  if (action.kind === 'create_meal_plan' && (activeMealPlan(repos)?.entries.length ?? 0) > 0) {
    return t('O plano alimentar que tens agora fica guardado, e podes voltar a ele na Alimentação.');
  }
  if (action.kind === 'create_run_plan' && activePlan(repos)) {
    return t('O plano de corrida que tens agora deixa de estar ativo.');
  }
  return null;
}

function createFoods(repos: Repositories, drafts: FoodDraft[]): ApplyResult {
  for (const draft of drafts) resolveFood(repos, draft.name, draft);
  return {
    ok: true,
    message: drafts.length === 1
      ? t('"{0}" guardado nos alimentos.', drafts[0]!.name)
      : t('{0} alimentos guardados.', drafts.length),
    path: '/alimentacao',
  };
}

function createHabits(repos: Repositories, drafts: HabitDraft[]): ApplyResult {
  const created: Habit[] = drafts.map((draft) => repos.habits.create({
    title: draft.title,
    description: draft.rationale,
    kind: draft.kind,
    frequency: draft.frequency,
    weekdays: draft.weekdays,
    target: draft.target,
    unit: draft.unit,
    timeOfDay: draft.timeOfDay,
    durationMin: draft.durationMin,
    essential: draft.essential,
    startDate: todayKey(),
  }));
  return {
    ok: true,
    message: created.length === 1
      ? t('"{0}" está na agenda.', created[0]!.title)
      : t('{0} hábitos na agenda.', created.length),
    path: '/agenda',
  };
}

function createRunPlan(repos: Repositories, draft: RunPlanDraft): ApplyResult {
  // Um plano de cada vez: dois planos ativos seriam duas progressões a
  // contradizerem-se.
  for (const plan of repos.runPlans.where((candidate) => candidate.active)) {
    repos.runPlans.update(plan.id, { active: false });
  }

  const plan = repos.runPlans.create({
    title: draft.title,
    goalDistanceM: draft.goalDistanceM,
    startDate: draft.startDate,
    weekdays: draft.weekdays,
    active: true,
    adjustments: [],
    sessions: draft.sessions.map((session, index) => ({
      id: createId(),
      index: index + 1,
      weekIndex: session.weekIndex,
      date: session.date,
      kind: session.kind,
      segments: session.segments,
      targetDistanceM: session.targetDistanceM,
      targetDurationSec: session.targetDurationSec,
      note: session.note,
      status: 'planned' as const,
      feedback: null,
      activityId: null,
    })),
  });
  // Para a Atividade, e nao para a IA: e la que o plano se corre, e era la que
  // quem o criava o ia procurar sem o encontrar.
  return { ok: true, message: t('Plano "{0}" criado.', plan.title), path: '/atividade/plano' };
}

/** Guarda a playlist que a IA fez, e liga-a ao treino ou as corridas. */
function createPlaylist(repos: Repositories, draft: PlaylistDraft): ApplyResult {
  const { playlist, attachedTo } = createPlaylistFromDraft(repos, draft);
  const onde = attachedTo === 'corridas'
    ? t(' para as corridas')
    : attachedTo ? t(' no treino {0}', attachedTo) : '';
  return { ok: true, message: t('Playlist guardada{0}.', onde), path: null, ref: playlist.id };
}

/**
 * Poe um horario na agenda.
 *
 * So acrescenta: o que ja la estava fica como estava, mesmo quando se
 * sobrepoe. A revisao mostrou as sobreposicoes antes do toque que chega aqui.
 */
function createEvents(repos: Repositories, draft: EventsDraft): ApplyResult {
  const events = eventsFromDraft(draft, todayKey());
  for (const event of events) repos.events.create(event);

  // Um horario e uma semana, nao um dia: a agenda abre na semana da primeira
  // aula, que e onde ele se ve inteiro. Sem a data, abria em hoje — e um
  // horario que so comeca na segunda parecia nao ter entrado.
  const first = events
    .map((event) => event.date)
    .filter((date): date is DayKey => !!date)
    .sort()[0];

  return {
    ok: true,
    message: events.length === 1 ? t('1 evento na agenda.') : t('{0} eventos na agenda.', events.length),
    path: first ? `/agenda?dia=${first}&vista=semana` : '/agenda',
  };
}

/** O treino de que uma linha da semana está a falar. */
function workoutNamed(repos: Repositories, label: string): Workout | null {
  const workouts = repos.workouts.where((workout) => !workout.archived);
  const wanted = plain(label);
  const exact = workouts.find((workout) => plain(workout.title) === wanted);
  if (exact) return exact;
  // "Superior A (ginásio)" é o "Superior A". "Superior" pode ser o A ou o B, e
  // na dúvida não se mexe em nenhum.
  const inside = workouts
    .filter((workout) => plain(workout.title) !== '' && wanted.includes(plain(workout.title)))
    .sort((a, b) => b.title.length - a.title.length)[0];
  if (inside) return inside;
  const around = workouts.filter((workout) => wanted !== '' && plain(workout.title).includes(wanted));
  if (around.length === 1) return around[0]!;
  // Com um treino só, "treinar" é esse.
  return workouts.length === 1 ? workouts[0]! : null;
}

/**
 * Aplica a proposta de semana.
 *
 * Cada tipo entra no sítio onde a aplicação já o sabe mostrar: os treinos vão
 * para o plano de treino existente (dias e hora), o resto vira hábitos com dia
 * e hora marcados. Nada é apagado e nada é movido — o que já estava fica onde
 * estava, e o que entra ocupa só o espaço que a proposta encontrou livre.
 */
function applySchedule(repos: Repositories, draft: ScheduleDraft): ApplyResult {
  const criados: string[] = [];

  // Cada linha vai para o treino que tem o seu nome. Quando iam todas para o
  // primeiro da lista, o treino de segunda aparecia também à quinta.
  const treinos = new Map<string, ScheduleDraft['items']>();
  for (const item of draft.items) {
    if (item.kind !== 'workout') continue;
    const id = workoutNamed(repos, item.label)?.id ?? `sem-treino:${plain(item.label)}`;
    treinos.set(id, [...treinos.get(id) ?? [], item]);
  }
  let marcados = 0;
  for (const [id, linhas] of treinos) {
    const dias = [...new Set(linhas.map((item) => item.weekday))];
    const hora = linhas.find((item) => item.time)?.time ?? null;
    const plano = repos.workouts.byId(id);

    if (plano) {
      // Junta-se aos dias que o plano já tinha: tirar um dia sem o utilizador
      // pedir seria mexer no que já estava.
      repos.workouts.update(plano.id, {
        weekdays: [...new Set([...plano.weekdays, ...dias])].sort(),
        timeOfDay: plano.timeOfDay ?? hora,
      });
    } else {
      // Sem um treino com esse nome, marca-se o compromisso como hábito: a hora fica na
      // agenda e o conteúdo do treino fica para quem o quiser escrever.
      repos.habits.create({
        title: linhas[0]?.label || t('Treino'),
        kind: 'check',
        frequency: 'custom',
        weekdays: dias,
        target: 1,
        timeOfDay: hora,
        durationMin: linhas[0]?.durationMin ?? 60,
        startDate: todayKey(),
      });
    }
    marcados += linhas.length;
  }
  if (marcados > 0) criados.push(`${marcados} ${marcados === 1 ? t('treino') : t('treinos')}`);

  const corridas = draft.items.filter((item) => item.kind === 'run');
  if (corridas.length > 0) {
    repos.habits.create({
      title: t('Correr'),
      kind: 'check',
      frequency: 'custom',
      weekdays: [...new Set(corridas.map((item) => item.weekday))],
      target: 1,
      timeOfDay: corridas[0]?.time ?? null,
      durationMin: corridas[0]?.durationMin ?? 40,
      startDate: todayKey(),
    });
    criados.push(`${corridas.length} ${corridas.length === 1 ? t('corrida') : t('corridas')}`);
  }

  const caminhadas = draft.items.filter((item) => item.kind === 'walk');
  if (caminhadas.length > 0) {
    const todosOsDias = caminhadas.length >= 7;
    repos.habits.create({
      title: t('Caminhar'),
      kind: 'duration',
      frequency: todosOsDias ? 'daily' : 'custom',
      weekdays: todosOsDias ? [] : [...new Set(caminhadas.map((item) => item.weekday))],
      target: caminhadas[0]?.durationMin ?? 30,
      unit: 'min',
      timeOfDay: caminhadas[0]?.time ?? null,
      durationMin: caminhadas[0]?.durationMin ?? 30,
      startDate: todayKey(),
    });
    criados.push(`${caminhadas.length} ${caminhadas.length === 1 ? t('caminhada') : t('caminhadas')}`);
  }

  if (draft.items.some((item) => item.kind === 'water')) {
    repos.habits.create({
      title: t('Beber água'),
      kind: 'count',
      frequency: 'daily',
      weekdays: [],
      target: 8,
      unit: t('copos'),
      timeOfDay: null,
      startDate: todayKey(),
    });
    criados.push(t('hábito de água'));
  }

  return {
    ok: criados.length > 0,
    message: criados.length > 0
      ? t('Semana organizada: {0}.', criados.join(', '))
      : t('Não havia nada para adicionar.'),
    path: '/agenda',
  };
}

/**
 * Passa um treino de um dia para outro.
 *
 * Troca o dia, e mais nada: os outros dias do plano ficam como estavam, e o
 * conteúdo do treino não é tocado.
 */
function moveWorkout(
  repos: Repositories,
  workoutId: string,
  from: number,
  to: number,
): ApplyResult {
  const workout = repos.workouts.byId(workoutId);
  if (!workout) return { ok: false, message: t('Já não encontro esse treino.'), path: null };

  const weekdays = [...new Set(
    workout.weekdays.filter((day) => day !== from).concat(to),
  )].sort();
  repos.workouts.update(workoutId, { weekdays });

  return { ok: true, message: t('"{0}" mudou de dia.', workout.title), path: '/treino' };
}

/* --- O plano de corrida, sessão a sessão ------------------------------------------- */

export interface RunPlanView {
  plan: RunPlan;
  next: RunPlan['sessions'][number] | null;
  doneCount: number;
  total: number;
  /** Última decisão de ajuste, para o ecrã poder explicá-la. */
  lastAdjustment: RunPlan['adjustments'][number] | null;
}

export function runPlanView(repos: Repositories): RunPlanView | null {
  const plan = activePlan(repos);
  if (!plan) return null;
  const pending = plan.sessions.filter((session) => session.status === 'planned');
  return {
    plan,
    next: pending[0] ?? null,
    doneCount: plan.sessions.filter((session) => session.status === 'done').length,
    total: plan.sessions.length,
    lastAdjustment: plan.adjustments[plan.adjustments.length - 1] ?? null,
  };
}

/**
 * Fecha uma sessão com o que a pessoa sentiu, e adapta o que vem a seguir.
 *
 * A adaptação nunca é imediata a uma sessão isolada — precisa de duas no mesmo
 * sentido. E quando sobe, sobe pelo mesmo travão de 10% do resto do plano.
 */
export function completeRunSession(
  repos: Repositories,
  sessionId: string,
  feedback: Omit<RunSessionFeedback, 'at'>,
  activityId: string | null = null,
): RunPlanView | null {
  const plan = activePlan(repos);
  if (!plan) return null;

  const index = plan.sessions.findIndex((session) => session.id === sessionId);
  if (index === -1) return runPlanView(repos);

  const sessions = plan.sessions.map((session, position) => (
    position === index
      ? {
        ...session,
        status: 'done' as const,
        activityId,
        feedback: { ...feedback, at: new Date().toISOString() },
      }
      : session
  ));

  const recent = sessions
    .slice(0, index + 1)
    .filter((session) => session.feedback != null)
    .map((session) => ({
      difficulty: session.feedback!.difficulty,
      rpe: session.feedback!.rpe,
    }));

  const adaptation = adapt(recent);
  const adapted = adaptation.direction === 'hold'
    ? sessions
    : applyAdaptation(sessions, adaptation, index + 1);

  repos.runPlans.update(plan.id, {
    sessions: adapted,
    adjustments: adaptation.direction === 'hold'
      ? plan.adjustments
      : [...plan.adjustments, {
        at: new Date().toISOString(),
        direction: adaptation.direction,
        reason: adaptation.reason,
        fromSessionIndex: index + 1,
      }],
  });
  return runPlanView(repos);
}

export function skipRunSession(repos: Repositories, sessionId: string): RunPlanView | null {
  const plan = activePlan(repos);
  if (!plan) return null;
  repos.runPlans.update(plan.id, {
    sessions: plan.sessions.map((session) => (
      session.id === sessionId ? { ...session, status: 'skipped' as const } : session
    )),
  });
  return runPlanView(repos);
}

export function endRunPlan(repos: Repositories): void {
  const plan = activePlan(repos);
  if (plan) repos.runPlans.update(plan.id, { active: false });
}
