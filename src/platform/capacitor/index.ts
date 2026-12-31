/**
 * A PACE dentro das apps de iPhone e de Android.
 *
 * Só chega aqui quem abre a app: o site não descarrega nada desta pasta. O que não
 * tem versão própria usa a do site, que dentro da app funciona da mesma maneira.
 */

import {
  UnavailableBackgroundPort, UnavailableHealthPort, UnavailableSensorPort, WebNetworkPort,
} from '../web/capabilities';
import { WebChatFilesPort } from '../web/chatFiles';
import { WebPlaylistCheck } from '../web/playlistCheck';
import { WebScannerPort } from '../web/scanner';
import { createRemotePorts } from '../remote';
import type { Platform } from '../types';
import { CapacitorDevicePort } from './device';
import { CapacitorGeolocationPort } from './geolocation';
import { StoreLicencePort } from './licence';
import { CapacitorNotificationsPort } from './notifications';
import { FilePhotoPort } from './photos';
import { CapacitorSharePort } from './share';
import { FileStoragePort } from './storage';
import { LocalStreakPort } from './streak';
import { CapacitorVoicePort } from './voice';

export async function createCapacitorPlatform(): Promise<Platform> {
  const device = new CapacitorDevicePort();
  const remote = createRemotePorts();
  return {
    ...remote,
    licence: new StoreLicencePort(remote.licence),
    info: await device.getInfo(),
    storage: new FileStoragePort(),
    device,
    notifications: new CapacitorNotificationsPort(),
    geolocation: new CapacitorGeolocationPort(),
    background: new UnavailableBackgroundPort(),
    health: new UnavailableHealthPort(),
    sensors: new UnavailableSensorPort(),
    network: new WebNetworkPort(),
    scanner: new WebScannerPort(),
    playlistCheck: new WebPlaylistCheck(),
    push: new LocalStreakPort(),
    voice: new CapacitorVoicePort(),
    share: new CapacitorSharePort(),
    photos: new FilePhotoPort(),
    chatFiles: new WebChatFilesPort(),
  };
}
