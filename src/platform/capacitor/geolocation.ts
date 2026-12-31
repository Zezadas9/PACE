/** O GPS do telemóvel, para as corridas e as caminhadas. */

import { Geolocation, type Position as Reading } from '@capacitor/geolocation';
import type { GeolocationPort, PermissionState, Position } from '../types';

function toPosition({ coords, timestamp }: Reading): Position {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyM: coords.accuracy ?? null,
    altitudeM: coords.altitude ?? null,
    speedMs: coords.speed ?? null,
    timestamp,
  };
}

const toState = (location: string): PermissionState => (
  location === 'granted' || location === 'denied' ? location : 'prompt'
);

export class CapacitorGeolocationPort implements GeolocationPort {
  async isAvailable(): Promise<boolean> {
    return true;
  }

  async checkPermission(): Promise<PermissionState> {
    // Com a localização desligada no telemóvel inteiro, o plugin falha.
    return Geolocation.checkPermissions().then(({ location }) => toState(location), () => 'denied');
  }

  async requestPermission(): Promise<PermissionState> {
    return Geolocation.requestPermissions({ permissions: ['location'] })
      .then(({ location }) => toState(location), () => 'denied');
  }

  async getCurrent(): Promise<Position | null> {
    return Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10_000 })
      .then(toPosition, () => null);
  }

  watch(handler: (position: Position) => void): () => void {
    const watching = Geolocation.watchPosition(
      // Um ponto por segundo: com menos, uma curva a correr sai cortada.
      { enableHighAccuracy: true, timeout: 15_000, interval: 1000, minimumUpdateInterval: 1000 },
      (position) => { if (position) handler(toPosition(position)); },
    );
    watching.catch(() => {});
    return () => { void watching.then((id) => Geolocation.clearWatch({ id })).catch(() => {}); };
  }
}
