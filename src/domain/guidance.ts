/**
 * PACE — o que a voz diz durante uma sessão, e quando.
 *
 * Uma corrida do plano é uma sequência de fases: aquecer, correr, recuperar,
 * correr outra vez, arrefecer. Cada fase tem uma frase para o seu início, e
 * algumas têm mais uma perto do fim. Este ficheiro constrói essa sequência e
 * responde a duas perguntas: "em que fase estou?" e "o que há para dizer entre
 * o segundo X e o segundo Y?".
 *
 * Puro de propósito. Não sabe o que é uma voz, um relógio ou um ecrã — por isso
 * testa-se sem nenhum dos três, e é o mesmo no browser e na versão nativa.
 *
 * As frases são curtas e dizem o que fazer, não o que está a acontecer: quem
 * está a correr não quer ouvir "entraste na fase dois", quer ouvir "corre".
 */

import type { RunPlanSession } from '../core/types';
import { comma, t } from '../i18n';

export type PhaseKind = 'warmup' | 'run' | 'walk' | 'cooldown' | 'free';

export interface GuidePhase {
  kind: PhaseKind;
  /** Segundos; null numa fase aberta — correr uma distância ao próprio ritmo. */
  durationSec: number | null;
  /** A série em que se está, e quantas há. Null fora das séries. */
  series: number | null;
  seriesTotal: number | null;
  /** O que o ecrã mostra. */
  label: string;
  /** O que a voz diz quando a fase começa. */
  cue: string;
  /** Uma frase perto do fim, a `secondsBeforeEnd` segundos de acabar. */
  reminder?: { secondsBeforeEnd: number; text: string } | null;
}

export const WARMUP_SEC = 5 * 60;
export const COOLDOWN_SEC = 5 * 60;

/** Aviso de fim de fase: dez segundos antes, e só em fases que o justifiquem. */
const COUNTDOWN_SEC = 10;
const COUNTDOWN_MIN_PHASE = 45;

export const RUN_DONE_CUE = t('Sessão feita. Muito bem! Carrega em terminar para a guardar.');
export const WORKOUT_DONE_CUE = t('Treino completo. Bom trabalho!');

/* --- Números ditos em voz alta ---------------------------------------------------- */

const decimal = (value: number): string =>
  comma(String(Math.round(value * 10) / 10));

/**
 * Uma duração como se diz, e não como se escreve.
 *
 * "1 minuto e meio" e não "90 segundos", nem "1:30": é assim que um treinador
 * fala, e é o que se percebe a meio de uma corrida com o coração a 160.
 */
export function spokenDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const min = Math.floor(sec / 60);
  const rest = sec % 60;
  const minutos = (n: number): string => (n === 1 ? t('1 minuto') : t('{0} minutos', n));

  if (min === 0) return rest === 1 ? t('1 segundo') : t('{0} segundos', rest);
  if (rest === 0) return minutos(min);
  if (rest === 30) return t('{0} e meio', minutos(min));
  return t('{0} e {1} segundos', minutos(min), rest);
}

export function spokenDistance(metres: number, unit: 'km' | 'mi'): string {
  const value = metres / (unit === 'mi' ? 1609.344 : 1000);
  const rounded = Math.round(value * 10) / 10;
  if (unit === 'mi') return rounded === 1 ? t('1 milha') : t('{0} milhas', decimal(rounded));
  return rounded === 1 ? t('1 quilómetro') : t('{0} quilómetros', decimal(rounded));
}

/* --- A corrida -------------------------------------------------------------------- */

type PlanSessionLike = Pick<RunPlanSession, 'kind' | 'segments' | 'targetDistanceM'>;

/**
 * As fases de uma sessão do plano de corrida.
 *
 * Nas sessões por intervalos, o aquecimento já diz quantas séries vêm e de que
 * são feitas — e repete-o um minuto antes de acabar, que é quando a pessoa
 * precisa de se lembrar. Depois da última série não há recuperação: o
 * arrefecimento é essa recuperação, e duas caminhadas seguidas com nomes
 * diferentes só baralhavam.
 *
 * Nas sessões por distância, a corrida é uma fase aberta. O que a fecha é a
 * distância, e isso só o GPS sabe — ver `distanceCues`.
 */
