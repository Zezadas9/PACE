/**
 * As viagens da equipa: o caminho, as paragens, e onde se vai.
 *
 * As distâncias são em linha reta de paragem em paragem. Pela estrada é mais, e
 * o ecrã di-lo. O desenho vem de `tripsData.ts`, que é gerado.
 */

import { TRIP_DATA } from './tripsData';

export interface TripStop {
  name: string;
  /** Metros desde a partida. */
  at: number;
  x: number;
  y: number;
  /** De que lado do ponto fica o nome. */
  side: 'l' | 'r' | 't' | 'b' | 'tl';
}

export interface Trip {
  id: string;
  name: string;
  metres: number;
  width: number;
  height: number;
  land: readonly string[];
  stops: readonly TripStop[];
}

export const TRIPS: readonly Trip[] = TRIP_DATA;

export function tripById(id: string): Trip | null {
  return TRIPS.find((trip) => trip.id === id) ?? null;
}

export interface TripPlace {
  /** De 0 a 1. */
  ratio: number;
  x: number;
  y: number;
  /** A última paragem a que se chegou. A primeira é a partida. */
  last: TripStop;
  /** A seguinte, ou null no fim. */
  next: TripStop | null;
  toNext: number;
}

export function placeOn(trip: Trip, metres: number): TripPlace {
  const done = Math.min(Math.max(0, metres), trip.metres);
  const at = trip.stops.filter((stop) => stop.at <= done).length - 1;
  const last = trip.stops[at]!;
  const next = trip.stops[at + 1] ?? null;
  const part = next ? (done - last.at) / (next.at - last.at) : 0;
  return {
    ratio: done / trip.metres,
    x: next ? last.x + part * (next.x - last.x) : last.x,
    y: next ? last.y + part * (next.y - last.y) : last.y,
    last,
    next,
    toNext: next ? next.at - done : 0,
  };
}
