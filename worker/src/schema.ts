/**
 * PACE — o que entra e o que sai do backend.
 *
 * Tudo o que atravessa a rede é validado nos dois sentidos. O pedido, porque
 * vem de um browser e um browser pode enviar qualquer coisa. E a resposta do
 * modelo, porque **texto de um modelo não é uma promessa**: se não couber
 * exatamente neste formato, não chega ao utilizador.
 *
 * Os limites de tamanho não são decoração. São o que impede um pedido enorme
 * de custar tokens a sério, e uma resposta gigante de encher o ecrã.
 */

import { z } from 'zod';
import { LANGUAGES } from './linguas';
import { MAX_LINK_CHARS, MAX_LINKS } from './links';

/* --- Pedido ------------------------------------------------------------------ */

export const MAX_MESSAGE_CHARS = 2000;
export const MAX_HISTORY_MESSAGES = 10;
export const MAX_HISTORY_CHARS = 1200;
/**
 * O corpo do pedido.
 *
 * Cabem varios anexos: umas fotografias, um PDF, os fotogramas de um video. O
 * cliente reduz cada imagem antes de a enviar — 1024 px de lado e JPEG
 * raramente passam dos 300 KB — e corta o total antes de chegar aqui. Quem
 * enviar mais do que isto esta a tentar outra coisa.
 */
export const MAX_BODY_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

/**
 * Um ficheiro de texto e lido inteiro pelo modelo, e texto e caro: 200 KB sao
 * dezenas de milhares de tokens. Um horario ou um plano cabem com folga.
 */
export const MAX_TEXT_BYTES = 200 * 1024;

/** Quantas partes um pedido pode trazer. Um video conta pelos fotogramas que leva. */
export const MAX_ATTACHMENTS = 12;

/**
 * O que o modelo consegue mesmo ler.
 *
 * Video nao: o modelo nao o le. O cliente tira-lhe alguns fotogramas e manda-os
 * como imagens, marcados como tal.
 */
export const ATTACHMENT_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf',
  'text/plain', 'text/csv',
] as const;

export function kindOfMediaType(mediaType: string): 'image' | 'document' | 'text' {
  if (mediaType === 'application/pdf') return 'document';
  if (mediaType.startsWith('text/')) return 'text';
  return 'image';
}

export const attachmentSchema = z.object({
  kind: z.enum(['image', 'document', 'text']),
  mediaType: z.enum(ATTACHMENT_TYPES),
  // O tamanho em base64 é cerca de 4/3 do original; o limite é sobre o que
  // atravessa a rede, que é o que interessa medir.
  data: z.string().min(1).max(Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3)),
  name: z.string().max(120).nullable().optional(),
  /** De onde veio: uma foto, um fotograma de um video, ou um ficheiro. */
  origin: z.enum(['photo', 'video', 'file']).nullable().optional(),
  /** Num video, qual e o fotograma e quantos ha. */
  frame: z.object({
    index: z.number().int().min(1).max(MAX_ATTACHMENTS),
    of: z.number().int().min(1).max(MAX_ATTACHMENTS),
  }).nullable().optional(),
}).refine(
  (value) => kindOfMediaType(value.mediaType) === value.kind,
  { message: 'o tipo do anexo tem de bater certo com o media type' },
).refine(
  (value) => value.kind !== 'text' || value.data.length <= Math.ceil((MAX_TEXT_BYTES * 4) / 3),
  { message: 'ficheiro de texto grande de mais' },
);

/**
 * O contexto chega já filtrado pelas autorizações do utilizador — é o
 * `buildContext()` do frontend que decide o que entra. Aqui valida-se a forma
 * e cortam-se as coleções, sem tentar redescrever o domínio inteiro: campos
 * desconhecidos passam, campos conhecidos têm de ser do tipo certo.
 */
const entry = z.looseObject({});

