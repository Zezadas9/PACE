/**
 * O toque numa coisa que pede um registo.
 *
 * Em vez de a dar por feita, leva a pessoa ao registo que falta: ele é que a fecha.
 * A água é a exceção boa, porque ali o toque é o próprio registo: mais um copo.
 */

import { useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { BODY_PATH } from '../../core/constants';
import type { DayKey, Habit, ProofKind } from '../../core/types';
import * as format from '../../core/utils/format';
import { todayKey } from '../../core/utils/date';
import { GLASS_ML, proofOf } from '../../domain/proof';
import { hasRecord } from '../../services/agenda';
import { addWater } from '../../services/nutrition';
import { useApp, useFeedback } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { QuickLogSheet } from '../rewards/QuickLogSheet';
import { t } from '../../i18n';

/** A linha pequena por baixo do título, enquanto o registo não existe. */
export const PROOF_HINT: Record<ProofKind, string> = {
  meal: t('Fica feito ao registares uma refeição'),
  water: t('Cada toque é um copo de água'),
  movement: t('Fica feito ao registares um treino'),
  sleep: t('Fica feito ao registares a noite'),
  weight: t('Fica feito ao registares o peso'),
};

/** Mais um copo, com o total do dia. */
export function useDrink(): (date: DayKey) => void {
  const { repos } = useApp();
  const feedback = useFeedback();
  const { toast } = useUi();
  return (date) => {
    addWater(repos, GLASS_ML, date);
    feedback.play('complete');
    const total = repos.waterEntries.where((entry) => entry.date === date)
      .reduce((sum, entry) => sum + entry.ml, 0);
    toast(date === todayKey()
      ? t('Mais {0} ml. Hoje vais em {1} ml.', GLASS_ML, format.number(total, 0))
      : t('Mais {0} ml. Nesse dia são {1} ml.', GLASS_ML, format.number(total, 0)));
  };
}

export function useProof(): {
  /** True quando o toque já ficou tratado aqui, e não há nada a marcar. */
  tapped: (item: { title: string; proof?: Habit['proof'] }, date: DayKey, done: boolean) => boolean;
  sheet: ReactElement | null;
} {
  const { repos } = useApp();
  const { toast } = useUi();
  const navigate = useNavigate();
  const drink = useDrink();
  const [logging, setLogging] = useState<DayKey | null>(null);

  const tapped = (item: { title: string; proof?: Habit['proof'] }, date: DayKey, done: boolean): boolean => {
    const kind = proofOf(item);
    if (!kind) return false;
    if (done) {
      // Marcado à mão, antes de se pedir registo: ainda se pode desmarcar.
      if (!hasRecord(repos, kind, date)) return false;
      toast(t('Está feito porque há um registo. Se o apagares, volta a ficar por fazer.'));
      return true;
    }
    if (date > todayKey()) {
      toast(t('Isto só se regista quando o dia chegar.'));
      return true;
    }
    switch (kind) {
      case 'water': drink(date); break;
      case 'movement': setLogging(date); break;
      case 'meal': void navigate('/alimentacao', { state: { registar: true, dia: date } }); break;
      case 'sleep': void navigate('/sono', { state: { dia: date } }); break;
      case 'weight': void navigate(BODY_PATH, { state: { registar: true, dia: date } }); break;
    }
    return true;
  };

  return { tapped, sheet: logging ? <QuickLogSheet date={logging} onClose={() => setLogging(null)} /> : null };
}
