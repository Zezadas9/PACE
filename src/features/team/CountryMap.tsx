/**
 * O mapa da meta: o país inteiro, a linha de uma ponta à outra, e onde se vai.
 *
 * Da primeira vez sobe-se, da segunda desce-se: o ponto continua de onde estava,
 * em vez de saltar para o princípio.
 */

import { useEffect, useState, type ReactElement } from 'react';
import {
  countryName, countryShape, MAP_HEIGHT, MAP_WIDTH, type CountryShape, type Crossing,
} from '../../domain/countries';
import { t } from '../../i18n';

export function CountryMap({ country, goal }: { country: string; goal: Crossing }): ReactElement {
  const [found, setFound] = useState<{ country: string; shape: CountryShape | null } | null>(null);

  useEffect(() => {
    let current = true;
    void countryShape(country).catch(() => null).then((shape) => {
      if (current) setFound({ country, shape });
    });
    return () => { current = false; };
  }, [country]);

  const shape = found?.country === country ? found.shape : null;
  const [from, to] = shape ? (goal.times % 2 === 0 ? shape.ends : [shape.ends[1], shape.ends[0]]) : [null, null];
  const here = from && to
    ? { x: from.x + goal.ratio * (to.x - from.x), y: from.y + goal.ratio * (to.y - from.y) } : null;

  return (
    <svg
      className="team-map" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="img"
      aria-label={t('{0}: {1}% do caminho de ponta a ponta.', countryName(country), Math.floor(goal.ratio * 100))}
    >
      {shape && from && to && here ? (
        <>
          <path className="land" d={shape.land} />
          <path className="way" d={`M${from.x} ${from.y}L${to.x} ${to.y}`} />
          <path className="way-done" pathLength={1} d={`M${from.x} ${from.y}L${here.x} ${here.y}`} />
          <circle className="end" data-done="true" cx={from.x} cy={from.y} r="5" />
          <circle className="end" cx={to.x} cy={to.y} r="5" />
          <g className="here" transform={`translate(${here.x} ${here.y})`}>
            <circle className="here-pulse" r="9" />
            <circle className="here-dot" r="8" />
          </g>
        </>
      ) : null}
    </svg>
  );
}