export const contextSchema = z.looseObject({
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  settings: z.looseObject({
    enabled: z.boolean(),
    categories: z.record(z.string(), z.boolean()),
  }),
  profile: z
    .object({
      name: z.string().max(80).nullable(),
      ageYears: z.number().int().min(0).max(130).nullable(),
      gender: z.string().max(40).nullable(),
      heightCm: z.number().min(0).max(300).nullable(),
      weightKg: z.number().min(0).max(600).nullable(),
    })
    .nullable(),
  goals: z.array(entry).max(40).default([]),
  workouts: z.array(entry).max(60).default([]),
  exercises: z.array(entry).max(400).default([]),
  sessions: z.array(entry).max(400).default([]),
  activities: z.array(entry).max(400).default([]),
  habits: z.array(entry).max(80).default([]),
  habitEntries: z.array(entry).max(1500).default([]),
  meals: z.array(entry).max(600).default([]),
  foods: z.array(entry).max(600).default([]),
  water: z.array(entry).max(600).default([]),
  sleep: z.array(entry).max(120).default([]),
  /** Os dias já somados pela aplicação. Uma versão antiga não os manda. */
  nutrition: z.looseObject({
    days: z.array(entry).max(14).default([]),
    meals: z.array(z.looseObject({ items: z.array(entry).default([]) })).max(60).default([]),
    targets: z.array(entry).max(12).default([]),
  }).nullable().default(null),
  runPlan: entry.nullable().default(null),
});

export const requestSchema = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  context: contextSchema,
  previousIntent: z.unknown().nullable().default(null),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(MAX_HISTORY_CHARS),
      }),
    )
    .max(MAX_HISTORY_MESSAGES)
    .default([]),
  /**
   * O pedido do resumo da semana, com os números já somados pela aplicação.
   * Só para a Max, e não gasta perguntas. Ver `summaryQuotas`.
   */
  week: z.object({
    label: z.string().max(80),
    lines: z.array(z.string().max(300)).max(80),
    previous: z.array(z.string().max(300)).max(80),
  }).nullable().default(null),
  /** Os anexos das mensagens anteriores que ainda contam, e depois os desta. */
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).default([]),
  /** Quantos deles, a contar do primeiro, já vinham de mensagens anteriores. */
  carried: z.number().int().min(0).max(MAX_ATTACHMENTS).default(0),
  /**
   * O formato antigo, de um anexo so. Fica aceite porque uma aplicacao
   * instalada so se atualiza quando e aberta, e ate la continua a falar assim.
   */
  attachment: attachmentSchema.nullable().default(null),
  /**
   * Os links desta mensagem, para o servidor os abrir. Ver `links.ts`: um
   * endereço que não se possa abrir não estraga a pergunta.
   */
  links: z.array(z.string().max(MAX_LINK_CHARS)).max(MAX_LINKS).default([]),
  /** A conta de quem pede, para o limite ser por pessoa. Nunca chega ao modelo. */
  account: z.object({ id: z.string().max(64), token: z.string().max(128) }).nullable().default(null),
  /** A língua da aplicação. Quem não a diz é uma versão antiga, em português. */
  language: z.enum(LANGUAGES).catch('pt'),
});

export type CoachRequest = z.infer<typeof requestSchema>;
export type CoachContextInput = z.infer<typeof contextSchema>;

/* --- Resposta ---------------------------------------------------------------- */

export const MAX_BLOCKS = 12;
export const MAX_BLOCK_CHARS = 900;
export const MAX_LIST_ITEMS = 8;
export const MAX_FOLLOW_UPS = 3;

const textBlock = z.object({
  kind: z.literal('text'),
  text: z.string().min(1).max(MAX_BLOCK_CHARS),
});

const listBlock = z.object({
  kind: z.literal('list'),
  items: z.array(z.string().min(1).max(MAX_BLOCK_CHARS)).min(1).max(MAX_LIST_ITEMS),
  ordered: z.boolean().optional(),
});

const metricsBlock = z.object({
  kind: z.literal('metrics'),
  items: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        value: z.string().min(1).max(60),
        note: z.string().max(120).optional(),
      }),
    )
    .min(1)
    .max(6),
});

const noticeBlock = z.object({
  kind: z.literal('notice'),
  tone: z.enum(['info', 'caution', 'medical']),
  text: z.string().min(1).max(MAX_BLOCK_CHARS),
});

const referencesBlock = z.object({
  kind: z.literal('references'),
  ids: z.array(z.string().max(60)).min(1).max(6),
});

const caveatBlock = z.object({
  kind: z.literal('caveat'),
  text: z.string().min(1).max(MAX_BLOCK_CHARS),
});

export const blockSchema = z.discriminatedUnion('kind', [
  textBlock, listBlock, metricsBlock, noticeBlock, referencesBlock, caveatBlock,
]);

/* --- Ações --------------------------------------------------------------------- */

