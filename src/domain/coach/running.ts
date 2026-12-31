/**
 * PACE — ajustar um plano de corrida ao que se sentiu.
 *
 * O plano é a IA que o escreve. Isto só o abranda ou o puxa depois de duas
 * sessões seguidas a dizer o mesmo, com o aumento travado em 10%. Convém dizer
 * o que isso é: prudência convencional, e o ensaio de Buist (2008) não
 * encontrou menos lesões com ela. Serve de travão, não de garantia.
 */

import { LIMITS } from './safety';
import { t } from '../../i18n';

export interface Adaptation {
  direction: 'easier' | 'harder' | 'hold';
  reason: string;
  /** Fator aplicado às sessões seguintes. */
  factor: number;
}

/**
 * O que fazer a seguir, lido do que as últimas sessões disseram.
 *
 * Duas sessões seguidas difíceis mandam baixar; duas fáceis deixam subir — mas
 * só até ao mesmo travão dos 10%. Uma sessão isolada não muda nada: um dia mau
 * é um dia mau, não uma tendência.
 */
export function adapt(
  recent: Array<{ difficulty: 'easy' | 'right' | 'hard'; rpe: number | null }>,
): Adaptation {
  const last = recent.slice(-3);
  if (last.length < 2) {
    return { direction: 'hold', reason: t('Ainda sem sessões suficientes para ajustar.'), factor: 1 };
  }

  const hard = last.filter((s) => s.difficulty === 'hard' || (s.rpe ?? 0) >= 9).length;
  const easy = last.filter((s) => s.difficulty === 'easy' || ((s.rpe ?? 10) <= 3)).length;

  if (hard >= 2) {
    return {
      direction: 'easier',
      reason: t('Marcaste as últimas sessões como difíceis. Baixo 15% e repito o patamar.'),
      factor: 0.85,
    };
  }
  if (easy >= 2) {
    return {
      direction: 'harder',
      reason: t('As últimas sessões correram fáceis. Subo, dentro do limite dos 10%.'),
      factor: 1 + LIMITS.weeklyVolumeIncrease,
    };
  }
  return { direction: 'hold', reason: t('Está no ponto: mantenho a progressão.'), factor: 1 };
}

/**
 * Aplica a adaptação às sessões que ainda não aconteceram.
 *
 * Tem de mexer nos dois formatos. As primeiras semanas são intervalos de
 * corrida e caminhada, e dizer "baixei 15%" sem tocar nas repetições seria
 * dizer uma coisa e fazer outra — que é a única forma garantida de um plano
 * perder a confiança de quem o segue.
 */
export interface AdaptableSession {
  targetDistanceM: number | null;
  segments: Array<{ runSec: number; walkSec: number; repeats: number }>;
}

export function applyAdaptation<T extends AdaptableSession>(
  sessions: T[],
  adaptation: Adaptation,
  fromIndex: number,
): T[] {
  if (adaptation.direction === 'hold') return sessions;

  return sessions.map((session, index) => {
    if (index < fromIndex) return session;

    if (session.segments.length > 0) {
      return {
        ...session,
        segments: session.segments.map((segment) => ({
          ...segment,
          // Nunca abaixo de três repetições: menos do que isso deixa de ser
          // uma sessão e passa a ser um aquecimento.
          repeats: Math.max(3, Math.round(segment.repeats * adaptation.factor)),
        })),
      };
    }

    if (session.targetDistanceM == null) return session;
    return {
      ...session,
      targetDistanceM: Math.max(
        1000,
        Math.round((session.targetDistanceM * adaptation.factor) / 100) * 100,
      ),
    };
  });
}
