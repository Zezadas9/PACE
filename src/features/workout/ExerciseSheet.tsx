/**
 * Como se faz um exercício.
 *
 * A figura, os passos e o erro mais comum. O que não cabe aqui — uma dor, uma
 * variante, um exercício que a PACE não conhece — tem porta aberta: a IA ou um
 * vídeo.
 */

import type { ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { ZONE_LABELS, moveFor } from '../../domain/moves/catalog';
import { Icon, type IconName } from '../../ui/Icon';
import { MoveFigure } from '../../ui/MoveFigure';
import { Sheet } from '../../ui/Sheet';
import { DEFAULT_TINT, tintVars, type Tint } from '../../ui/tints';
import { t, tx } from '../../i18n';

function videoLink(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(t('{0} como fazer técnica', name))}`;
}

export function ExerciseSheet({ name, bodyweight = false, note, tint = DEFAULT_TINT, onClose }: {
  name: string;
  bodyweight?: boolean;
  /** A nota do plano, quando tem uma. */
  note?: string | null;
  tint?: Tint;
  onClose: () => void;
}): ReactElement {
  const navigate = useNavigate();
  const move = moveFor(name, bodyweight);
  const question = t('Como se faz {0}, passo a passo, e que erros devo evitar?', name);

  return (
    <Sheet title={name} subtitle={t('Como se faz')} onClose={onClose}>
      <div className="stack stack-5">
        {move ? (
          <>
            <div className="stage stage-sheet" style={tintVars(tint)}>
              <MoveFigure figure={move.figure} label={t('Animação: {0}', name)} />
              <div className="zone-chips">
                {move.figure.zones.map((zone) => <span key={zone}>{ZONE_LABELS[zone]}</span>)}
              </div>
            </div>
            <ol className="how-steps">
              {move.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
            <p className="how-watch"><Icon name="flag" size={18} /><span><b>{t('Cuidado:')}</b> {move.watch}</span></p>
          </>
        ) : (
          <p className="muted">
            {t('Ainda não tenho uma figura para este exercício. A IA explica-te como se faz, ou podes ver um vídeo.')}
          </p>
        )}
        {note ? <p className="t-sm muted">{tx('Nota do teu plano: {0}', note)}</p> : null}

        <div className="how-links">
          <HowLink icon="sparkle" label={t('Perguntar à IA')} onClick={() => navigate(`/ia?pergunta=${encodeURIComponent(question)}`)} />
          <a className="how-link" href={videoLink(name)} target="_blank" rel="noopener noreferrer">
            <Icon name="video" size={20} /><span>{t('Ver um vídeo')}</span>
          </a>
        </div>
      </div>
    </Sheet>
  );
}

function HowLink({ icon, label, onClick }: {
  icon: IconName; label: string; onClick: () => void;
}): ReactElement {
  return (
    <button type="button" className="how-link" onClick={onClick}>
      <Icon name={icon} size={20} /><span>{label}</span>
    </button>
  );
}
