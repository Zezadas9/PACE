/** As cinco coisas que se registam todos os dias, a um toque do topo do ecrã. */

import type { ReactElement } from 'react';
import { BrandIcon, type BrandIconName } from '../../ui/BrandIcon';

export interface QuickAction {
  icon: BrandIconName;
  label: string;
  onClick: () => void;
}

export function QuickActions({ actions }: { actions: QuickAction[] }): ReactElement {
  return (
    <div className="quick-actions" role="group" aria-label="Registar depressa">
      {actions.map((action) => (
        <button key={action.label} type="button" className="quick-action" onClick={action.onClick}>
          <span className="quick-art"><BrandIcon name={action.icon} size={38} /></span>
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  );
}