/**
 * O que o modelo pode propor.
 *
 * Propor, e não fazer: uma ação é uma carga útil completa que fica à espera de
 * um toque do utilizador. Nada aqui escreve na aplicação — quem escreve é o
 * `applyAction` do frontend, depois da confirmação.
 *
 * Cada campo é limitado. Não por desconfiança do modelo, mas porque isto
 * atravessa a rede: o que chega ao `applyAction` tem de ser uma estrutura
 * conhecida, não um objeto com a forma aproximada de uma.
 */
const MAX_LABEL = 80;
const weekday = z.number().int().min(0).max(6);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const workoutDraft = z.object({
  title: z.string().min(1).max(60),
  type: z.enum([
    'strength', 'functional', 'calisthenics', 'hiit', 'mobility', 'pilates', 'sport', 'other',
  ]),
  estimatedMin: z.number().int().min(5).max(240),
  weekdays: z.array(weekday).max(7).default([]),
  // Uma data mal escrita não deita fora o treino.
  startDate: dayKey.nullable().default(null).catch(null),
  blocks: z
    .array(
      z.object({
        section: z.enum(['warmup', 'main', 'cardio']),
        exerciseName: z.string().min(1).max(60),
        muscleGroups: z
          .array(z.enum(['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'full_body']))
          .max(7)
          .default([]),
        isBodyweight: z.boolean().default(false),
        sets: z.number().int().min(1).max(12),
        reps: z.number().int().min(1).max(200).nullable().default(null),
        durationSec: z.number().int().min(5).max(7200).nullable().default(null),
        restSec: z.number().int().min(0).max(600).nullable().default(null),
        note: z.string().max(160).nullable().default(null),
      }),
    )
    .min(1)
    .max(20),
});

const habitDraft = z.object({
  title: z.string().min(1).max(60),
  kind: z.enum(['check', 'count', 'duration']),
  frequency: z.enum(['daily', 'weekly', 'weekdays', 'custom']),
  weekdays: z.array(weekday).max(7).default([]),
  target: z.number().int().min(1).max(1000),
  unit: z.string().max(20).nullable().default(null),
  timeOfDay: clock.nullable().default(null),
  durationMin: z.number().int().min(1).max(600).nullable().default(null),
  essential: z.boolean().default(false),
  rationale: z.string().max(300).default(''),
  referenceIds: z.array(z.string().max(60)).max(4).default([]),
});

const runPlanDraft = z.object({
  title: z.string().min(1).max(60),
  goalDistanceM: z.number().int().min(1000).max(100000),
  weeks: z.number().int().min(1).max(52),
  weekdays: z.array(weekday).max(7).default([]),
  startDate: dayKey,
  sessions: z
    .array(
      z.object({
        weekIndex: z.number().int().min(0).max(51),
        date: dayKey,
        kind: z.enum(['easy', 'intervals', 'long', 'tempo', 'rest', 'walk_run']),
        segments: z
          .array(
            z.object({
              runSec: z.number().int().min(0).max(7200),
              walkSec: z.number().int().min(0).max(7200),
              repeats: z.number().int().min(1).max(40),
            }),
          )
          .max(20)
          .default([]),
        targetDistanceM: z.number().int().min(0).max(100000).nullable().default(null),
        targetDurationSec: z.number().int().min(0).max(36000).nullable().default(null),
        note: z.string().max(160).nullable().default(null),
      }),
    )
    .min(1)
    .max(200),
});

const scheduleDraft = z.object({
  items: z
    .array(
      z.object({
        weekday,
        time: clock.nullable().default(null),
        durationMin: z.number().int().min(5).max(600).nullable().default(null),
        kind: z.enum(['workout', 'run', 'walk', 'water']),
        label: z.string().min(1).max(60),
      }),
    )
    .max(30)
    .default([]),
  untouched: z.array(z.string().max(120)).max(30).default([]),
  unplaced: z.array(z.string().max(120)).max(30).default([]),
  summary: z.array(z.string().max(120)).max(10).default([]),
});

/**
 * Um alimento com os seus valores nutricionais.
 *
 * Os valores podem ser estimados pelo modelo — e por isso é que o alimento
 * criado assim fica marcado como estimativa na aplicação. A regra antiga
 * ("não inventar valores nutricionais") não muda de sentido: o que ela proíbe
 * é apresentar um palpite como uma medição, e não é isso que acontece quando a
 * origem viaja com o número e o ecrã a mostra.
 */
const foodDraft = z.object({
  name: z.string().min(1).max(60),
  brand: z.string().max(60).nullable().default(null),
  kcalPer100g: z.number().min(0).max(1000).nullable().default(null),
  proteinPer100g: z.number().min(0).max(100).nullable().default(null),
  carbsPer100g: z.number().min(0).max(100).nullable().default(null),
  fatPer100g: z.number().min(0).max(100).nullable().default(null),
  fiberPer100g: z.number().min(0).max(100).nullable().default(null),
  gramsPerUnit: z.number().min(0).max(5000).nullable().default(null),
  gramsPerMl: z.number().min(0).max(5).nullable().default(null),
});

const mealDraft = z.object({
  date: dayKey,
  type: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'supper', 'other']),
  time: clock.nullable().default(null),
  notes: z.string().max(200).nullable().default(null),
  items: z
    .array(
      z.object({
        /** O nome do alimento; a aplicação liga-o ao que já existe ou cria-o. */
        foodName: z.string().min(1).max(60),
        quantity: z.number().min(0).max(10000),
        unit: z.enum(['g', 'ml', 'unit', 'portion']),
        /** Os valores do alimento, quando ele ainda não existe na aplicação. */
        food: foodDraft.nullable().default(null),
      }),
    )
    .min(1)
    .max(20),
});

/**
 * As refeições de uma semana, que se repete até a pessoa mudar.
 *
 * Uma refeição que se repete vai numa linha só, com os dias todos, e cada
 * alimento traz os seus valores uma vez, em `foods`: escrever a aveia sete vezes
 * demorava mais do que o resto do plano.
 */
const mealPlanDraft = z.object({
  title: z.string().min(1).max(60),
  foods: z.array(foodDraft).max(40).default([]),
  entries: z
    .array(
      z.object({
        weekdays: z.array(weekday).min(1).max(7),
        type: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'supper', 'other']),
        time: clock.nullable().default(null),
        items: z
          .array(
            z.object({
              foodName: z.string().min(1).max(60),
              quantity: z.number().min(1).max(5000),
              unit: z.enum(['g', 'ml', 'unit', 'portion']),
            }),
          )
          .min(1)
          .max(10),
      }),
    )
    .min(1)
    .max(28),
});

