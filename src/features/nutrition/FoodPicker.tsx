/**
 * Escolher um alimento e dizer quanto.
 *
 * Há uma procura só, e ela olha para três sítios: o que a pessoa já usou, os
 * alimentos comuns que vêm com a PACE e os rótulos do Open Food Facts. Os dois
 * primeiros respondem logo e sem rede. O que já se comeu junta-se com um toque,
 * na quantidade da última vez.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { FOOD_UNIT_OPTIONS } from '../../core/constants';
import { createFood } from '../../core/factories';
import type { Food, FoodUnit, MealType } from '../../core/types';
import * as format from '../../core/utils/format';
import { fold, searchTable } from '../../domain/foodTable';
import { gramsOf, hasNutrition, nutritionOf } from '../../domain/nutrition';
import {
  asKnown, defaultPortion, foodFromLabel, foodFromTable, itemDraft, knownFoods, searchKnown,
  type KnownFood, type MealItemDraft, type Portion,
} from '../../services/nutrition';
import { useApp, useStoreVersion } from '../../app/providers/appContext';
import { Sheet } from '../../ui/Sheet';
import { Button, Chip, IconButton } from '../../ui/primitives';
import { Input, Segmented } from '../../ui/form';
import { BarcodeStep } from './BarcodeStep';
import { BarcodeGlyph, FoodGroup, FoodRow, isPerMl, itemKcal, per100, portionText } from './foodRows';
import { useFoodSearch } from './useFoodSearch';

const asText = (value: number): string => String(value).replace('.', ',');

function toQuantity(raw: string): number {
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

type Step =
  | { kind: 'list' }
  | { kind: 'scan' }
  | { kind: 'portion'; food: Food; portion: Portion };

export interface PickerStart {
  /** Abre logo na câmara. */
  scan?: boolean;
  /** Abre logo na quantidade deste alimento. */
  food?: Food;
  /** Muda uma linha que já lá está, em vez de juntar outra. */
  editing?: MealItemDraft;
}

export function FoodPicker({
  start, type, count, onAdd, onReplace, onRemove, onEditFood, onClose,
}: {
  start: PickerStart;
  type: MealType;
  /** Quantos alimentos a refeição já tem. */
  count: number;
  onAdd: (item: MealItemDraft) => void;
  onReplace: (item: MealItemDraft) => void;
  onRemove: (id: string) => void;
  onEditFood: (food: Food, editing?: MealItemDraft) => void;
  onClose: () => void;
}): ReactElement {
  const { repos } = useApp();
  const version = useStoreVersion();
  const known = useMemo(() => knownFoods(repos, type), [repos, type, version]);
  const [query, setQuery] = useState('');

  const portionStep = (food: Food): Step => {
    const mine = asKnown(repos, food);
    const used = known.find((entry) => entry.food.id === mine.id && entry.uses > 0);
    return { kind: 'portion', food: mine, portion: used?.last ?? defaultPortion(mine) };
  };

  const [step, setStep] = useState<Step>(() => {
    if (start.editing) {
      const { quantity, unit, food } = start.editing;
      return { kind: 'portion', food: start.food ?? food, portion: { quantity, unit } };
    }
    if (start.food) return portionStep(start.food);
    return { kind: start.scan ? 'scan' : 'list' };
  });

  if (step.kind === 'scan') {
    return (
      <BarcodeStep
        onFound={(food) => setStep(portionStep(food))}
        onCreate={onEditFood}
        onBack={() => setStep({ kind: 'list' })}
        onClose={onClose}
      />
    );
  }

  if (step.kind === 'portion') {
    const editing = start.editing;
    return (
      <PortionStep
        food={step.food}
        initial={step.portion}
        confirmLabel={editing ? 'Guardar' : 'Juntar'}
        onConfirm={(portion) => {
          if (editing) {
            onReplace({ ...editing, food: step.food, ...portion });
            return;
          }
          onAdd(itemDraft(step.food, portion));
          setQuery('');
          setStep({ kind: 'list' });
        }}
        onEditFood={() => onEditFood(step.food, editing)}
        onRemove={editing ? () => onRemove(editing.id) : undefined}
        onBack={editing ? onClose : () => setStep({ kind: 'list' })}
        onClose={onClose}
      />
    );
  }

  return (
    <ListStep
      known={known}
      query={query}
      count={count}
      onQuery={setQuery}
      onScan={() => setStep({ kind: 'scan' })}
      onChoose={(food) => setStep(portionStep(food))}
      onQuickAdd={(entry) => onAdd(itemDraft(entry.food, entry.last))}
      onCreate={(name) => onEditFood(createFood({ name }))}
      onClose={onClose}
    />
  );
}

/* --- A lista ------------------------------------------------------------------------ */

