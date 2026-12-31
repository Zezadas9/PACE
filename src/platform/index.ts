/**
 * PACE — Platform resolver.
 *
 * The single place that decides which implementation of each port the app gets:
 * the web ones, or the phone ones when the page runs inside the Capacitor shell.
 * No feature code knows which.
 */

import { WebDevicePort } from './web/device';
import { createWebStoragePort } from './web/storage';
import {
  UnavailableBackgroundPort, UnavailableHealthPort, UnavailableSensorPort,
  WebGeolocationPort, WebNetworkPort,
} from './web/capabilities';
import { WebNotificationsPort } from './web/notifications';
import { UnavailablePushPort, WebPushPort } from './web/push';
import { WebVoicePort } from './web/voice';
import { WebSharePort } from './web/share';
import { WebPhotoPort } from './web/photos';
import { WebChatFilesPort } from './web/chatFiles';
import { WebScannerPort } from './web/scanner';
import { WebPlaylistCheck } from './web/playlistCheck';
import { isNativeApp } from './native';
import { createRemotePorts, serverUrl } from './remote';
import type { Platform } from './types';

export async function createWebPlatform(): Promise<Platform> {
  const device = new WebDevicePort();
  const info = await device.getInfo();
  // Pede ao sistema que não apague os dados quando lhe falta espaço. Só com a
  // aplicação instalada: num separador, há browsers que perguntam à pessoa.
  if (info.isStandalone) void navigator.storage?.persist?.().catch(() => false);
  return {
    ...createRemotePorts(),
    info,
    storage: createWebStoragePort(),
    device,
    notifications: new WebNotificationsPort(),
    geolocation: new WebGeolocationPort(),
    background: new UnavailableBackgroundPort(),
    health: new UnavailableHealthPort(),
    sensors: new UnavailableSensorPort(),
    network: new WebNetworkPort(),
    scanner: new WebScannerPort(),
    playlistCheck: new WebPlaylistCheck(),
    push: createPush(),
    voice: new WebVoicePort(),
    share: new WebSharePort(),
    photos: new WebPhotoPort(),
    chatFiles: new WebChatFilesPort(),
  };
}

/** O push vem do mesmo Worker. Sem ele, nao ha quem o envie. */
function createPush(): Platform['push'] {
  const url = serverUrl();
  return url ? new WebPushPort(url) : new UnavailablePushPort();
}

export async function createPlatform(): Promise<Platform> {
  if (!isNativeApp()) return createWebPlatform();
  const { createCapacitorPlatform } = await import('./capacitor');
  return createCapacitorPlatform();
}

export * from './types';
