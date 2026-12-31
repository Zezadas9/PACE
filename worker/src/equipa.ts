/**
 * A Equipa PACE: 2 a 6 pessoas com uma chama e uma viagem em comum.
 *
 * O que cada pessoa entrega é uma alcunha e, por dia, um número de metros. Um
 * dia com um número (mesmo zero) é um dia em que fez alguma coisa; um dia que
 * não vem é um dia parado. Peso, refeições, percursos e o que se fez não chegam
 * aqui, e por isso também não chegam aos outros.
 *
 * Aos outros mostra-se menos ainda: a alcunha, os quilómetros ao todo e se já
 * fez alguma coisa hoje. O dia a dia fica no servidor, só para a conta da chama.
 *
 * Cada pessoa tem a sua chave no KV, e só ela a escreve. Se a equipa fosse um
 * registo só, dois telemóveis ao mesmo tempo apagavam o dia um do outro.
 */

import { z } from 'zod';
import { clientIp, fail, json } from './http';
import { readJson, writeJson, type KvStore } from './kv';
import { sendPush, type PushEnv, type PushRecord } from './push';
import { overDailyLimit, sha256 } from './uso';

export const MAX_MEMBERS = 6;
/** Equipas novas por dia, por rede. */
export const MAX_NEW_TEAMS = 10;
/** Quantos dias para trás uma pessoa ainda pode corrigir. */
export const REPORT_DAYS = 14;
/** Ao fim destes dias parada, uma pessoa fica em pausa e já não trava a chama. */
export const PAUSE_AFTER = 3;
/** Só se tira da equipa quem não dá notícias há mais do que isto. */
export const REMOVE_AFTER = 14;
/** A mesma folga da chama de cada um: uma por cada sete dias, e no máximo duas. */
export const DAYS_PER_REST = 7;
export const MAX_REST_DAYS = 2;

/** Ninguém faz mais do que isto num dia a pé, a correr ou de bicicleta. */
const MAX_METRES_PER_DAY = 300_000;
/** Depois disto o passado fica fechado: a chama guarda-se feita, e os dias somam-se. */
const SETTLE_AFTER = 45;
const SETTLE_EVERY = 15;

/**
 * As viagens, pela ordem em que se seguem, e quanto tem cada uma.
 *
 * O mapa e as paragens vivem na aplicação, em `src/domain/trips.ts`. Um teste
 * compara as duas listas.
 */
export const TRIPS: ReadonlyArray<readonly [string, number]> = [
  ['costa', 100811],
  ['algarve', 143895],
  ['santiago', 195753],
  ['lisboa-porto', 296535],
  ['paris', 1531590],
];

export interface EquipaEnv extends PushEnv {
  PUSH?: KvStore;
}

/* --- O que fica guardado ---------------------------------------------------------- */

interface FlameState { run: number; best: number; rest: number }

export interface Team {
  name: string;
  createdOn: string;
  members: string[];
  /** A viagem que está a decorrer, e quantos metros já havia quando começou. */
  trip: { id: string; startsAt: number };
  finished: Array<{ id: string; on: string }>;
  /** Os metros de quem saiu: a viagem não anda para trás. */
  gone: number;
  /** A chama até este dia, inclusive. O que vem antes já não se recalcula. */
  mark: (FlameState & { on: string }) | null;
}

export interface Member {
  nick: string;
  /** O resumo da senha. A senha nunca fica guardada. */
  seal: string;
  since: string;
  /** Os metros dos dias que já foram somados. */
  base: number;
  days: Record<string, number>;
  push: string | null;
  /** O último dia em que o telemóvel desta pessoa deu notícias. */
  seen: string;
}

/** Quem deu um toque a esta pessoa, e quando. */
type Touches = Record<string, { day: string; at: string }>;

const TEAM = 'equipa:';
const MEMBER = 'membro:';
const TOUCHES = 'toques:';
const TOUCH_TTL = 3 * 24 * 3600;

/* --- Dias -------------------------------------------------------------------------- */

const DAY_MS = 86_400_000;

export function addDays(day: string, amount: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10);
}

/** Um dia que existe, e que pode ser hoje em algum sítio do mundo. */
function plausibleToday(day: string, now: Date): boolean {
  const time = Date.parse(`${day}T12:00:00Z`);
  return !Number.isNaN(time) && addDays(day, 0) === day && Math.abs(time - now.getTime()) < 2 * DAY_MS;
}

