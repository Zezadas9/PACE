/**
 * A nutrition goal: calories, a macronutrient, water, meals, or something the
 * user names themselves.
 *
 * The app suggests no numbers. A target is a decision, and where that decision
 * belongs to someone's health it belongs to them and whoever advises them —
 * PACE records it and counts, and does not recommend.
 */

import { useState, type ReactElement } from 'react';
import { NUTRITION_GOAL_OPTIONS, NUTRITION_PERIOD_OPTIONS } from '../../core/constants';
import { createNutritionGoal } from '../../core/factories';
import type { NutritionGoal, NutritionGoalMetric } from '../../core/types';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip } from '../../ui/primitives';
import { Field, Input, Segmented } from '../../ui/form';
import { t } from '../../i18n';

export function unitFor(goal: NutritionGoal): string {
  if (goal.metric === 'custom') return goal.unit ?? '';
  return NUTRITION_GOAL_OPTIONS.find((option) => option.id === goal.metric)?.unit ?? '';
}

/** "Proteína: 120 g por dia" — a title nobody has to think up. */
export function describeNutritionGoal(goal: NutritionGoal): string {
  const label = NUTRITION_GOAL_OPTIONS.find((option) => option.id === goal.metric)?.label
    ?? t('Objetivo');
  const unit = unitFor(goal);
  const when = goal.period === 'day' ? t('por dia') : t('por semana');
  return t('{0}: {1}', label, `${goal.target}${unit ? ` ${unit}` : ''} ${when}`.replace(/\s+/g, ' '));
}

/** Só onde há um número óbvio. Calorias e macros ficam por escrever. */
function defaultTarget(metric: NutritionGoalMetric): number | null {
  if (metric === 'water') return 2000;
  if (metric === 'meals') return 3;
  return null;
}

export function NutritionGoalForm({
  existing, onSave, onDelete, onClose,
}: {
  existing?: NutritionGoal;
  onSave: (goal: NutritionGoal) => void;
  onDelete?: () => void;
  onClose: () => void;
}): ReactElement {
  const [goal, setGoal] = useState<NutritionGoal>(
    () => existing ?? createNutritionGoal({ metric: 'water', target: 2000 }),
  );

  // O texto do campo vive à parte: um campo que se pode limpar passa por vazio, e
  // vazio não é 1.
  const [target, setTarget] = useState(String(goal.target));
  const parsed = Math.round(Number(target.replace(',', '.')));
  const valid = target.trim() !== '' && Number.isFinite(parsed) && parsed >= 1;

  const patch = (changes: Partial<NutritionGoal>): void => {
    setGoal((current) => ({ ...current, ...changes }));
  };

  return (
    <Sheet
      title={existing ? t('Editar objetivo') : t('Novo objetivo')}
      subtitle={valid ? describeNutritionGoal(goal) : undefined}
      onClose={onClose}
      footer={
        <>
          {onDelete
            ? <Button variant="outline" label={t('Apagar')} onClick={onDelete} />
            : <Button variant="outline" label={t('Cancelar')} onClick={onClose} />}
          <Button
            variant="primary"
            label={t('Guardar')}
            disabled={!valid}
            onClick={() => onSave({
              ...goal,
              title: goal.title.trim() || describeNutritionGoal(goal),
            })}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <Field label={t('Medir')}>
          <div className="chips">
            {NUTRITION_GOAL_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                pressed={goal.metric === option.id}
                onClick={() => {
                  const next = defaultTarget(option.id);
                  setTarget(next == null ? '' : String(next));
                  patch({
                    metric: option.id,
                    target: next ?? goal.target,
                    unit: option.id === 'custom' ? goal.unit : null,
                  });
                }}
              />
            ))}
          </div>
        </Field>

        {goal.metric === 'custom' ? (
          <Field
            label={t('Unidade')}
            hint={t('A PACE conta o que regista; um objetivo próprio é acompanhado por ti.')}
          >
            <Input
              value={goal.unit ?? ''}
              placeholder={t('Ex.: peças de fruta')}
              maxLength={20}
              onChange={(unit) => patch({ unit: unit.trim() || null })}
            />
          </Field>
        ) : null}

        <Field label={t('Período')}>
          <Segmented
            ariaLabel={t('Período')}
            value={goal.period}
            options={NUTRITION_PERIOD_OPTIONS}
            onChange={(period) => patch({ period })}
          />
        </Field>

        <Field label={t('Meta')} htmlFor="goal-target">
          <Input
            id="goal-target"
            type="number"
            inputMode="numeric"
            unit={unitFor(goal) || undefined}
            min={1}
            value={target}
            onChange={(value) => {
              setTarget(value);
              const next = Math.round(Number(value.replace(',', '.')));
              if (value.trim() !== '' && Number.isFinite(next) && next >= 1) patch({ target: next });
            }}
          />
        </Field>

        <Field label={t('Nome')} htmlFor="goal-title" hint={t('Deixa vazio para usar a descrição automática.')}>
          <Input
            id="goal-title"
            value={goal.title}
            placeholder={valid ? describeNutritionGoal(goal) : t('Opcional')}
            maxLength={60}
            onChange={(title) => patch({ title })}
          />
        </Field>
      </div>
    </Sheet>
  );
}
