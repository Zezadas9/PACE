/**
 * How a nutrient is written down.
 *
 * One place, because the rule is easy to break by accident: a value the app
 * does not know is written "—", never 0. Where part of a meal could not be
 * resolved, the number is shown with a note saying how much is missing, so a
 * total is never mistaken for a complete one.
 */

import type { ReactElement } from 'react';
import * as format from '../../core/utils/format';
import type { Nutrient, NutritionTotals } from '../../domain/nutrition';
import { ProgressBar } from '../../ui/data';
import { t } from '../../i18n';

export const NUTRIENT_LABELS: Record<Nutrient, string> = {
  kcal: t('Energia'),
  protein: t('Proteína'),
  carbs: t('Hidratos'),
  fat: t('Gordura'),
  fiber: t('Fibra'),
};

export const NUTRIENT_UNITS: Record<Nutrient, string> = {
  kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g', fiber: 'g',
};

/** A number, or an em dash when the value is unknown. */
export function nutrientText(value: number | null, nutrient: Nutrient): string {
  if (value == null) return '—';
  return `${format.number(Math.round(value), 0)} ${NUTRIENT_UNITS[nutrient]}`;
}

export function unknownNote(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? t('1 alimento sem dados') : t('{0} alimentos sem dados', count);
}

/**
 * Um nutriente no cartão do dia: quanto, de quanto, e a barra quando há meta.
 *
 * Um total a que faltam alimentos leva um asterisco, explicado uma vez por baixo:
 * o número nunca passa por completo quando não o é.
 */
export function NutrientLine({
  nutrient, totals, target,
}: {
  nutrient: Nutrient;
  totals: NutritionTotals;
  target: number | null;
}): ReactElement {
  const value = totals.values[nutrient];
  const missing = totals.unknown[nutrient];
  return (
    <div className="nutrient-line" data-unknown={String(value == null)}>
      <div className="row row-between">
        <span className="label">{NUTRIENT_LABELS[nutrient]}</span>
        <span className="t-num">
          {value == null ? '—' : format.number(Math.round(value), 0)}
          {value != null && missing > 0 ? <i className="partial">*</i> : null}
          {target != null ? <span className="muted-2"> / {format.number(target, 0)}</span> : null}
          <span className="muted-2"> {NUTRIENT_UNITS[nutrient]}</span>
        </span>
      </div>
      {target != null ? <ProgressBar ratio={(value ?? 0) / target} /> : null}
    </div>
  );
}