/**
 * Um horario escolar ou de trabalho, lido de uma fotografia ou de um ficheiro.
 *
 * Uma aula que se repete em varios dias vai numa linha so. O que nao se leu
 * vai em `unreadable`, dito em vez de inventado. A aplicacao mostra tudo numa
 * revisao antes de escrever, e so acrescenta: o que ja estava na agenda nao e
 * tocado.
 */
const eventItem = z.object({
  title: z.string().min(1).max(80),
  category: z.enum(['school', 'work', 'appointment', 'meeting', 'commitment', 'personal']),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTime: clock,
  endTime: clock.nullable().default(null),
  location: z.string().max(80).nullable().default(null),
}).refine(
  (item) => item.endTime == null || item.endTime > item.startTime,
  { message: 'a aula tem de acabar depois de comecar' },
);

const eventsDraft = z.object({
  title: z.string().min(1).max(80),
  items: z.array(eventItem).min(1).max(60),
  startDate: dayKey.nullable().default(null),
  until: dayKey.nullable().default(null),
  unreadable: z.array(z.string().min(1).max(160)).max(10).default([]),
});

/**
 * O que tirar: treinos, hábitos, ou o plano de corrida.
 *
 * Pelo nome, e não por um id: um id vindo de texto gerado não é um id. Quem
 * procura o nome é a aplicação, no momento em que a resposta chega, e o que não
 * encontrar não aparece no botão.
 */
const titles = z.array(z.string().min(1).max(120)).max(30).default([]);
const removeDraft = z.object({
  workouts: titles,
  habits: titles,
  runPlan: z.boolean().default(false),
}).refine(
  (draft) => draft.workouts.length + draft.habits.length > 0 || draft.runPlan,
  { message: 'nada para tirar' },
);

/**
 * Uma playlist para um treino ou para correr.
 *
 * So titulos e artistas. Um campo de link nao existe aqui de proposito: um
 * link escrito por um modelo e um link inventado, e o Zod deita fora o que nao
 * conhece — nunca chega a aplicacao.
 */
const playlistDraft = z.object({
  title: z.string().min(1).max(80),
  forWorkout: z.string().max(60).nullable().default(null),
  forRun: z.boolean().default(false),
  tracks: z
    .array(z.object({
      title: z.string().min(1).max(120),
      artist: z.string().min(1).max(120),
    }))
    .min(3)
    .max(40),
  note: z.string().max(300).nullable().default(null),
});

