/**
 * PACE — Constants.
 * Every fixed vocabulary the app speaks, as data rather than scattered strings.
 */

import { locale, t } from '../i18n';
import type {
  DistanceUnit, EventCategory, Gender, GoalType, HabitFrequency, HabitKind,
  ActivityGoalMetric, ActivityGoalPeriod, ActivityType, PaceMode,
  FoodUnit, MealType, NutritionGoalMetric, SessionDifficulty, TaskCategory,
  TaskPriority, WeightUnit, WorkoutSection, WorkoutType, ThemePreference,
} from './types';
import type { RecurrenceKind } from './scheduling';

export const APP = {
  name: 'PACE',
  version: '0.3.0',
  /** Bump when a stored shape changes; migrations live in data/snapshot.ts */
  schemaVersion: 10,
  storageNamespace: 'pace',
  locale: locale(),
} as const;

/** Onde a PACE vive na web. É para aqui que apontam os convites enviados das apps. */
export const SITE_URL = 'https://zezadas9.github.io/PACE/';

export interface Option<T extends string> {
  id: T;
  label: string;
}

export const GENDER_OPTIONS: ReadonlyArray<Option<Gender>> = [
  { id: 'female', label: t('Feminino') },
  { id: 'male', label: t('Masculino') },
  { id: 'other', label: t('Outro') },
  { id: 'undisclosed', label: t('Prefiro não dizer') },
];

export const THEME_OPTIONS: ReadonlyArray<Option<ThemePreference>> = [
  { id: 'light', label: t('Claro') },
  { id: 'dark', label: t('Escuro') },
];

export const WEIGHT_UNIT_OPTIONS: ReadonlyArray<Option<WeightUnit>> = [
  { id: 'kg', label: t('Quilogramas (kg)') },
  { id: 'lb', label: t('Libras (lb)') },
];

export const DISTANCE_UNIT_OPTIONS: ReadonlyArray<Option<DistanceUnit>> = [
  { id: 'km', label: t('Quilómetros (km)') },
  { id: 'mi', label: t('Milhas (mi)') },
];

export interface GoalCatalogEntry extends Option<GoalType> {
  icon: string;
}

export const GOAL_CATALOG: ReadonlyArray<GoalCatalogEntry> = [
  { id: 'lose_weight', label: t('Perder peso'), icon: 'trendDown' },
  { id: 'gain_muscle', label: t('Ganhar massa muscular'), icon: 'dumbbell' },
  { id: 'improve_fitness', label: t('Melhorar condição física'), icon: 'heart' },
  { id: 'run_more', label: t('Correr mais'), icon: 'run' },
  { id: 'build_habits', label: t('Criar hábitos'), icon: 'repeat' },
  { id: 'eat_better', label: t('Melhorar alimentação'), icon: 'leaf' },
  { id: 'consistency', label: t('Aumentar consistência'), icon: 'flame' },
  { id: 'maintain_weight', label: t('Manter peso'), icon: 'scale' },
  { id: 'other', label: t('Outro'), icon: 'sparkle' },
];

export interface BmiBand {
  id: string;
  label: string;
  min: number;
  max: number;
}

/** WHO adult ranges. Presented as an estimate, never as a diagnosis. */
export const BMI_BANDS: ReadonlyArray<BmiBand> = [
  { id: 'under', label: t('Abaixo do peso'), min: 0, max: 18.5 },
  { id: 'normal', label: t('Peso normal'), min: 18.5, max: 25 },
  { id: 'over', label: t('Excesso de peso'), min: 25, max: 30 },
  { id: 'obese1', label: t('Obesidade grau I'), min: 30, max: 35 },
  { id: 'obese2', label: t('Obesidade grau II'), min: 35, max: 40 },
  { id: 'obese3', label: t('Obesidade grau III'), min: 40, max: Infinity },
];

/* --- Display labels ------------------------------------------------------- */

export interface ActivityTypeEntry extends Option<ActivityType> {
  icon: string;
  /**
   * How the session is read back. Runners think in minutes per kilometre;
   * cyclists think in kilometres per hour. Showing the wrong one is the kind of
   * detail that tells a user the app was not built by someone who trains.
   */
  paceMode: PaceMode;
}

export const ACTIVITY_TYPE_OPTIONS: ReadonlyArray<ActivityTypeEntry> = [
  { id: 'run', label: t('Corrida'), icon: 'run', paceMode: 'pace' },
  { id: 'walk', label: t('Caminhada'), icon: 'walk', paceMode: 'pace' },
  { id: 'brisk_walk', label: t('Caminhada rápida'), icon: 'walk', paceMode: 'pace' },
  { id: 'ride', label: t('Bicicleta'), icon: 'bike', paceMode: 'speed' },
  { id: 'hike', label: t('Hiking'), icon: 'mountain', paceMode: 'pace' },
  { id: 'other', label: t('Outro'), icon: 'activity', paceMode: 'none' },
];