export function runGuide(session: PlanSessionLike, unit: 'km' | 'mi' = 'km'): GuidePhase[] {
  if (session.kind === 'rest') return [];
  const segment = session.segments[0];

  if (session.kind === 'walk_run' && segment && segment.repeats > 0) {
    const { runSec, walkSec, repeats } = segment;
    const correr = spokenDuration(runSec);
    const caminhar = spokenDuration(walkSec);
    const series = repeats === 1 ? t('1 série') : t('{0} séries', repeats);

    const phases: GuidePhase[] = [{
      kind: 'warmup',
      durationSec: WARMUP_SEC,
      series: null,
      seriesTotal: repeats,
      label: t('Aquecimento'),
      cue: t('Vamos aquecer: {0} a caminhar, sem correr. Hoje vais fazer {1}. Cada série é {2} a correr e {3} a caminhar.', spokenDuration(WARMUP_SEC), series, correr, caminhar),
      reminder: {
        secondsBeforeEnd: 60,
        text: t('Falta 1 minuto de aquecimento. A seguir vêm {0}: {1} a correr, {2} a caminhar.', series, correr, caminhar),
      },
    }];

    for (let serie = 1; serie <= repeats; serie += 1) {
      phases.push({
        kind: 'run',
        durationSec: runSec,
        series: serie,
        seriesTotal: repeats,
        label: t('A correr'),
        cue: t('Série {0} de {1}. Corre durante {2}.', serie, repeats, correr),
      });
      if (serie < repeats) {
        phases.push({
          kind: 'walk',
          durationSec: walkSec,
          series: serie,
          seriesTotal: repeats,
          label: t('A recuperar'),
          cue: t('Abranda. Caminha durante {0}.', caminhar),
        });
      }
    }

    phases.push({
      kind: 'cooldown',
      durationSec: COOLDOWN_SEC,
      series: null,
      seriesTotal: repeats,
      label: t('Arrefecimento'),
      cue: t('Última série feita! Agora {0} a caminhar para arrefecer.', spokenDuration(COOLDOWN_SEC)),
    });
    return phases;
  }

  const distancia = session.targetDistanceM != null
    ? spokenDistance(session.targetDistanceM, unit)
    : null;

  return [
    {
      kind: 'warmup',
      durationSec: WARMUP_SEC,
      series: null,
      seriesTotal: null,
      label: t('Aquecimento'),
      cue: t('Vamos aquecer: {0} a caminhar.{1}', spokenDuration(WARMUP_SEC), distancia ? t(' Depois vais correr {0}, a um ritmo em que consigas falar.', distancia) : ''),
      reminder: { secondsBeforeEnd: 60, text: t('Falta 1 minuto de aquecimento.') },
    },
    {
      kind: 'free',
      durationSec: null,
      series: null,
      seriesTotal: null,
      label: t('A correr'),
      cue: distancia
        ? t('Começa a correr. São {0}, ao teu ritmo.', distancia)
        : t('Começa a correr, ao teu ritmo.'),
    },
  ];
}

export interface GuideState {
  index: number;
  phase: GuidePhase;
  next: GuidePhase | null;
  elapsedInPhase: number;
  /** Null numa fase aberta. */
  remainingInPhase: number | null;
  /** Todas as fases com tempo marcado acabaram. */
  done: boolean;
}

/** Em que fase se está, ao fim de `elapsed` segundos. */
export function stateAt(phases: GuidePhase[], elapsed: number): GuideState | null {
  if (phases.length === 0) return null;

  let start = 0;
  for (let index = 0; index < phases.length; index += 1) {
    const phase = phases[index]!;
    if (phase.durationSec == null || elapsed < start + phase.durationSec) {
      return {
        index,
        phase,
        next: phases[index + 1] ?? null,
        elapsedInPhase: Math.max(0, elapsed - start),
        remainingInPhase: phase.durationSec == null ? null : start + phase.durationSec - elapsed,
        done: false,
      };
    }
    start += phase.durationSec;
  }

  const last = phases[phases.length - 1]!;
  return {
    index: phases.length - 1,
    phase: last,
    next: null,
    elapsedInPhase: last.durationSec ?? 0,
    remainingInPhase: 0,
    done: true,
  };
}

/**
 * O que há para dizer entre o segundo `before` (exclusive) e `after` (inclusive).
 *
 * Por ordem. Quem chama decide o que fazer quando há muitas — o que acontece
 * quando a aplicação volta de segundo plano e o relógio saltou minutos.
 * Para ouvir a primeira frase de todas, chama-se com `before` a -1.
 */
