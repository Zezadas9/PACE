/**
 * O que um treino tem para mostrar.
 *
 * Uma publicação é um retrato do que ficou registado: o percurso, os músculos, a
 * carga. O que não foi medido não aparece, e nada se arredonda para cima.
 *
 * O percurso vai em forma, e não em sítio: sai daqui um desenho sem coordenadas, e
 * com o princípio e o fim cortados, que é onde as pessoas moram.
 */

import type {
  ActivitySession, ActivityTrackPoint, DayKey, Exercise, MuscleGroup, Workout, WorkoutBlock, WorkoutSession,
} from '../core/types';
import { ACTIVITY_LABELS } from '../core/constants';
import { haversineM, kmSplits, metricsOf } from './activity';
import { moveFor, ZONE_LABELS } from './moves/catalog';
import type { Zone } from './moves/rig';
import { SPORT_LABELS, sportOf, type SportId } from './sport';
import * as training from './training';
import { t } from '../i18n';

export type Muscles = Partial<Record<Zone, number>>;

/** Os pontos do percurso, dentro de um quadrado de 1000 por 1000. */
export type RouteShape = ReadonlyArray<readonly [number, number]>;

export interface Post {
  kind: 'workout' | 'activity';
  sport: SportId;
  title: string;
  date: DayKey;
  durationSec: number | null;
  distanceM: number | null;
  /** Só um dos dois: o ritmo de quem vai a pé, a velocidade de quem pedala. */
  paceSecPerKm: number | null;
  speedKmh: number | null;
  elevationM: number | null;
  /** Os segundos de cada quilómetro. Null no que o GPS não viu, e em tudo quando não há dois. */
  splits: ReadonlyArray<number | null> | null;
  loadKg: number | null;
  sets: number | null;
  reps: number | null;
  muscles: Muscles;
  route: RouteShape | null;
}

/** O que a pessoa pode tirar da publicação. */
export type PostPart = 'route' | 'muscles' | 'load' | 'distance' | 'duration' | 'pace' | 'splits' | 'elevation' | 'sets';

/** O desenho grande ao meio, encostado a um canto, ou só o número. */
export type PostLayout = 'art' | 'corner' | 'number';
/** `none` deixa o fundo transparente; `media` é a primeira fotografia ou vídeo. */
export type PostBackdrop = 'night' | 'color' | 'light' | 'none' | 'media';

/* --- O que se publica na equipa ------------------------------------------------------- */

export const NOTE_MAX = 500;

export interface PostFile { id: string; width: number; height: number }

export interface PostDraft {
  id: string;
  post: Post;
  text: string;
  look: { layout: PostLayout; backdrop: Exclude<PostBackdrop, 'none'> };
  files: PostFile[];
}

export interface TeamPost extends PostDraft {
  at: string;
  by: { id: string; nick: string; me: boolean };
  /** Quem deu força, pela alcunha. */
  cheers: string[];
  /** Eu já dei. */
  cheered: boolean;
}

export const isVideo = (file: Pick<PostFile, 'id'>): boolean => !file.id.endsWith('.jpg');

/* --- Os músculos ------------------------------------------------------------------- */

const GROUP_ZONES: Record<MuscleGroup, readonly Zone[]> = {
  chest: ['chest'],
  back: ['back'],
  legs: ['quads', 'hams', 'glutes'],
  shoulders: ['shoulders'],
  arms: ['biceps', 'triceps'],
  core: ['core'],
  full_body: ['quads', 'back', 'chest', 'core', 'glutes', 'shoulders'],
};
/** O músculo principal conta por inteiro; os que ajudam contam menos. */
const HELP = [1, 0.6, 0.4] as const;
/** Abaixo disto, a cor já não se distingue do resto do corpo. */
const FAINTEST = 0.3;