/* --- A chama da equipa -------------------------------------------------------------- */

interface Person { since: string; days: Record<string, number> }

const did = (person: Person, day: string): boolean => person.days[day] !== undefined;

/** Em pausa: nada nos últimos dias, e já não entrou agora. */
export function isPaused(person: Person, day: string): boolean {
  if (person.since >= addDays(day, -PAUSE_AFTER)) return false;
  for (let back = 1; back <= PAUSE_AFTER; back += 1) {
    if (did(person, addDays(day, -back))) return false;
  }
  return true;
}

/**
 * Um dia da equipa.
 *
 * `kept`: todos os que contavam fizeram alguma coisa, e foram pelo menos dois.
 * Quem entrou nesse dia ajuda e não trava. `neutral`: não havia dois a contar,
 * e a chama fica como estava.
 */
export function teamDay(people: Person[], day: string): 'kept' | 'missed' | 'neutral' {
  const here = people.filter((person) => person.since <= day);
  const expected = here.filter((person) => person.since < day && !isPaused(person, day));
  if (here.filter((person) => did(person, day)).length >= 2
    && expected.every((person) => did(person, day))) return 'kept';
  return expected.length < 2 ? 'neutral' : 'missed';
}

/** A chama até `until`, inclusive. O dia de hoje soma, mas nunca parte. */
export function flameUntil(
  team: Pick<Team, 'createdOn' | 'mark'>, people: Person[], until: string, today: string,
): FlameState {
  let { run, best, rest } = team.mark ?? { run: 0, best: 0, rest: 0 };
  let day = team.mark ? addDays(team.mark.on, 1) : team.createdOn;
  while (day <= until) {
    const verdict = teamDay(people, day);
    if (verdict === 'kept') {
      run += 1;
      best = Math.max(best, run);
      if (run % DAYS_PER_REST === 0) rest = Math.min(MAX_REST_DAYS, rest + 1);
    } else if (verdict === 'missed' && day < today) {
      if (run > 0 && rest > 0) rest -= 1;
      else { run = 0; rest = 0; }
    }
    day = addDays(day, 1);
  }
  return { run, best, rest };
}

/* --- A viagem ----------------------------------------------------------------------- */

export function metresOf(member: Pick<Member, 'base' | 'days'>): number {
  return member.base + Object.values(member.days).reduce((sum, metres) => sum + metres, 0);
}

function totalOf(team: Team, members: Member[]): number {
  return team.gone + members.reduce((sum, member) => sum + metresOf(member), 0);
}

/** Fecha as viagens que já chegaram ao fim. Os metros a mais passam para a seguinte. */
export function advance(team: Team, total: number, today: string): Team {
  let { trip, finished } = team;
  for (let guard = 0; guard < 20; guard += 1) {
    const at = TRIPS.findIndex(([id]) => id === trip.id);
    const length = TRIPS[at]?.[1];
    if (!length || total - trip.startsAt < length) break;
    finished = [...finished, { id: trip.id, on: today }].slice(-50);
    trip = { id: TRIPS[(at + 1) % TRIPS.length]![0], startsAt: trip.startsAt + length };
  }
  return trip === team.trip ? team : { ...team, trip, finished };
}

/* --- O que chega -------------------------------------------------------------------- */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Sem caracteres de controlo nem espaços a mais: isto aparece no ecrã dos outros. */
const label = (max: number): z.ZodType<string, string> => z.string().max(200).transform((text) => (
  text.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, (char) => (char === '\u200d' ? char : ' '))
    .replace(/\s+/g, ' ').trim()))
  .pipe(z.string().min(1).refine((text) => [...text].length <= max));

const who = z.object({
  member: z.string().regex(/^[0-9a-f]{16}$/),
  token: z.string().regex(/^[0-9a-f]{64}$/),
});
/** Sem I, L, O nem U, como o código da conta. */
const code = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{8}$/);
const report = z.object({
  today: day,
  /** Os dias em que se fez alguma coisa, com os metros. Os que faltam estão parados. */
  days: z.record(day, z.number().min(0).max(MAX_METRES_PER_DAY)),
  push: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).nullable().default(null),
});
const nick = label(20);
const trip = z.string().refine((id) => TRIPS.some(([known]) => known === id));