export function cuesBetween(phases: GuidePhase[], before: number, after: number): string[] {
  const cues: string[] = [];
  let start = 0;

  for (const phase of phases) {
    if (start > before && start <= after) cues.push(phase.cue);
    if (phase.durationSec == null) return cues;

    const end = start + phase.durationSec;
    if (phase.reminder) {
      const at = end - phase.reminder.secondsBeforeEnd;
      if (at > start && at > before && at <= after) cues.push(phase.reminder.text);
    } else if (phase.durationSec >= COUNTDOWN_MIN_PHASE) {
      const at = end - COUNTDOWN_SEC;
      if (at > before && at <= after) cues.push(t('10 segundos.'));
    }
    start = end;
  }

  if (phases.length > 0 && start > before && start <= after) cues.push(RUN_DONE_CUE);
  return cues;
}

/**
 * O que dizer quando a distância muda — só com distância medida.
 *
 * Cada quilómetro (ou milha) inteiro, a metade, e a chegada. Nunca uma
 * distância calculada a partir do tempo: se o GPS não mediu, a voz não diz.
 */
export function distanceCues(
  beforeM: number,
  afterM: number,
  targetM: number | null,
  unit: 'km' | 'mi',
): string[] {
  if (afterM <= beforeM) return [];
  const step = unit === 'mi' ? 1609.344 : 1000;
  const cues: string[] = [];
  const arrived = targetM != null && beforeM < targetM && afterM >= targetM;

  const wholeBefore = Math.floor(beforeM / step);
  const wholeAfter = Math.floor(afterM / step);
  if (wholeAfter > wholeBefore && !arrived) cues.push(`${spokenDistance(wholeAfter * step, unit)}.`);

  if (targetM != null && !arrived && beforeM < targetM / 2 && afterM >= targetM / 2) {
    cues.push(t('Metade feita.'));
  }

  if (arrived && targetM != null) {
    cues.push(t('Chegaste aos {0}! Agora {1} a caminhar para arrefecer, e depois carrega em terminar.', spokenDistance(targetM, unit), spokenDuration(COOLDOWN_SEC)));
  }
  return cues;
}

/* --- O treino --------------------------------------------------------------------- */

export interface SetInfo {
  exercise: string;
  section: string | null;
  /** Começa em 0, como nos registos. */
  setIndex: number;
  setsTotal: number;
  reps: number | null;
  durationSec: number | null;
  loadKg: number | null;
}

/** "Agachamento. Série 1 de 3: 12 repetições com 20 quilos." */
export function setCue(info: SetInfo): string {
  const alvo = info.reps != null
    ? (info.reps === 1 ? t('1 repetição') : t('{0} repetições', info.reps))
    : info.durationSec != null
      ? spokenDuration(info.durationSec)
      : null;
  const carga = info.loadKg ? t(' com {0} quilos', decimal(info.loadKg)) : '';
  const secao = info.section ? `${info.section}. ` : '';
  return t('{0}{1}. Série {2} de {3}{4}.', secao, info.exercise, info.setIndex + 1, info.setsTotal, alvo ? `: ${alvo}${carga}` : '');
}

/** Segundos de preparação quando se passa de um exercício ao outro sem descanso. */
export const READY_SEC = 6;
/** Os apitos: um por segundo, nestes que faltam. */
export const BEEPS = 3;
/** A quantos segundos do fim do descanso se diz o que vem a seguir. */
const NEXT_BEFORE_SEC = 11;
const NEXT_MIN_REST = 18;

/**
 * No início do descanso. Num descanso curto não há tempo para duas frases, e o
 * que vem a seguir diz-se logo.
 */
export function restCue(seconds: number, next: SetInfo | null = null): string {
  const rest = t('Descansa {0}.', spokenDuration(seconds));
  return next && seconds < NEXT_MIN_REST ? `${rest} ${nextCue(next)}` : rest;
}

export function nextCue(next: SetInfo): string {
  return t('A seguir: {0}', setCue(next));
}

export type RestSignal = 'next' | 'count' | 'go' | null;

/**
 * O que acontece neste segundo de uma contagem.
 *
 * O anúncio vem antes dos apitos, e não depois: quem ouve três apitos já tem de
 * saber para que exercício está a ir.
 */
export function countSignal(left: number, total: number, resting: boolean): RestSignal {
  if (left <= 0) return 'go';
  if (left <= BEEPS) return 'count';
  if (resting && left === NEXT_BEFORE_SEC && total >= NEXT_MIN_REST) return 'next';
  return null;
}