function zonesOf(exercise: Exercise): ReadonlyArray<readonly [Zone, number]> {
  const move = moveFor(exercise.name, exercise.isBodyweight);
  if (move) return move.figure.zones.map((zone, index) => [zone, HELP[Math.min(index, 2)]!] as const);
  // Um exercício que não se conhece vale pelo que a IA ou a pessoa disseram dele.
  return exercise.muscleGroups.flatMap((group) => GROUP_ZONES[group].map((zone) => [zone, 0.8] as const));
}

/** O que se treinou, de 0 a 1: quem levou mais séries fica com 1. */
export function musclesOf(
  session: WorkoutSession, workout: Workout | null, exercises: readonly Exercise[],
): Muscles {
  const all = workout?.blocks ?? [];
  const main = all.filter((block) => block.section === 'main');
  const blocks = main.length > 0 ? main : all;
  const doneIn = (block: WorkoutBlock): number => (
    training.setsFor(session, block).filter((set) => set.completed).length);
  // "Já fiz este treino" dá-o por feito inteiro, sem marcar séries.
  const whole = session.completed && session.startedAt === null && blocks.every((block) => doneIn(block) === 0);
  const total = new Map<Zone, number>();
  for (const block of blocks) {
    const exercise = exercises.find((candidate) => candidate.id === block.exerciseId);
    const sets = whole ? training.setsFor(session, block).length : doneIn(block);
    if (!exercise || sets === 0) continue;
    for (const [zone, share] of zonesOf(exercise)) total.set(zone, (total.get(zone) ?? 0) + share * sets);
  }
  const most = Math.max(0, ...total.values());
  if (most === 0) return {};
  return Object.fromEntries([...total]
    .sort(([, a], [, b]) => b - a)
    .map(([zone, value]) => [zone, Math.round(Math.max(FAINTEST, value / most) * 100) / 100]));
}

/** As zonas, da que trabalhou mais para a que trabalhou menos. */
export const zonesByWork = (muscles: Muscles): Zone[] => (
  (Object.entries(muscles) as Array<[Zone, number]>).sort(([, a], [, b]) => b - a).map(([zone]) => zone));

/* --- O percurso ---------------------------------------------------------------------- */

/** Quanto se corta em cada ponta, em metros. */
export const HIDDEN_ENDS_M = 200;
const MAX_POINTS = 240;

/** Tira do princípio e do fim o que mostrava onde se mora. */
function trimEnds(track: readonly ActivityTrackPoint[], hideM: number): readonly ActivityTrackPoint[] {
  const steps = track.map((point, index) => (index === 0 ? 0 : haversineM(track[index - 1]!, point)));
  const total = steps.reduce((sum, step) => sum + step, 0);
  // Num percurso curto, cortar sempre 200 metros não deixava nada para ver.
  const hide = Math.min(hideM, total * 0.15);
  let gone = 0;
  return track.filter((_, index) => {
    gone += steps[index]!;
    return gone >= hide && gone <= total - hide;
  });
}

/** O desenho do percurso, sem dizer onde é. Null quando não há percurso que se veja. */
export function routeShape(track: readonly ActivityTrackPoint[], hideM = HIDDEN_ENDS_M): RouteShape | null {
  const kept = hideM > 0 ? trimEnds(track, hideM) : track;
  if (kept.length < 3) return null;
  const every = Math.max(1, (kept.length - 1) / (MAX_POINTS - 1));
  const count = Math.min(kept.length, MAX_POINTS);
  const points = Array.from({ length: count }, (_, index) => (
    kept[Math.min(kept.length - 1, Math.round(index * every))]!));

  const middle = points.reduce((sum, point) => sum + point.lat, 0) / points.length;
  const squeeze = Math.cos((middle * Math.PI) / 180);
  const xs = points.map((point) => point.lon * squeeze);
  // A latitude cresce para norte, e o desenho cresce para baixo.
  const ys = points.map((point) => -point.lat);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const span = Math.max(width, height);
  // Um grau são 111 km: abaixo de 30 metros foi o GPS a tremer no mesmo sítio.
  if (span * 111_000 < 30) return null;
  const put = (value: number, from: number, size: number): number => (
    Math.round(((value - from + (span - size) / 2) / span) * 1000));
  return points.map((_, index) => [put(xs[index]!, left, width), put(ys[index]!, top, height)] as const);
}

