/**
 * O tutorial de quem acabou de chegar.
 *
 * Passa pelos separadores um a um, com o ecrã de cada um por trás e um cartão a
 * dizer para que serve. A barra de baixo fica à vista, com o sítio certo aceso:
 * é ela que a pessoa vai usar a seguir.
 *
 * Salta-se a qualquer momento, e volta a ver-se a partir do perfil.
 */

import {
  useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_PATH, STARTER_PATH, TABS } from '../../core/constants';
import { firstName } from '../../core/utils/format';
import { useApp, useFeedback, useUser } from '../../app/providers/appContext';
import { BrandIcon } from '../../ui/BrandIcon';
import { Button } from '../../ui/primitives';
import { tourSteps } from './steps';

export function Tour(): ReactElement {
  const { repos, platform } = useApp();
  const user = useUser();
  const feedback = useFeedback();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [index, setIndex] = useState(0);
  const card = useRef<HTMLDivElement>(null);

  const steps = tourSteps(user?.name ? firstName(user.name) : null);
  /** Depois da última paragem vem a pergunta de por onde começar. */
  const step = steps[index] ?? null;
  const path = step?.path ?? DEFAULT_PATH;
  const tab = TABS.findIndex((entry) => entry.path === path);
  const canPlan = platform.assistant.isRemote();

  useEffect(() => {
    if (pathname !== path) navigate(path, { replace: true });
  }, [pathname, path, navigate]);

  useEffect(() => { card.current?.focus(); }, [index]);

  const finish = useCallback((to: string) => {
    repos.settings.updateCelebration({ tour: false });
    navigate(to, { replace: true });
  }, [repos, navigate]);

  const move = (by: number): void => {
    feedback.touch();
    setIndex((current) => current + by);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') finish(DEFAULT_PATH);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [finish]);

  return (
    <div className="tour" style={{ '--tab': tab } as CSSProperties}>
      <div
        className="tour-card" role="dialog" aria-modal="true"
        aria-labelledby="tour-title" aria-describedby="tour-body"
        tabIndex={-1} ref={card} key={index}
      >
        <div className="tour-head">
          <BrandIcon name={step?.brand ?? 'sequencia'} size={52} float />
          <span className="tour-dots" role="img" aria-label={`${index + 1} de ${steps.length + 1}`}>
            {[...steps, null].map((_, dot) => <i key={dot} data-on={dot <= index} />)}
          </span>
          {step ? (
            <button type="button" className="link" onClick={() => finish(DEFAULT_PATH)}>Saltar</button>
          ) : null}
        </div>
        <h2 className="t-h1" id="tour-title">{step?.title ?? 'Por onde começamos?'}</h2>
        <p id="tour-body">
          {step?.body ?? (canPlan
            ? 'Responde a cinco perguntas, e a IA propõe-te os treinos e as refeições da primeira semana.'
            : 'Escolhe uma coisa pequena para hoje. O resto vem depois.')}
        </p>
        {step ? (
          <div className="tour-foot">
            {index > 0 ? <Button variant="ghost" label="Voltar" onClick={() => move(-1)} /> : null}
            <Button variant="primary" block label="Seguinte" onClick={() => move(1)} />
          </div>
        ) : (
          <div className="tour-foot tour-end">
            {canPlan ? (
              <Button variant="primary" block label="Montar a minha semana" onClick={() => finish(STARTER_PATH)} />
            ) : null}
            <Button
              variant={canPlan ? 'ghost' : 'primary'} block
              label={canPlan ? 'Ver com calma' : 'Começar'} onClick={() => finish(DEFAULT_PATH)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