export const ACTIVITY_LABELS: Record<ActivityType, string> =
  Object.fromEntries(ACTIVITY_TYPE_OPTIONS.map((o) => [o.id, o.label])) as
    Record<ActivityType, string>;

export function paceModeFor(type: ActivityType): PaceMode {
  return ACTIVITY_TYPE_OPTIONS.find((o) => o.id === type)?.paceMode ?? 'none';
}

export const ACTIVITY_GOAL_METRIC_OPTIONS: ReadonlyArray<Option<ActivityGoalMetric>> = [
  { id: 'distance', label: t('Distância') },
  { id: 'duration', label: t('Tempo') },
  { id: 'sessions', label: t('Vezes') },
  { id: 'pace', label: t('Ritmo') },
  { id: 'speed', label: t('Velocidade') },
];

export const ACTIVITY_GOAL_PERIOD_OPTIONS: ReadonlyArray<Option<ActivityGoalPeriod>> = [
  { id: 'day', label: t('Dia') },
  { id: 'week', label: t('Semana') },
  { id: 'month', label: t('Mês') },
  { id: 'total', label: t('Total') },
];

/**
 * How far apart two fixes must be before the track records another point.
 * Below this the phone is reporting noise, not movement, and the route turns
 * into a scribble around wherever you are standing.
 */
export const TRACK_MIN_DISTANCE_M = 8;

/** GPS accuracy worse than this is discarded rather than trusted. */
export const TRACK_MAX_ACCURACY_M = 40;

export const MEAL_TYPE_OPTIONS: ReadonlyArray<Option<MealType>> = [
  { id: 'breakfast', label: t('Pequeno-almoço') },
  { id: 'lunch', label: t('Almoço') },
  { id: 'dinner', label: t('Jantar') },
  { id: 'snack', label: t('Snack') },
  { id: 'supper', label: t('Ceia') },
  { id: 'other', label: t('Outra') },
];

export const MEAL_LABELS: Record<MealType, string> =
  Object.fromEntries(MEAL_TYPE_OPTIONS.map((o) => [o.id, o.label])) as
    Record<MealType, string>;

/** The order meals are shown in across a day. */
export const MEAL_ORDER: ReadonlyArray<MealType> = [
  'breakfast', 'snack', 'lunch', 'dinner', 'supper', 'other',
];

export const FOOD_UNIT_OPTIONS: ReadonlyArray<Option<FoodUnit>> = [
  { id: 'g', label: 'g' },
  { id: 'ml', label: 'ml' },
  { id: 'unit', label: t('unidade') },
  { id: 'portion', label: t('porção') },
];

export const FOOD_UNIT_LABELS: Record<FoodUnit, string> =
  Object.fromEntries(FOOD_UNIT_OPTIONS.map((o) => [o.id, o.label])) as
    Record<FoodUnit, string>;

export interface NutritionMetricEntry extends Option<NutritionGoalMetric> {
  /** The unit the target is stored and shown in. */
  unit: string;
}

/** Períodos dos objetivos de alimentação: dia ou semana, e mais nada. */
export const NUTRITION_PERIOD_OPTIONS: ReadonlyArray<Option<'day' | 'week'>> = [
  { id: 'day', label: t('Por dia') },
  { id: 'week', label: t('Por semana') },
];

export const NUTRITION_GOAL_OPTIONS: ReadonlyArray<NutritionMetricEntry> = [
  { id: 'calories', label: t('Calorias'), unit: 'kcal' },
  { id: 'protein', label: t('Proteína'), unit: 'g' },
  { id: 'carbs', label: t('Hidratos'), unit: 'g' },
  { id: 'fat', label: t('Gordura'), unit: 'g' },
  { id: 'fiber', label: t('Fibra'), unit: 'g' },
  { id: 'water', label: t('Água'), unit: 'ml' },
  { id: 'meals', label: t('Refeições'), unit: '' },
  { id: 'custom', label: t('Outro'), unit: '' },
];

/** Quick-add sizes for water, in millilitres. */
export const WATER_PRESETS = [200, 330, 500] as const;

export const WORKOUT_TYPE_OPTIONS: ReadonlyArray<Option<WorkoutType>> = [
  { id: 'strength', label: t('Musculação') },
  { id: 'functional', label: t('Funcional') },
  { id: 'calisthenics', label: t('Calistenia') },
  { id: 'hiit', label: 'HIIT' },
  { id: 'mobility', label: t('Mobilidade') },
  { id: 'pilates', label: t('Pilates') },
  { id: 'sport', label: t('Desportivo') },
  { id: 'other', label: t('Outro') },
];

