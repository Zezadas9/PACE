/** O telemóvel: o botão de voltar, a barra de cima, a vibração e o ecrã aceso. */

import { App } from '@capacitor/app';
import {
  Capacitor, SystemBars, SystemBarsStyle, registerPlugin, type PluginListenerHandle,
} from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { APP } from '../../core/constants';
import type { DeviceInfo, DevicePort, PlatformName } from '../types';

/** Os plugins respondem mais tarde, e quem deixa de ouvir não espera por eles. */
export function until(listening: Promise<PluginListenerHandle>): () => void {
  return () => { void listening.then((handle) => handle.remove()).catch(() => {}); };
}

/** Nosso, e só do Android: ver BackgroundPlugin.java. */
const Background = registerPlugin<{ set: (options: { color: string }) => Promise<void> }>('Background');

const IMPACT = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy } as const;

export class CapacitorDevicePort implements DevicePort {
  constructor() {
    // Com o teclado aberto, a barra de baixo ficava em cima dele. Ver layout.css.
    const { dataset } = document.documentElement;
    void Keyboard.addListener('keyboardWillShow', () => { dataset.keyboard = 'open'; });
    void Keyboard.addListener('keyboardWillHide', () => { delete dataset.keyboard; });
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async getInfo(): Promise<DeviceInfo> {
    return {
      platform: Capacitor.getPlatform() as PlatformName,
      isNative: true,
      isStandalone: true,
      model: null,
      osVersion: null,
      appVersion: APP.version,
    };
  }

  onBackButton(handler: () => void): () => void {
    return until(App.addListener('backButton', handler));
  }

  async leave(): Promise<void> {
    await App.minimizeApp();
  }

  onAppStateChange(handler: (state: 'active' | 'background') => void): () => void {
    return until(App.addListener('appStateChange', ({ isActive }) => {
      handler(isActive ? 'active' : 'background');
    }));
  }

  async setStatusBarStyle(style: 'light' | 'dark'): Promise<void> {
    // No plugin, `Dark` são letras claras: para fundos escuros.
    await SystemBars.setStyle({ style: style === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    if (Capacitor.getPlatform() !== 'android') return;
    // Depois do estilo, que volta a pôr a cor do tema do telemóvel.
    const color = getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim();
    await Background.set({ color });
  }

  async hideSplashScreen(): Promise<void> {
    await SplashScreen.hide({ fadeOutDuration: 200 });
  }

  async haptic(style: 'light' | 'medium' | 'heavy' | 'success'): Promise<void> {
    await (style === 'success'
      ? Haptics.notification({ type: NotificationType.Success })
      : Haptics.impact({ style: IMPACT[style] })).catch(() => {});
  }

  canVibrate(): boolean {
    return true;
  }

  keepAwake(): () => void {
    void KeepAwake.keepAwake().catch(() => {});
    return () => { void KeepAwake.allowSleep().catch(() => {}); };
  }
}
