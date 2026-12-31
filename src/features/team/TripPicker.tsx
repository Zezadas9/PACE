/** As viagens, para escolher uma. */

import type { ReactElement } from 'react';
import { distance } from '../../core/utils/format';
import { TRIPS } from '../../domain/trips';
import { usePreferences } from '../../app/providers/appContext';

export function TripPicker({ value, onChange }: {
  value: string; onChange: (id: string) => void;
}): ReactElement {
  const unit = usePreferences().distanceUnit;
  return (
    <div className="trip-picker" role="group" aria-label="Viagem">
      {TRIPS.map((trip) => (
        <button
          key={trip.id} type="button" className="trip-choice"
          aria-pressed={trip.id === value} onClick={() => onChange(trip.id)}
        >
          <span className="title">{trip.name}</span>
          <span className="sub">{distance(trip.metres, unit)} · {trip.stops.length - 1} paragens</span>
        </button>
      ))}
    </div>
  );
}