/**
 * Para onde uma ação "open" pode levar.
 *
 * Uma lista fechada, e não um caminho livre: o destino vem de texto gerado, e
 * um caminho gerado é um sítio onde ninguém devia poder mandar o utilizador.
 */
export const OPEN_PATHS = [
  '/hoje', '/agenda', '/treino', '/atividade', '/atividade/historico',
  '/alimentacao', '/sono', '/ia', '/ia/corrida', '/atividade/plano', '/ia/dados', '/perfil',
] as const;

export const actionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('create_workout'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: workoutDraft,
  }),
  z.object({
    kind: z.literal('create_habits'),
    label: z.string().min(1).max(MAX_LABEL),
    drafts: z.array(habitDraft).min(1).max(8),
  }),
  z.object({
    kind: z.literal('create_run_plan'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: runPlanDraft,
  }),
  z.object({
    kind: z.literal('apply_schedule'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: scheduleDraft,
  }),
  z.object({
    kind: z.literal('log_meal'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: mealDraft,
  }),
  z.object({
    kind: z.literal('create_meal_plan'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: mealPlanDraft,
  }),
  z.object({
    kind: z.literal('create_foods'),
    label: z.string().min(1).max(MAX_LABEL),
    drafts: z.array(foodDraft).min(1).max(10),
  }),
  z.object({
    kind: z.literal('create_playlist'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: playlistDraft,
  }),
  z.object({
    kind: z.literal('create_events'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: eventsDraft,
  }),
  z.object({
    kind: z.literal('remove'),
    label: z.string().min(1).max(MAX_LABEL),
    draft: removeDraft,
  }),
  z.object({
    kind: z.literal('open'),
    label: z.string().min(1).max(MAX_LABEL),
    path: z.enum(OPEN_PATHS),
  }),
]);

/**
 * Os tipos de ação que existem, lidos do próprio schema.
 *
 * A lista que se dá ao modelo estava escrita à mão noutro ficheiro, e as
 * playlists e os horários nunca lá chegaram: o modelo dizia "aqui está a
 * playlist" e não tinha como a entregar. Lida daqui, não há como divergir.
 */
export const ACTION_KINDS = actionSchema.options.map((option) => option.shape.kind.value);

/** Um plano com quatro treinos, a corrida, e tirar o que havia antes. */
export const MAX_ACTIONS = 6;

/**
 * A resposta do modelo.
 *
 * As ações já podem vir preenchidas — é o que separa um assistente que fala de
 * um que ajuda. O que não muda é que nenhuma corre sozinha: cada uma aparece
 * como um botão, com o que vai acontecer escrito, e só o toque a executa.
 *
 * `move_workout` fica de fora de propósito: mexer no que já está marcado exige
 * conhecer ids reais da aplicação, e um id vindo de texto gerado não é um id.
 */
export const turnSchema = z.object({
  blocks: z.array(blockSchema).min(1).max(MAX_BLOCKS),
  actions: z.array(actionSchema).max(MAX_ACTIONS).default([]),
  followUps: z.array(z.string().min(1).max(120)).max(MAX_FOLLOW_UPS).default([]),
});

export type CoachTurnOutput = z.infer<typeof turnSchema>;

/**
 * Deixa a resposta apresentável, ou rejeita-a.
 *
 * Uma citação inventada é pior do que citação nenhuma: os blocos de fontes só
 * sobrevivem com identificadores que existem mesmo no catálogo da aplicação, e
 * um bloco que fique sem nenhum é removido em vez de aparecer vazio. O mesmo
 * vale para as referências que vêm agarradas a um hábito proposto.
 */
export function sanitizeTurn(
  turn: CoachTurnOutput,
  knownReferenceIds: ReadonlySet<string>,
): CoachTurnOutput | null {
  const blocks = turn.blocks
    .map((block) => {
      if (block.kind !== 'references') return block;
      const ids = block.ids.filter((id) => knownReferenceIds.has(id));
      return ids.length > 0 ? { ...block, ids } : null;
    })
    .filter((block): block is z.infer<typeof blockSchema> => block != null);

  if (blocks.length === 0) return null;

  const actions = turn.actions.slice(0, MAX_ACTIONS).map((action) => {
    if (action.kind !== 'create_habits') return action;
    return {
      ...action,
      drafts: action.drafts.map((draft) => ({
        ...draft,
        referenceIds: draft.referenceIds.filter((id) => knownReferenceIds.has(id)),
      })),
    };
  });

  return { blocks, actions, followUps: turn.followUps.slice(0, MAX_FOLLOW_UPS) };
}
