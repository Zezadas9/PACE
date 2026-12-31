/**
 * A refeição que a IA viu, antes de ser registada.
 *
 * Uma fotografia diz o que está no prato, mas não diz quanto pesa. Por isso as
 * quantidades vêm preenchidas com a estimativa e à mão de emendar, e as
 * calorias mudam com elas. Só o botão de registar escreve alguma coisa.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { MEAL_LABELS } from '../../core/constants';
import * as format from '../../core/utils/format';
import type { MealDraft } from '../../domain/coach/types';
import { proposedFood } from '../../services/coach';
import { useApp } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button, IconButton } from '../../ui/primitives';
import { Input } from '../../ui/form';
import { asText, itemKcal, toQuantity, unitText } from '../nutrition/foodRows';
import { t, tx } from '../../i18n';

export function MealPlanSheet({
  draft, onConfirm, onClose,
}: {
  draft: MealDraft;
  onConfirm: (draft: MealDraft) => void;
  onClose: () => void;
}): ReactElement {
  const { repos } = useApp();
  const [rows, setRows] = useState(() => draft.items.map((item) => ({
    item, food: proposedFood(repos, item), raw: asText(item.quantity),
  })));

  const items = useMemo(() => rows.map(({ item, food, raw }) => {
    const quantity = toQuantity(raw);
    return { item: { ...item, quantity }, kcal: itemKcal({ food, quantity, unit: item.unit }) };
  }), [rows]);

  const total = items.reduce((sum, { kcal }) => sum + (kcal ?? 0), 0);
  const unknown = items.filter(({ kcal }) => kcal == null).length;

  const write = (index: number, raw: string): void => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, raw } : row)));
  };

  return (
    <Sheet
      title={MEAL_LABELS[draft.type]}
      subtitle={t('As quantidades estão certas?')}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label={t('Cancelar')} onClick={onClose} />
          <Button
            variant="primary"
            label={t('Registar')}
            disabled={items.length === 0 || items.some(({ item }) => item.quantity === 0)}
            onClick={() => onConfirm({ ...draft, items: items.map(({ item }) => item) })}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <div className="portion-total" aria-live="polite">
          <p className="t-display">{unknown === items.length ? '—' : format.number(Math.round(total), 0)}</p>
          <p className="t-sm muted-2">
            {tx('kcal, mais ou menos{0}', unknown > 0 && unknown < items.length
              ? t(' ({0} sem valores)', unknown === 1 ? t('falta 1 alimento') : t('faltam {0} alimentos', unknown))
              : '')}
          </p>
        </div>

        <div className="stack stack-3">
          {items.map(({ item, kcal }, index) => {
            const step = item.unit === 'g' || item.unit === 'ml' ? 10 : 0.5;
            const bump = (by: number): void => write(
              index, asText(Math.max(0, Math.round((item.quantity + by) * 10) / 10)),
            );
            return (
              <div className="plan-row" key={`${item.foodName}-${index}`}>
                <div className="row row-between">
                  <div className="grow">
                    <p className="title">{item.foodName}</p>
                    <p className="t-sm muted">{kcal == null ? t('Sem calorias conhecidas') : format.kcal(kcal)}</p>
                  </div>
                  <IconButton
                    icon="trash"
                    label={t('Tirar {0}', item.foodName)}
                    onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                  />
                </div>
                <div className="meal-amount">
                  <IconButton icon="minus" label={t('Menos {0}', item.foodName)} onClick={() => bump(-step)} />
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={rows[index]!.raw}
                    maxLength={6}
                    ariaLabel={t('Quantidade de {0}', item.foodName)}
                    onChange={(value) => write(index, value.replace(/[^\d.,]/g, ''))}
                  />
                  <IconButton icon="plus" label={t('Mais {0}', item.foodName)} onClick={() => bump(step)} />
                  <span className="t-sm muted">{unitText(item.quantity, item.unit)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
