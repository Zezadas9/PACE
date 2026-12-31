/**
 * Os valores de um alimento, por 100 g ou por 100 ml.
 *
 * Todos os campos sao opcionais e vazio quer dizer desconhecido: a aplicacao
 * prefere um traco a um numero que ninguem escreveu, e nada aqui e posto a zero
 * por omissao.
 *
 * A PACE pode preenche-los, e quando o faz eles ficam marcados como estimativa.
 * Editar um valor estimado torna-o teu: a partir do momento em que alguem o
 * escreve, deixa de ser um palpite.
 */

import { useState, type ReactElement } from 'react';
import type { Food } from '../../core/types';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { Field, Input, Segmented } from '../../ui/form';
import { fold, searchTable, type FoodValues } from '../../domain/foodTable';
import { foodFromLabel } from '../../services/nutrition';
import { FoodGroup, FoodRow, isPerMl, per100 } from './foodRows';
import { useFoodSearch } from './useFoodSearch';
import { t, tx } from '../../i18n';

function toNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function text(value: number | null): string {
  return value == null ? '' : String(value);
}

const VALUE_KEYS = [
  'kcalPer100g', 'proteinPer100g', 'carbsPer100g', 'fatPer100g', 'fiberPer100g',
] as const;

const VALUE_FIELDS = [
  { key: 'kcalPer100g', label: t('Energia'), unit: 'kcal' },
  { key: 'proteinPer100g', label: t('Proteína'), unit: 'g' },
  { key: 'carbsPer100g', label: t('Hidratos'), unit: 'g' },
  { key: 'fatPer100g', label: t('Gordura'), unit: 'g' },
  { key: 'fiberPer100g', label: t('Fibra'), unit: 'g' },
] as const;

