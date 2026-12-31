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
import { t, tx } from '../../i18n';

const FIELDS: Record<DailyMetric, { label: string; unit: string }> = {
  calories: { label: t('Energia'), unit: 'kcal' },
  protein: { label: t('Proteína'), unit: 'g' },
  carbs: { label: t('Hidratos'), unit: 'g' },
  fat: { label: t('Gordura'), unit: 'g' },
  fiber: { label: t('Fibra'), unit: 'g' },
  water: { label: t('Água'), unit: 'ml' },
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
      title={t('Metas do dia')}
      subtitle={t('Preenche só as que queres acompanhar.')}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label={t('Cancelar')} onClick={onClose} />
          <Button variant="primary" label={t('Guardar')} onClick={() => onSave(parsed)} />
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
                placeholder={t('Sem meta')}
                onChange={(value) => setRaw((current) => ({ ...current, [metric]: value }))}
              />
            </Field>
          ))}
        </div>
        <MacroSum values={parsed} />
        <p className="t-sm muted-2">
          {t('A PACE não te diz quanto deves comer. Se tens dúvidas sobre os números certos para ti, um nutricionista ajuda.')}
        </p>
        <Button variant="ghost" icon="target" label={t('Outro tipo de objetivo')} onClick={onOther} />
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
      {tx('Estes gramas dão {0}{1}', format.kcal(sum), Math.abs(difference) >= 50
        ? t(', {0} {1} da meta de energia.', format.number(Math.abs(difference), 0), difference > 0 ? t('acima') : t('abaixo'))
        : '.')}
    </p>
  );
}
