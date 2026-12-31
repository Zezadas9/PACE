/**
 * O mapa da viagem: o caminho todo, o que já se fez, e onde se está.
 *
 * O contorno e as paragens vêm de `domain/tripsData.ts`. O caminho vai a direito
 * de paragem em paragem, e a distância também.
 */

import type { ReactElement } from 'react';
import { placeOn, type Trip, type TripStop } from '../../domain/trips';

const LABEL: Record<TripStop['side'], { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
  r: { dx: 11, dy: 4, anchor: 'start' },
  l: { dx: -11, dy: 4, anchor: 'end' },
  t: { dx: 0, dy: -12, anchor: 'middle' },
  b: { dx: 0, dy: 20, anchor: 'middle' },
  tl: { dx: -9, dy: -8, anchor: 'end' },
};

const line = (points: ReadonlyArray<{ x: number; y: number }>): string =>
  points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join('');

export function TeamMap({ trip, metres }: { trip: Trip; metres: number }): ReactElement {
  const here = placeOn(trip, metres);
  const passed = trip.stops.filter((stop) => stop.at <= metres);

  return (
    <svg
      className="team-map" viewBox={`0 0 ${trip.width} ${trip.height}`} role="img"
      aria-label={`${trip.name}: ${Math.round(here.ratio * 100)}% do caminho. Última paragem: ${here.last.name}.`}
    >
      {trip.land.map((shape, index) => <path key={index} className="land" d={shape} />)}
      <path className="way" d={line(trip.stops)} />
      <path className="way-done" pathLength={1} d={line([...passed, here])} />
      {trip.stops.map((stop) => {
        const label = LABEL[stop.side];
        return (
          <g key={stop.name} className="stop" data-done={String(stop.at <= metres)}>
            <circle cx={stop.x} cy={stop.y} r="5" />
            <text x={stop.x + label.dx} y={stop.y + label.dy} textAnchor={label.anchor}>{stop.name}</text>
          </g>
        );
      })}
      <g className="here" transform={`translate(${here.x} ${here.y})`}>
        <circle className="here-pulse" r="9" />
        <circle className="here-dot" r="8" />
      </g>
    </svg>
  );
}