export function FoodForm({
  food, onSave, onClose, onAskPace,
}: {
  food: Food;
  onSave: (food: Food) => void;
  onClose: () => void;
  /** Pede os valores à PACE. Só aparece quando o alimento não os tem. */
  onAskPace?: (name: string) => void;
}): ReactElement {
  const [draft, setDraft] = useState<Food>(food);

  const patch = (changes: Partial<Food>): void => {
    setDraft((current) => ({
      ...current,
      ...changes,
      // Um valor escrito à mão deixa de ser de um rótulo, de uma tabela ou de
      // uma estimativa: é de quem o escreveu.
      source: VALUE_KEYS.some((key) => key in changes) ? 'manual' : current.source,
    }));
  };

  const semValores = draft.kcalPer100g == null && draft.proteinPer100g == null;
  const perMl = isPerMl(draft);
  // Uma densidade própria (o azeite pesa 0,91 g por ml) só se mostra a quem a tem.
  const [hasDensity] = useState(food.gramsPerMl != null && food.gramsPerMl !== 1);

  return (
    <Sheet
      title={draft.name || t('Novo alimento')}
      subtitle={t('Deixa vazio o que não souberes.')}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label={t('Cancelar')} onClick={onClose} />
          <Button
            variant="primary"
            label={t('Guardar')}
            disabled={draft.name.trim() === ''}
            onClick={() => onSave({ ...draft, name: draft.name.trim() })}
          />
        </>
      }
    >
      <div className="stack stack-5">
        {draft.source === 'database' || draft.source === 'barcode' ? (
          <p className="t-sm muted-2">
            {t('Estes valores vieram de um rótulo, através do Open Food Facts. Se o que tens à frente disser outra coisa, manda o rótulo.')}
          </p>
        ) : null}

        {draft.source === 'table' ? (
          <p className="t-sm muted-2">
            {t('Valores médios deste alimento, da tabela do USDA. Se tiveres o rótulo à mão, corrige o que for diferente.')}
          </p>
        ) : null}

        {draft.source === 'ai_estimate' ? (
          <p className="t-sm muted-2">
            {t('Estes valores foram estimados pela PACE a partir do nome. São típicos para este alimento, não vieram de um rótulo — corrige o que souberes.')}
          </p>
        ) : null}

        <Field label={t('Nome')} htmlFor="food-name">
          <Input
            id="food-name"
            value={draft.name}
            placeholder={t('Ex.: iogurte natural')}
            maxLength={80}
            onChange={(name) => patch({ name })}
          />
        </Field>

        {semValores ? (
          <ValueSuggestions
            name={draft.name}
            onPick={(found) => setDraft((current) => ({
              ...current,
              ...found,
              // O nome que a pessoa escreveu fica: é o nome por que ela procura
              // este alimento na lista, e o do rótulo costuma ser mais comprido.
              name: current.name.trim() || found.name,
              brand: found.brand ?? current.brand,
              barcode: current.barcode ?? found.barcode,
              gramsPerUnit: current.gramsPerUnit ?? found.gramsPerUnit,
            }))}
          />
        ) : null}

        <Field label={t('Marca')} htmlFor="food-brand">
          <Input
            id="food-brand"
            value={draft.brand ?? ''}
            placeholder={t('Opcional')}
            maxLength={60}
            onChange={(brand) => patch({ brand: brand.trimStart() || null })}
          />
        </Field>

        {hasDensity ? null : (
          <Field label={t('Os valores são por')}>
            <Segmented
              ariaLabel={t('Os valores são por')}
              value={perMl ? 'ml' : 'g'}
              options={[{ id: 'g', label: '100 g' }, { id: 'ml', label: '100 ml' }]}
              onChange={(per) => patch({ gramsPerMl: per === 'ml' ? 1 : null })}
            />
          </Field>
        )}

        <div className="grid-2">
          {VALUE_FIELDS.map(({ key, label, unit }) => (
            <Field key={key} label={label} htmlFor={key}>
              <Input
                id={key}
                type="number" inputMode="decimal" unit={unit} min={0}
                value={text(draft[key])}
                onChange={(value) => patch({ [key]: toNumber(value) })}
              />
            </Field>
          ))}
          {/* Sem isto, uma quantidade em unidades não se converte em peso, e o
              alimento conta como desconhecido em vez de ser adivinhado. */}
          <Field label={t('1 unidade tem')} htmlFor="food-unit">
            <Input
              id="food-unit"
              type="number" inputMode="decimal" unit={perMl ? 'ml' : 'g'} min={0}
              value={text(draft.gramsPerUnit)}
              onChange={(value) => patch({ gramsPerUnit: toNumber(value) || null })}
            />
          </Field>
          {hasDensity ? (
            <Field label={t('1 ml pesa')} htmlFor="food-density">
              <Input
                id="food-density"
                type="number" inputMode="decimal" unit="g" min={0} step={0.01}
                value={text(draft.gramsPerMl)}
                onChange={(value) => patch({ gramsPerMl: toNumber(value) || null })}
              />
            </Field>
          ) : null}
        </div>

        {semValores && onAskPace && draft.name.trim() !== '' ? (
          <Button
            variant="outline"
            block
            icon="sparkle"
            label={t('Pedir os valores à PACE')}
            onClick={() => onAskPace(draft.name.trim())}
          />
        ) : null}

        {draft.barcode ? (
          <p className="t-sm muted-2">{tx('Código de barras: {0}', draft.barcode)}</p>
        ) : null}
      </div>
    </Sheet>
  );
}

/** Alimentos com valores que têm este nome, para não os copiar à mão. */
function ValueSuggestions({
  name, onPick,
}: {
  name: string;
  onPick: (food: FoodValues) => void;
}): ReactElement | null {
  const labels = useFoodSearch(name);
  const term = name.trim();
  if (term.length < 2) return null;

  const table = searchTable(term, 3).map(({ food }) => food);
  const taken = new Set(table.map((food) => fold(food.name)));
  const found = labels.kind === 'results'
    ? labels.foods.map((food) => foodFromLabel(food)).filter((food) => !taken.has(fold(food.name)))
    : [];
  const options = [...table, ...found].slice(0, 5);
  if (options.length === 0) return null;

  return (
    <FoodGroup title={t('Copiar os valores de')}>
      {options.map((food, index) => {
        const { name: title, brand } = food;
        return (
          <FoodRow
            key={`${title}-${brand ?? ''}-${index}`}
            food={food}
            sub={per100(food)}
            onChoose={() => onPick(valuesOf(food))}
          />
        );
      })}
    </FoodGroup>
  );
}

/** Só os valores: o `id` e as datas são do alimento que se está a preencher. */
function valuesOf(food: FoodValues): FoodValues {
  return {
    name: food.name,
    brand: food.brand,
    kcalPer100g: food.kcalPer100g,
    proteinPer100g: food.proteinPer100g,
    carbsPer100g: food.carbsPer100g,
    fatPer100g: food.fatPer100g,
    fiberPer100g: food.fiberPer100g,
    gramsPerMl: food.gramsPerMl,
    gramsPerUnit: food.gramsPerUnit,
    barcode: food.barcode,
    source: food.source,
  };
}
