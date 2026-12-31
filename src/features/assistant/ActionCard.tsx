/**
 * PACE — a ação que acompanha uma resposta.
 *
 * O assistente não é um chat com conselhos: cada resposta que pode virar
 * qualquer coisa traz um cartão com **o que exatamente** vai acontecer, e um
 * botão. Ver antes de aceitar é o ponto — sem isto seria uma coisa a mexer na
 * agenda de alguém com base num palpite.
 */

import type { ReactElement } from 'react';
import { MEAL_LABELS } from '../../core/constants';
import { fromKey } from '../../core/utils/date';
import type { CoachAction } from '../../domain/coach/types';
import { groupEventItems, weeklyCount } from '../../domain/timetable';
import { portionText } from '../nutrition/foodRows';

/** "seg, qua, sex" — os dias como se leem, não como estão guardados. */
export function describeDays(weekdays: number[]): string {
  if (weekdays.length === 0) return 'sem dia marcado';
  if (weekdays.length === 7) return 'todos os dias';
  return weekdays
    .slice()
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((day) => WEEKDAY_NAMES[day]?.slice(0, 3) ?? '')
    .join(', ');
}
import { Button } from '../../ui/primitives';

const WEEKDAY_NAMES = [
  'domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado',
];

const REMOVED = { workout: 'Treino', habit: 'Hábito', run_plan: 'Plano de corrida' } as const;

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
          `${action.draft.estimatedMin} minutos`, `${main.length} exercícios`,
        ].filter(Boolean).join(' · '),
        action.draft.startDate ? `Começa ${startLabel(action.draft.startDate)}` : '',
        ...main.slice(0, FEW_LINES).map((block) => `${block.exerciseName} — ${amount(block)}`),
        main.length > FEW_LINES ? `… e mais ${main.length - FEW_LINES}` : '',
      ].filter(Boolean);
    }
    case 'create_habits':
      return action.drafts.map((draft) => {
        const when = draft.frequency === 'daily' ? 'todos os dias' : describeDays(draft.weekdays);
        return `${draft.title} — ${when}${draft.timeOfDay ? `, ${draft.timeOfDay}` : ''}`;
      });
    case 'create_run_plan':
      return [
        `${action.draft.weeks} semanas · ${action.draft.sessions.length} sessões`,
        `Começa ${startLabel(action.draft.startDate)}`,
        'Sobe no máximo 10% por semana.',
      ];
    case 'apply_schedule': {
      const linhas = action.draft.items.slice(0, 5).map((item) => (item.kind === 'water'
        ? `${item.label} — todos os dias`
        : `${[WEEKDAY_NAMES[item.weekday], item.time].filter(Boolean).join(' ')} — ${item.label}`));
      return [
        action.draft.summary.length > 0 ? `Vou adicionar: ${action.draft.summary.join(', ')}` : '',
        ...linhas,
        action.draft.items.length > 5 ? `… e mais ${action.draft.items.length - 5}` : '',
        action.draft.untouched.length > 0
          ? `${action.draft.untouched.length} compromissos ficam como estão`
          : '',
      ].filter(Boolean);
    }
    case 'create_playlist': {
      const lista = action.draft;
      const onde = lista.forRun
        ? 'para as corridas'
        : lista.forWorkout ? `para o treino ${lista.forWorkout}` : 'nas tuas playlists';
      return [
        `${lista.tracks.length} músicas · ${onde}`,
        ...lista.tracks.slice(0, 5).map((track) => `${track.title} — ${track.artist}`),
        lista.tracks.length > 5 ? `… e mais ${lista.tracks.length - 5}` : '',
        'Cada música abre na tua app de música.',
      ].filter(Boolean);
    }
    case 'create_events': {
      const aulas = groupEventItems(action.draft.items);
      const vezes = weeklyCount(action.draft.items);
      return [
        `${action.draft.title} · ${vezes} ${vezes === 1 ? 'marcação' : 'marcações'} por semana`,
        ...aulas.slice(0, 4).map((item) => `${item.title} — ${describeDays(item.weekdays)}, `
          + `${item.startTime}${item.endTime ? `–${item.endTime}` : ''}`),
        aulas.length > 4 ? `… e mais ${aulas.length - 4}` : '',
        action.draft.until ? `Até ${action.draft.until.split('-').reverse().join('/')}` : '',
        action.draft.unreadable.length > 0
          ? `Ficou por ler: ${action.draft.unreadable.length === 1 ? '1 coisa' : `${action.draft.unreadable.length} coisas`}`
          : '',
        'Nada do que já tens na agenda é alterado.',
      ].filter(Boolean);
    }
    case 'create_meal_plan': {
      const { title, entries } = action.draft;
      const meals = entries.reduce((sum, entry) => sum + new Set(entry.weekdays).size, 0);
      return [
        title,
        `${meals} refeições por semana, que se repetem até mudares`,
        ...entries.slice(0, FEW_LINES).map((entry) => `${MEAL_LABELS[entry.type]}, ${describeDays(entry.weekdays)} — `
          + entry.items.map((item) => `${item.foodName} ${portionText(item)}`).join(', ')),
        entries.length > FEW_LINES ? `… e mais ${entries.length - FEW_LINES}` : '',
      ].filter(Boolean);
    }
    case 'log_meal': {
      const { items } = action.draft;
      return [
        ...items.slice(0, 6).map((item) => `${item.foodName} — ${portionText(item)}`),
        items.length > 6 ? `… e mais ${items.length - 6}` : '',
        'Confirmas as quantidades antes de registar.',
      ].filter(Boolean);
    }
    case 'remove':
      return [
        ...(action.draft.targets ?? []).map(({ kind, title }) => `${REMOVED[kind]}: ${title}`),
        'O histórico do que já fizeste fica guardado.',
      ];
    case 'move_workout':
      return [
        `De ${WEEKDAY_NAMES[action.from]} para ${WEEKDAY_NAMES[action.to]}`,
        'Os outros dias do plano não mudam.',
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
  return `${block.sets} séries`;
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
      <p className="t-eyebrow">Proposta</p>
      <ul>
        {lines.map((line, index) => <li key={index}>{line}</li>)}
      </ul>
      <Button
        variant={action.kind === 'remove' ? 'danger' : 'primary'}
        block
        label={!done ? action.label : action.kind === 'remove' ? 'Feito' : 'Guardado'}
        disabled={busy || done}
        onClick={() => onRun(action)}
      />
      {done ? null : <p className="t-sm muted-2">Só acontece depois de confirmares.</p>}
    </div>
  );
}
