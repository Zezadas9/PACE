/**
 * PACE — a ação que acompanha uma resposta.
 *
 * O assistente não é um chat com conselhos: cada resposta que pode virar
 * qualquer coisa traz um cartão com **o que exatamente** vai acontecer, e um
 * botão. Ver antes de aceitar é o ponto — sem isto seria uma coisa a mexer na
 * agenda de alguém com base num palpite.
 */

import { calendar } from '../../i18n/calendar';
import type { ReactElement } from 'react';
import { MEAL_LABELS } from '../../core/constants';
import { fromKey } from '../../core/utils/date';
import type { CoachAction } from '../../domain/coach/types';
import { groupEventItems, weeklyCount } from '../../domain/timetable';
import { portionText } from '../nutrition/foodRows';

/** "seg, qua, sex" — os dias como se leem, não como estão guardados. */
export function describeDays(weekdays: number[]): string {
  if (weekdays.length === 0) return t('sem dia marcado');
  if (weekdays.length === 7) return t('todos os dias');
  return weekdays
    .slice()
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((day) => calendar().weekdaysShort[day] ?? '')
    .join(', ');
}
import { Button } from '../../ui/primitives';
import { t } from '../../i18n';

const WEEKDAY_NAMES = calendar().weekdaysPlain;

const REMOVED = { workout: t('Treino'), habit: t('Hábito'), run_plan: t('Plano de corrida') } as const;

/** "segunda, 04/01/2027": com o dia da semana, vê-se logo se a data está trocada. */
function startLabel(date: string): string {
  const day = fromKey(date);
  const written = date.split('-').reverse().join('/');
  return day ? `${WEEKDAY_NAMES[day.getDay()]}, ${written}` : `a ${written}`;
}

/** Quantas linhas de um plano se mostram antes de "e mais". */
const FEW_LINES = 6;

