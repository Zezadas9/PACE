/** Diz quando o percurso tem um buraco, para a distância não parecer mais certa do que é. */

import type { ReactElement } from 'react';
import type { ActivityTrackPoint } from '../../core/types';
import * as format from '../../core/utils/format';
import { trackGapSec } from '../../domain/activity';
import { tx } from '../../i18n';

export function GapNote({ track }: { track: ActivityTrackPoint[] }): ReactElement | null {
  const seconds = trackGapSec(track);
  if (seconds === 0) return null;
  return (
    <p className="t-sm muted">
      {tx('Faltam {0} de percurso, por pausa ou porque o ecrã se apagou e o telemóvel parou o GPS. Esse troço conta em linha reta, por isso a distância verdadeira pode ser maior.', format.duration(seconds))}
    </p>
  );
}
