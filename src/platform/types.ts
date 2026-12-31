/**
 * PACE — Platform ports.
 *
 * One interface per native capability. Features depend on these interfaces and
 * never on a plugin: `usePlatform().notifications`, never
 * `import { LocalNotifications } from '@capacitor/local-notifications'`.
 *
 * Adding a native capability then means writing one implementation under
 * `platform/capacitor/` and registering it — no screen changes. That is what
 * makes the move to iOS and Android a packaging step rather than a rewrite.
 *
 * Every method is async even when the web implementation is synchronous,
 * because the native bridge is always asynchronous.
 */

import type { ActivitySession, DayKey } from '../core/types';
import type { CoachContext, CoachTurn } from '../domain/coach/types';
import type { PostDraft, TeamPost } from '../domain/post';
import type { TeamView } from '../domain/team';

export type PlatformName = 'web' | 'ios' | 'android';

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unavailable';

/** Every port answers this, so a feature can degrade instead of throwing. */
export interface Capability {
  /** False on platforms where the capability cannot exist at all. */
  isAvailable(): Promise<boolean>;
}

/* --- Storage -------------------------------------------------------------- */

/**
 * Durable key/value storage.
 *
 * On the web this is localStorage. On device it must NOT be: iOS evicts
 * WebView localStorage under storage pressure, so the native implementation
 * keeps files of its own.
 *
 * `get` answers null only when there is nothing there. A value that exists and
 * cannot be read is a failure, and it throws.
 */
