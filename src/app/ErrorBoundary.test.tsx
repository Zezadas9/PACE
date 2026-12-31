// @vitest-environment happy-dom
/** Um ecrã que rebenta não leva a aplicação atrás, e o problema só vai se a pessoa quiser. */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepositories } from '../data/repositories';
import { Store } from '../data/store';
import { WebStoragePort } from '../platform/web/storage';
import { completeOnboarding } from '../services/profile';
import { App } from './App';
import { showStartFailure } from './startFailure';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let broken = true;
vi.mock('../features/sleep/SleepScreen', () => ({
  SleepScreen: () => {
    if (broken) throw new TypeError('sem noites');
    return <p>O teu sono</p>;
  },
}));

const SERVER = 'https://servidor.test';
let root: Root;
let sent: Record<string, unknown>[];
let status: number;

const settle = (ms = 0): Promise<void> =>
  act(async () => { await new Promise((resolve) => { setTimeout(resolve, ms); }); });
const text = (): string => document.body.textContent ?? '';
async function tap(label: string): Promise<void> {
  const found = [...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Não há "${label}" em: ${text().slice(0, 300)}`);
  await act(async () => { found.click(); });
  await settle(10);
}

beforeEach(async () => {
  broken = true;
  sent = [];
  status = 200;
  localStorage.clear();
  vi.stubEnv('VITE_PACE_API_URL', SERVER);
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    if (String(input) === `${SERVER}/api/mensagem`) {
      sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Response.json(status === 200 ? { ok: true } : { error: 'daily_limit' }, { status });
    }
    return new Response('{}', { status: 404 });
  });
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const store = new Store(new WebStoragePort());
  await store.load();
  const repos = createRepositories(store);
  completeOnboarding(repos, {
    name: 'Rita', theme: 'dark', birthDate: '2000-01-10', gender: 'undisclosed', weightUnit: 'kg',
    distanceUnit: 'km', heightCm: 170, weightKg: 70, goalTypes: ['improve_fitness'], customGoal: '',
  });
  repos.settings.updateCelebration({ tour: false });
  await store.flush();

  window.location.hash = '#/sono';
  const host = document.createElement('div');
  document.body.append(host);
  // O React avisa a janela de cada erro que apanha. Aqui é de propósito.
  window.addEventListener('error', (event) => event.preventDefault());
  root = createRoot(host, { onCaughtError: () => {} });
  await act(async () => { root.render(<App />); });
  await settle(20);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('um ecrã que falha', () => {
  it('diz o que se passou, e a barra continua a funcionar', async () => {
    expect(text()).toContain('Algo correu mal');
    expect(document.querySelectorAll('.nav-item')).toHaveLength(6);
    await tap('Ir para o Hoje');
    expect(window.location.hash).toBe('#/hoje');
    expect(text()).not.toContain('Algo correu mal');
  });

  it('tentar outra vez volta a desenhar, e à segunda volta a abrir a aplicação', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
    await tap('Tentar outra vez');
    expect(text()).toContain('Algo correu mal');
    expect(reload).not.toHaveBeenCalled();
    await tap('Tentar outra vez');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('quando deixa de falhar, o ecrã aparece', async () => {
    broken = false;
    await tap('Tentar outra vez');
    expect(text()).toContain('O teu sono');
  });

  it('nada vai sem se tocar em Enviar, e vai o que se vê', async () => {
    expect(sent).toEqual([]);
    await tap('Enviar o problema');
    expect(sent).toEqual([]);
    const shown = document.querySelector('.problem pre')!.textContent!;
    expect(shown).toContain('TypeError: sem noites');
    expect(shown).not.toContain('Rita');
    await tap('Enviar');
    expect(text()).toContain('Enviado. Vamos ver o que se passou.');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'erro', text: '', email: null, language: 'pt', place: '/sono' });
    for (const value of [sent[0]!.failure, sent[0]!.build, sent[0]!.device]) expect(shown).toContain(String(value));
  });

  it('se não der para enviar, di-lo', async () => {
    status = 429;
    await tap('Enviar o problema');
    await tap('Enviar');
    expect(text()).toContain('Hoje já não dá para enviar mais.');
  });
});

it('sem o código da aplicação, fica um ecrã com um botão', () => {
  const host = document.createElement('div');
  showStartFailure(host);
  expect(host.textContent).toContain('A PACE não arrancou');
  expect(host.querySelector('button')?.textContent).toBe('Tentar outra vez');
});