const SCHEMAS = {
  criar: who.extend({ ...report.shape, nick, name: label(30), trip }),
  entrar: who.extend({ ...report.shape, code, nick }),
  dia: who.extend({ ...report.shape, code, nick: nick.optional() }),
  viagem: who.extend({ code, today: day, trip }),
  toque: who.extend({ code, today: day, to: z.string().regex(/^[0-9a-f]{16}$/) }),
  tirar: who.extend({ code, today: day, target: z.string().regex(/^[0-9a-f]{16}$/) }),
  sair: who.extend({ code, today: day }),
  toques: who.extend({ code }),
};

const MAX_BODY = 8192;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Quarenta bits ao acaso: não se adivinha, e ainda se dita pelo telefone. */
function newCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => ALPHABET[byte % 32]).join('');
}

/** Os últimos dias são os que vieram agora; os de trás ficam como estavam. */
function merged(member: Member, input: z.infer<typeof report>): Member {
  const from = addDays(input.today, -(REPORT_DAYS - 1));
  const recent = Object.entries(input.days)
    .filter(([on]) => on >= from && on <= input.today && on >= member.since)
    .map(([on, metres]) => [on, Math.round(metres)] as const);
  const before = Object.entries(member.days).filter(([on]) => on < from);
  return {
    ...member,
    days: Object.fromEntries([...before, ...recent].sort(([a], [b]) => a.localeCompare(b))),
    push: input.push,
    seen: input.today > member.seen ? input.today : member.seen,
  };
}

/* --- Os pedidos --------------------------------------------------------------------- */

type People = Map<string, Member>;

async function readPeople(store: KvStore, id: string, team: Team): Promise<People> {
  const found = await Promise.all(team.members.map(async (member) => (
    [member, await readJson<Member>(store, `${MEMBER}${id}:${member}`)] as const)));
  return new Map(found.filter((entry): entry is [string, Member] => entry[1] !== null));
}

/** O que uma pessoa da equipa pode ver. É aqui que se decide o que fica de fora. */
async function view(
  store: KvStore, id: string, team: Team, people: People, me: string, today: string,
): Promise<unknown> {
  const touches = new Map(await Promise.all([...people.keys()].map(async (member) => (
    [member, await readJson<Touches>(store, `${TOUCHES}${id}:${member}`) ?? {}] as const))));
  const all = [...people.values()];
  const flame = flameUntil(team, all, today, today);
  const mine = touches.get(me) ?? {};
  return {
    code: id,
    name: team.name,
    flame: { days: flame.run, best: flame.best, rest: flame.rest, today: teamDay(all, today) === 'kept' },
    members: [...people].map(([member, person]) => ({
      id: member,
      nick: person.nick,
      me: member === me,
      metres: metresOf(person),
      done: did(person, today),
      paused: isPaused(person, today) && !did(person, today),
      touched: touches.get(member)?.[me]?.day === today,
      removable: member !== me && person.seen < addDays(today, -REMOVE_AFTER),
    })),
    trip: { id: team.trip.id, metres: Math.max(0, totalOf(team, all) - team.trip.startsAt) },
    finished: team.finished,
    touches: Object.entries(mine)
      .filter(([from, touch]) => touch.day === today && people.has(from))
      .map(([from, touch]) => ({ nick: people.get(from)!.nick, at: touch.at })),
  };
}

/** Fecha o passado: a chama fica feita até ali, e quem sai já não a muda. */
function settled(team: Team, people: People, on: string, today: string): Team {
  if (on < team.createdOn || (team.mark && on <= team.mark.on)) return team;
  return { ...team, mark: { ...flameUntil(team, [...people.values()], on, today), on } };
}

async function drop(
  store: KvStore, id: string, team: Team, people: People, member: string, today: string,
): Promise<Team | null> {
  const left = people.get(member);
  // Guarda-se a chama com esta pessoa ainda lá dentro. Os últimos dias falhados
  // ficam por fechar: pode ser só um telemóvel que ainda não deu notícias.
  let on = addDays(today, -1);
  for (let back = 0; back < REPORT_DAYS && teamDay([...people.values()], on) === 'missed'; back += 1) {
    on = addDays(on, -1);
  }
  const closed = settled(team, people, on, today);
  const next: Team = {
    ...closed,
    members: team.members.filter((other) => other !== member),
    gone: team.gone + (left ? metresOf(left) : 0),
  };
  await store.delete(`${MEMBER}${id}:${member}`);
  await store.delete(`${TOUCHES}${id}:${member}`);
  people.delete(member);
  if (next.members.length === 0) {
    await store.delete(TEAM + id);
    return null;
  }
  await writeJson(store, TEAM + id, next);
  return next;
}