export interface StoragePort extends Capability {
  readonly name: string;
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/* --- Device & app lifecycle ----------------------------------------------- */

export interface DeviceInfo {
  platform: PlatformName;
  isNative: boolean;
  /** Standalone PWA or native shell — anything without browser chrome. */
  isStandalone: boolean;
  model: string | null;
  osVersion: string | null;
  appVersion: string;
}

export interface DevicePort extends Capability {
  getInfo(): Promise<DeviceInfo>;
  /** Android hardware back button. Returns an unsubscribe function. */
  onBackButton(handler: () => void): () => void;
  /** Sai para o ecrã principal do telemóvel, sem fechar a aplicação. */
  leave(): Promise<void>;
  /** Foreground/background transitions — flush pending writes on 'background'. */
  onAppStateChange(handler: (state: 'active' | 'background') => void): () => void;
  /** Tint the native status bar to match the current theme. */
  setStatusBarStyle(style: 'light' | 'dark'): Promise<void>;
  /** No-op on web; hides the native splash once the first screen is painted. */
  hideSplashScreen(): Promise<void>;
  /** Short tactile confirmation. Silently ignored where unsupported. */
  haptic(style: 'light' | 'medium' | 'heavy' | 'success'): Promise<void>;
  canVibrate(): boolean;
  /** O ecrã não adormece até se chamar o que isto devolve. */
  keepAwake(): () => void;
}

/* --- Local notifications -------------------------------------------------- */

export interface ScheduledNotification {
  id: number;
  title: string;
  body: string;
  /** When to fire. Past instants fire immediately. */
  at: Date;
  /** Repeat cadence, for habit reminders. */
  repeats?: 'daily' | 'weekly' | null;
  /** Deep link handled by the router when the user taps it. */
  route?: string | null;
}

export interface NotificationsPort extends Capability {
  /** Até onde se agenda: quantos dias, e quantos avisos ao todo. */
  readonly reach: { days: number; most: number };
  checkPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  /** Falso quando o sistema os pode atrasar uns minutos, por falta de autorização. */
  punctual(): Promise<boolean>;
  /** Abre as definições onde se dá essa autorização, e diz se ficou dada. */
  askPunctual(): Promise<boolean>;
  schedule(notification: ScheduledNotification): Promise<void>;
  /** Troca tudo o que estava agendado por isto. */
  replaceAll(notifications: ScheduledNotification[]): Promise<void>;
  cancel(id: number): Promise<void>;
  cancelAll(): Promise<void>;
  listPending(): Promise<ScheduledNotification[]>;
  /** Fires when the user taps a notification. Returns an unsubscribe function. */
  onTapped(handler: (route: string | null) => void): () => void;
}

/* --- Geolocation ---------------------------------------------------------- */

export interface Position {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  altitudeM: number | null;
  speedMs: number | null;
  timestamp: number;
}

export interface GeolocationPort extends Capability {
  checkPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  getCurrent(): Promise<Position | null>;
  /** Continuous updates for route tracking. Returns an unsubscribe function. */
  watch(handler: (position: Position) => void): () => void;
}

/* --- Background execution -------------------------------------------------- */

export interface BackgroundPort extends Capability {
  /**
   * Keep a task alive briefly after the app is backgrounded — long enough to
   * finish a write or close a tracked activity. Both platforms cap this.
   */
  runWhileBackgrounded(task: () => Promise<void>): Promise<void>;
  /** Ask the OS to keep delivering location while tracking an activity. */
  setTrackingMode(enabled: boolean): Promise<void>;
}

/* --- Health (HealthKit / Health Connect) ----------------------------------- */

export type HealthMetric =
  | 'steps'
  | 'activeEnergy'
  | 'distanceWalkingRunning'
  | 'heartRate'
  | 'restingHeartRate'
  | 'sleep'
  | 'bodyMass'
  | 'height'
  | 'workouts';

export interface HealthSample {
  metric: HealthMetric;
  value: number;
  unit: string;
  start: string;
  end: string;
  /** Stable id from the health store, so a re-import does not duplicate. */
  externalId: string | null;
  source: string | null;
}

/**
 * HealthKit on iOS, Health Connect on Android. Deliberately one port: the two
 * differ in permission model and units, and normalising here keeps that
 * difference out of every feature.
 */
export interface HealthPort extends Capability {
  checkPermissions(metrics: HealthMetric[]): Promise<Record<HealthMetric, PermissionState>>;
  requestPermissions(metrics: HealthMetric[]): Promise<Record<HealthMetric, PermissionState>>;
  /** Read samples in a date range. Values arrive in canonical metric units. */
  read(metric: HealthMetric, from: DayKey, to: DayKey): Promise<HealthSample[]>;
  /** Import workouts as ActivitySession records, already deduplicated. */
  readWorkouts(from: DayKey, to: DayKey): Promise<ActivitySession[]>;
  /** Write back, so PACE can be a source as well as a consumer. */
  write(sample: Omit<HealthSample, 'externalId' | 'source'>): Promise<void>;
}

/* --- Sensors & wearables --------------------------------------------------- */

export interface SensorPort extends Capability {
  /** Live step count from the pedometer, for a foreground activity screen. */
  watchSteps(handler: (steps: number) => void): () => void;
  /** Heart rate from a paired wearable, where the OS exposes a live stream. */
  watchHeartRate(handler: (bpm: number) => void): () => void;
}

/* --- Network -------------------------------------------------------------- */

export interface NetworkStatus {
  connected: boolean;
  connectionType: 'wifi' | 'cellular' | 'none' | 'unknown';
}

export interface NetworkPort extends Capability {
  getStatus(): Promise<NetworkStatus>;
  onStatusChange(handler: (status: NetworkStatus) => void): () => void;
}

/* --- Conta ------------------------------------------------------------------ */

/** O nome da conta e a senha para a abrir. Saem os dois do código. */
export interface AccountCredentials {
  id: string;
  token: string;
}

export type AccountRead =
  /** `data` é null quando a versão é a que já se tinha. */
  | { state: 'ok'; version: string; updatedAt: string; data: string | null }
  | { state: 'missing' }
  | { state: 'failed' };

export type AccountSave =
  | { state: 'ok'; version: string; updatedAt: string }
  /** Outro telemóvel guardou entretanto. */
  | { state: 'conflict' }
  | { state: 'failed' };

/** Onde a conta fica guardada. Só vê dados já cifrados. */
export interface AccountPort {
  available(): boolean;
  read(credentials: AccountCredentials, known: string | null): Promise<AccountRead>;
  save(credentials: AccountCredentials, base: string | null, data: string): Promise<AccountSave>;
  remove(credentials: AccountCredentials): Promise<boolean>;

