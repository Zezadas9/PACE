/**
 * Agenda.
 *
 * One screen, four scales. The anchor date is the single piece of state that
 * matters; every view is derived from it, and switching scale keeps the day you
 * were looking at.
 *
 * O endereço pode trazer o dia e a vista (`/agenda?dia=2026-09-21&vista=semana`).
 * É assim que o assistente leva alguém ao horário que acabou de pôr: a agenda
 * abre onde ele está, em vez de abrir em hoje e deixar a pessoa à procura.
 */

import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AGENDA_VIEW_OPTIONS, type AgendaView } from '../../core/constants';
import type { DayKey } from '../../core/types';
import {
  addDaysToKey, addMonthsToKey, addYearsToKey, mediumDate, monthLabel, todayKey,
  weekLabel, yearOf,
} from '../../core/utils/date';
import {
  completeItem, dayAgenda, monthAgenda, setHabitDone, weekAgenda, yearAgenda,
  type AgendaItem,
} from '../../services/agenda';
import { useApp, useFeedback, useStoreVersion } from '../../app/providers/appContext';
import { Screen } from '../../app/navigation/Screen';
import { PageHeader } from '../../ui/page';
import { DateNavigator } from '../../ui/calendar';
import { Fab } from '../../ui/Fab';
import { Segmented } from '../../ui/form';
import { AgendaList } from './AgendaList';
import { CreatePicker, type CreateKind } from './CreatePicker';
import { MonthView, WeekView, YearView } from './views';
import { AgendaSheets, type SheetState } from './AgendaSheets';
import { useProof } from './useProof';
import { AskPace } from '../assistant/AskPace';
import { t } from '../../i18n';

/** As vistas, como se escrevem no endereço. */
const VIEW_PARAM: Record<string, AgendaView> = {
  dia: 'day', semana: 'week', mes: 'month', ano: 'year',
};

function dayParam(value: string | null): DayKey | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? (value as DayKey) : null;
}

function viewParam(value: string | null): AgendaView | null {
  return (value && VIEW_PARAM[value]) || null;
}

