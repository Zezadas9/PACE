/** Como um alimento aparece numa lista: o nome, a quantidade e as calorias. */

import type { ReactElement } from 'react';
import { FOOD_UNIT_LABELS } from '../../core/constants';
import type { Food } from '../../core/types';
import * as format from '../../core/utils/format';
import type { FoodValues } from '../../domain/foodTable';
import { hasNutrition, nutritionOf } from '../../domain/nutrition';
import type { Portion } from '../../services/nutrition';
import { Card, IconButton } from '../../ui/primitives';
import { comma, t } from '../../i18n';

/** Uma quantidade num campo de escrita, com a vírgula ou o ponto da língua, e de volta a número. */
export const asText = (value: number): string => comma(String(value));

export function toQuantity(raw: string): number {
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function unitText(quantity: number, unit: Portion['unit']): string {
  if (unit === 'portion') return quantity === 1 ? t('porção') : t('porções');
  if (unit === 'unit') return quantity === 1 ? t('unidade') : t('unidades');
  return FOOD_UNIT_LABELS[unit];
}

/** "1 unidade", "150 g", "2 porções". */
export function portionText({ quantity, unit }: Portion): string {
  return `${format.number(quantity, Number.isInteger(quantity) ? 0 : 1)} ${unitText(quantity, unit)}`;
}

export function itemKcal(item: { food: Food } & Portion): number | null {
  return nutritionOf(
    { id: '', foodId: item.food.id, quantity: item.quantity, unit: item.unit },
    item.food,
  ).kcal;
}

/** Os valores de um rótulo de bebida são por 100 ml, e a PACE guarda-os assim. */
export const isPerMl = (food: FoodValues): boolean => food.gramsPerMl === 1;

export function per100(food: FoodValues): string {
  if (!hasNutrition(food)) return t('Sem valores nutricionais');
  return t('{0} por 100 {1}', format.kcal(food.kcalPer100g), isPerMl(food) ? 'ml' : 'g');
}

export function FoodGroup({
  title, note, children,
}: {
  title: string;
  note?: string;
  children: ReactElement[];
}): ReactElement {
  return (
    <section className="stack stack-2" aria-label={title}>
      <p className="t-eyebrow">{title}</p>
      <Card variant="flush"><div className="rows">{children}</div></Card>
      {note ? <p className="t-sm muted-2">{note}</p> : null}
    </section>
  );
}

export function FoodRow({
  food, sub, onChoose, onQuickAdd,
}: {
  food: FoodValues;
  sub: string;
  onChoose: () => void;
  onQuickAdd?: () => void;
}): ReactElement {
  return (
    <div className="food-row">
      <button type="button" className="food-row-main" onClick={onChoose}>
        <span className="title">{food.name}</span>
        <span className="sub">{food.brand ? `${food.brand} · ${sub}` : sub}</span>
      </button>
      {onQuickAdd ? (
        <IconButton icon="plus" label={t('Juntar {0}', food.name)} onClick={onQuickAdd} />
      ) : null}
    </div>
  );
}

export function BarcodeGlyph(): ReactElement {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M8 9v6M11 9v6M13.5 9v6M16 9v6" />
    </svg>
  );
}
