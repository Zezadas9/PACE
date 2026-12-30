/**
 * The read-only blocks of the nutrition screen: the day's totals, water,
 * goals, the meals themselves, and the history behind them.
 */

import type { ReactElement } from 'react';
import { MEAL_LABELS, WATER_PRESETS } from '../../core/constants';
import type { MealPlan, NutritionGoal } from '../../core/types';
import { mediumDate } from '../../core/utils/date';
import * as format from '../../core/utils/format';
import type {
  DayAverage, Nutrient, NutritionProgress, NutritionTotals,
} from '../../domain/nutrition';
import type { DayMeal, NutritionDay } from '../../services/nutrition';
import { Card, SectionHeader } from '../../ui/primitives';
import {
  EmptyState, Metric, ProgressBar, Ring, Row, Rows,
} from '../../ui/data';
import { BarChart, type ChartPoint } from '../../ui/charts';
import { BrandIcon } from '../../ui/BrandIcon';
import { NUTRIENT_LABELS, NutrientLine, unknownNote } from './nutrients';
import { describeNutritionGoal, unitFor } from './NutritionGoalForm';

const MACROS: readonly Nutrient[] = ['protein', 'carbs', 'fat', 'fiber'];

/**
 * O dia num cartão: as calorias, os macros, e quanto falta para as metas.
 *
 * Sem metas são só números. Um dia de comida sem rótulos lê-se como
 * desconhecido, nunca como zero calorias.
 */
export function DayCard({
  totals, targets, onTargets,
}: {
  totals: NutritionTotals;
  targets: NutritionDay['targets'];
  onTargets: () => void;
}): ReactElement {
  const kcal = totals.values.kcal;
  const goal = targets.calories?.target ?? null;
  const value = kcal == null ? '—' : format.number(Math.round(kcal), 0);
  const missing = totals.unknown.kcal > 0;
  const partial = (['kcal', ...MACROS] as const).some(
    (nutrient) => totals.values[nutrient] != null && totals.unknown[nutrient] > 0,
  );
  const targetOf: Partial<Record<Nutrient, number>> = {
    protein: targets.protein?.target,
    carbs: targets.carbs?.target,
    fat: targets.fat?.target,
    fiber: targets.fiber?.target,
  };
  const hasTargets = Object.keys(targets).length > 0;

  return (
    <Card>
      <div className="row row-between">
        <p className="t-eyebrow">Energia e nutrientes</p>
        <button type="button" className="card-link" onClick={onTargets}>
          {hasTargets ? 'Metas' : 'Definir metas'}
        </button>
      </div>
      <div className="day-energy">
        {goal != null ? (
          <Ring
            progress={(kcal ?? 0) / goal}
            size={112}
            stroke={9}
            label={kcal != null && missing ? `${value}*` : value}
            sublabel="kcal"
            ariaLabel={`${value} de ${format.number(goal, 0)} kcal`}
          />
        ) : null}
        <div className="grow">
          {goal == null ? (
            <p className="t-display">
              {value}{kcal != null && missing ? <i className="partial">*</i> : null}
            </p>
          ) : null}
          <p className="t-sm muted">{energyNote(kcal, goal, missing)}</p>
        </div>
      </div>
      <div className="nutrient-lines">
        {MACROS.map((nutrient) => (
          <NutrientLine
            key={nutrient}
            nutrient={nutrient}
            totals={totals}
            target={targetOf[nutrient] ?? null}
          />
        ))}
      </div>
      {partial ? (
        /* Sem contagem de propósito: a cada nutriente pode faltar um número
           diferente de alimentos. */
        <p className="nutrient-note t-sm muted-2">
          * Há alimentos sem este valor: o total real é maior.
        </p>
      ) : null}
    </Card>
  );
}

function energyNote(kcal: number | null, goal: number | null, missing: boolean): string {
  if (goal == null) return kcal == null ? 'sem valores nutricionais' : 'kcal';
  const left = Math.round(goal - (kcal ?? 0));
  const aim = `Meta de ${format.kcal(goal)}`;
  if (left <= 0) return left === 0 ? `${aim}, cumprida.` : `${aim}. Passaste ${format.number(-left, 0)}.`;
  // Com alimentos por contar já se comeu mais do que isto, e falta menos.
  return `${aim}. Faltam ${missing ? 'no máximo ' : ''}${format.number(left, 0)}.`;
}

