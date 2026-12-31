/**
 * Alimentação — what was eaten today, what the plan says, and how the logging
 * has been going.
 *
 * Three views rather than one long page: the day you are living, the week you
 * decided in advance, and the record behind both. Nothing here grades a diet or
 * suggests a target — PACE counts what is entered and says when it cannot.
 */

import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { MEAL_LABELS } from '../../core/constants';
import { createMealPlan } from '../../core/factories';
import type {
  DayKey, Food, MealPlanEntry, NutritionGoal,
} from '../../core/types';
import { addDaysToKey, longDate, mediumDate, todayKey } from '../../core/utils/date';
import { createId } from '../../core/utils/id';
import {
  activePlan, addWater, completePlanEntry, dailyTargetValues, deleteGoal, deleteMeal,
  deletePlanEntry, draftFromMeal, draftItems, emptyMealDraft, nutritionDay, previousPlan, recentMeals,
  saveDailyTargets, saveFood, saveGoal, saveMeal, savePlan, savePlanEntry, suggestedMeal,
  switchPlan, toMealItems, undoWater, usualMeals,
  type DayMeal, type MealDraft, type MealItemDraft,
} from '../../services/nutrition';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { useUi } from '../../app/providers/uiContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { Segmented } from '../../ui/form';
import { DateNavigator } from '../../ui/calendar';
import { Fab } from '../../ui/Fab';
import { MealForm } from './MealForm';
import { FoodForm } from './FoodForm';
import { MealPlanForm, type PlanEntryDraft } from './MealPlanForm';
import { FoodPicker, type PickerStart } from './FoodPicker';
import { NutritionGoalForm, describeNutritionGoal } from './NutritionGoalForm';
import { TargetsForm } from './TargetsForm';
import {
  DayCard, GoalsSection, HistorySection, MealsSection, PlanSection, WaterCard,
} from './sections';
import { AskPace } from '../assistant/AskPace';
import { usePremium } from '../subscription/PremiumInvite';
import { useLocation, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';

type View = 'diary' | 'plan' | 'history';

const VIEW_OPTIONS = [
  { id: 'diary' as const, label: t('Diário') },
  { id: 'plan' as const, label: t('Plano') },
  { id: 'history' as const, label: t('Histórico') },
];

/** Uma folha com alimentos dentro: uma refeição, ou uma refeição do plano. */
type ItemsSheet =
  | { kind: 'meal'; draft: MealDraft }
  | { kind: 'plan'; draft: PlanEntryDraft };

/** Escolher um alimento, por cima da refeição a que ele se vai juntar. */
type PickerSheet = { kind: 'picker'; start: PickerStart; back: ItemsSheet };

type SheetState =
  | ItemsSheet
  | PickerSheet
  /** O desvio para preencher os valores de um alimento, e o caminho de volta. */
  | { kind: 'food'; food: Food; editing?: MealItemDraft; back: ItemsSheet }
  | { kind: 'targets' }
  | { kind: 'goal'; goal?: NutritionGoal }
  | null;

function withItems(
  sheet: ItemsSheet,
  change: (items: MealItemDraft[]) => MealItemDraft[],
): ItemsSheet {
  const items = change(sheet.draft.items);
  return sheet.kind === 'meal'
    ? { kind: 'meal', draft: { ...sheet.draft, items } }
    : { kind: 'plan', draft: { ...sheet.draft, items } };
}

/** O mesmo alimento na mesma unidade soma-se; não abre outra linha. */
function addItem(items: MealItemDraft[], added: MealItemDraft): MealItemDraft[] {
  const same = items.find((item) => item.food.id === added.food.id && item.unit === added.unit);
  if (!same) return [...items, added];
  return items.map((item) => (item === same
    ? { ...item, quantity: Math.round((item.quantity + added.quantity) * 10) / 10 }
    : item));
}

function emptyPlanDraft(): PlanEntryDraft {
  return { id: null, weekdays: [], type: 'lunch', time: null, notes: null, items: [] };
}

export function NutritionScreen(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const { confirm, toast } = useUi();
  const navigate = useNavigate();
  const version = useStoreVersion();
  const premium = usePremium();

  const today = todayKey();
  // Quem vem do botão do Hoje já disse ao que vinha: abre logo o formulário.
  const location = useLocation();
  const asked = location.state as { registar?: boolean; dia?: DayKey } | null;
  const [date, setDate] = useState<DayKey>(asked?.dia ?? today);
  const [view, setView] = useState<View>('diary');
  const newMeal = (day: DayKey): ItemsSheet => (
    { kind: 'meal', draft: emptyMealDraft(day, suggestedMeal(repos, day)) }
  );
  const wanted = asked?.registar === true;
  const [sheet, setSheet] = useState<SheetState>(
    () => (wanted ? newMeal(date) : null),
  );
  useEffect(() => {
    if (wanted) navigate('/alimentacao', { replace: true, state: null });
  }, [wanted, navigate]);

  const model = useMemo(() => nutritionDay(repos, date), [repos, date, version]);
  const foods = useMemo(() => repos.foods.all(), [repos, version]);
  const history = useMemo(() => recentMeals(repos), [repos, version]);
  const plan = useMemo(() => activePlan(repos), [repos, version]);
  const previous = useMemo(() => previousPlan(repos), [repos, version]);

  const mealType = sheet?.kind === 'meal' ? sheet.draft.type : null;
  const usual = useMemo(
    () => (mealType ? usualMeals(repos, mealType) : []),
    [repos, mealType, version],
  );

  const planRows = useMemo(
    () => (plan?.entries ?? []).map((entry) => ({
      id: entry.id,
      weekday: entry.weekday,
      label: MEAL_LABELS[entry.type],
      sub: [
        entry.time,
        entry.items
          .map((item) => foods.find((food) => food.id === item.foodId)?.name ?? t('Alimento'))
          .join(', '),
      ].filter(Boolean).join(' · '),
    })),
    [plan, foods],
  );

  /* --- Actions ------------------------------------------------------------------ */

  const openMeal = useCallback((meal: DayMeal) => {
    if (!meal.meal) return;
    setSheet({ kind: 'meal', draft: draftFromMeal(meal.meal, foods) });
  }, [foods]);

  const complete = useCallback((meal: DayMeal) => {
    if (!meal.planEntry) return;
    completePlanEntry(repos, meal.planEntry, date);
    feedback.play('complete');
    toast(t('Refeição marcada.'));
  }, [repos, date, feedback, toast]);

  const pick = useCallback((back: ItemsSheet, start: PickerStart = {}) => {
    setSheet({ kind: 'picker', start, back });
  }, []);

  const savePlanDraft = useCallback((draft: PlanEntryDraft) => {
    const target = plan ?? savePlan(repos, createMealPlan({ title: t('Plano') }));
    const items = toMealItems(repos, draft.items);

    // One entry per weekday chosen: the plan is per day, so five weekdays is
    // five entries, and each can later be edited or dropped on its own.
    if (draft.id) {
      const weekday = draft.weekdays[0] ?? 0;
      savePlanEntry(repos, target.id, {
        id: draft.id, weekday, type: draft.type, time: draft.time, notes: draft.notes, items,
      });
    } else {
      for (const weekday of draft.weekdays) {
        savePlanEntry(repos, target.id, {
          id: createId(), weekday, type: draft.type, time: draft.time, notes: draft.notes, items,
        });
      }
    }
    setSheet(null);
    toast(draft.id ? t('Plano atualizado.') : t('Refeição adicionada ao plano.'));
  }, [repos, plan, toast]);

  const label = view === 'plan' ? t('Semana') : date === today ? t('Hoje') : mediumDate(date);

  return (
    <>
      <Screen>
        <PageHeader
          eyebrow={view === 'plan' ? t('Plano') : longDate(date)}
          title={t('Alimentação')}
          art="alimentacao"
          subtitle={t('Refeições, água e o que ficou registado.')}
        />

        <Segmented ariaLabel={t('Vista')} value={view} options={VIEW_OPTIONS} onChange={setView} />

        {view === 'diary' ? (
          <>
            <DateNavigator
              label={label}
              onPrev={() => setDate((current) => addDaysToKey(current, -1))}
              onNext={() => setDate((current) => addDaysToKey(current, 1))}
              onToday={() => setDate(today)}
              showToday={date !== today}
            />
            <DayCard
              totals={model.totals}
              targets={model.targets}
              onTargets={() => setSheet({ kind: 'targets' })}
            />
            <WaterCard
              ml={model.waterMl}
              goal={model.targets.water ?? null}
              onAdd={(ml) => {
                addWater(repos, ml, date);
                feedback.touch('light');
              }}
              onUndo={() => undoWater(repos, date)}
            />
            <MealsSection
              meals={model.meals}
              onOpen={openMeal}
              onComplete={complete}
              onAdd={() => setSheet(newMeal(date))}
            />
            <GoalsSection
              goals={model.goals}
              onAdd={() => setSheet({ kind: 'goal' })}
              onEdit={(goal) => setSheet({ kind: 'goal', goal })}
            />
          </>
        ) : null}

        {view === 'plan' ? (
          <PlanSection
            entries={planRows}
            onAdd={() => setSheet({ kind: 'plan', draft: emptyPlanDraft() })}
            onEdit={(id) => {
              const entry = plan?.entries.find((candidate) => candidate.id === id);
              if (!entry) return;
              setSheet({ kind: 'plan', draft: planDraftFrom(entry, foods) });
            }}
            previous={previous}
            onRestore={(old) => {
              switchPlan(repos, old.id);
              toast(t('Voltaste a "{0}".', old.title));
            }}
          />
        ) : null}

        {view === 'history' ? (
          <HistorySection day={model} recent={history} onOpen={openMeal} />
        ) : null}

        <AskPace
          photo={{
            label: t('Fotografar refeição'),
            question: t('O que tem esta refeição, e quantas calorias?'),
          }}
          questions={[
            t('Dá-me ideias para o jantar'),
            t('Como está a minha alimentação esta semana?'),
            t('Quanta proteína devo comer por dia?'),
          ]}
        />
      </Screen>

      {view !== 'history' ? (
        <Fab
          label={view === 'plan' ? t('Adicionar ao plano') : t('Registar refeição')}
          onClick={() => setSheet(
            view === 'plan'
              ? { kind: 'plan', draft: emptyPlanDraft() }
              : newMeal(date),
          )}
        />
      ) : null}

      {sheet?.kind === 'meal' ? (
        <MealForm
          draft={sheet.draft}
          usual={usual}
          onChange={(draft) => setSheet({ kind: 'meal', draft })}
          onAddFood={() => pick(sheet)}
          onScan={() => pick(sheet, { scan: true })}
          onEditItem={(editing) => pick(sheet, { editing })}
          onClose={() => setSheet(null)}
          onSave={(draft) => {
            saveMeal(repos, draft);
            feedback.play('complete');
            setSheet(null);
            toast(draft.id ? t('Refeição atualizada.') : t('Refeição registada.'));
          }}
          onDelete={sheet.draft.id ? () => {
            const id = sheet.draft.id;
            void (async () => {
              const ok = await confirm({
                title: t('Apagar refeição?'), confirmLabel: t('Apagar'), danger: true,
              });
              if (!ok || !id) return;
              deleteMeal(repos, id);
              setSheet(null);
            })();
          } : undefined}
        />
      ) : null}

      {sheet?.kind === 'plan' ? (
        <MealPlanForm
          draft={sheet.draft}
          onChange={(draft) => setSheet({ kind: 'plan', draft })}
          onAddFood={() => pick(sheet)}
          onScan={() => pick(sheet, { scan: true })}
          onEditItem={(editing) => pick(sheet, { editing })}
          onClose={() => setSheet(null)}
          onSave={savePlanDraft}
          onDelete={sheet.draft.id ? () => {
            const id = sheet.draft.id;
            void (async () => {
              const ok = await confirm({
                title: t('Apagar do plano?'), confirmLabel: t('Apagar'), danger: true,
              });
              if (!ok || !id || !plan) return;
              deletePlanEntry(repos, plan.id, id);
              setSheet(null);
            })();
          } : undefined}
        />
      ) : null}

      {sheet?.kind === 'picker' ? (
        <FoodPicker
          start={sheet.start}
          type={sheet.back.draft.type}
          count={sheet.back.draft.items.length}
          onAdd={(item) => {
            // A lista fica aberta: uma refeição raramente é um alimento só.
            setSheet({
              kind: 'picker', start: {}, back: withItems(sheet.back, (items) => addItem(items, item)),
            });
            feedback.touch('light');
            toast(t('{0} na refeição.', item.food.name));
          }}
          onReplace={(item) => setSheet(withItems(
            sheet.back,
            (items) => items.map((other) => (other.id === item.id ? item : other)),
          ))}
          onRemove={(id) => setSheet(withItems(
            sheet.back,
            (items) => items.filter((other) => other.id !== id),
          ))}
          onEditFood={(food, editing) => setSheet({
            kind: 'food', food, editing, back: sheet.back,
          })}
          onClose={() => setSheet(sheet.back)}
        />
      ) : null}

      {sheet?.kind === 'food' ? (
        <FoodForm
          food={sheet.food}
          onClose={() => setSheet({
            kind: 'picker', start: { editing: sheet.editing }, back: sheet.back,
          })}
          onSave={(draft) => {
            const food = saveFood(repos, draft);
            toast(t('Alimento guardado.'));
            setSheet({
              kind: 'picker',
              start: { food, editing: sheet.editing },
              // O mesmo alimento noutra linha da refeição muda com ele.
              back: withItems(sheet.back, (items) => items.map(
                (item) => (item.food.id === food.id ? { ...item, food } : item),
              )),
            });
          }}
          // Na versão normal não há atalho: levava a um convite, e perdia-se a refeição.
          onAskPace={!premium ? undefined : (name) => {
            const { items } = sheet.back.draft;
            void (async () => {
              const ok = items.length === 0 || await confirm({
                title: t('Sair desta refeição?'),
                body: t('A pergunta abre na IA, e o que já juntaste aqui não fica guardado.'),
                confirmLabel: t('Sair'),
              });
              if (!ok) return;
              setSheet(null);
              navigate(`/ia?pergunta=${encodeURIComponent(
                t('Quantas calorias e macronutrientes tem {0}?', name || t('este alimento')),
              )}`);
            })();
          }}
        />
      ) : null}

      {sheet?.kind === 'targets' ? (
        <TargetsForm
          values={dailyTargetValues(repos.nutritionGoals.all())}
          onClose={() => setSheet(null)}
          onOther={() => setSheet({ kind: 'goal' })}
          onSave={(values) => {
            saveDailyTargets(repos, values, describeNutritionGoal);
            setSheet(null);
            toast(t('Metas guardadas.'));
          }}
        />
      ) : null}

      {sheet?.kind === 'goal' ? (
        <NutritionGoalForm
          existing={sheet.goal}
          onClose={() => setSheet(null)}
          onSave={(goal) => {
            saveGoal(repos, goal, sheet.goal?.id);
            setSheet(null);
            toast(sheet.goal ? t('Objetivo atualizado.') : t('Objetivo criado.'));
          }}
          onDelete={sheet.goal ? () => {
            const id = sheet.goal?.id;
            void (async () => {
              const ok = await confirm({
                title: t('Apagar objetivo?'), confirmLabel: t('Apagar'), danger: true,
              });
              if (!ok || !id) return;
              deleteGoal(repos, id);
              setSheet(null);
            })();
          } : undefined}
        />
      ) : null}
    </>
  );
}

function planDraftFrom(entry: MealPlanEntry, foods: Food[]): PlanEntryDraft {
  return {
    id: entry.id,
    weekdays: [entry.weekday],
    type: entry.type,
    time: entry.time,
    notes: entry.notes,
    items: draftItems(entry.items, foods),
  };
}
