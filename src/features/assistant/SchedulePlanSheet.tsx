/**
 * A proposta de semana, antes de entrar na agenda.
 *
 * É aqui que "aceitar, editar ou rejeitar" deixa de ser uma frase e passa a ser
 * um ecrã: cada linha pode mudar de dia, mudar de hora ou sair da proposta, e
 * só o botão de confirmar escreve alguma coisa. O que já estava marcado aparece
 * em baixo, para se ver que continua lá.
 */

import { calendar } from '../../i18n/calendar';
import { useMemo, useState, type ReactElement } from 'react';
import type { ScheduleDraft, ScheduleDraftItem } from '../../domain/coach/types';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/primitives';
import { TimeField } from '../../ui/TimeField';
import { IconButton } from '../../ui/primitives';
import { t, tx } from '../../i18n';

const WEEKDAYS = calendar().weekdaysPlain;
const SHORT = calendar().weekdayLetters;
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const KIND_LABEL: Record<ScheduleDraftItem['kind'], string> = {
  workout: t('Treino'),
  run: t('Corrida'),
  walk: t('Caminhada'),
  water: t('Água'),
};

function countLine(items: ScheduleDraftItem[]): string {
  const counts = new Map<ScheduleDraftItem['kind'], number>();
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);

  const plural: Record<ScheduleDraftItem['kind'], [string, string]> = {
    workout: [t('treino'), t('treinos')],
    run: [t('corrida'), t('corridas')],
    walk: [t('caminhada'), t('caminhadas')],
    water: [t('hábito de água'), t('hábitos de água')],
  };

  return [...counts.entries()]
    .map(([kind, count]) => `${count} ${count === 1 ? plural[kind][0] : plural[kind][1]}`)
    .join(', ');
}

export function SchedulePlanSheet({
  draft, onConfirm, onClose,
}: {
  draft: ScheduleDraft;
  onConfirm: (draft: ScheduleDraft) => void;
  onClose: () => void;
}): ReactElement {
  const [items, setItems] = useState<ScheduleDraftItem[]>(draft.items);

  const resumo = useMemo(() => countLine(items), [items]);

  const patch = (index: number, changes: Partial<ScheduleDraftItem>): void => {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  };

  return (
    <Sheet
      title={t('Proposta para a semana')}
      subtitle={items.length === 0 ? t('Sem nada para adicionar.') : t('Vou adicionar: {0}.', resumo)}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" label={t('Cancelar')} onClick={onClose} />
          <Button
            variant="primary"
            label={t('Confirmar')}
            disabled={items.length === 0}
            onClick={() => onConfirm({ ...draft, items })}
          />
        </>
      }
    >
      <div className="stack stack-5">
        <div className="stack stack-3">
          {items.map((item, index) => (
            <div className="plan-row" key={`${item.kind}-${index}`}>
              <div className="row row-between">
                <span className="title">{item.label || KIND_LABEL[item.kind]}</span>
                <IconButton
                  icon="trash"
                  label={t('Tirar {0} da proposta', item.label)}
                  onClick={() => setItems((current) => current.filter((_, i) => i !== index))}
                />
              </div>

              {item.kind === 'water' ? (
                <p className="t-sm muted-2">{t('Todos os dias, sem hora marcada.')}</p>
              ) : (
                <>
                  <div className="weekday-picker">
                    {ORDER.map((weekday) => (
                      <button
                        key={weekday}
                        type="button"
                        aria-pressed={item.weekday === weekday}
                        aria-label={WEEKDAYS[weekday]}
                        onClick={() => patch(index, { weekday })}
                      >
                        {SHORT[weekday]}
                      </button>
                    ))}
                  </div>
                  <div className="plan-time">
                    <TimeField
                      value={item.time ?? ''}
                      placeholder="18:00"
                      ariaLabel={t('Hora de {0}', item.label)}
                      onChange={(time) => patch(index, { time: time || null })}
                    />
                    {item.durationMin ? (
                      <span className="t-sm muted-2">{item.durationMin} min</span>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        {draft.untouched.length > 0 ? (
          <div className="stack stack-2">
            <p className="t-eyebrow">{t('Fica como está')}</p>
            <ul className="coach-list">
              {draft.untouched.slice(0, 8).map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        ) : null}

        {draft.unplaced.length > 0 ? (
          <p className="t-sm muted-2">
            {tx('Sem espaço para: {0}.', draft.unplaced.join(', '))}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