export function WaterCard({
  ml, goal, onAdd, onUndo,
}: {
  ml: number;
  goal: NutritionProgress | null;
  onAdd: (ml: number) => void;
  onUndo: () => void;
}): ReactElement {
  return (
    <Card tone="blue">
      <div className="row row-between">
        <div className="grow">
          <p className="t-eyebrow">Água</p>
          <p className="t-h1" style={{ marginTop: '0.25rem' }}>
            {/* A chave muda com o valor: é o que faz a animação repetir a cada
                copo em vez de tocar uma só vez. */}
            <span className="water-total" key={ml}>{format.number(ml, 0)}</span>
            {' '}
            <span className="t-sm muted-2">ml</span>
          </p>
        </div>
        <BrandIcon name="hidratacao" size={44} float />
      </div>

      {goal ? (
        <div className="stack stack-2" style={{ marginTop: '0.9rem' }}>
          <ProgressBar ratio={goal.ratio} />
          <p className="t-sm muted">
            {goal.complete
              ? 'Objetivo cumprido'
              : `Faltam ${format.number(goal.target - ml, 0)} ml`}
          </p>
        </div>
      ) : null}

      <div className="water-row">
        {WATER_PRESETS.map((preset) => (
          <button key={preset} type="button" className="water-add" onClick={() => onAdd(preset)}>
            +{preset}
            <span>ml</span>
          </button>
        ))}
        <button
          type="button"
          className="water-undo"
          onClick={onUndo}
          disabled={ml === 0}
          aria-label="Anular último registo"
        >
          Anular
        </button>
      </div>
    </Card>
  );
}

