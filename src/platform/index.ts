/**
 * PACE — Platform resolver.
 *
 * The single place that decides which implementation of each port the app gets.
 * Today there is one branch: web. Adding native is adding a second branch here
 * and a folder of implementations — no feature code moves.
 *
 * When Capacitor lands:
 *
 *   import { Capacitor } from '@capacitor/core';
 *
 *   export async function createPlatform(): Promise<Platform> {
 *     return Capacitor.isNativePlatform()
 *       ? createCapacitorPlatform()
 *       : createWebPlatform();
 *   }
 *
 * Detection stays here so nothing else has to import a plugin to ask what it is
 * running on.
 */

import { WebDevicePort } from './web/device';
import { createWebStoragePort } from './web/storage';
import {
  UnavailableBackgroundPort, UnavailableHealthPort, UnavailableSensorPort,
  WebGeolocationPort, WebNetworkPort,
} from './web/capabilities';
import { WebNotificationsPort } from './web/notifications';
import { RemoteAssistantPort, UnavailableAssistantPort } from './web/remoteAssistant';
import { UnavailablePushPort, WebPushPort } from './web/push';
import { RemoteLicencePort, UnmanagedLicencePort } from './web/licence';
import { WebVoicePort } from './web/voice';
import { WebSharePort } from './web/share';
import { WebPhotoPort } from './web/photos';
import { WebChatFilesPort } from './web/chatFiles';
import { RemoteAccountPort, UnavailableAccountPort } from './web/account';
import { RemoteTeamPort, UnavailableTeamPort } from './web/team';
import type { Platform } from './types';
import { WebScannerPort } from './web/scanner';
import { SpotifyPlaylistCheck } from './web/playlistCheck';
import { RemoteFoodDatabase, UnavailableFoodDatabase } from './web/foodDatabase';

export async function createWebPlatform(): Promise<Platform> {
  const device = new WebDevicePort();
  const info = await device.getInfo();
  // Pede ao sistema que não apague os dados quando lhe falta espaço. Só com a
  // aplicação instalada: num separador, há browsers que perguntam à pessoa.
  if (info.isStandalone) void navigator.storage?.persist?.().catch(() => false);
  return {
    info,
    storage: createWebStoragePort(),
    device,
    notifications: new WebNotificationsPort(),
    geolocation: new WebGeolocationPort(),
    background: new UnavailableBackgroundPort(),
    health: new UnavailableHealthPort(),
    sensors: new UnavailableSensorPort(),
    network: new WebNetworkPort(),
    account: createAccount(),
    team: createTeam(),
    assistant: createAssistant(),
    foodDatabase: createFoodDatabase(),
    scanner: new WebScannerPort(),
    playlistCheck: new SpotifyPlaylistCheck(),
    push: createPush(),
    licence: createLicence(),
    voice: new WebVoicePort(),
    share: new WebSharePort(),
    photos: new WebPhotoPort(),
    chatFiles: new WebChatFilesPort(),
  };
}

/**
 * O assistente que a aplicação vai usar: a IA, através do Worker.
 *
 * A variável é um URL público, não um segredo: é o endereço do backend, e a
 * chave da API vive lá dentro. Sem ela não há assistente, e o ecrã di-lo.
 */
function createAssistant(): Platform['assistant'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new RemoteAssistantPort(url) : new UnavailableAssistantPort();
}

function createAccount(): Platform['account'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new RemoteAccountPort(url) : new UnavailableAccountPort();
}

function createTeam(): Platform['team'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new RemoteTeamPort(url) : new UnavailableTeamPort();
}

/**
 * A base de dados de alimentos.
 *
 * Depende do mesmo Worker que o assistente, e pela mesma razao: o endpoint do
 * Open Food Facts que sabe procurar texto livre nao devolve cabecalhos de
 * CORS, e do browser nao ha maneira de la chegar. Sem Worker configurado, a
 * porta diz honestamente que esta fechada e os ecras escondem a procura.
 */
function createFoodDatabase(): Platform['foodDatabase'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new RemoteFoodDatabase(url) : new UnavailableFoodDatabase();
}

/**
 * A assinatura vem do mesmo Worker.
 *
 * Sem Worker configurado nao ha loja, nao ha licencas e nao se cobra nada — a
 * aplicacao abre para toda a gente, que e como ela viveu ate agora.
 */
function createLicence(): Platform['licence'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new RemoteLicencePort(url) : new UnmanagedLicencePort();
}

/** O push vem do mesmo Worker. Sem ele, nao ha quem o envie. */
function createPush(): Platform['push'] {
  const url = import.meta.env.VITE_PACE_API_URL?.trim();
  return url ? new WebPushPort(url) : new UnavailablePushPort();
}

export async function createPlatform(): Promise<Platform> {
  return createWebPlatform();
}

export * from './types';