/* --- A publicação ------------------------------------------------------------------------ */

/** Um quilómetro sozinho já é o ritmo todo, e mais do que isto não cabe num desenho. */
const MAX_SPLITS = 100;

const positive = (value: number | null | undefined): number | null => (value && value > 0 ? value : null);

export function postOfWorkout(
  session: WorkoutSession, workout: Workout | null, exercises: readonly Exercise[],
): Post {
  const title = workout?.title ?? session.title ?? t('Treino');
  const { setsCompleted } = training.sessionProgress(session, workout);
  return {
    kind: 'workout',
    sport: sportOf(workout ?? { title, type: 'other' }),
    title,
    date: session.date,
    durationSec: positive(session.durationSec),
    distanceM: null,
    paceSecPerKm: null,
    speedKmh: null,
    elevationM: null,
    splits: null,
    loadKg: positive(training.sessionVolumeKg(session, workout)),
    sets: positive(setsCompleted),
    reps: positive(training.sessionReps(session, workout)),
    muscles: musclesOf(session, workout, exercises),
    route: null,
  };
}

export function postOfActivity(session: ActivitySession, sport: SportId, hideM = HIDDEN_ENDS_M): Post {
  const metrics = metricsOf(session);
  const splits = metrics.paceMode === 'pace' ? kmSplits(session) : [];
  return {
    kind: 'activity',
    sport,
    title: ACTIVITY_LABELS[session.type],
    date: session.date,
    durationSec: positive(metrics.durationSec),
    distanceM: positive(metrics.distanceM),
    paceSecPerKm: metrics.paceMode === 'pace' && metrics.distanceM ? positive(metrics.paceSecPerKm) : null,
    speedKmh: metrics.paceMode === 'speed' && metrics.distanceM ? positive(metrics.speedKmh) : null,
    elevationM: positive(metrics.elevationGainM),
    splits: splits.length >= 2 && splits.length <= MAX_SPLITS ? splits : null,
    loadKg: null,
    sets: null,
    reps: null,
    muscles: {},
    route: routeShape(session.track, hideM),
  };
}

/** O que esta publicação tem, e que se pode mostrar ou esconder. */
export function partsOf(post: Post): PostPart[] {
  const has: Record<PostPart, boolean> = {
    route: post.route !== null,
    muscles: Object.keys(post.muscles).length > 0,
    load: post.loadKg !== null,
    distance: post.distanceM !== null,
    duration: post.durationSec !== null,
    pace: post.paceSecPerKm !== null || post.speedKmh !== null,
    splits: post.splits !== null,
    elevation: post.elevationM !== null,
    sets: post.sets !== null,
  };
  return (Object.keys(has) as PostPart[]).filter((part) => has[part]);
}

/** A mesma publicação, sem o que se escondeu. O que se esconde não sai do telemóvel. */
export function without(post: Post, hidden: ReadonlySet<PostPart>): Post {
  const drop = <T, E>(part: PostPart, value: T, empty: E): T | E => (hidden.has(part) ? empty : value);
  return {
    ...post,
    route: drop('route', post.route, null),
    muscles: drop('muscles', post.muscles, {}),
    loadKg: drop('load', post.loadKg, null),
    distanceM: drop('distance', post.distanceM, null),
    durationSec: drop('duration', post.durationSec, null),
    paceSecPerKm: drop('pace', post.paceSecPerKm, null),
    speedKmh: drop('pace', post.speedKmh, null),
    splits: drop('splits', post.splits, null),
    elevationM: drop('elevation', post.elevationM, null),
    sets: drop('sets', post.sets, null),
    reps: drop('sets', post.reps, null),
  };
}

/* --- O que chega do servidor ------------------------------------------------------------------ */