/** Os objetivos que não são metas do dia: por semana, de refeições, próprios. */
export function GoalsSection({
  goals, onAdd, onEdit,
}: {
  goals: NutritionProgress[];
  onAdd: () => void;
  onEdit: (goal: NutritionGoal) => void;
}): ReactElement | null {
  if (goals.length === 0) return null;
  return (
    <section>
      <SectionHeader title="Outros objetivos" actionLabel="Novo" onAction={onAdd} />
      <div className="stack stack-3">
        {goals.map((progress) => (
          <button
            key={progress.goal.id}
            type="button"
            className="goal-card"
            data-complete={String(progress.complete)}
            onClick={() => onEdit(progress.goal)}
          >
            <div className="row row-between">
              <span className="title">
                {progress.goal.title || describeNutritionGoal(progress.goal)}
              </span>
              <span className="t-num">
                {progress.current == null ? '—' : `${Math.round(progress.ratio * 100)}%`}
              </span>
            </div>
            <ProgressBar ratio={progress.ratio} />
            <span className="sub t-sm muted">{goalNote(progress)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** What is left, or why the app cannot say. */
function goalNote(progress: NutritionProgress): string {
  if (progress.goal.metric === 'custom') return 'Acompanhado por ti';
  if (progress.current == null) return 'Sem dados suficientes';
  if (progress.complete) return 'Concluído';

  const unit = unitFor(progress.goal);
  const left = Math.max(0, Math.round(progress.target - progress.current));
  const missing = unknownNote(progress.unknownItems);
  return `Faltam ${format.number(left, 0)}${unit ? ` ${unit}` : ''}${missing ? ` · ${missing}` : ''}`;
}

export function MealsSection({
  meals, onOpen, onComplete, onAdd,
}: {
  meals: DayMeal[];
  onOpen: (meal: DayMeal) => void;
  onComplete: (meal: DayMeal) => void;
  onAdd: () => void;
}): ReactElement {
  const planned = meals.filter((meal) => meal.planEntry).length;

  return (
    <section>
      <SectionHeader
        title="Refeições"
        actionLabel={planned > 0 ? `${planned} do plano` : undefined}
      />
      {meals.length === 0 ? (
        <EmptyState
          brand="alimentacao"
          title="Sem refeições"
          body="Regista o que comeste, ou cria um plano para o dia aparecer feito."
          actionLabel="Registar refeição"
          onAction={onAdd}
        />
      ) : (
        <Card variant="flush">
          <Rows>
            {meals.map((meal) => (
              <Row
                key={meal.key}
                tick={!!meal.planEntry}
                done={false}
                icon={meal.planEntry ? undefined : 'utensils'}
                chevron={!meal.planEntry}
                title={MEAL_LABELS[meal.type]}
                sub={[
                  meal.time,
                  meal.itemNames.join(', ') || 'Sem alimentos',
                ].filter(Boolean).join(' · ')}
                trail={mealTrail(meal)}
                onClick={() => (meal.planEntry ? onComplete(meal) : onOpen(meal))}
              />
            ))}
          </Rows>
        </Card>
      )}
    </section>
  );
}

function mealTrail(meal: DayMeal): string {
  if (meal.planEntry) return 'Marcar';
  const kcal = meal.totals.values.kcal;
  return kcal == null ? '—' : format.kcal(kcal);
}

export function PlanSection({
  entries, previous, onAdd, onEdit, onRestore,
}: {
  entries: Array<{ id: string; weekday: number; label: string; sub: string }>;
  /** O plano que se usava antes deste, quando há um. */
  previous: MealPlan | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onRestore: (plan: MealPlan) => void;
}): ReactElement {
  const names = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const order = [1, 2, 3, 4, 5, 6, 0];

  return (
    <section className="stack stack-4">
      <SectionHeader title="Plano da semana" actionLabel="Nova" onAction={onAdd} />
      {entries.length === 0 ? (
        <EmptyState
          brand="agenda"
          title="Sem plano"
          body="Define as refeições de cada dia. Depois é só marcar como feitas."
          actionLabel="Criar refeição do plano"
          onAction={onAdd}
        />
      ) : (
        order
          .filter((weekday) => entries.some((entry) => entry.weekday === weekday))
          .map((weekday) => (
            <div key={weekday} className="stack stack-2">
              <p className="t-eyebrow">{names[weekday]}</p>
              <Card variant="flush">
                <Rows>
                  {entries
                    .filter((entry) => entry.weekday === weekday)
                    .map((entry) => (
                      <Row
                        key={entry.id}
                        icon="utensils"
                        title={entry.label}
                        sub={entry.sub}
                        chevron
                        onClick={() => onEdit(entry.id)}
                      />
                    ))}
                </Rows>
              </Card>
            </div>
          ))
      )}
      {previous ? (
        <Card variant="flush">
          <Rows>
            <Row
              icon="utensils" title="Voltar ao plano anterior"
              sub={`${previous.title}, ${previous.entries.length === 1 ? '1 refeição' : `${previous.entries.length} refeições`}`}
              chevron onClick={() => onRestore(previous)}
            />
          </Rows>
        </Card>
      ) : null}
    </section>
  );
}

/** O que se comeu em média, só nos dias em que se registou. */
function AverageSection({
  average, targets,
}: {
  average: DayAverage;
  targets: NutritionDay['targets'];
}): ReactElement | null {
  if (average.days === 0) return null;
  const goal = targets.calories?.target;
  const days = average.days === 1 ? 'o único dia registado' : `os ${average.days} dias registados`;
  return (
    <section>
      <SectionHeader title="Média por dia" />
      <Card variant="quiet">
        <div className="grid-2">
          <Metric
            label={goal == null ? 'Energia' : `Energia, meta ${format.number(goal, 0)}`}
            value={average.values.kcal == null ? '—' : format.number(Math.round(average.values.kcal), 0)}
            suffix="kcal"
          />
          {MACROS.slice(0, 3).map((nutrient) => {
            const value = average.values[nutrient];
            const target = targets[nutrient as 'protein' | 'carbs' | 'fat']?.target;
            return (
              <Metric
                key={nutrient}
                label={NUTRIENT_LABELS[nutrient] + (target == null ? '' : `, meta ${format.number(target, 0)}`)}
                value={value == null ? '—' : format.number(Math.round(value), 0)}
                suffix="g"
              />
            );
          })}
        </div>
        <p className="t-sm muted-2" style={{ marginTop: '0.9rem' }}>
          {`Conta ${days} nos 7 anteriores ao dia aberto.`}
          {average.incompleteDays > 0
            ? ` Em ${average.incompleteDays} ${average.incompleteDays === 1 ? 'faltavam' : 'deles faltavam'} valores de alguns alimentos: a média real é maior.`
            : ''}
        </p>
      </Card>
    </section>
  );
}

export function HistorySection({
  day, recent, onOpen,
}: {
  day: NutritionDay;
  recent: DayMeal[];
  onOpen: (meal: DayMeal) => void;
}): ReactElement {
  const points: ChartPoint[] = day.calories.map((entry, index) => ({
    key: entry.date,
    value: entry.kcal ?? 0,
    label: index % 3 === 0 ? String(Number(entry.date.slice(8, 10))) : '',
    current: index === day.calories.length - 1,
  }));

  return (
    <div className="stack stack-6">
      <section>
        <SectionHeader title="Consistência" />
        <Card variant="quiet">
          <div className="grid-2">
            <Metric
              label="Dias registados"
              value={String(day.consistency.daysLogged)}
              suffix={`/${day.consistency.daysTracked}`}
            />
            <Metric
              label="Consistência"
              value={format.percent(day.consistency.consistency)}
            />
            <Metric label="Seguidos" value={String(day.consistency.current)} suffix="dias" />
            <Metric
              label="Refeições no dia"
              value={String(day.meals.filter((meal) => meal.meal).length)}
            />
          </div>
          {/* Consistency here is about logging, not about what was eaten. */}
          <p className="t-sm muted-2" style={{ marginTop: '0.9rem' }}>
            Mede o hábito de registar, não a qualidade da alimentação.
          </p>
        </Card>
      </section>

      <AverageSection average={day.average} targets={day.targets} />

      <section>
        <SectionHeader title="Energia (14 dias)" />
        <Card variant="quiet">
          <BarChart
            points={points}
            format={(value) => `${Math.round(value)} kcal`}
            emptyLabel="Sem valores nutricionais registados"
          />
        </Card>
      </section>

      <section>
        <SectionHeader title="Últimas refeições" />
        {recent.length === 0 ? (
          <EmptyState brand="estatisticas" title="Sem histórico" />
        ) : (
          <Card variant="flush">
            <Rows>
              {recent.map((meal) => (
                <Row
                  key={meal.key}
                  icon="utensils"
                  title={MEAL_LABELS[meal.type]}
                  sub={[
                    meal.meal ? mediumDate(meal.meal.date) : null,
                    meal.itemNames.join(', '),
                  ].filter(Boolean).join(' · ')}
                  trail={mealTrail(meal)}
                  chevron
                  onClick={() => onOpen(meal)}
                />
              ))}
            </Rows>
          </Card>
        )}
      </section>
    </div>
  );
}