export const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> =
  Object.fromEntries(WORKOUT_TYPE_OPTIONS.map((o) => [o.id, o.label])) as
    Record<WorkoutType, string>;

/**
 * Which types are measured by load. Volume (reps x kg) is meaningful for
 * musculação and calistenia with added weight; it is noise for mobility or a
 * football session, so the session summary hides it there.
 */
export const LOAD_BEARING_TYPES: ReadonlyArray<WorkoutType> = [
  'strength', 'calisthenics', 'functional',
];

export const SESSION_DIFFICULTY_OPTIONS: ReadonlyArray<Option<SessionDifficulty>> = [
  { id: 'easy', label: t('Fácil') },
  { id: 'right', label: t('Na medida') },
  { id: 'hard', label: t('Difícil') },
];

/** Borg CR10, labelled where it helps and left blank where it does not. */
export const RPE_SCALE = [
  { value: 1, label: t('Muito leve') },
  { value: 2, label: '' },
  { value: 3, label: t('Leve') },
  { value: 4, label: '' },
  { value: 5, label: t('Moderado') },
  { value: 6, label: '' },
  { value: 7, label: t('Intenso') },
  { value: 8, label: '' },
  { value: 9, label: t('Muito intenso') },
  { value: 10, label: t('Máximo') },
] as const;

/**
 * The workout types built as warm-up, main set and cardio.
 *
 * Weights, functional, calisthenics, HIIT and sport training all follow that
 * shape. Mobility and Pilates do not: the session *is* the practice, and
 * splitting it into three would be inventing a structure the discipline does
 * not have.
 */
export const SECTIONED_WORKOUT_TYPES: ReadonlyArray<WorkoutType> = [
  'strength', 'functional', 'calisthenics', 'hiit', 'sport',
];

export function hasSections(type: WorkoutType): boolean {
  return SECTIONED_WORKOUT_TYPES.includes(type);
}

export const WORKOUT_SECTION_OPTIONS: ReadonlyArray<Option<WorkoutSection>> = [
  { id: 'warmup', label: t('Aquecimento') },
  { id: 'main', label: t('Workout') },
  { id: 'cardio', label: t('Cardio') },
];

export const WORKOUT_SECTION_LABELS: Record<WorkoutSection, string> =
  Object.fromEntries(WORKOUT_SECTION_OPTIONS.map((o) => [o.id, o.label])) as
    Record<WorkoutSection, string>;

/** Rest presets offered in the workout builder, in seconds. */
export const REST_PRESETS = [30, 45, 60, 90, 120, 180] as const;

/** The age range the app accepts, in years. */
export const MIN_AGE = 10;
export const MAX_AGE = 130;

/* --- Navigation ----------------------------------------------------------- */

export type TabId =
  | 'today' | 'agenda' | 'workout' | 'nutrition' | 'assistant' | 'profile';

export interface TabRoute {
  id: TabId;
  path: string;
  /** Outro caminho que vive neste separador. */
  also?: string;
  label: string;
  icon: string;
  /** O icone ilustrado da folha da marca, pela legenda que tem por baixo. */
  brand: string;
}

/** Bottom navigation. The AI tab is deliberately absent in this phase. */
export const TABS: ReadonlyArray<TabRoute> = [
  { id: 'today', path: '/hoje', label: t('Hoje'), icon: 'sun', brand: 'progresso' },
  { id: 'agenda', path: '/agenda', label: t('Agenda'), icon: 'calendar', brand: 'agenda' },
  {
    id: 'workout', path: '/treino', also: '/atividade',
    label: t('Treino'), icon: 'dumbbell', brand: 'treinos',
  },
  { id: 'nutrition', path: '/alimentacao', label: t('Alimentação'), icon: 'leaf', brand: 'alimentacao' },
  { id: 'assistant', path: '/ia', label: t('IA'), icon: 'sparkle', brand: 'ia' },
  { id: 'profile', path: '/perfil', label: t('Perfil'), icon: 'user', brand: 'perfil' },
];

