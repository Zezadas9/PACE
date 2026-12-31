import type { CapacitorConfig } from '@capacitor/cli';

/**
 * A PACE como app de iPhone e de Android. O que cada telemóvel sabe fazer está em
 * `src/platform/capacitor/`; aqui só se diz como a app abre.
 *
 * O `appId` identifica a app nas lojas e, depois da primeira publicação, nunca
 * mais muda.
 */
const config: CapacitorConfig = {
  appId: 'io.github.zezadas9.pace',
  appName: 'PACE',
  webDir: 'dist',
  backgroundColor: '#000000',
  plugins: {
    // Sai quando o primeiro ecrã está pronto: ver `hideSplashScreen`. Os dez segundos
    // são para o caso de a app não arrancar: antes um erro do que um ecrã preto.
    SplashScreen: {
      launchAutoHide: true, launchShowDuration: 10_000, launchFadeOutDuration: 200, backgroundColor: '#000000',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_pace', iconColor: '#2E6B58', presentationOptions: ['sound', 'banner', 'list'],
    },
  },
};

export default config;