function ListStep({
  known, query, count, onQuery, onScan, onChoose, onQuickAdd, onCreate, onClose,
}: {
  known: KnownFood[];
  query: string;
  count: number;
  onQuery: (query: string) => void;
  onScan: () => void;
  onChoose: (food: Food) => void;
  onQuickAdd: (entry: KnownFood) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
}): ReactElement {
  const term = query.trim();
  const labels = useFoodSearch(term);

  const mine = useMemo(
    () => (term ? searchKnown(known, term) : known.slice(0, 12)),
    [known, term],
  );
  const common = useMemo(() => {
    if (!term) return [];
    const have = new Set(known.map(({ food }) => fold(food.name)));
    return searchTable(term, 8).filter(({ food }) => !have.has(fold(food.name)));
  }, [known, term]);

  return (
    <Sheet
      title="Adicionar alimento"
      subtitle={count === 0
        ? undefined
        : `${count} ${count === 1 ? 'alimento' : 'alimentos'} na refeição`}
      onClose={onClose}
      footer={<Button variant="primary" label={count === 0 ? 'Voltar' : 'Concluir'} onClick={onClose} />}
    >
      <div className="stack stack-5">
        <div className="food-search">
          <Input
            value={query}
            placeholder="Arroz, iogurte, banana…"
            maxLength={60}
            ariaLabel="Procurar alimento"
            onChange={onQuery}
          />
          <button type="button" className="scan-button" onClick={onScan} aria-label="Ler código de barras">
            <BarcodeGlyph />
          </button>
        </div>

        {mine.length > 0 ? (
          <FoodGroup title={term ? 'Já usaste' : 'Os teus alimentos'}>
            {mine.map((entry) => (
              <FoodRow
                key={entry.food.id}
                food={entry.food}
                sub={`${portionText(entry.last)} · ${format.kcal(itemKcal({ food: entry.food, ...entry.last }))}`}
                onChoose={() => onChoose(entry.food)}
                onQuickAdd={() => onQuickAdd(entry)}
              />
            ))}
          </FoodGroup>
        ) : null}

        {common.length > 0 ? (
          <FoodGroup title="Alimentos comuns">
            {common.map(({ code, food }) => {
              const full = foodFromTable(food);
              return (
                <FoodRow
                  key={code}
                  food={full}
                  sub={per100(full)}
                  onChoose={() => onChoose(full)}
                />
              );
            })}
          </FoodGroup>
        ) : null}

        {labels.kind === 'searching' ? (
          <p className="t-sm muted-2" role="status">A procurar nos rótulos…</p>
        ) : null}
        {labels.kind === 'offline' ? (
          <p className="t-sm muted-2" role="status">
            Os rótulos precisam de internet. Os alimentos comuns funcionam sem ela.
          </p>
        ) : null}
        {labels.kind === 'results' && labels.foods.length > 0 ? (
          <FoodGroup title="Rótulos" note="Do Open Food Facts, uma base de dados aberta.">
            {labels.foods.slice(0, 10).map((found, index) => {
              const full = foodFromLabel(found);
              return (
                <FoodRow
                  key={`${found.barcode ?? found.name}-${index}`}
                  food={full}
                  sub={per100(full)}
                  onChoose={() => onChoose(full)}
                />
              );
            })}
          </FoodGroup>
        ) : null}

        {term ? (
          <Button
            variant="outline"
            block
            icon="plus"
            label={`Criar "${term}"`}
            onClick={() => onCreate(term)}
          />
        ) : null}

        {!term && mine.length === 0 ? (
          <p className="t-sm muted">
            Escreve o nome do que comeste, ou lê o código de barras da embalagem. O que
            usares fica aqui, à distância de um toque.
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

/* --- A quantidade ---------------------------------------------------------------------- */

const PRESETS: Record<FoodUnit, readonly number[]> = {
  g: [30, 50, 100, 150, 200],
  ml: [100, 200, 250, 330, 500],
  unit: [0.5, 1, 2, 3],
  portion: [0.5, 1, 2, 3],
};

const SOURCE_NOTES: Record<Food['source'], string | null> = {
  manual: null,
  table: 'Valores médios deste alimento, da tabela do USDA.',
  database: 'Valores do rótulo, através do Open Food Facts.',
  barcode: 'Valores do rótulo, através do Open Food Facts.',
  ai_estimate: 'Valores estimados pela PACE, não vieram de um rótulo.',
};

/** As unidades que este alimento sabe converter, e a que já estava escolhida. */
function unitsFor(food: Food, current: FoodUnit): typeof FOOD_UNIT_OPTIONS {
  if (!hasNutrition(food)) return FOOD_UNIT_OPTIONS;
  return FOOD_UNIT_OPTIONS.filter(({ id }) => id === 'g' || id === current
    || (id === 'ml' ? food.gramsPerMl != null : false)
    // Uma unidade e uma porção pesam o mesmo: mostrar as duas era pedir para
    // escolher entre coisas iguais.
    || (id === (food.source === 'database' || food.source === 'barcode' ? 'portion' : 'unit')
      && food.gramsPerUnit != null && current !== 'unit' && current !== 'portion'));
}

function PortionStep({
  food, initial, confirmLabel, onConfirm, onEditFood, onRemove, onBack, onClose,
}: {
  food: Food;
  initial: Portion;
  confirmLabel: string;
  onConfirm: (portion: Portion) => void;
  onEditFood: () => void;
  onRemove?: () => void;
  onBack: () => void;
  onClose: () => void;
}): ReactElement {
  const [raw, setRaw] = useState(asText(initial.quantity));
  const [unit, setUnit] = useState<FoodUnit>(initial.unit);
  const quantity = toQuantity(raw);
  const item = { id: '', foodId: food.id, quantity, unit };
  const values = nutritionOf(item, food);
  const grams = gramsOf(item, food);
  const units = unitsFor(food, initial.unit);
  const step = unit === 'g' || unit === 'ml' ? 10 : 0.5;

  const bump = (by: number): void => {
    const next = Math.max(0, Math.round((quantity + by) * 10) / 10);
    setRaw(asText(next));
  };

  const changeUnit = (next: FoodUnit): void => {
    // Mudar de "2 unidades" para gramas mantém a comida, e não o número.
    const target = gramsOf({ ...item, quantity: 1, unit: next }, food);
    if (grams != null && target != null && target > 0) {
      setRaw(asText(Math.round((grams / target) * 10) / 10));
    } else {
      setRaw(asText(next === 'g' || next === 'ml' ? 100 : 1));
    }
    setUnit(next);
  };

  const note = SOURCE_NOTES[food.source];
  const macros = [
    { label: 'Proteína', value: values.protein },
    { label: 'Hidratos', value: values.carbs },
    { label: 'Gordura', value: values.fat },
    { label: 'Fibra', value: values.fiber },
  ];

  return (
    <Sheet
      title={food.name || 'Alimento'}
      subtitle={food.brand ?? undefined}
      onClose={onClose}
      footer={
        <>
          {onRemove
            ? <Button variant="outline" label="Remover" onClick={onRemove} />
            : <Button variant="outline" label="Voltar" onClick={onBack} />}
          <Button
            variant="primary"
            label={confirmLabel}
            disabled={quantity === 0}
            onClick={() => onConfirm({ quantity, unit })}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <div className="portion-total" aria-live="polite">
          <p className="t-display">{values.kcal == null ? '—' : format.number(Math.round(values.kcal), 0)}</p>
          <p className="t-sm muted-2">
            {values.kcal != null ? 'kcal' : null}
            {values.kcal == null && !hasNutrition(food) ? 'sem valores nutricionais' : null}
            {values.kcal == null && hasNutrition(food) && grams == null ? 'falta saber quanto pesa' : null}
            {values.kcal == null && hasNutrition(food) && grams != null ? 'sem calorias no rótulo' : null}
          </p>
        </div>

        <div className="portion-stepper">
          <IconButton icon="minus" label="Menos" onClick={() => bump(-step)} />
          <Input
            type="text"
            inputMode="decimal"
            value={raw}
            maxLength={6}
            ariaLabel="Quantidade"
            onChange={(value) => setRaw(value.replace(/[^\d.,]/g, ''))}
          />
          <IconButton icon="plus" label="Mais" onClick={() => bump(step)} />
        </div>

        {units.length > 1 ? (
          <Segmented ariaLabel="Unidade" value={unit} options={units} onChange={changeUnit} />
        ) : (
          <p className="t-sm muted-2 center">gramas</p>
        )}

        <div className="chips center">
          {PRESETS[unit].map((preset) => (
            <Chip
              key={preset}
              label={preset === 0.5 ? '½' : `${preset}${unit === 'g' || unit === 'ml' ? ` ${unit}` : ''}`}
              pressed={quantity === preset}
              onClick={() => setRaw(asText(preset))}
            />
          ))}
        </div>

        {(unit === 'unit' || unit === 'portion') && food.gramsPerUnit != null ? (
          <p className="t-sm muted-2 center">
            {unit === 'unit' ? '1 unidade' : '1 porção'} são {format.number(food.gramsPerUnit, food.gramsPerUnit % 1 ? 1 : 0)}
            {' '}{isPerMl(food) ? 'ml' : 'g'}
          </p>
        ) : null}

        {hasNutrition(food) ? (
          <div className="macro-line">
            {macros.map(({ label, value }) => (
              <div key={label}>
                <span className="value">
                  {value == null ? '—' : `${format.number(value, value < 10 ? 1 : 0)} g`}
                </span>
                <span className="label">{label}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="stack stack-2">
          {note ? <p className="t-sm muted-2">{note}</p> : null}
          <Button
            variant="ghost"
            icon="edit"
            label={hasNutrition(food) ? 'Ver ou corrigir os valores' : 'Acrescentar os valores'}
            onClick={onEditFood}
          />
        </div>
      </div>
    </Sheet>
  );
}