export async function handleEquipa(
  request: Request,
  url: URL,
  env: EquipaEnv,
  cors: Record<string, string>,
  now = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') return fail('method_not_allowed', 405, cors);
  const store = env.PUSH;
  if (!store) return fail('not_configured', 503, cors);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('payload_too_large', 413, cors);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('invalid_json', 400, cors);
  }
  const path = url.pathname.slice('/api/equipa/'.length);
  if (!Object.hasOwn(SCHEMAS, path)) return fail('not_found', 404, cors);

  if (path === 'criar') {
    const parsed = SCHEMAS.criar.safeParse(body);
    if (!parsed.success || !plausibleToday(parsed.data.today, now)) return fail('invalid_request', 400, cors);
    const input = parsed.data;
    if (await overDailyLimit(store, `equipa:${clientIp(request)}`, MAX_NEW_TEAMS, now)) {
      return fail('rate_limited', 429, cors);
    }
    const id = newCode();
    const team: Team = {
      name: input.name, createdOn: input.today, members: [input.member],
      trip: { id: input.trip, startsAt: 0 }, finished: [], gone: 0, mark: null,
    };
    const member = merged(await stranger(input), input);
    await writeJson(store, `${MEMBER}${id}:${input.member}`, member);
    await writeJson(store, TEAM + id, team);
    return json(await view(store, id, team, new Map([[input.member, member]]), input.member, input.today), 200, cors);
  }

  const base = who.extend({ code }).safeParse(body);
  if (!base.success) return fail('invalid_request', 400, cors);
  const { code: id, member: me, token } = base.data;
  let team = await readJson<Team>(store, TEAM + id);
  if (!team) return fail('no_team', 404, cors);

  if (path === 'entrar') {
    const parsed = SCHEMAS.entrar.safeParse(body);
    if (!parsed.success || !plausibleToday(parsed.data.today, now)) return fail('invalid_request', 400, cors);
    const input = parsed.data;
    const known = await readJson<Member>(store, `${MEMBER}${id}:${me}`);
    if (known && known.seal !== await sha256(token)) return fail('denied', 403, cors);
    if (!team.members.includes(me)) {
      if (team.members.length >= MAX_MEMBERS) return fail('team_full', 409, cors);
      team = { ...team, members: [...team.members, me] };
      await writeJson(store, TEAM + id, team);
    }
    const member = merged({ ...known ?? await stranger(input), nick: input.nick }, input);
    await writeJson(store, `${MEMBER}${id}:${me}`, member);
    const people = await readPeople(store, id, team);
    people.set(me, member);
    return json(await view(store, id, team, people, me, input.today), 200, cors);
  }

  const mine = await readJson<Member>(store, `${MEMBER}${id}:${me}`);
  if (!mine) return fail('no_member', 404, cors);
  if (mine.seal !== await sha256(token)) return fail('denied', 403, cors);

  // Os avisos que esperam por esta pessoa. É o service worker que os pede.
  if (path === 'toques') {
    const waiting = await readJson<Touches>(store, `${TOUCHES}${id}:${me}`) ?? {};
    const people = await readPeople(store, id, team);
    return json({
      team: team.name,
      touches: Object.entries(waiting)
        .filter(([from]) => people.has(from))
        .map(([from, { at }]) => ({ nick: people.get(from)!.nick, at })),
    }, 200, cors);
  }

  // Duas pessoas a entrar ao mesmo tempo podem apagar uma da lista. O registo
  // dela continua cá, e volta à lista na vez seguinte em que der notícias.
  let changed = false;
  if (!team.members.includes(me)) {
    if (team.members.length >= MAX_MEMBERS) return fail('team_full', 409, cors);
    team = { ...team, members: [...team.members, me] };
    changed = true;
  }
  const people = await readPeople(store, id, team);
  people.set(me, mine);

  const schema = SCHEMAS[path as Exclude<keyof typeof SCHEMAS, 'criar' | 'entrar' | 'toques'>];
  const parsed = schema.safeParse(body);
  if (!parsed.success || !plausibleToday(parsed.data.today, now)) return fail('invalid_request', 400, cors);
  const { today } = parsed.data;

  switch (path) {
    case 'dia': {
      const input = parsed.data as z.infer<typeof SCHEMAS.dia>;
      let next = merged({ ...mine, nick: input.nick ?? mine.nick }, input);

      const settle = addDays(today, -SETTLE_AFTER);
      people.set(me, next);
      if (settle >= addDays(team.mark?.on ?? team.createdOn, SETTLE_EVERY)) {
        team = settled(team, people, settle, today);
        changed = true;
      }
      // Os dias já fechados viram uma soma. Ficam três a mais, para se saber quem
      // estava em pausa no primeiro dia que ainda se conta.
      const keep = team.mark ? addDays(team.mark.on, -PAUSE_AFTER) : null;
      if (keep) {
        const old = Object.entries(next.days).filter(([on]) => on < keep);
        if (old.length > 0) {
          next = {
            ...next,
            base: next.base + old.reduce((sum, [, metres]) => sum + metres, 0),
            days: Object.fromEntries(Object.entries(next.days).filter(([on]) => on >= keep)),
          };
          people.set(me, next);
        }
      }

      const moved = advance(team, totalOf(team, [...people.values()]), today);
      if (changed || moved !== team) await writeJson(store, TEAM + id, moved);
      team = moved;
      // O plano gratuito do KV conta as escritas: só se escreve o que mudou.
      if (JSON.stringify(next) !== JSON.stringify(mine)) {
        await writeJson(store, `${MEMBER}${id}:${me}`, next);
      }
      break;
    }

    case 'viagem': {
      const { trip: chosen } = parsed.data as z.infer<typeof SCHEMAS.viagem>;
      // Mudar de ideias não apaga o que já se andou.
      if (chosen !== team.trip.id) {
        team = advance({ ...team, trip: { ...team.trip, id: chosen } }, totalOf(team, [...people.values()]), today);
        await writeJson(store, TEAM + id, team);
      }
      break;
    }

    case 'toque': {
      const { to } = parsed.data as z.infer<typeof SCHEMAS.toque>;
      const person = people.get(to);
      if (!person || to === me) return fail('no_member', 404, cors);
      const key = `${TOUCHES}${id}:${to}`;
      const touches = await readJson<Touches>(store, key) ?? {};
      // Um por dia, de cada pessoa, e só a quem falta. Mais do que isso é ruído.
      if (!did(person, today) && touches[me]?.day !== today) {
        await store.put(key, JSON.stringify({ ...touches, [me]: { day: today, at: now.toISOString() } }), {
          expirationTtl: TOUCH_TTL,
        });
        await ring(store, env, person, now, fetcher);
      }
      break;
    }

    case 'tirar': {
      const { target } = parsed.data as z.infer<typeof SCHEMAS.tirar>;
      const person = people.get(target);
      if (person && (target === me || person.seen >= addDays(today, -REMOVE_AFTER))) {
        return fail('still_active', 409, cors);
      }
      team = await drop(store, id, team, people, target, today) ?? team;
      break;
    }

    default: {
      await drop(store, id, team, people, me, today);
      return json({ ok: true }, 200, cors);
    }
  }

  return json(await view(store, id, team, people, me, today), 200, cors);
}

async function stranger(input: { nick: string; token: string; today: string }): Promise<Member> {
  return {
    nick: input.nick, seal: await sha256(input.token), since: input.today,
    base: 0, days: {}, push: null, seen: input.today,
  };
}

/** O push vai vazio, como o do lembrete. Quem escreve o aviso é o telemóvel. */
async function ring(
  store: KvStore, env: EquipaEnv, person: Member, now: Date, fetcher: typeof fetch,
): Promise<void> {
  if (!person.push || !env.VAPID_PRIVATE_KEY?.trim() || !env.VAPID_PUBLIC_KEY?.trim()) return;
  const record = await readJson<PushRecord>(store, `sub:${person.push}`);
  if (!record) return;
  // Sem push, o toque continua à espera na aplicação.
  await sendPush(record.endpoint, env, now, fetcher).catch(() => 0);
}