  /** Se este servidor consegue devolver uma conta a quem tem o email dela. */
  recovery(): Promise<boolean>;
  linkedEmail(credentials: AccountCredentials): Promise<LinkedEmail>;
  /** Pede um código para provar que o email é de quem o escreveu. */
  askLink(credentials: AccountCredentials, email: string): Promise<MailCode>;
  confirmLink(credentials: AccountCredentials, proof: MailProof, account: string): Promise<LinkAnswer>;
  unlinkEmail(credentials: AccountCredentials): Promise<boolean>;
  /** O mesmo, de quem perdeu o código. Não diz se há conta com aquele email. */
  askRecovery(email: string): Promise<MailCode>;
  openRecovery(proof: MailProof): Promise<RecoveryAnswer>;
}

/** O email já vem disfarçado: "j•••@exemplo.pt". */
export type LinkedEmail = { state: 'ok'; email: string | null } | { state: 'failed' };
export type MailCode = { state: 'sent'; ticket: string } | { state: 'email' | 'limit' | 'failed' };
/** O bilhete que o servidor deu, e o código que ele mandou por email. */
export interface MailProof { email: string; ticket: string; code: string }
export type LinkAnswer = { state: 'ok'; email: string } | { state: 'code' | 'taken' | 'limit' | 'failed' };
export type RecoveryAnswer = { state: 'ok'; account: string } | { state: 'code' | 'unknown' | 'limit' | 'failed' };

/* --- Equipa ------------------------------------------------------------------ */

/** Quem se é dentro da equipa, e a senha que o prova. */
export interface TeamCredentials {
  member: string;
  token: string;
}

/** Os dias em que se fez alguma coisa, com os metros. Ver `teamDays`. */
export interface TeamReport {
  today: DayKey;
  days: Record<DayKey, number>;
  /** Para onde vão os toques. Null sem avisos ligados. */
  push: string | null;
}

/**
 * - `offline`: não se chegou ao servidor, ou ele não respondeu nada que se leia.
 * - `unsupported`: o servidor ainda não sabe o que é uma equipa.
 */
export type TeamProblem =
  | 'offline' | 'unsupported' | 'rate_limited' | 'denied'
  | 'no_team' | 'no_member' | 'team_full' | 'still_active'
  /** Só das publicações: já se publicou muito hoje, ou o ficheiro é grande demais. */
  | 'daily_limit' | 'payload_too_large';

export type TeamAnswer = { ok: true; view: TeamView } | { ok: false; problem: TeamProblem };

/** A equipa no servidor. Cada pedido responde com a equipa como ficou. */
export interface TeamPort {
  available(): boolean;
  create(who: TeamCredentials, input: TeamReport & { name: string; nick: string }): Promise<TeamAnswer>;
  join(who: TeamCredentials, input: TeamReport & { code: string; nick: string }): Promise<TeamAnswer>;
  report(who: TeamCredentials, input: TeamReport & { code: string; nick: string }): Promise<TeamAnswer>;
  touch(who: TeamCredentials, input: { code: string; today: DayKey; to: string }): Promise<TeamAnswer>;
  removeMember(who: TeamCredentials, input: { code: string; today: DayKey; target: string }): Promise<TeamAnswer>;
  /** Null quando correu bem. */
  leave(who: TeamCredentials, input: { code: string; today: DayKey }): Promise<TeamProblem | null>;
  /** Deixa ao service worker o que ele precisa para dizer de quem é um toque. */
  remember(who: (TeamCredentials & { code: string }) | null): Promise<void>;
}

/* --- As publicações da equipa ------------------------------------------------ */

export type TeamPass = TeamCredentials & { code: string };
export type PostsAnswer = { ok: true; posts: TeamPost[] } | { ok: false; problem: TeamProblem };

/** O que se publica na equipa. Só quem lá está o consegue ler, ficheiros incluídos. */
export interface PostsPort {
  list(pass: TeamPass): Promise<PostsAnswer>;
  /** Null quando correu bem. Os ficheiros vão antes da publicação que os mostra. */
  upload(pass: TeamPass, id: string, file: Blob): Promise<TeamProblem | null>;
  publish(pass: TeamPass, draft: PostDraft): Promise<PostsAnswer>;
  cheer(pass: TeamPass, input: { author: string; post: string; on: boolean }): Promise<PostsAnswer>;
  remove(pass: TeamPass, post: string): Promise<PostsAnswer>;
  report(pass: TeamPass, input: { author: string; post: string; reason: string }): Promise<TeamProblem | null>;
  file(pass: TeamPass, author: string, id: string): Promise<Blob | null>;
}

/* --- Partilha --------------------------------------------------------------- */

/** `saved`: ficou guardada no telemóvel, sem passar pelo menu de partilha. */
export type ShareOutcome = 'shared' | 'cancelled' | 'saved' | 'failed';

export interface SharePort extends Capability {
  /** Abre o menu do sistema com a imagem. Só funciona dentro de um toque. */
  image(blob: Blob, filename: string): Promise<ShareOutcome>;
  /** Abre o menu do sistema com um texto. False quando não há menu. */
  text(text: string): Promise<boolean>;
  /** Guarda o ficheiro fora da PACE. Nas apps pode abrir o menu, para se escolher onde. */
  save(blob: Blob, filename: string): Promise<ShareOutcome>;
}

/* --- Fotografias do corpo --------------------------------------------------- */

export interface BodyPhoto {
  id: string;
  /** O dia da fotografia, "YYYY-MM-DD". */
  date: string;
  image: Blob;
}

/**
 * As fotografias do corpo vivem à parte de tudo o resto: não entram no snapshot,
 * e por isso não vão para a conta, nem para a cópia de segurança, nem para a IA.
 */
export interface PhotoPort extends Capability {
  list(): Promise<BodyPhoto[]>;
  add(photo: BodyPhoto): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/* --- Os ficheiros da conversa ------------------------------------------------ */

/** O que uma mensagem levou, para as perguntas seguintes o voltarem a levar. */
export interface ChatFiles {
  messageId: string;
  parts: AssistantAttachment[];
  /** Os links que o servidor conseguiu abrir. */
  links: string[];
}

/** Como as fotografias do corpo, vivem fora do snapshot: não vão para a conta nem para a cópia. */
export interface ChatFilesPort {
  list(): Promise<ChatFiles[]>;
  save(files: ChatFiles): Promise<void>;
  remove(messageId: string): Promise<void>;
  clear(): Promise<void>;
}

/* --- The aggregate --------------------------------------------------------- */

/* --- Assistant ------------------------------------------------------------- */

/**
 * De onde vem a resposta do assistente.
 *
 * Da IA, através do Worker da PACE — e só dele, porque a chave da Anthropic
 * nunca sai do backend. Quando não dá, `respond` falha com o motivo. Não há
 * resposta de substituição: o que aparece como resposta foi o modelo a escrever.
 */
export interface AssistantPort extends Capability {
  /** False quando esta cópia da aplicação não tem servidor. */
  isRemote(): boolean;
  /** O nome do motor, para os ecrãs poderem ser honestos sobre o que é. */
  readonly engine: string;
  respond(request: AssistantRequest): Promise<AssistantReply>;
}

export interface AssistantRequest {
  message: string;
  /** O contexto já filtrado pelas autorizações do utilizador. */
  context: CoachContext;
  /**
   * As últimas mensagens da conversa, já reduzidas.
   *
   * Vai só o que a conversa precisa para fazer sentido — nunca o snapshot da
   * aplicação nem nada fora do contexto autorizado.
   */
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  /**
   * As fotografias, os fotogramas de video e os documentos da mensagem.
   *
   * Varios de uma vez: um horario tem duas paginas, um plano vem em tres
   * fotografias. Os dados vao em base64 ja reduzidos pelo cliente — o original
   * de 4 MB da camara nao atravessa a rede.
   */
  attachments?: AssistantAttachment[];
  /** Quantos deles, a contar do primeiro, já vinham de mensagens anteriores. */
  carried?: number;
  /** Os links da mensagem. Quem os abre e o servidor: o browser nao pode. */
  links?: string[];
  /** A semana a resumir. So na Max, e nao gasta perguntas. */
  week?: WeekDigest;
}

/** Uma semana em frases curtas, com os numeros ja somados. Ver domain/week.ts. */
export interface WeekDigest {
  /** "22 – 28 de dezembro". */
  label: string;
  lines: string[];
  /** A semana anterior, para comparar. */
  previous: string[];
}

export interface AssistantAttachment {
  kind: 'image' | 'document' | 'text';
  /** "image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain" ou "text/csv". */
  mediaType: string;
  /** O conteúdo em base64, sem o prefixo "data:". */
  data: string;
  /** O nome do ficheiro — so nos documentos. Fotos e videos seguem sem nome. */
  name?: string | null;
  /** De onde veio: uma foto, um fotograma de um video, ou um ficheiro. */
  origin?: 'photo' | 'video' | 'file' | null;
  /** Num video, qual e o fotograma e quantos ha. */
  frame?: { index: number; of: number } | null;
}

export interface AssistantReply {
  turn: CoachTurn;
  /** Milissegundos gastos, para os ecrãs poderem esperar de forma honesta. */
  elapsedMs: number;
  /** Quem respondeu, para o ecrã poder ser honesto sobre isso. */
  engine?: string;
  /** Verdadeiro quando a resposta veio do backend. */
  remote?: boolean;
  /** As que restam depois desta. Ausente quando não se contam. */
  questions?: Questions;
  /**
   * O que aconteceu a cada link. Ausente quando o servidor ainda não os sabe
   * abrir — e nesse caso a resposta foi escrita sem os ver.
   */
  links?: LinkOutcome[];
}

export type LinkFailure =
  | 'invalid' | 'login' | 'refused' | 'missing' | 'too_large' | 'unsupported' | 'empty' | 'slow'
  | 'unreachable';

export interface LinkOutcome {
  url: string;
  /** Null quando abriu. */
  failure: LinkFailure | null;
}

/* --- Base de dados de alimentos ------------------------------------------- */

/** Um alimento como a PACE o guarda: por 100 g, com nulos onde não se sabe. */
export interface FoodResult {
  barcode: string | null;
  name: string;
  brand: string | null;
  kcalPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  /** O peso de uma porção, quando o rótulo o diz. */
  gramsPerUnit: number | null;
  /** 1 quando os valores do rótulo são por 100 ml, como numa bebida. */
  gramsPerMl: number | null;
}

/** "Esse produto não existe" e "não consegui perguntar" são respostas diferentes. */
export type BarcodeLookup =
  | { kind: 'found'; food: FoodResult }
  | { kind: 'missing' }
  | { kind: 'offline' };

/**
 * De onde vêm os valores de um alimento que a pessoa não quer escrever.
 *
 * `isAvailable` é falso quando não há backend configurado — e aí a aplicação
 * continua a funcionar com o que sempre teve: escrever à mão.
 */
export interface FoodDatabasePort extends Capability {
  /** `null` quando não foi possível perguntar. */
  search(query: string): Promise<FoodResult[] | null>;
  byBarcode(barcode: string): Promise<BarcodeLookup>;
}

/* --- Playlists -------------------------------------------------------------- */

/**
 * O que se sabe de um link de música antes de o pôr a tocar.
 *
 * `blocked` é o Spotify a dizer que, para quem está de fora, aquela playlist
 * não existe: é privada, ou foi apagada. `unknown` é não se ter conseguido
 * perguntar, e nunca se apresenta como recusa.
 */
export type PlaylistCheck =
  | { state: 'ok'; title: string | null }
  | { state: 'blocked' }
  /** Não se sabe se toca aqui. O nome pode saber-se à mesma, quando vem no link. */
  | { state: 'unknown'; title?: string | null };

export interface PlaylistCheckPort {
  check(url: string): Promise<PlaylistCheck>;
}

/* --- Leitor de códigos de barras -------------------------------------------- */

export type ScannerFailure = 'denied' | 'no_camera' | 'failed';

export interface ScannerSession {
  stop(): void;
  /** Liga e desliga a lanterna, nos telemóveis que o deixam fazer. */
  torch: ((on: boolean) => Promise<void>) | null;
}

export interface ScannerPort extends Capability {
  /** Liga a câmara ao vídeo. `onCode` recebe códigos já confirmados. */
  start(
    video: HTMLVideoElement,
    onCode: (code: string) => void,
  ): Promise<ScannerSession | ScannerFailure>;
  /** O código numa fotografia, para quando a câmara ao vivo não dá. */
  fromImage(image: Blob): Promise<string | null>;
}

/* --- Voz ----------------------------------------------------------------- */

/**
 * A voz que guia as sessoes.
 *
 * `unlock` tem de ser chamado dentro de um toque: o iPhone nao deixa uma pagina
 * falar antes disso.
 */
export interface VoicePort {
  supported(): boolean;
  unlock(): void;
  speak(text: string, options?: { interrupt?: boolean }): void;
  cancel(): void;
}

/* --- Licenca ------------------------------------------------------------- */

/** As perguntas a IA que restam, contadas pelo servidor. */
export interface Questions {
  left: number;
  limit: number;
  /** As da IA mais simples, por dia. So na Max. */
  simple?: { left: number; limit: number };
}

/** As duas versoes que se pagam. */
export type Plan = 'premium' | 'max';

/** O que o servidor diz sobre a versao de cada um. `free` e a normal. */
export interface LicenceInfo {
  state: 'trial' | 'paid' | 'lifetime' | 'free' | 'unmanaged';
  plan?: Plan;
  /** O cartao assinado. Ausente na versao normal. */
  card?: string;
  /** Quando acaba: a experiencia, ou uma assinatura cancelada. */
  endsAt?: string | null;
  renewsAt?: string | null;
  /** Se ha uma assinatura que a pessoa possa gerir. */
  canManage?: boolean;
  /** Se a loja esta pronta a vender. */
  canBuy?: boolean;
  canBuyMax?: boolean;
  questions?: Questions;
}

export type RedeemResult =
  | { ok: true; info: LicenceInfo }
  | { ok: false; error: 'invalid' | 'offline' };

/** `paid`: ja esta pago, e nao se abre outro pagamento. */
export type CheckoutResult = { url: string } | 'paid' | 'failed';

/**
 * A porta da assinatura.
 *
 * Nao sabe precos nem cartoes de credito: pergunta o estado, entrega codigos e
 * pede o endereco do pagamento. Quem cobra e a loja, e quem decide e o Worker.
 * A conta, quando ha, vai junto: e ela que leva a assinatura para outro telemovel.
 */
export interface LicencePort {
  /** Se aqui se podem usar codigos de acesso. As lojas nao os deixam nas apps. */
  readonly codes: boolean;
  status(device: string, account: AccountCredentials | null): Promise<LicenceInfo | null>;
  redeem(device: string, code: string): Promise<RedeemResult>;
  checkout(
    device: string, account: AccountCredentials | null, standalone: boolean, plan: Plan,
  ): Promise<CheckoutResult>;
  /** O endereco da pagina onde se muda o cartao ou se cancela. */
  manage(device: string): Promise<string | null>;
}

/* --- Push ---------------------------------------------------------------- */

/** O resultado de ligar o push, com as causas que o ecra precisa de distinguir. */
export type PushState = 'ok' | 'unsupported' | 'denied' | 'not-configured' | 'failed';

/**
 * O que chega com a aplicacao fechada: o lembrete da sequencia e, onde ha quem os
 * envie, os toques da equipa.
 *
 * Separado dos lembretes da agenda porque no site vive noutro sitio: um push
 * precisa de um servidor que o envie. Nas apps agenda-se no telemovel.
 */
export interface PushPort {
  /** Se os toques da equipa tambem chegam com a aplicacao fechada. */
  readonly touches: boolean;
  supported(): boolean;
  /** Os dias da sequencia, para o texto do aviso. Nunca saem do telemovel. */
  rememberStreak(days: number): Promise<void>;
  enable(input: { id: string; time: string; timezone: string }): Promise<PushState>;
  reportDay(input: { id: string; date: string; closed: boolean }): Promise<boolean>;
  disable(id: string): Promise<void>;
}

export interface Platform {
  info: DeviceInfo;
  storage: StoragePort;
  device: DevicePort;
  notifications: NotificationsPort;
  geolocation: GeolocationPort;
  background: BackgroundPort;
  health: HealthPort;
  sensors: SensorPort;
  network: NetworkPort;
  account: AccountPort;
  team: TeamPort;
  posts: PostsPort;
  assistant: AssistantPort;
  foodDatabase: FoodDatabasePort;
  scanner: ScannerPort;
  playlistCheck: PlaylistCheckPort;
  push: PushPort;
  licence: LicencePort;
  voice: VoicePort;
  share: SharePort;
  photos: PhotoPort;
  chatFiles: ChatFilesPort;
}