export function AgendaScreen(): ReactElement {
  const { repos } = useApp();
  const feedback = useFeedback();
  const version = useStoreVersion();

  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<AgendaView>(() => viewParam(params.get('vista')) ?? 'day');
  const [anchor, setAnchor] = useState<DayKey>(() => dayParam(params.get('dia')) ?? todayKey());
  const [sheet, setSheet] = useState<SheetState>(
    () => (params.get('criar') === 'habito' ? { kind: 'habit' } : null),
  );

  // Um pedido de criar vale uma vez: voltar atrás não reabre o formulário.
  useEffect(() => {
    if (params.has('criar')) setParams({}, { replace: true });
  }, [params, setParams]);

  // Chegar à agenda já estando nela não a volta a montar: sem isto, o botão
  // "Ver na agenda" mudava o endereço e deixava o ecrã no mesmo sítio.
  useEffect(() => {
    const date = dayParam(params.get('dia'));
    const wanted = viewParam(params.get('vista'));
    if (date) setAnchor(date);
    if (wanted) setView(wanted);
  }, [params]);

  const today = todayKey();

  const day = useMemo(() => dayAgenda(repos, anchor), [repos, anchor, version]);
  const week = useMemo(
    () => (view === 'week' ? weekAgenda(repos, anchor) : null),
    [repos, anchor, view, version],
  );
  const month = useMemo(
    () => (view === 'month' ? monthAgenda(repos, anchor) : null),
    [repos, anchor, view, version],
  );
  const year = useMemo(
    () => (view === 'year' ? yearAgenda(repos, yearOf(anchor)) : null),
    [repos, anchor, view, version],
  );

  const shift = useCallback(
    (direction: 1 | -1) => {
      setAnchor((current) => {
        switch (view) {
          case 'day': return addDaysToKey(current, direction);
          case 'week': return addDaysToKey(current, 7 * direction);
          case 'month': return addMonthsToKey(current, direction);
          case 'year': return addYearsToKey(current, direction);
          default: return current;
        }
      });
    },
    [view],
  );

  const label = useMemo(() => {
    switch (view) {
      case 'day': return anchor === today ? t('Hoje') : mediumDate(anchor);
      case 'week': return weekLabel(anchor);
      case 'month': return monthLabel(anchor);
      case 'year': return String(yearOf(anchor));
      default: return '';
    }
  }, [view, anchor, today]);

  const { tapped, sheet: proofSheet } = useProof();

  const onComplete = useCallback(
    (item: AgendaItem, date: DayKey) => {
      if (tapped(item, date, item.done === true)) return;
      const finishes = !item.done && item.value + 1 >= item.target;
      completeItem(repos, item, date);
      if (finishes) feedback.play('complete');
      else feedback.touch();
    },
    [repos, feedback, tapped],
  );

  /** Straight to the target, for the habits that would otherwise take eight taps. */
  const onFill = useCallback(
    (item: AgendaItem, date: DayKey) => {
      if (item.kind !== 'habit') return;
      setHabitDone(repos, item.sourceId, date, true);
      feedback.play('complete');
    },
    [repos, feedback],
  );

  const onOpen = useCallback(
    (item: AgendaItem) => {
      if (item.kind === 'event') {
        const existing = repos.events.byId(item.sourceId);
        if (existing) setSheet({ kind: 'event', existing });
      } else if (item.kind === 'task') {
        const existing = repos.tasks.byId(item.sourceId);
        if (existing) setSheet({ kind: 'task', existing });
      } else if (item.kind === 'habit') {
        const existing = repos.habits.byId(item.sourceId);
        if (existing) setSheet({ kind: 'habit', existing });
      }
    },
    [repos],
  );

  const pick = useCallback((kind: CreateKind) => {
    setSheet({ kind } as SheetState);
  }, []);

  return (
    <>
      <Screen>
        <PageHeader eyebrow={t('Hábitos, tarefas e eventos')} title={t('Agenda')} art="agenda" />
        <Segmented
          ariaLabel={t('Escala da agenda')}
          value={view}
          options={AGENDA_VIEW_OPTIONS}
          onChange={setView}
        />

        <DateNavigator
          label={label}
          onPrev={() => shift(-1)}
          onNext={() => shift(1)}
          onToday={() => setAnchor(today)}
          showToday={anchor !== today}
        />

        {view === 'day' ? (
          <AgendaList agenda={day} onComplete={onComplete} onFill={onFill} onOpen={onOpen} />
        ) : null}

        {view === 'week' && week ? (
          <WeekView
            week={week}
            selected={anchor}
            onSelect={(date) => { setAnchor(date); setView('day'); }}
          />
        ) : null}

        {view === 'month' && month ? (
          <>
            <MonthView month={month} selected={anchor} onSelect={setAnchor} />
            <AgendaList agenda={day} onComplete={onComplete} onFill={onFill} onOpen={onOpen} />
          </>
        ) : null}

        {view === 'year' && year ? (
          <YearView
            year={year}
            onSelectMonth={(monthAnchor) => { setAnchor(monthAnchor); setView('month'); }}
          />
        ) : null}

        <AskPace questions={[
          t('Organiza-me a semana à volta do que já está marcado'),
          t('Onde tenho tempo livre esta semana?'),
          t('Passa o treino de sexta para sábado'),
        ]} />
      </Screen>

      <Fab label={t('Adicionar')} onClick={() => setSheet({ kind: 'picker' })} />

      {sheet?.kind === 'picker' ? (
        <CreatePicker onPick={pick} onClose={() => setSheet(null)} />
      ) : null}

      <AgendaSheets sheet={sheet} date={anchor} onClose={() => setSheet(null)} />
      {proofSheet}
    </>
  );
}

export type { CreateKind };
