/** The sheet that asks what kind of thing you want to add. */

import type { ReactElement } from 'react';
import { Sheet } from '../../ui/Sheet';
import { BrandIconTile } from '../../ui/BrandIcon';
import { t } from '../../i18n';

export type CreateKind = 'event' | 'task' | 'habit';

export function CreatePicker({
  onPick, onClose,
}: {
  onPick: (kind: CreateKind) => void;
  onClose: () => void;
}): ReactElement {
  return (
    <Sheet title={t('Adicionar')} onClose={onClose}>
      <div className="pick-list">
        <button type="button" className="pick-item" onClick={() => onPick('event')}>
          <BrandIconTile name="agenda" size={34} />
          <span className="grow">
            <span className="title">{t('Evento')}</span>
            <span className="sub">{t('Algo que acontece a uma hora — reunião, consulta, aula')}</span>
          </span>
        </button>
        <button type="button" className="pick-item" onClick={() => onPick('task')}>
          <BrandIconTile name="objetivos" size={34} />
          <span className="grow">
            <span className="title">{t('Tarefa')}</span>
            <span className="sub">{t('Algo para fazer num dia, com ou sem hora')}</span>
          </span>
        </button>
        <button type="button" className="pick-item" onClick={() => onPick('habit')}>
          <BrandIconTile name="progresso" size={34} />
          <span className="grow">
            <span className="title">{t('Hábito')}</span>
            <span className="sub">{t('Algo que se repete — beber água, caminhar, ler')}</span>
          </span>
        </button>
      </div>
      <p className="t-sm muted-2" style={{ marginTop: 'var(--s-4)' }}>
        {t('Só os itens marcados como essenciais contam para a sequência.')}
      </p>
    </Sheet>
  );
}
