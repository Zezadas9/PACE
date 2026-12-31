/**
 * Uma refeição: o que se comeu, quanto e quando.
 *
 * A folha é um resumo. Escolher um alimento e dizer a quantidade acontece noutra
 * folha (`FoodPicker`), porque aqui o que interessa é ver a refeição inteira e o
 * que ela soma.
 */

import type { ReactElement } from 'react';
import { MEAL_TYPE_OPTIONS } from '../../core/constants';
import * as format from '../../core/utils/format';
import type { NutritionTotals } from '../../domain/nutrition';
import {
  draftTotals, type MealDraft, type MealItemDraft, type UsualMeal,
} from '../../services/nutrition';
import { Sheet } from '../../ui/Sheet';
import { Button, Card, Chip } from '../../ui/primitives';
import { Row, Rows } from '../../ui/data';
import { Field, Input } from '../../ui/form';
import { TimeField } from '../../ui/TimeField';
import { BarcodeGlyph, itemKcal, portionText } from './foodRows';
import { nutrientText, unknownNote } from './nutrients';
import { t, tx } from '../../i18n';

export function MealForm({
  draft, usual, onChange, onAddFood, onScan, onEditItem, onSave, onDelete, onClose,
}: {
  draft: MealDraft;
  /** As refeições que se repetem, para este tipo. */
  usual: UsualMeal[];
  onChange: (draft: MealDraft) => void;
  onAddFood: () => void;
  onScan: () => void;
  onEditItem: (item: MealItemDraft) => void;
  onSave: (draft: MealDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}): ReactElement {
  const patch = (changes: Partial<MealDraft>): void => onChange({ ...draft, ...changes });
  const empty = draft.items.length === 0;

  return (
    <Sheet
      title={draft.id ? t('Editar refeição') : t('Nova refeição')}
      onClose={onClose}
      footer={
        <>
          {onDelete
            ? <Button variant="outline" label={t('Apagar')} onClick={onDelete} />
            : <Button variant="outline" label={t('Cancelar')} onClick={onClose} />}
          <Button
            variant="primary"
            label={t('Guardar')}
            disabled={empty}
            onClick={() => onSave(draft)}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <div className="chips" role="group" aria-label={t('Refeição')}>
          {MEAL_TYPE_OPTIONS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              pressed={draft.type === option.id}
              onClick={() => patch({ type: option.id })}
            />
          ))}
        </div>

        <ItemsEditor
          items={draft.items}
          onAddFood={onAddFood}
          onScan={onScan}
          onEditItem={onEditItem}
        />

        {empty && usual.length > 0 ? (
          <section className="stack stack-2" aria-label={t('Costumas comer')}>
            <p className="t-eyebrow">{t('Costumas comer')}</p>
            <Card variant="flush">
              <Rows>
                {usual.map((meal) => (
                  <Row
                    key={meal.key}
                    icon="repeat"
                    title={meal.names.join(', ')}
                    sub={meal.times > 1 ? t('{0} vezes', meal.times) : t('Uma vez')}
                    trail={format.kcal(meal.kcal)}
                    onClick={() => patch({ items: meal.items })}
                  />
                ))}
              </Rows>
            </Card>
          </section>
        ) : null}

        <div className="grid-2">
          <Field label={t('Data')} htmlFor="meal-date">
            <Input
              id="meal-date"
              type="date"
              value={draft.date}
              // Limpar a data não é uma data: fica a que estava.
              onChange={(date) => { if (date) patch({ date }); }}
            />
          </Field>
          <Field label={t('Hora')} htmlFor="meal-time">
            <TimeField
              id="meal-time"
              value={draft.time ?? ''}
              placeholder={t('Opcional')}
              onChange={(time) => patch({ time: time || null })}
            />
          </Field>
        </div>

        <Field label={t('Notas')} htmlFor="meal-notes">
          <Input
            id="meal-notes"
            value={draft.notes ?? ''}
            placeholder={t('Opcional')}
            maxLength={160}
            onChange={(notes) => patch({ notes: notes.trimStart() || null })}
          />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Os alimentos e o que somam. Serve uma refeição registada e uma do plano: são a
 * mesma coisa escrita em alturas diferentes.
 */
export function ItemsEditor({
  items, onAddFood, onScan, onEditItem,
}: {
  items: MealItemDraft[];
  onAddFood: () => void;
  onScan: () => void;
  onEditItem: (item: MealItemDraft) => void;
}): ReactElement {
  return (
    <div className="stack stack-3">
      {items.length > 0 ? (
        <Card variant="flush">
          <Rows>
            {items.map((item) => (
              <Row
                key={item.id}
                title={item.food.name}
                sub={[item.food.brand, portionText(item)].filter(Boolean).join(' · ')}
                trail={format.kcal(itemKcal(item))}
                chevron
                onClick={() => onEditItem(item)}
              />
            ))}
          </Rows>
          <MealTotal totals={draftTotals(items)} />
        </Card>
      ) : null}

      <div className="add-food">
        <Button
          variant={items.length === 0 ? 'accent' : 'outline'}
          icon="plus"
          label={t('Adicionar alimento')}
          onClick={onAddFood}
        />
        <button type="button" className="scan-button" onClick={onScan} aria-label={t('Ler código de barras')}>
          <BarcodeGlyph />
        </button>
      </div>
    </div>
  );
}

function MealTotal({ totals }: { totals: NutritionTotals }): ReactElement {
  const missing = unknownNote(totals.unknown.kcal);
  return (
    <div className="meal-total" aria-live="polite">
      <div className="row row-between">
        <span>{t('Total')}</span>
        <span className="t-num">{format.kcal(totals.values.kcal)}</span>
      </div>
      <p className="t-sm muted-2">
        {t('{0} proteína · {1} hidratos · {2} gordura', nutrientText(totals.values.protein, 'protein'), nutrientText(totals.values.carbs, 'carbs'), nutrientText(totals.values.fat, 'fat'))}
      </p>
      {missing ? <p className="t-sm muted-2">{tx('{0}: o total real é maior.', missing)}</p> : null}
    </div>
  );
}