export const SUBSCRIPTION_PATH = '/assinatura';
export const ONBOARDING_PATH = '/onboarding';
export const DEFAULT_PATH = '/hoje';
export const SESSION_PATH = '/treino/sessao';
export const ACTIVITY_SESSION_PATH = '/atividade/sessao';
/** O resumo de um mês: `/mes/2026-12`. */
export const MONTH_PATH = '/mes';
/** O peso ao longo do tempo, e as fotografias. */
export const BODY_PATH = '/corpo';
/** As perguntas com que a IA monta a primeira semana. */
export const STARTER_PATH = '/plano-inicial';
/** A equipa. Com um código no fim, é um convite. */
export const TEAM_PATH = '/equipa';
/** Fazer uma publicação de um treino: `/publicar/treino/<id>` ou `/publicar/atividade/<id>`. */
export const POST_PATH = '/publicar';
/** Estas abrem-se sem perfil, e as páginas públicas apontam para a primeira. */
export const HELP_PATH = '/ajuda';
export const PRIVACY_PATH = '/privacidade';
export const TERMS_PATH = '/termos';
export const DELETE_PATH = '/apagar-conta';

/* --- Agenda --------------------------------------------------------------- */

export const EVENT_CATEGORY_OPTIONS: ReadonlyArray<Option<EventCategory>> = [
  { id: 'work', label: t('Trabalho') },
  { id: 'school', label: t('Escola') },
  { id: 'appointment', label: t('Consulta') },
  { id: 'meeting', label: t('Reunião') },
  { id: 'commitment', label: t('Compromisso') },
  { id: 'personal', label: t('Pessoal') },
];

export const TASK_CATEGORY_OPTIONS: ReadonlyArray<Option<TaskCategory>> = [
  { id: 'general', label: t('Geral') },
  { id: 'work', label: t('Trabalho') },
  { id: 'study', label: t('Estudo') },
  { id: 'home', label: t('Casa') },
  { id: 'health', label: t('Saúde') },
  { id: 'finance', label: t('Finanças') },
  { id: 'errand', label: t('Recados') },
];

export const TASK_PRIORITY_OPTIONS: ReadonlyArray<Option<TaskPriority>> = [
  { id: 'low', label: t('Baixa') },
  { id: 'normal', label: t('Normal') },
  { id: 'high', label: t('Alta') },
];

export const HABIT_KIND_OPTIONS: ReadonlyArray<Option<HabitKind>> = [
  { id: 'check', label: t('Fazer') },
  { id: 'count', label: t('Contar') },
  { id: 'duration', label: t('Durar') },
];

export const HABIT_FREQUENCY_OPTIONS: ReadonlyArray<Option<HabitFrequency>> = [
  { id: 'daily', label: t('Todos os dias') },
  { id: 'weekdays', label: t('Dias úteis') },
  { id: 'custom', label: t('Dias específicos') },
  { id: 'interval', label: t('De X em X dias') },
];

export const RECURRENCE_OPTIONS: ReadonlyArray<Option<RecurrenceKind>> = [
  { id: 'none', label: t('Não repete') },
  { id: 'daily', label: t('Diariamente') },
  { id: 'weekly', label: t('Semanalmente') },
  { id: 'monthly', label: t('Mensalmente') },
  { id: 'yearly', label: t('Anualmente') },
];

/** Minutes before an event that a reminder may fire. */
export const REMINDER_LEAD_OPTIONS: ReadonlyArray<Option<string>> = [
  { id: '0', label: t('À hora') },
  { id: '10', label: t('10 min antes') },
  { id: '30', label: t('30 min antes') },
  { id: '60', label: t('1 h antes') },
  { id: '1440', label: t('1 dia antes') },
];

/** Repeat cadences offered for a habit reminder window. */
export const REMINDER_INTERVAL_OPTIONS: ReadonlyArray<Option<string>> = [
  { id: 'once', label: t('Uma vez') },
  { id: '30', label: t('30 em 30 min') },
  { id: '60', label: t('De hora a hora') },
  { id: '120', label: t('De 2 em 2 h') },
  { id: '180', label: t('De 3 em 3 h') },
];

/**
 * Above this many reminders per day from a single habit, the app asks before
 * scheduling. "De 30 em 30 minutos das 08:00 às 22:00" is 29 notifications —
 * a reasonable thing to want, and a terrible thing to get by accident.
 */
export const REMINDER_CONFIRM_THRESHOLD = 8;

/** Hard ceiling across everything, so a bad config cannot flood the OS queue. */
export const MAX_SCHEDULED_NOTIFICATIONS = 64;

export type AgendaView = 'day' | 'week' | 'month' | 'year';

export const AGENDA_VIEW_OPTIONS: ReadonlyArray<Option<AgendaView>> = [
  { id: 'day', label: t('Dia') },
  { id: 'week', label: t('Semana') },
  { id: 'month', label: t('Mês') },
  { id: 'year', label: t('Ano') },
];

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> =
  Object.fromEntries(EVENT_CATEGORY_OPTIONS.map((o) => [o.id, o.label])) as
    Record<EventCategory, string>;

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> =
  Object.fromEntries(TASK_CATEGORY_OPTIONS.map((o) => [o.id, o.label])) as
    Record<TaskCategory, string>;
