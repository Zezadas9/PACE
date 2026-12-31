import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './registerServiceWorker';

const register = vi.fn(async () => ({ update: vi.fn() }));
let onLoad: Array<() => void>;

function page(readyState: DocumentReadyState): void {
  onLoad = [];
  vi.stubGlobal('navigator', { serviceWorker: { register, addEventListener: vi.fn() } });
  vi.stubGlobal('document', { readyState, addEventListener: vi.fn(), visibilityState: 'visible' });
  vi.stubGlobal('window', {
    isSecureContext: true,
    addEventListener: (type: string, listener: () => void) => { if (type === 'load') onLoad.push(listener); },
  });
}

beforeEach(() => {
  vi.stubEnv('PROD', true);
  register.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('registar o service worker', () => {
  it('com a página ainda a carregar, espera pelo fim', () => {
    page('interactive');
    registerServiceWorker();
    expect(register).not.toHaveBeenCalled();
    onLoad.forEach((listener) => listener());
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('com a página já carregada, regista logo: o "load" não volta a disparar', () => {
    page('complete');
    registerServiceWorker();
    expect(register).toHaveBeenCalledTimes(1);
  });
});
