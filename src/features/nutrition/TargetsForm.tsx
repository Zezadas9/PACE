/**
 * As metas do dia, todas na mesma folha.
 *
 * Um campo vazio é "sem meta". A PACE não sugere números: uma meta de calorias é
 * uma decisão de saúde, e essa é da pessoa e de quem a acompanha. O que faz aqui
 * é a conta — quantas calorias dão os gramas que se escreveram.
 */

import { useState, type ReactElement } from 'react';
import * as format from '../../core/utils/format';
import { DAILY_METRICS, kcalFromMacros, type DailyMetric } from '../../domain/nutrition';
import type { DailyTargetValues } from '../../services/nutrition';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input } from '../../ui/form';

const FIELDS: Record<DailyMetric, { label: string; unit: string }> = {
  calories: { label: 'Energia', unit: 'kcal' },
  protein: { label: 'Proteína', unit: 'g' },
  carbs: { label: 'Hidratos', unit: 'g' },
  fat: { label: 'Gordura', unit: 'g' },
  fiber: { label: 'Fibra', unit: 'g' },
  water: { label: 'Água', unit: 'ml' },
};

function toTarget(raw: string): number | null {
  const value = Math.round(Number(raw.replace(',', '.')));
  return raw.trim() !== '' && Number.isFinite(value) && value > 0 ? value : null;
}

export function TargetsForm({
  values, onSave, onOther, onClose,
}: {
  values: DailyTargetValues;
  onSave: (values: DailyTargetValues) => void;
  /** Um objetivo que não é uma meta do dia: por semana, refeições, outro. */
  onOther: () => void;
  onClose: () => void;
}): ReactElement {
  const [raw, setRaw] = useState<Record<DailyMetric, string>>(() => Object.fromEntries(
    DAILY_METRICS.map((metric) => [metric, values[metric] == null ? '' : String(values[metric])]),
  ) as Record<DailyMetric, string>);

  const parsed = Object.fromEntries(
    DAILY_METRICS.map((metric) => [metric, toTarget(raw[metric])]),
  ) as DailyTargetValues;

  return (
    <Sheet
      title="Metas do dia"
      subtitle="Preenche só as que queres acompanhar."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label="Cancelar" onClick={onClose} />
          <Button variant="primary" label="Guardar" onClick={() => onSave(parsed)} />
        </>
      }
    >
      <div className="stack stack-5">
        <div className="grid-2">
          {DAILY_METRICS.map((metric) => (
            <Field key={metric} label={FIELDS[metric].label} htmlFor={`target-${metric}`}>
              <Input
                id={`target-${metric}`}
                type="number"
                inputMode="numeric"
                min={0}
                unit={FIELDS[metric].unit}
                value={raw[metric]}
                placeholder="Sem meta"
                onChange={(value) => setRaw((current) => ({ ...current, [metric]: value }))}
              />
            </Field>
          ))}
        </div>
        <MacroSum values={parsed} />
        <p className="t-sm muted-2">
          A PACE não te diz quanto deves comer. Se tens dúvidas sobre os números certos
          para ti, um nutricionista ajuda.
        </p>
        <Button variant="ghost" icon="target" label="Outro tipo de objetivo" onClick={onOther} />
      </div>
    </Sheet>
  );
}

/** A soma das calorias dos macros, e se bate com a meta de energia. */
function MacroSum({ values }: { values: DailyTargetValues }): ReactElement | null {
  const { protein, carbs, fat, calories } = values;
  if (protein == null || carbs == null || fat == null) return null;
  const sum = kcalFromMacros(protein, carbs, fat);
  const difference = calories == null ? 0 : sum - calories;
  return (
    <p className="t-sm muted" role="status">
      Estes gramas dão {format.kcal(sum)}
      {Math.abs(difference) >= 50
        ? `, ${format.number(Math.abs(difference), 0)} ${difference > 0 ? 'acima' : 'abaixo'} da meta de energia.`
        : '.'}
    </p>
  );
}