const LAYOUTS: ReadonlySet<unknown> = new Set<PostLayout>(['art', 'corner', 'number']);
const BACKDROPS: ReadonlySet<unknown> = new Set<PostBackdrop>(['night', 'color', 'light', 'media']);

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const numberOf = (value: unknown): number | null => (typeof value === 'number' && value >= 0 ? value : null);
const record = (value: unknown): Record<string, unknown> => (
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {});

/** Uma publicação da equipa, ou null quando não se percebe o que veio. */
export function readTeamPost(raw: unknown): TeamPost | null {
  const entry = record(raw);
  const post = record(entry.post);
  const [by, look] = [record(entry.by), record(entry.look)];
  if (!textOf(entry.id) || !textOf(entry.at) || !textOf(by.id) || !textOf(post.title) || !textOf(post.date)) return null;
  const muscles = Object.entries(record(post.muscles))
    .filter(([zone, share]) => zone in ZONE_LABELS && typeof share === 'number');
  const route = Array.isArray(post.route) && post.route.length > 1
    && post.route.every((point) => Array.isArray(point) && point.length === 2 && point.every((at) => typeof at === 'number'))
    ? post.route as unknown as RouteShape : null;
  const splits = Array.isArray(post.splits) && post.splits.length >= 2 && post.splits.length <= MAX_SPLITS
    ? post.splits.map(numberOf) : null;
  const files = (Array.isArray(entry.files) ? entry.files : []).map(record)
    .filter((file) => textOf(file.id) !== '')
    .map((file) => ({ id: textOf(file.id), width: numberOf(file.width) || 1, height: numberOf(file.height) || 1 }));
  return {
    id: textOf(entry.id),
    at: textOf(entry.at),
    text: textOf(entry.text),
    by: { id: textOf(by.id), nick: textOf(by.nick), me: by.me === true },
    cheers: (Array.isArray(entry.cheers) ? entry.cheers : []).map(textOf).filter(Boolean),
    cheered: entry.cheered === true,
    files,
    look: {
      layout: LAYOUTS.has(look.layout) ? look.layout as PostLayout : 'art',
      backdrop: BACKDROPS.has(look.backdrop) && (look.backdrop !== 'media' || files.length > 0)
        ? look.backdrop as TeamPost['look']['backdrop'] : 'night',
    },
    post: {
      kind: post.kind === 'activity' ? 'activity' : 'workout',
      // Um desporto que esta versão ainda não conhece.
      sport: textOf(post.sport) in SPORT_LABELS ? post.sport as SportId : 'generic',
      title: textOf(post.title),
      date: textOf(post.date),
      durationSec: numberOf(post.durationSec),
      distanceM: numberOf(post.distanceM),
      paceSecPerKm: numberOf(post.paceSecPerKm),
      speedKmh: numberOf(post.speedKmh),
      elevationM: numberOf(post.elevationM),
      splits,
      loadKg: numberOf(post.loadKg),
      sets: numberOf(post.sets),
      reps: numberOf(post.reps),
      muscles: Object.fromEntries(muscles) as Muscles,
      route,
    },
  };
}

/* --- Uma ideia do peso --------------------------------------------------------------------- */

/** Pesos habituais, por cima: só se diz "mais do que" quando é mesmo mais. */
const HEAVY: ReadonlyArray<readonly [number, string]> = [
  [150, t('Mais do que costuma pesar um panda')],
  [300, t('Mais do que costuma pesar um leão')],
  [550, t('Mais do que costuma pesar um piano de cauda')],
  [700, t('Mais do que costuma pesar um cavalo')],
  [1300, t('Mais do que costuma pesar um carro pequeno')],
  [2000, t('Mais do que costuma pesar um hipopótamo')],
  [2600, t('Mais do que costuma pesar um rinoceronte')],
  [7000, t('Mais do que costuma pesar um elefante')],
  [14000, t('Mais do que costuma pesar um autocarro')],
];

export function heavierThan(loadKg: number | null): string | null {
  if (loadKg === null) return null;
  return [...HEAVY].reverse().find(([weight]) => loadKg >= weight)?.[1] ?? null;
}
