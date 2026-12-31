/**
 * One meal of the weekly plan.
 *
 * A plan entry is a meal without a date: the same foods and quantities, tied to
 * a weekday instead of a day. Several weekdays can be picked at once, because
 * "almoço igual de segunda a sexta" is the normal case and entering it five
 * times is not a plan, it is data entry.
 */

import type { ReactElement } from 'react';
import { MEAL_TYPE_OPTIONS } from '../../core/constants';
import type { MealType } from '../../core/types';
import type { MealItemDraft } from '../../services/nutrition';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';
import { TimeField } from '../../ui/TimeField';
import { WeekdayPicker } from '../agenda/forms/WeekdayPicker';
import { ItemsEditor } from './MealForm';
import { t } from '../../i18n';

export interface PlanEntryDraft {
  id: string | null;
  weekdays: number[];
  type: MealType;
  time: string | null;
  notes: string | null;
  items: MealItemDraft[];
}

export function MealPlanForm({
  draft, onChange, onAddFood, onScan, onEditItem, onSave, onDelete, onClose,
}: {
  draft: PlanEntryDraft;
  onChange: (draft: PlanEntryDraft) => void;
  onAddFood: () => void;
  onScan: () => void;
  onEditItem: (item: MealItemDraft) => void;
  onSave: (draft: PlanEntryDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}): ReactElement {
  const patch = (changes: Partial<PlanEntryDraft>): void => onChange({ ...draft, ...changes });
  const ready = draft.weekdays.length > 0 && draft.items.length > 0;

  return (
    <Sheet
      title={draft.id ? t('Editar refeição do plano') : t('Nova refeição do plano')}
      subtitle={t('Fica no plano até a apagares. Marcas como feita no dia.')}
      onClose={onClose}
      footer={
        <>
          {onDelete
            ? <Button variant="outline" label={t('Apagar')} onClick={onDelete} />
            : <Button variant="outline" label={t('Cancelar')} onClick={onClose} />}
          <Button
            variant="primary"
            label={t('Guardar')}
            disabled={!ready}
            onClick={() => onSave(draft)}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <Field label={t('Refeição')}>
          <div className="chips">
            {MEAL_TYPE_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                pressed={draft.type === option.id}
                onClick={() => patch({ type: option.id })}
              />
            ))}
          </div>
        </Field>

        <Field label={t('Dias da semana')}>
          <WeekdayPicker
            value={draft.weekdays}
            onChange={(weekdays) => patch({ weekdays })}
          />
        </Field>

        <Field label={t('Hora')} htmlFor="plan-time">
          <TimeField
            id="plan-time"
            value={draft.time ?? ''}
            placeholder={t('Opcional')}
            onChange={(time) => patch({ time: time || null })}
          />
        </Field>

        <ItemsEditor
          items={draft.items}
          onAddFood={onAddFood}
          onScan={onScan}
          onEditItem={onEditItem}
        />

        <Field label={t('Notas')} htmlFor="plan-notes">
          <Input
            id="plan-notes"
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