function summary(action: CoachAction): string[] {
  switch (action.kind) {
    case 'create_workout': {
      const main = action.draft.blocks.filter((block) => block.section === 'main');
      return [
        action.draft.title,
        [
          action.draft.weekdays.length > 0 ? describeDays(action.draft.weekdays) : '',
          t('{0} minutos', action.draft.estimatedMin), t('{0} exercícios', main.length),
        ].filter(Boolean).join(' · '),
        action.draft.startDate ? t('Começa {0}', startLabel(action.draft.startDate)) : '',
        ...main.slice(0, FEW_LINES).map((block) => `${block.exerciseName} — ${amount(block)}`),
        main.length > FEW_LINES ? t('… e mais {0}', main.length - FEW_LINES) : '',
      ].filter(Boolean);
    }
    case 'create_habits':
      return action.drafts.map((draft) => {
        const when = draft.frequency === 'daily' ? t('todos os dias') : describeDays(draft.weekdays);
        return `${draft.title} — ${when}${draft.timeOfDay ? `, ${draft.timeOfDay}` : ''}`;
      });
    case 'create_run_plan':
      return [
        t('{0} semanas · {1} sessões', action.draft.weeks, action.draft.sessions.length),
        t('Começa {0}', startLabel(action.draft.startDate)),
        t('Sobe no máximo 10% por semana.'),
      ];
    case 'apply_schedule': {
      const linhas = action.draft.items.slice(0, 5).map((item) => (item.kind === 'water'
        ? t('{0} — todos os dias', item.label)
        : `${[WEEKDAY_NAMES[item.weekday], item.time].filter(Boolean).join(' ')} — ${item.label}`));
      return [
        action.draft.summary.length > 0 ? t('Vou adicionar: {0}', action.draft.summary.join(', ')) : '',
        ...linhas,
        action.draft.items.length > 5 ? t('… e mais {0}', action.draft.items.length - 5) : '',
        action.draft.untouched.length > 0
          ? t('{0} compromissos ficam como estão', action.draft.untouched.length)
          : '',
      ].filter(Boolean);
    }
    case 'create_playlist': {
      const lista = action.draft;
      const onde = lista.forRun
        ? t('para as corridas')
        : lista.forWorkout ? t('para o treino {0}', lista.forWorkout) : t('nas tuas playlists');
      return [
        t('{0} músicas · {1}', lista.tracks.length, onde),
        ...lista.tracks.slice(0, 5).map((track) => `${track.title} — ${track.artist}`),
        lista.tracks.length > 5 ? t('… e mais {0}', lista.tracks.length - 5) : '',
        t('Cada música abre na tua app de música.'),
      ].filter(Boolean);
    }
    case 'create_events': {
      const aulas = groupEventItems(action.draft.items);
      const vezes = weeklyCount(action.draft.items);
      return [
        t('{0} · {1} {2} por semana', action.draft.title, vezes, vezes === 1 ? t('marcação') : t('marcações')),
        ...aulas.slice(0, 4).map((item) => `${item.title} — ${describeDays(item.weekdays)}, `
          + `${item.startTime}${item.endTime ? `–${item.endTime}` : ''}`),
        aulas.length > 4 ? t('… e mais {0}', aulas.length - 4) : '',
        action.draft.until ? t('Até {0}', action.draft.until.split('-').reverse().join('/')) : '',
        action.draft.unreadable.length > 0
          ? t('Ficou por ler: {0}', action.draft.unreadable.length === 1 ? t('1 coisa') : t('{0} coisas', action.draft.unreadable.length))
          : '',
        t('Nada do que já tens na agenda é alterado.'),
      ].filter(Boolean);
    }
    case 'create_meal_plan': {
      const { title, entries } = action.draft;
      const meals = entries.reduce((sum, entry) => sum + new Set(entry.weekdays).size, 0);
      return [
        title,
        t('{0} refeições por semana, que se repetem até mudares', meals),
        ...entries.slice(0, FEW_LINES).map((entry) => `${MEAL_LABELS[entry.type]}, ${describeDays(entry.weekdays)} — `
          + entry.items.map((item) => `${item.foodName} ${portionText(item)}`).join(', ')),
        entries.length > FEW_LINES ? t('… e mais {0}', entries.length - FEW_LINES) : '',
      ].filter(Boolean);
    }
    case 'log_meal': {
      const { items } = action.draft;
      return [
        ...items.slice(0, 6).map((item) => `${item.foodName} — ${portionText(item)}`),
        items.length > 6 ? t('… e mais {0}', items.length - 6) : '',
        t('Confirmas as quantidades antes de registar.'),
      ].filter(Boolean);
    }
    case 'remove':
      return [
        ...(action.draft.targets ?? []).map(({ kind, title }) => t('{0}: {1}', REMOVED[kind], title)),
        t('O histórico do que já fizeste fica guardado.'),
      ];
    case 'move_workout':
      return [
        t('De {0} para {1}', WEEKDAY_NAMES[action.from], WEEKDAY_NAMES[action.to]),
        t('Os outros dias do plano não mudam.'),
      ];
    default:
      return [];
  }
}

/**
 * Quantas séries, e de quê.
 *
 * Nem todos os exercícios se contam por repetições: um exercício de condução
 * de bola ou uma prancha contam-se por tempo, e mostrar "4×—" a esses era
 * mostrar um traço onde havia um número.
 */
export function amount(block: { sets: number; reps: number | null; durationSec: number | null }): string {
  if (block.reps != null) return `${block.sets}×${block.reps}`;
  if (block.durationSec != null) {
    const minutos = Math.round(block.durationSec / 60);
    return minutos >= 1 ? `${block.sets}× ${minutos} min` : `${block.sets}× ${block.durationSec} s`;
  }
  return t('{0} séries', block.sets);
}

export function ActionCard({
  action, onRun, busy, done = false,
}: {
  action: CoachAction;
  onRun: (action: CoachAction) => void;
  busy: boolean;
  /** Já foi guardada, e não se guarda duas vezes. */
  done?: boolean;
}): ReactElement {
  const lines = summary(action);

  if (action.kind === 'open') {
    return (
      <div className="coach-action">
        <Button variant="outline" label={action.label} onClick={() => onRun(action)} />
      </div>
    );
  }

  return (
    <div className="coach-action coach-action-card">
      <p className="t-eyebrow">{t('Proposta')}</p>
      <ul>
        {lines.map((line, index) => <li key={index}>{line}</li>)}
      </ul>
      <Button
        variant={action.kind === 'remove' ? 'danger' : 'primary'}
        block
        label={!done ? action.label : action.kind === 'remove' ? t('Feito') : t('Guardado')}
        disabled={busy || done}
        onClick={() => onRun(action)}
      />
      {done ? null : <p className="t-sm muted-2">{t('Só acontece depois de confirmares.')}</p>}
    </div>
  );
}
