/**
 * Se isto é a app de telemóvel, e não o site.
 *
 * Lê-se a ponte que o Capacitor põe na página antes de tudo o resto, sem importar
 * nada dele: o site não tem de descarregar código que só serve nos telemóveis.
 */

interface Bridge { isNativePlatform?: () => boolean; getPlatform?: () => string }

const bridge = (): Bridge | undefined => (globalThis as { Capacitor?: Bridge }).Capacitor;

export const isNativeApp = (): boolean => bridge()?.isNativePlatform?.() === true;

/** No iPhone a página não tem um endereço da web, e há serviços que o exigem. */
export const isIosApp = (): boolean => isNativeApp() && bridge()?.getPlatform?.() === 'ios';
