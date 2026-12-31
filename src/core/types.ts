/**
 * PACE — Domain model.
 *
 * Every entity the app will ever store, typed once. Most are not yet used by a
 * screen: they exist so that a later phase adds behaviour, not architecture.
 *
 * Canonical storage is always metric and always ISO:
 *   - mass in kilograms, length in centimetres, distance in metres
 *   - dates as "YYYY-MM-DD" (local), timestamps as ISO-8601 strings
 * Units in `User.preferences` affect presentation only.
 */

import type { Recurrence, ReminderLead, ReminderWindow } from './scheduling';

export type { Recurrence, ReminderLead, ReminderWindow } from './scheduling';

/** Local calendar day, "YYYY-MM-DD". Never derived from toISOString(). */
export type DayKey = string;
/** ISO-8601 instant. */
export type Timestamp = string;
/** "HH:mm" */
export type ClockTime = string;

/** Fields shared by every stored record. */
export interface Entity {
  id: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/* --- Vocabularies -------------------------------------------------------- */

export type Gender = 'female' | 'male' | 'other' | 'undisclosed';
export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';
export type HeightUnit = 'cm' | 'ft_in';
/**
 * Claro ou escuro, e nada mais.
 *
 * "Seguir o sistema" saiu de propósito: a PACE tem duas caras desenhadas à mão
 * e a escolha é feita no primeiro arranque. Um tema que muda sozinho ao fim da
 * tarde não é uma preferência, é uma surpresa.
 */
export type ThemePreference = 'light' | 'dark';

export type GoalType =
  | 'lose_weight'
  | 'gain_muscle'
  | 'improve_fitness'
  | 'run_more'
  | 'build_habits'
  | 'eat_better'
  | 'consistency'
  | 'maintain_weight'
  | 'other';

export type HabitFrequency = 'daily' | 'weekdays' | 'weekly' | 'custom' | 'interval';
export type HabitKind = 'check' | 'count' | 'duration';

export type TaskPriority = 'low' | 'normal' | 'high';
export type TaskStatus = 'open' | 'done' | 'skipped';

export type WorkoutType =
  | 'strength'      // musculação
  | 'functional'    // treino funcional
  | 'calisthenics'  // calistenia
  | 'hiit'
  | 'mobility'      // mobilidade
  | 'pilates'
  | 'sport'         // treino desportivo
  | 'other';

/** How the session felt, asked once at the end. */
export type SessionDifficulty = 'easy' | 'right' | 'hard';
export type MuscleGroup =
  | 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'full_body';

export type ActivityType =
  | 'run'         // corrida
  | 'walk'        // caminhada
  | 'brisk_walk'  // caminhada rápida
  | 'ride'        // bicicleta
  | 'hike'        // hiking
  | 'other';

/** What a session is measured by. Pace suits feet, speed suits wheels. */
export type PaceMode = 'pace' | 'speed' | 'none';

/** One fix from the GPS, relative to the start of the session. */
export interface ActivityTrackPoint {
  lat: number;
  lon: number;
  /** Milliseconds since `startedAt`, without the time spent paused. */
  t: number;
  altitudeM: number | null;
}

export type ActivityGoalMetric =
  | 'distance' | 'duration' | 'sessions'
  /** Ritmo alvo (s/km) e velocidade alvo (km/h): cumpre-se por sessão. */
  | 'pace' | 'speed';
export type ActivityGoalPeriod = 'day' | 'week' | 'month' | 'total';

/**
 * De onde veio um número.
 *
 * A distinção mais importante desta secção. Um valor medido por GPS, um escrito
 * à mão e um estimado por uma fórmula não valem o mesmo — e a aplicação nunca
 * deve mostrá-los como se valessem. A IA, mais à frente, precisa ainda mais
 * disto do que o ecrã.
 */
export type ValueSource = 'measured' | 'manual' | 'estimated';

/**
 * A measurable target — "correr 20 km esta semana", "caminhar 30 minutos por
 * dia", "bicicleta 3 vezes por semana".
 *
 * Separate from `Goal`, which holds the open-ended aspirations chosen during
 * onboarding. This one has a number, a period and a deadline, so progress can
 * be computed rather than felt.
 */
export interface ActivityGoal extends Entity {
  title: string;
  /** null means any activity counts. */
  activityType: ActivityType | null;
  metric: ActivityGoalMetric;
  /** Metres, seconds or a plain count, matching `metric`. */
  target: number;
  period: ActivityGoalPeriod;
  active: boolean;
}
export type MealType =
  | 'breakfast'  // pequeno-almoço
  | 'lunch'      // almoço
  | 'dinner'     // jantar
  | 'snack'
  | 'supper'     // ceia
  | 'other';

/** How a quantity is expressed. Only grams convert to nutrition on their own. */
export type FoodUnit = 'g' | 'ml' | 'unit' | 'portion';

export type NutritionGoalMetric =
  | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'water' | 'meals' | 'custom';
export type StreakKind = 'daily_completion' | 'habit';

/** Where a record came from. Prepares wearables and Health sync. */
export type DataSource = 'manual' | 'healthkit' | 'health_connect' | 'device' | 'import';

/* --- User ---------------------------------------------------------------- */

/** `auto` é a cor do marco alcançado; as outras são escolha de quem usa. */
export type FlameColor =
  | 'auto' | 'laranja' | 'vermelho' | 'rosa' | 'roxo' | 'azul' | 'verde' | 'dourado';

/** `system` segue o que o telemóvel pede. Ver `ui/motion.ts`. */
export type MotionPreference = 'system' | 'always' | 'never';

export interface UserPreferences {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  heightUnit: HeightUnit;
  locale: string;
  theme: ThemePreference;
  /** A cor da chama da sequência. Sem escolha, muda sozinha com os marcos. */
  flame?: FlameColor;
  /** Quanto se mexe a aplicação. Sem escolha, como o telemóvel. */
  motion?: MotionPreference;
  timezone: string | null;
  /** O país de quem usa, em duas letras. Sem escolha, é um palpite. Ver `services/profile.ts`. */
  country?: string;
}

export interface BodyMetrics {
  heightCm: number | null;
  weightKg: number | null;
  measuredAt: Timestamp | null;
}

/**
 * A cara do perfil.
 *
 * Três estados, por ordem de esforço: as iniciais (não custa nada), um avatar
 * da galeria, ou uma fotografia. A fotografia fica guardada como data URL
 * depois de reduzida — nesta fase não sai do dispositivo, como o resto.
 */
export interface Avatar {
  kind: 'initials' | 'preset' | 'photo';
  /** Um dos avatares da galeria, quando `kind` é 'preset'. */
  presetId: string | null;
  /** Data URL já reduzida, quando `kind` é 'photo'. */
  photo: string | null;
}

export interface User extends Entity {
  name: string;
  avatar: Avatar;
  birthDate: DayKey | null;
  gender: Gender;
  body: BodyMetrics;
  preferences: UserPreferences;
  /** References Goal.id */
  goalIds: string[];
  onboardingCompleted: boolean;
  onboardingCompletedAt: Timestamp | null;
}

/** O peso num dia. Um por dia: voltar a registar corrige. */
export interface BodyEntry extends Entity {
  date: DayKey;
  weightKg: number;
}

/* --- Goals, habits, tasks ------------------------------------------------- */

export interface Goal extends Entity {
  type: GoalType;
  /** Display label; free text when `type` is 'other'. */
  label: string;
  note: string | null;
  targetValue: number | null;
  targetUnit: string | null;
  targetDate: DayKey | null;
  active: boolean;
}

/** O registo que comprova uma coisa feita. Ver `domain/proof.ts`. */
export type ProofKind = 'meal' | 'water' | 'movement' | 'sleep' | 'weight';

export interface Habit extends Entity {
  title: string;
  description: string | null;
  kind: HabitKind;
  frequency: HabitFrequency;
  /** 0 = Sunday .. 6 = Saturday, for 'weekly' and 'custom'. */
  weekdays: number[];
  /** Reps or minutes for 'count' / 'duration' habits. */
  target: number;
  unit: string | null;
  timeOfDay: ClockTime | null;
  /** How long one repetition takes, for the agenda timeline. */
  durationMin: number | null;
  /** For frequency 'interval': repeat every N days from `startDate`. */
  intervalDays: number;
  /** Anchor for 'interval', and the first day the habit is expected at all. */
  startDate: DayKey | null;
  reminder: ReminderWindow | null;
  /**
   * Counts toward the perfect day. A habit the user did not mark essential is
   * still tracked and still shown — it just cannot break a streak.
   */
  essential: boolean;
  goalId: string | null;
  /** A design-token name, never a hex value. */
  colorToken: string | null;
  /** Como fica feito: com um toque, ou com um registo. Sem escolha, diz o título. */
  proof?: ProofKind | 'tap' | null;
  archived: boolean;
}

/** One habit on one day. */
export interface HabitEntry {
  id: string;
  habitId: string;
  date: DayKey;
  completed: boolean;
  value: number;
  completedAt: Timestamp | null;
}

export interface Task extends Entity {
  title: string;
  notes: string | null;
  date: DayKey | null;
  time: ClockTime | null;
  durationMin: number | null;
  priority: TaskPriority;
  category: TaskCategory;
  status: TaskStatus;
  reminder: ReminderLead | null;
  /** Counts toward the perfect day. Off by default: most tasks are not vows. */
  essential: boolean;
  goalId: string | null;
  /** Como fica feita. O mesmo que nos hábitos. */
  proof?: ProofKind | 'tap' | null;
  tags: string[];
}

/* --- Training ------------------------------------------------------------- */

/** A movement in the catalogue. */
export interface Exercise extends Entity {
  name: string;
  muscleGroups: MuscleGroup[];
  equipment: string | null;
  isBodyweight: boolean;
  instructions: string | null;
}

/**
 * Where an exercise sits in a session.
 *
 * Only the types that are actually structured this way use it — a mobility
 * routine or a Pilates class is the whole session, not a main set with a
 * warm-up bolted on. See SECTIONED_WORKOUT_TYPES.
 */
export type WorkoutSection = 'warmup' | 'main' | 'cardio';

/** An exercise as planned inside a workout. */
export interface WorkoutBlock {
  id: string;
  section: WorkoutSection;
  exerciseId: string;
  sets: number;
  reps: number | null;
  loadKg: number | null;
  durationSec: number | null;
  restSec: number | null;
  note: string | null;
}

/** A reusable plan, not a performance. */
/* --- Musica --------------------------------------------------------------- */

/** A app onde se ouve musica. Decide para onde abrem as musicas de uma playlist. */
export type MusicApp = 'spotify' | 'apple' | 'youtube';

export interface PlaylistTrack {
  title: string;
  artist: string;
}

/**
 * Uma playlist para treinar.
 *
 * Pode ser um link para uma playlist que ja existe na app de musica, uma lista
 * de musicas (a IA faz listas), ou as duas coisas — a lista feita pela IA ganha
 * um link quando a pessoa a cria na app e o cola aqui.
 */
export interface Playlist extends Entity {
  title: string;
  url: string | null;
  tracks: PlaylistTrack[];
  source: 'ai' | 'manual';
  note: string | null;
  /**
   * Se toca dentro da PACE. Falso quando o Spotify a recusa fora da app dele,
   * que é o que faz a uma playlist privada; `null` enquanto não se perguntou.
   */
  playsHere: boolean | null;
}

export interface MusicSettings {
  app: MusicApp;
  /** A playlist das corridas e caminhadas — as do plano e as livres. */
  runPlaylistId: string | null;
}

export interface Workout extends Entity {
  title: string;
  type: WorkoutType;
  /** Days this plan is scheduled on. 0 = Sunday .. 6 = Saturday; empty = unscheduled. */
  weekdays: number[];
  /** O primeiro dia em que conta. Sem ele, conta desde que foi criado. */
  startDate?: DayKey | null;
  /**
   * A hora a que o treino acontece, quando há uma.
   *
   * Sem isto um plano sabe em que dias é mas não a que horas, e a agenda não o
   * consegue pôr ao lado do resto do dia.
   */
  timeOfDay: ClockTime | null;
  estimatedMin: number | null;
  blocks: WorkoutBlock[];
  goalId: string | null;
  tags: string[];
  archived: boolean;
  /**
   * A playlist deste treino. Opcional nos dados: os treinos guardados antes de
   * haver musica nao a tem, e ler `undefined` como "sem musica" e o certo.
   */
  playlistId?: string | null;
}

export interface SetLog {
  setIndex: number;
  /** Filled in as the set is logged, so a plan change cannot rewrite history. */
  reps: number | null;
  loadKg: number | null;
  durationSec: number | null;
  /** Rate of perceived exertion, 1..10. */
  rpe: number | null;
  completed: boolean;
}

/** One performance of a Workout. */
export interface WorkoutSession extends Entity {
  workoutId: string | null;
  /**
   * O nome de um treino registado sem plano: "Futebol", "Ginásio". Aditivo e
   * opcional — uma sessão antiga não o tem, e lê-se como sempre se leu.
   */
  title?: string | null;
  date: DayKey;
  startedAt: Timestamp | null;
  endedAt: Timestamp | null;
  durationSec: number | null;
  /** SetLog arrays keyed by WorkoutBlock.id */
  logs: Record<string, SetLog[]>;
  /** Borg CR10 rate of perceived exertion, 1..10. */
  perceivedEffort: number | null;
  difficulty: SessionDifficulty | null;
  notes: string | null;
  /** Counts toward the perfect day. */
  essential: boolean;
  completed: boolean;
}

/* --- Activity ------------------------------------------------------------- */

/** Movement logged outside a training plan. */
export interface ActivitySession extends Entity {
  type: ActivityType;
  date: DayKey;
  startedAt: Timestamp | null;
  /** Set when the session finishes; null while it is still running. */
  endedAt: Timestamp | null;
  /** Set while paused, so elapsed time can exclude the gap. */
  pausedAt: Timestamp | null;
  /** Seconds spent paused across the whole session. */
  pausedTotalSec: number;
  /** GPS trace, downsampled. Empty for anything entered by hand. */
  track: ActivityTrackPoint[];
  durationSec: number | null;
  distanceM: number | null;
  elevationGainM: number | null;
  avgHeartRate: number | null;
  /** Só com dados reais de um dispositivo. Nunca calculado. */
  maxHeartRate: number | null;
  minHeartRate: number | null;
  /** Passos, quando vierem de uma integração de saúde. Nunca inventados. */
  steps: number | null;
  calories: number | null;
  /** De onde vieram as calorias: medidas, escritas ou estimadas. */
  caloriesSource: ValueSource | null;
  avgPaceSecPerKm: number | null;
  /** Borg CR10, 1 a 10, perguntado no fim. */
  perceivedEffort: number | null;
  /** Como correu, em três palavras — alimenta a adaptação dos planos. */
  difficulty: SessionDifficulty | null;
  /** Desconforto que o utilizador quis registar. Nunca é um diagnóstico. */
  discomfort: string | null;
  /** A sessão do plano de corrida que esta atividade cumpriu, se houver. */
  planSessionId: string | null;
  /** Conta para o dia perfeito, como um treino essencial. */
  essential: boolean;
  source: DataSource;
  /** Set when the record came from HealthKit / Health Connect, for dedup. */
  externalId: string | null;
  notes: string | null;
}

/* --- Nutrition ------------------------------------------------------------ */

/**
 * A catalogue item, expressed per 100 g.
 *
 * Every nutrient is nullable, and that is the point: a food entered by hand
 * without a label in front of you has *unknown* protein, not zero. Zero is a
 * claim, and totals built on invented zeroes are worse than no totals at all.
 * The UI shows "sem dados" wherever a value is missing.
 */
export interface Food extends Entity {
  name: string;
  brand: string | null;
  kcalPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  /** Density, so a millilitre quantity can become grams honestly. */
  gramsPerMl: number | null;
  /** Weight of one unit or portion, where the food has a natural one. */
  gramsPerUnit: number | null;
  barcode: string | null;
  /**
   * De onde vieram os valores nutricionais.
   *
   * `ai_estimate` e o unico que nao e uma medicao: sao valores tipicos para um
   * alimento com aquele nome, e a aplicacao mostra-os sempre marcados como
   * estimativa. Um valor estimado apresentado como medido seria pior do que
   * valor nenhum — e por isso que a origem viaja com o alimento.
   *
   * `table` sao os alimentos comuns que vem com a aplicacao: medidos, mas de um
   * arroz tipico e nao do pacote que se tem na mao.
   */
  source: 'manual' | 'database' | 'barcode' | 'table' | 'ai_estimate';
}

export interface MealItem {
  id: string;
  foodId: string;
  quantity: number;
  unit: FoodUnit;
}

export interface Meal extends Entity {
  date: DayKey;
  type: MealType;
  time: ClockTime | null;
  items: MealItem[];
  notes: string | null;
  /** Set when this meal came from a plan entry, so it is not offered twice. */
  planEntryId: string | null;
}

/* --- Sono -------------------------------------------------------------------- */

/**
 * Uma noite.
 *
 * A data é a da **manhã em que se acordou**, e não a da noite em que se deitou.
 * É a convenção que faz "como dormi esta noite" cair no dia certo, e a que
 * permite comparar o sono com o que aconteceu no dia a seguir — que é a
 * comparação que interessa.
 *
 * Tudo é opcional menos a data. Quem só quer dizer que dormiu mal escreve a
 * qualidade e mais nada; quem quer contas escreve as horas. Um campo vazio
 * continua a ser um campo vazio, e nenhuma conta o preenche por dedução.
 */
export interface SleepEntry extends Entity {
  date: DayKey;
  /** A que horas se deitou, na noite anterior. */
  bedtime: ClockTime | null;
  /** A que horas acordou, nesta manhã. */
  wakeTime: ClockTime | null;
  /**
   * Minutos dormidos.
   *
   * Sai das horas quando elas existem, mas pode ser escrito sozinho: nem toda
   * a gente sabe a que horas adormeceu, e quase toda a gente sabe se dormiu
   * seis ou oito horas.
   */
  durationMin: number | null;
  /** De 1 a 5, como a noite foi sentida. Não é uma medição, é uma opinião. */
  quality: number | null;
  /** Quantas vezes acordou durante a noite. */
  awakenings: number | null;
  notes: string | null;
  /** Manual por agora. Fica preparado para o dia em que o Health entrar. */
  source: DataSource;
}

/* --- Meal plans ------------------------------------------------------------- */

/** One meal of one weekday inside a plan. */
export interface MealPlanEntry {
  id: string;
  /** 0 = Sunday .. 6 = Saturday. */
  weekday: number;
  type: MealType;
  time: ClockTime | null;
  items: MealItem[];
  notes: string | null;
}

/** A weekly template: day, then meal, then foods and quantities. */
export interface MealPlan extends Entity {
  title: string;
  entries: MealPlanEntry[];
  active: boolean;
}

/* --- Nutrition goals --------------------------------------------------------- */

export interface NutritionGoal extends Entity {
  title: string;
  metric: NutritionGoalMetric;
  /** kcal, grams, millilitres or a plain count, matching the metric. */
  target: number;
  /** Only for 'custom', where the user names their own unit. */
  unit: string | null;
  period: 'day' | 'week';
  active: boolean;
}

/** A drink, logged on its own because water has no food record behind it. */
export interface WaterEntry {
  id: string;
  date: DayKey;
  ml: number;
  at: Timestamp;
}

/* --- Derived -------------------------------------------------------------- */

/** The shape the dashboard reads. Computed, never stored. */
export interface DailyProgress {
  date: DayKey;
  habitsTotal: number;
  habitsCompleted: number;
  tasksTotal: number;
  tasksCompleted: number;
  workoutPlanned: boolean;
  workoutCompleted: boolean;
  activityDurationSec: number;
  activityDistanceM: number;
  caloriesConsumed: number;
  caloriesTarget: number | null;
  /** Items the user marked essential for this day. */
  essentialTotal: number;
  essentialCompleted: number;
  /**
   * Every essential item done, and there was at least one. A day with nothing
   * essential scheduled is not perfect — it is simply not counted.
   */
  isPerfectDay: boolean;
  /** 0..1 overall completion, essential or not. Drives the ring. */
  score: number;
}

export interface Streak extends Entity {
  kind: StreakKind;
  /** Habit id, when `kind` is 'habit'. */
  refId: string | null;
  current: number;
  longest: number;
  lastDate: DayKey | null;
}

/* --- Agenda --------------------------------------------------------------- */

export type EventCategory =
  | 'work' | 'school' | 'appointment' | 'meeting' | 'commitment' | 'personal';

export type TaskCategory =
  | 'general' | 'work' | 'study' | 'home' | 'health' | 'finance' | 'errand';

/**
 * A block of time on the calendar.
 *
 * Named CalendarEvent because `Event` is a DOM global — shadowing it in a
 * codebase full of handlers is a trap worth avoiding.
 *
 * Events never affect the streak. They are things that happen to you; the
 * perfect day is built from things you commit to (see `essential` on Habit,
 * Task and WorkoutSession).
 */
export interface CalendarEvent extends Entity {
  title: string;
  description: string | null;
  category: EventCategory;
  /** The first occurrence; `recurrence` is anchored to it. */
  date: DayKey;
  startTime: ClockTime;
  endTime: ClockTime | null;
  allDay: boolean;
  recurrence: Recurrence;
  reminder: ReminderLead | null;
  location: string | null;
}

/** One materialised occurrence of an event on a given day. */
export interface EventOccurrence {
  event: CalendarEvent;
  date: DayKey;
  startMinutes: number | null;
  endMinutes: number | null;
}

/* --- Settings -------------------------------------------------------------- */

export interface NotificationSettings {
  /** Master switch. Nothing is ever scheduled while this is false. */
  enabled: boolean;
  /** Global quiet-hours window; every habit window is clamped to it. */
  startTime: ClockTime;
  endTime: ClockTime;
  /** The OS permission has been asked for at least once. */
  permissionRequested: boolean;
  /** The user accepted a plan above the per-habit warning threshold. */
  highVolumeAccepted: boolean;
  /**
   * O lembrete diario da sequencia, a hora escolhida. So sai se o dia ainda
   * nao tiver fechado. Na web chega por push, com a aplicacao fechada.
   */
  streakReminder: boolean;
  streakReminderTime: ClockTime;
  /** Identificador opaco da subscricao de push deste aparelho. */
  pushId: string | null;
}

/** Sound and haptics. Additive: normalize fills them in, so no migration is needed. */
export interface FeedbackSettings {
  sound: boolean;
  haptics: boolean;
  /** A voz que diz o que fazer durante corridas e treinos. */
  voice: boolean;
}

/**
 * O que já foi celebrado, para não se repetir.
 *
 * Sem isto, o dia perfeito toca outra vez a cada abertura da aplicação — e uma
 * celebração que se repete deixa de ser uma celebração.
 */
export interface CelebrationState {
  /** O dia em que a celebração do dia perfeito já tocou. */
  perfectDay: DayKey | null;
  /** A maior sequência já celebrada. */
  streak: number;
  /** Quantos objetivos já estavam cumpridos da última vez que se olhou. */
  goalsComplete: number;
  /**
   * O último nível e as conquistas já mostradas. Null enquanto nunca se tiver
   * olhado: quem já cá andava não leva com dez celebrações de uma vez.
   */
  level: number | null;
  badges: string[];
  /** O último mês cujo resumo já foi aberto, pelo seu primeiro dia. */
  month: DayKey | null;
  /** O tutorial está por ver. Só fica ligado numa conta nova, ou a pedido no perfil. */
  tour: boolean;
}

export interface BackupSettings {
  /** Quando foi feita a última cópia. Null enquanto nunca tiver havido uma. */
  lastExportAt: Timestamp | null;
  /** "Agora não": até quando o lembrete do Hoje fica calado. */
  snoozedUntil: DayKey | null;
}

/** A conta, tal como este telemóvel a conhece. Ver `services/account.ts`. */
export interface AccountSettings {
  /** O código. É a única chave dos dados, e só sai daqui se se ligar um email para o recuperar. */
  code: string | null;
  /** A marca da última versão que os dois lados tiveram em comum. */
  version: string | null;
  savedAt: Timestamp | null;
  /** O resumo dos dados nessa altura, para se saber se mudaram desde aí. */
  hash: string | null;
}

/** A equipa, tal como este telemóvel a conhece. Ver `services/team.ts`. */
export interface TeamSettings {
  /** O código da equipa. Null sem equipa. */
  code: string | null;
  /** Quem se é lá dentro, e a senha que o prova. */
  member: string | null;
  token: string | null;
  nick: string | null;
  /** Quando se entrou ou saiu. Com dois telemóveis, vale o que mexeu por último. */
  at: Timestamp | null;
  /** O código de um convite por responder. */
  invite: string | null;
  /** "Agora não": o cartão do Hoje não volta a propor uma equipa. */
  hidden: boolean;
  /** Até onde já se viu a meta chegar. Ver `goalMark`. */
  seen: string | null;
}

/**
 * A assinatura, tal como este telemovel a conhece.
 *
 * Nada aqui e de confianca por si so: o cartao e assinado pelo servidor, e e o
 * servidor que o verifica a cada pergunta a IA. O que esta guardado aqui serve
 * para a aplicacao saber o que mostrar.
 */
export interface LicenceSettings {
  /** Identificador opaco deste aparelho. */
  device: string | null;
  card: string | null;
  /** `free` e a versao normal. As outras tem a premium. */
  state: 'trial' | 'paid' | 'lifetime' | 'free' | 'unmanaged' | null;
  /** Qual das duas versoes pagas. Null na normal, e antes de se saber. */
  plan: 'premium' | 'max' | null;
  /** Ate quando o cartao vale, lido do proprio cartao. */
  validUntil: string | null;
  /** Quando acaba: a experiencia, ou uma assinatura cancelada. */
  endsAt: string | null;
  renewsAt: string | null;
  /** Se ha uma assinatura que se possa gerir. */
  canManage: boolean;
  /** Quando se abriu um pagamento de que ainda nao se sabe o fim. */
  checkoutAt: string | null;
  /** Se a loja esta pronta a vender — sem isso nao se mostra o botao. */
  canBuy: boolean;
  canBuyMax: boolean;
  /**
   * As perguntas a IA que restam, na ultima vez que o servidor as contou. Em
   * `simple` vao as da IA mais simples, por dia, que so a Max tem.
   */
  questions: {
    left: number; limit: number; simple?: { left: number; limit: number };
  } | null;
  checkedAt: string | null;
}

export interface AppSettings {
  notifications: NotificationSettings;
  /** Additive, como o resto: normalize preenche, sem migracao. */
  licence: LicenceSettings;
  music: MusicSettings;
  feedback: FeedbackSettings;
  celebration: CelebrationState;
  /** Additive, como o feedback: normalize preenche, sem migração. */
  ai: AiSettings;
  backup: BackupSettings;
  account: AccountSettings;
  team: TeamSettings;
}

/* --- Assistant ------------------------------------------------------------- */

/**
 * What the assistant is allowed to read.
 *
 * Nothing here is on by default. The brief says "com autorização do
 * utilizador", and the honest reading of that is per-category consent that can
 * be withdrawn — not one switch that quietly means everything.
 */
export type AiDataCategory =
  | 'profile'    // idade, género, altura, peso
  | 'goals'
  | 'training'   // treinos, exercícios, cargas, repetições, RPE
  | 'activity'   // corrida, caminhada, bicicleta
  | 'nutrition'
  | 'habits'
  | 'sleep'      // as noites registadas
  | 'feedback';  // dificuldade e notas subjetivas

export interface AiSettings {
  /** Master switch. False means the assistant reads nothing at all. */
  enabled: boolean;
  categories: Record<AiDataCategory, boolean>;
  acceptedAt: Timestamp | null;
  /** A segunda-feira da ultima semana que a IA resumiu. */
  lastWeek: DayKey | null;
}

/** One step of a running plan. A rest day is a session too — it is planned. */
export interface RunPlanSession {
  id: string;
  /** 1-based position in the plan. */
  index: number;
  weekIndex: number;
  date: DayKey;
  kind: 'walk_run' | 'easy_run' | 'long_run' | 'rest';
  /** Alternating run/walk minutes, for the early weeks. */
  segments: Array<{ runSec: number; walkSec: number; repeats: number }>;
  targetDistanceM: number | null;
  targetDurationSec: number | null;
  note: string | null;
  status: 'planned' | 'done' | 'skipped';
  /** Filled after the session, and what the next weeks are adapted from. */
  feedback: RunSessionFeedback | null;
  /** The activity this was completed with, when there is one. */
  activityId: string | null;
}

export interface RunSessionFeedback {
  difficulty: SessionDifficulty;
  /** Borg CR10, when the user gives one. */
  rpe: number | null;
  note: string | null;
  at: Timestamp;
}

export interface RunPlan extends Entity {
  title: string;
  goalDistanceM: number;
  startDate: DayKey;
  /** 0 = Sunday .. 6 = Saturday. */
  weekdays: number[];
  sessions: RunPlanSession[];
  active: boolean;
  /** How many times the plan has been eased or pushed, for the history. */
  adjustments: RunPlanAdjustment[];
}

export interface RunPlanAdjustment {
  at: Timestamp;
  direction: 'easier' | 'harder' | 'hold';
  reason: string;
  fromSessionIndex: number;
}

/** A turn in the assistant conversation, kept so the thread survives a reload. */
export interface CoachMessage extends Entity {
  role: 'user' | 'coach';
  text: string;
  /** Structured payload for a coach turn; the user's turns are plain text. */
  turn: unknown | null;
}
