// @vitest-environment happy-dom
/**
 * A aplicação inteira, montada como no telemóvel.
 *
 * Os outros testes provam as contas. Estes provam que os ecrãs abrem: cada
 * caminho é visitado com dados a sério, e um ecrã que rebente ou que escreva um
 * erro na consola falha aqui, antes de chegar a alguém.
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TABS } from '../core/constants';
import { addDaysToKey, startOfWeekKey, todayKey } from '../core/utils/date';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import { WebStoragePort } from '../platform/web/storage';
import { emptyManualEntry, saveManual, startSession as startActivity } from '../services/activity';
import { grantAll } from '../services/coach';
import { playlistFromLink, setWorkoutPlaylist } from '../services/music';
import { completeOnboarding, updatePreferences } from '../services/profile';
import { emptyBlockDraft, emptyWorkoutDraft, saveWorkout, startSession } from '../services/training';
import { App } from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SERVER = 'https://servidor.test';

let root: Root | null = null;
let consoleError: ReturnType<typeof vi.spyOn>;
/** O que o servidor responde a cada caminho, e o que lhe foi pedido. */
let answers: Record<string, () => Response>;
let asked: { path: string; body: Record<string, unknown> }[];

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  answers = {};
  asked = [];
  vi.stubEnv('VITE_PACE_API_URL', SERVER);
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const path = String(input).replace(SERVER, '');
    asked.push({ path, body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    return answers[path]?.() ?? new Response('{"error":"not_found"}', { status: 404 });
  });
  Element.prototype.scrollIntoView = () => {};
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  root = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const settle = (ms = 0): Promise<void> =>
  act(async () => { await new Promise((resolve) => { setTimeout(resolve, ms); }); });

/** Escreve os dados onde o telemóvel os teria, e abre a aplicação. */
async function open(path: string, fill?: (repos: Repositories) => void): Promise<void> {
  if (fill) {
    const store = new Store(new WebStoragePort());
    await store.load();
    const repos = createRepositories(store);
    completeOnboarding(repos, {
      name: 'Rita', theme: 'dark', birthDate: '2000-01-10', gender: 'undisclosed', weightUnit: 'kg',
      distanceUnit: 'km', heightCm: 170, weightKg: 70, goalTypes: ['improve_fitness'], customGoal: '',
    });
    repos.settings.updateCelebration({ tour: false });
    fill(repos);
    await store.flush();
  }
  window.location.hash = `#${path}`;
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(<App />); });
  await settle(20);
}

async function go(path: string): Promise<void> {
  await act(async () => {
    window.location.hash = `#${path}`;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle();
}

const text = (): string => document.body.textContent ?? '';
/** O último pedido a este caminho. */
const last = (path: string): Record<string, unknown> => asked.filter((request) => request.path === path).at(-1)!.body;

function button(label: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('button, a')].find(
    (item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`Não há botão "${label}" em: ${text().slice(0, 300)}`);
  return found;
}

async function tap(label: string): Promise<void> {
  await act(async () => { button(label).click(); });
  await settle(10);
}

async function type(selector: string, value: string): Promise<void> {
  const field = document.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Uma semana normal de alguém, com um bocadinho de cada coisa. */
function week(repos: Repositories): void {
  const today = todayKey();
  saveWorkout(repos, {
    ...emptyWorkoutDraft(), title: 'Pernas', type: 'strength', estimatedMin: 45,
    blocks: [{ ...emptyBlockDraft(), exerciseName: 'Agachamento' }],
  });
  saveWorkout(repos, {
    ...emptyWorkoutDraft(), title: 'Ténis com a Ana', type: 'sport', estimatedMin: 30, blocks: [],
  });
  saveManual(repos, { ...emptyManualEntry(today), durationSec: 1800, distanceM: 5000 });
  repos.habits.create({ title: 'Ler' });
  grantAll(repos);
}

describe('os ecrãs', () => {
  it.each([
    ['/hoje', 'Rita'], ['/agenda', 'Agenda'], ['/treino', 'Pernas'], ['/atividade', 'Movimento'],
    ['/atividade/historico', ''], ['/atividade/preparar/run', ''], ['/atividade/plano', ''],
    ['/alimentacao', 'Alimentação'], ['/sono', 'Sono'], ['/conquistas', ''], ['/ia', 'Treinador'],
    ['/ia/dados', ''], ['/perfil', 'Rita'], ['/corpo', 'Evolução do corpo'], ['/plano-inicial', 'Em que dias'],
    ['/assinatura', ''], ['/equipa', 'Mais gente, mais longe'],
  ])('%s abre sem erros', async (path, expected) => {
    await open(path, week);
    expect(window.location.hash).toBe(`#${path}`);
    expect(document.querySelector('h1')?.textContent ?? '').not.toBe('');
    expect(text()).toContain(expected);
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('o resumo do mês passa as páginas, partilha-se e fecha', async () => {
    const month = todayKey().slice(0, 7);
    await open(`/mes/${month}`, week);
    expect(text()).toContain('O teu mês até hoje');
    const total = document.querySelectorAll('.story-bars i').length;
    expect(total).toBeGreaterThan(2);
    for (let page = 1; page < total; page += 1) await tap('Página seguinte');
    expect(text()).toContain('Até agora');
    await tap('Ver outra vez');
    await tap('Fechar');
    expect(window.location.hash).toBe('#/conquistas');
    expect(text()).toContain('Os teus meses');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('o peso regista-se na evolução do corpo, e a linha aparece', async () => {
    await open('/corpo', (repos) => {
      week(repos);
      repos.user.update({ body: { heightCm: 170, weightKg: 70, measuredAt: `${addDaysToKey(todayKey(), -20)}T12:00:00Z` } });
    });
    expect(document.querySelector('.weight-chart')).toBeNull();
    await tap('Registar');
    await type('.sheet input[inputmode="decimal"]', '7');
    await tap('Guardar');
    expect(text()).toContain('Esse peso não parece certo');
    await type('.sheet input[inputmode="decimal"]', '68,8');
    await tap('Guardar');
    expect(document.querySelector('.weight-now')?.textContent).toBe('68,8kg');
    expect(text()).toContain('Menos 1,2 kg do que a');
    expect(document.querySelectorAll('.weight-dot')).toHaveLength(2);
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('um mês que não existe ou sem nada volta às conquistas', async () => {
    await open('/mes/2026-13', week);
    expect(window.location.hash).toBe('#/conquistas');
    await go('/mes/2019-01');
    expect(window.location.hash).toBe('#/conquistas');
  });

  it('o detalhe de uma corrida abre', async () => {
    let id = '';
    await open('/hoje', (repos) => { week(repos); id = repos.activitySessions.all()[0]!.id; });
    await go(`/atividade/detalhe/${id}`);
    expect(text()).toContain('Corrida');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('uma corrida a decorrer abre', async () => {
    await open('/atividade/sessao', (repos) => { startActivity(repos, 'run'); });
    expect(text()).toContain('A decorrer');
    expect(consoleError.mock.calls).toEqual([]);
  });
});

describe('a navegação', () => {
  it('tem seis separadores, e o Treino guarda a Atividade', async () => {
    await open('/hoje', week);
    const tabs = [...document.querySelectorAll('.nav-item')];
    expect(tabs).toHaveLength(6);
    expect(tabs).toHaveLength(TABS.length);

    await tap('Treino');
    await tap('Atividade');
    expect(window.location.hash).toBe('#/atividade');
    expect(document.querySelector('.nav-item[aria-current="page"]')?.textContent).toBe('Treino');
    await tap('Treinos');
    expect(window.location.hash).toBe('#/treino');
  });
});

describe('um treino sem exercícios', () => {
  it('diz o desporto e o tempo, e não "0 exercícios"', async () => {
    await open('/treino', week);
    expect(text()).toContain('Ténis · 30 min');
    expect(text()).toContain('1 exercício ·');
    expect(text()).not.toContain('0 exercícios');
  });

  it('conta o tempo em vez de se dar por completo', async () => {
    await open('/treino/sessao', (repos) => {
      week(repos);
      const tennis = repos.workouts.where((workout) => workout.blocks.length === 0)[0]!;
      startSession(repos, tennis.id, todayKey());
    });
    expect(text()).not.toContain('Treino completo');
    expect(text()).not.toContain('séries');
    expect(text()).toMatch(/Faltam (30:00|29:\d\d) para os 30 min/);

    await tap('Terminar treino');
    expect(text()).toContain('Duração');
    expect(text()).not.toContain('Repetições');
    await tap('Guardar');
    expect(window.location.hash).toBe('#/treino');
  });
});

describe('um treino com exercícios', () => {
  const start = (repos: Repositories): void => {
    week(repos);
    const legs = repos.workouts.where((workout) => workout.blocks.length > 0)[0]!;
    startSession(repos, legs.id, todayKey());
  };

  it('conta antes de começar, mostra a figura e explica como se faz', async () => {
    await open('/treino/sessao', start);
    expect(text()).toContain('Prepara-te');
    expect(document.querySelector('.stage .move-figure')).not.toBeNull();
    expect(text()).not.toContain('Concluir série');

    await tap('Começar já');
    expect(text()).not.toContain('Prepara-te');
    await tap('Concluir série');
    expect(text()).toContain('Descanso');
    await tap('Saltar');
    expect(text()).toContain('Concluir série');

    await tap('Como se faz');
    expect(text()).toContain('Cuidado:');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('a música escolhida toca aqui, e continua noutro ecrã', async () => {
    await open('/treino/sessao', start);
    await act(async () => { document.querySelector<HTMLElement>('.music-pill')!.click(); });
    await act(async () => { document.querySelector<HTMLElement>('.ready-list')!.click(); });
    expect(document.querySelector('iframe')).toBeNull();
    await tap('Ouvir');
    const frame = document.querySelector('iframe');
    expect(frame?.getAttribute('src')).toMatch(/^https:\/\/open\.spotify\.com\/embed\/playlist\//);
    await go('/hoje');
    expect(document.querySelector('iframe')).toBe(frame);
    await tap('Parar a música');
    expect(document.querySelector('iframe')).toBeNull();
  });
});

describe('as playlists guardadas', () => {
  it('distinguem-se na folha do treino, e ali mesmo se lhes muda o nome e se apagam', async () => {
    await open('/treino/sessao', (repos) => {
      week(repos);
      const legs = repos.workouts.where((workout) => workout.blocks.length > 0)[0]!;
      for (const id of ['1', '2']) playlistFromLink(repos, `https://www.deezer.com/pt/playlist/${id}`);
      startSession(repos, legs.id, todayKey());
    });
    await act(async () => { document.querySelector<HTMLElement>('.music-pill')!.click(); });
    const names = (): string[] => [...document.querySelectorAll('.own-list-row .music-title')]
      .map((item) => item.textContent!).sort();
    expect(names()).toEqual(['Playlist do Deezer 1', 'Playlist do Deezer 2']);

    await tap('Editar ou apagar Playlist do Deezer 1');
    await type('input[placeholder="Playlist do Deezer 1"]', 'Pernas');
    expect(names()).toEqual(['Pernas', 'Playlist do Deezer']);

    await tap('Apagar');
    expect(text()).toContain('Apagar “Pernas”?');
    await act(async () => { document.querySelector<HTMLElement>('[role=alertdialog] .btn-danger, [role=alertdialog] button:last-child')!.click(); });
    await settle(20);
    expect(names()).toEqual(['Playlist do Deezer']);
  });
});

describe('uma playlist privada do Spotify', () => {
  it('diz porque não toca, em vez de mostrar um erro em inglês, e passa a abrir lá', async () => {
    const link = 'https://open.spotify.com/playlist/1aBcDeFgHiJkLmNoPqRsTu';
    const server = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (!String(input).includes('open.spotify.com')) return server(input, init);
      if (String(input).includes('1aBcDeFgHiJkLmNoPqRsTu')) throw new TypeError('Failed to fetch');
      return Response.json({ title: 'Beast Mode' });
    });
    await open('/treino/sessao', (repos) => {
      week(repos);
      const legs = repos.workouts.where((workout) => workout.blocks.length > 0)[0]!;
      const added = playlistFromLink(repos, link);
      if (added.ok) setWorkoutPlaylist(repos, legs.id, added.playlist.id);
      startSession(repos, legs.id, todayKey());
    });
    await act(async () => { document.querySelector<HTMLElement>('.music-pill')!.click(); });
    await settle(20);
    expect(document.querySelector('iframe')).toBeNull();
    expect(text()).toContain('torna-a pública');
    expect(text()).toContain('Abre no Spotify');

    const opened: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function record(this: HTMLAnchorElement) {
      opened.push(`${this.href} ${this.target}`);
    });
    await tap('Parar a música');
    await act(async () => { document.querySelector<HTMLElement>('.music-pill')!.click(); });
    expect(opened).toContain(`${link} _blank`);
    click.mockRestore();
    expect(document.querySelector('.player')).toBeNull();
  });
});

describe('os blocos do dia', () => {
  it('dizem o que há hoje, sem zeros para o que não foi registado', async () => {
    await open('/hoje', week);
    const tiles = document.querySelector('.day-tiles')!.textContent!;
    expect(tiles).toContain('5,0km');
    expect(tiles).toContain('O que comeste?');
    expect(tiles).toContain('Como dormiste?');
    expect(tiles).not.toMatch(/(^|[^\d,])0(ml|kcal|km)/);
  });

  it('a água regista-se ali mesmo', async () => {
    await open('/hoje', week);
    await tap('Juntar 250 ml de água');
    expect(window.location.hash).toBe('#/hoje');
    expect(document.querySelector('.day-tiles')!.textContent).toContain('250ml');
  });

  it('a cor do ecrã é a da área', async () => {
    await open('/hoje', week);
    expect(document.documentElement.dataset.area).toBe('hoje');
    await go('/sono');
    expect(document.documentElement.dataset.area).toBe('sono');
  });
});

describe('os hábitos', () => {
  it('criam-se a partir do Hoje', async () => {
    await open('/hoje', (repos) => {
      week(repos);
      for (const habit of repos.habits.all()) repos.habits.remove(habit.id);
    });
    await tap('Criar hábito');
    expect(window.location.hash).toBe('#/agenda');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });
});

describe('o que pede um registo', () => {
  const asking = (repos: Repositories): void => {
    repos.habits.create({ title: 'Registar o que comi' });
    repos.habits.create({ title: 'Beber água', kind: 'count', target: 2, unit: 'copos', proof: 'water' });
    repos.tasks.create({ title: 'Registar o treino', date: todayKey() });
  };
  const row = (title: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.row-item')]
    .find((item) => item.textContent?.includes(title))!;

  it('um toque leva ao registo em vez de dar por feito', async () => {
    await open('/hoje', asking);
    expect(row('Registar o que comi').textContent).toContain('Fica feito ao registares uma refeição');
    await tap('Registar Registar o que comi');
    expect(window.location.hash).toBe('#/alimentacao');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await go('/hoje');
    expect(row('Registar o que comi').dataset.done).toBe('false');
  });

  it('com o registo fica feito sozinho, e não se desmarca à mão', async () => {
    await open('/hoje', (repos) => {
      asking(repos);
      repos.meals.create({ date: todayKey(), type: 'lunch', notes: 'Sopa' });
    });
    expect(row('Registar o que comi').dataset.done).toBe('true');
    await tap('Desmarcar Registar o que comi');
    expect(row('Registar o que comi').dataset.done).toBe('true');
    expect(text()).toContain('Está feito porque há um registo.');
  });

  it('na água, cada toque é um copo a sério', async () => {
    await open('/hoje', asking);
    await tap('Registar Beber água');
    expect(row('Beber água').textContent).toContain('1 / 2 copos');
    expect(document.querySelector('.day-tiles')!.textContent).toContain('250ml');
    await tap('Registar Beber água');
    expect(row('Beber água').dataset.done).toBe('true');
  });

  it('na agenda é igual, e um treino abre a folha dos treinos', async () => {
    await open('/agenda', asking);
    await tap('Concluir Registar o treino');
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('O que fizeste?');
    expect(row('Registar o treino').dataset.done).toBe('false');
  });

  it('ao criar um hábito, o título escolhe o registo, e a pessoa pode trocar', async () => {
    await open('/agenda?criar=habito', () => {});
    expect(button('Um toque').getAttribute('aria-pressed')).toBe('true');
    await type('#habit-title', 'Registar o que comi');
    expect(button('Refeição').getAttribute('aria-pressed')).toBe('true');
    await tap('Um toque');
    expect(button('Um toque').getAttribute('aria-pressed')).toBe('true');
    expect(consoleError.mock.calls).toEqual([]);
  });
});

describe('a chama', () => {
  it('acende com um copo de água, e os botões vão-se embora', async () => {
    await open('/hoje', (repos) => { repos.habits.create({ title: 'Ler' }); });
    expect(text()).toContain('Regista uma coisa, qualquer uma, e a chama acende.');
    const light = document.querySelector<HTMLElement>('.streak-light')!;
    await act(async () => {
      [...light.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent === 'Água')!.click();
    });
    await settle(10);
    expect(document.querySelector('.streak-light')).toBeNull();
    expect(document.querySelector<HTMLElement>('.streak-hero')!.dataset.lit).toBe('true');
    expect(text()).toContain('Hoje já conta.');
  });
});

describe('a primeira semana feita pela IA', () => {
  const turn = {
    blocks: [{ kind: 'text', text: 'Dois treinos de corpo inteiro e refeições simples.' }],
    followUps: [],
    actions: [
      {
        kind: 'create_workout', label: 'Guardar o treino A',
        draft: {
          title: 'Corpo inteiro A', type: 'strength', estimatedMin: 45, weekdays: [1, 4],
          blocks: [{
            section: 'main', exerciseName: 'Agachamento', muscleGroups: ['legs'], isBodyweight: true,
            sets: 3, reps: 10, durationSec: null, restSec: 60, note: null,
          }],
        },
      },
      {
        kind: 'create_meal_plan', label: 'Guardar as refeições',
        draft: {
          title: 'Primeira semana', foods: [],
          entries: [{ weekdays: [0, 1, 2, 3, 4, 5, 6], type: 'breakfast', time: '08:00', items: [{ foodName: 'Flocos de aveia', quantity: 50, unit: 'g' }] }],
        },
      },
    ],
  };
  const stored = (key: string): { title?: string }[] => Object.values({ ...localStorage })
    .flatMap((value) => ((JSON.parse(value) as Record<string, []>)?.[key]) ?? []);
  /** Uma linha ou opção com ícone ou subtítulo não tem só o nome no texto. */
  const byStart = (label: string): void => {
    const found = [...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent?.startsWith(label));
    if (found) found.setAttribute('aria-label', label);
  };

  it('pergunta, mostra o que vai enviar, e só guarda o que se aceita', async () => {
    answers['/api/coach'] = () => Response.json({ turn });
    await open('/hoje', () => {});
    byStart('Pedir a primeira semana à IA');
    await tap('Pedir a primeira semana à IA');
    expect(window.location.hash).toBe('#/plano-inicial');
    expect((button('Continuar') as HTMLButtonElement).disabled).toBe(true);
    await tap('segunda');
    await tap('quinta');
    await tap('Continuar');
    await tap('Num ginásio');
    await tap('45 minutos');
    byStart('Estou a começar');
    await tap('Estou a começar');
    await tap('Sem carne nem peixe');
    await tap('Continuar');
    expect(text()).toContain('Vai só isto.');
    expect(asked.some(({ path }) => path === '/api/coach')).toBe(false);

    await tap('Montar a minha semana');
    await settle(20);
    const { body } = asked.find(({ path }) => path === '/api/coach')!;
    expect(body.message).toContain('- Dias para treinar: segunda e quinta');
    expect(body.message).toContain('- Alimentação: sem carne nem peixe');
    // Sem mais autorizações, não vai nem o nome nem o peso.
    expect(JSON.stringify(body)).not.toMatch(/Rita|"weightKg":70/);

    expect(text()).toContain('Corpo inteiro A');
    expect(text()).toContain('confirma os ingredientes');
    expect(stored('workouts')).toHaveLength(0);
    await tap('Guardar só as refeições');
    await settle(600);
    expect(stored('mealPlans').map((plan) => plan.title)).toEqual(['Primeira semana']);
    expect(stored('workouts')).toHaveLength(0);
    await tap('Guardar o resto');
    await settle(600);
    expect(stored('workouts').map((workout) => workout.title)).toEqual(['Corpo inteiro A']);
    expect(stored('mealPlans')).toHaveLength(1);
    expect(window.location.hash).toBe('#/hoje');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('se a IA falhar diz porquê, guarda as respostas e deixa tentar outra vez', async () => {
    answers['/api/coach'] = () => new Response('{"error":"not_configured"}', { status: 503 });
    await open('/plano-inicial', () => {});
    await tap('sábado');
    await tap('Continuar');
    await tap('Em casa, sem material');
    await tap('20 minutos');
    byStart('Treino há uns meses');
    await tap('Treino há uns meses');
    await tap('Continuar');
    await tap('Montar a minha semana');
    await settle(20);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('O servidor da IA está com problemas');
    expect(text()).toContain('sábado');
    expect(stored('workouts')).toHaveLength(0);

    answers['/api/coach'] = () => Response.json({ turn });
    await tap('Tentar outra vez');
    await settle(20);
    expect(text()).toContain('Corpo inteiro A');
  });

  it('na normal mostra o convite, e não faz perguntas', async () => {
    answers['/api/licenca'] = () => Response.json({ canBuy: true, state: 'free' });
    await open('/plano-inicial', () => {});
    await settle(20);
    expect(button('Ver a premium')).toBeDefined();
    expect(text()).not.toContain('Em que dias');
  });
});

describe('a IA', () => {
  const ask = async (question: string): Promise<void> => {
    await type('input[aria-label="Mensagem"]', question);
    await tap('Enviar');
  };

  it('mostra a resposta que veio da IA', async () => {
    answers['/api/coach'] = () => Response.json({
      turn: { blocks: [{ kind: 'text', text: 'Resposta vinda do modelo.' }], actions: [], followUps: [] },
    });
    await open('/ia', week);
    await ask('O que faço hoje?');
    expect(text()).toContain('Resposta vinda do modelo.');
    expect(asked.some(({ path, body }) => path === '/api/coach' && body.message === 'O que faço hoje?')).toBe(true);
  });

  it('troca os treinos antigos pelos novos com uma confirmação só, e não os cria duas vezes', async () => {
    const treino = (title: string): object => ({
      kind: 'create_workout', label: `Criar ${title}`,
      draft: {
        title, type: 'strength', estimatedMin: 45, weekdays: [1],
        blocks: [{ section: 'main', exerciseName: 'Agachamento', muscleGroups: [], isBodyweight: false, sets: 3, reps: 10, durationSec: null, restSec: null, note: null }],
      },
    });
    await open('/ia', (repos) => {
      week(repos);
      repos.workouts.create({ title: 'Cardio antigo' });
    });
    answers['/api/coach'] = () => Response.json({
      turn: {
        blocks: [{ kind: 'text', text: 'Posso trocar.' }], followUps: [],
        actions: [treino('Pernas novo'), treino('Peito novo'), {
          kind: 'remove', label: 'Tirar o antigo', draft: { workouts: ['Cardio antigo'], habits: [], runPlan: false },
        }],
      },
    });
    await ask('Troca os meus treinos');
    expect(text()).toContain('Treino: Cardio antigo');

    await tap('Confirmar as 3 propostas');
    expect(text()).toContain('Sai: Cardio antigo.');
    await tap('Aceitar tudo');
    await settle(400);
    const workouts = Object.values({ ...localStorage }).flatMap((value) => (
      (JSON.parse(value) as { workouts?: { title: string; archived: boolean }[] })?.workouts ?? []));
    const lista = workouts.filter((workout) => !workout.archived).map((workout) => workout.title);
    expect(lista).toEqual(expect.arrayContaining(['Pernas novo', 'Peito novo']));
    expect(lista).not.toContain('Cardio antigo');
    expect(document.querySelectorAll('.coach-action-card .btn[disabled]')).toHaveLength(3);
    expect(text()).not.toContain('Confirmar as');
  });

  it('quando falha diz que falhou, sem inventar uma resposta, e deixa tentar outra vez', async () => {
    answers['/api/coach'] = () => new Response('{"error":"not_configured"}', { status: 503 });
    await open('/ia', week);
    await ask('Cria-me um treino de pernas');
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('O servidor da IA está com problemas');
    expect(document.querySelectorAll('.coach-turn')).toHaveLength(0);

    answers['/api/coach'] = () => Response.json({
      turn: { blocks: [{ kind: 'text', text: 'Agora sim.' }], actions: [], followUps: [] },
    });
    await tap('Tentar outra vez');
    expect(text()).toContain('Agora sim.');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.querySelectorAll('.coach-bubble')).toHaveLength(1);
  });

  it('um link junta-se à mensagem, e nota-se quando a página não abriu', async () => {
    const turn = { blocks: [{ kind: 'text', text: 'Leva cenouras.' }], followUps: [], actions: [] };
    let links: unknown = [{ url: 'https://receitas.pt/sopa', failure: 'login' }];
    answers['/api/coach'] = () => Response.json({ turn, links });
    await open('/ia', week);
    await tap('Juntar fotos, ficheiros ou um link');
    await type('#attach-link', 'uma receita');
    await tap('Juntar');
    expect(text()).toContain('Isso não parece um link');
    await type('#attach-link', 'www.receitas.pt/sopa');
    await tap('Juntar');
    expect(document.querySelector('.coach-attachment')?.textContent).toBe('receitas.pt');
    await ask('E esta? https://plano.pt/a.');
    expect(asked.find(({ path }) => path === '/api/coach')?.body.links)
      .toEqual(['https://www.receitas.pt/sopa', 'https://plano.pt/a']);
    expect(text()).toContain('Não consegui abrir receitas.pt: pede início de sessão');

    // Um servidor por atualizar responde na mesma, e sem ter visto a página.
    links = undefined;
    await ask('https://plano.pt/a');
    expect(text()).toContain('ainda não sabe abrir links');
  });

  it('uma refeição por fotografia confirma as quantidades antes de registar', async () => {
    const food = (name: string, kcalPer100g: number) => ({
      name, brand: null, kcalPer100g, proteinPer100g: null, carbsPer100g: null, fatPer100g: null,
      fiberPer100g: null, gramsPerUnit: null, gramsPerMl: null,
    });
    answers['/api/coach'] = () => Response.json({
      turn: {
        blocks: [{ kind: 'text', text: 'Vejo arroz e frango. As quantidades estão certas?' }],
        followUps: [],
        actions: [{
          kind: 'log_meal', label: 'Registar almoço',
          draft: {
            date: todayKey(), type: 'lunch', time: null, notes: null,
            items: [
              { foodName: 'Arroz do teste', quantity: 150, unit: 'g', food: food('Arroz do teste', 130) },
              { foodName: 'Frango do teste', quantity: 100, unit: 'g', food: food('Frango do teste', 165) },
              { foodName: 'Molho do teste', quantity: 30, unit: 'g', food: food('Molho do teste', 300) },
            ],
          },
        }],
      },
    });
    const meals = (): { items: { quantity: number }[] }[] => Object.values({ ...localStorage })
      .flatMap((value) => (JSON.parse(value) as { meals?: [] })?.meals ?? []);
    await open('/ia', week);
    await ask('O que tem esta refeição?');
    expect(text()).toContain('Arroz do teste — 150 g');

    await tap('Registar almoço');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('As quantidades estão certas?');
    // 195 + 165 + 90
    expect(document.querySelector('.portion-total')?.textContent).toContain('450');
    expect(meals()).toHaveLength(0);

    await type('input[aria-label="Quantidade de Arroz do teste"]', '200');
    await tap('Menos Frango do teste');
    await tap('Tirar Molho do teste');
    // 260 + 148,5
    expect(document.querySelector('.portion-total')?.textContent).toContain('409');
    await tap('Registar');
    await settle(600);
    expect(meals()[0]?.items.map((item) => item.quantity)).toEqual([200, 90]);
  });

  it('distingue o limite do dia de pedidos depressa demais', async () => {
    answers['/api/coach'] = () => new Response('{"error":"daily_limit"}', { status: 429 });
    await open('/ia', week);
    await ask('Olá');
    expect(text()).toContain('limite de perguntas de hoje');
  });
});

describe('a versão normal e a premium', () => {
  const turn = { blocks: [{ kind: 'text', text: 'Resposta vinda do modelo.' }], actions: [], followUps: [] };
  const licence = (info: Record<string, unknown>) => {
    answers['/api/licenca'] = () => Response.json({ canBuy: true, ...info });
  };
  const amanha = new Date(Date.now() + 30 * 3600 * 1000).toISOString();
  const ask = async (): Promise<void> => {
    await type('input[aria-label="Mensagem"]', 'Olá');
    await tap('Enviar');
    await settle(20);
  };

  it.each(['/hoje', '/agenda', '/treino', '/atividade', '/alimentacao', '/sono', '/perfil'])(
    'na normal, %s abre e convida uma vez', async (path) => {
      licence({ state: 'free' });
      await open(path, week);
      await settle(20);
      expect(window.location.hash).toBe(`#${path}`);
      expect(text().split('Faz parte da PACE Premium.')).toHaveLength(2);
    },
  );

  it('na normal o treinador mostra o convite, e leva ao preço', async () => {
    licence({ state: 'free' });
    await open('/ia', week);
    await settle(20);
    expect(document.querySelector('input[aria-label="Mensagem"]')).toBeNull();
    await tap('Ver a premium');
    expect(window.location.hash).toBe('#/assinatura');
    expect(text()).toContain('5,99 € por mês');
    expect(text()).toContain('O que a premium junta');
    expect(button('Assinar a premium')).toBeDefined();
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('na experiência conta as perguntas, e no fim diz o que se segue', async () => {
    licence({ state: 'trial', endsAt: amanha, questions: { left: 2, limit: 20 } });
    answers['/api/coach'] = () => Response.json({ turn, questions: { left: 1, limit: 20 } });
    await open('/ia', week);
    await settle(20);
    expect(text()).toContain('Restam 2 perguntas à IA na experiência.');
    await ask();
    expect(text()).toContain('Resta 1 pergunta à IA na experiência.');

    answers['/api/coach'] = () => new Response('{"error":"question_limit"}', { status: 429 });
    await ask();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Com a premium tens 100 por mês');
    expect(text()).toContain('Já não tens perguntas à IA na experiência.');
    expect(text()).not.toContain('Tentar outra vez');
    await tap('Ver a premium');
    expect(window.location.hash).toBe('#/assinatura');
  });

  it('mostra as duas versões, e pede ao Stripe a que se escolheu', async () => {
    licence({ state: 'free', canBuyMax: true });
    await open('/assinatura', week);
    await settle(20);
    expect(text()).toContain('11,99 € por mês');
    expect(text()).toContain('até 30 por dia');
    await tap('Assinar a Max');
    expect(asked.find(({ path }) => path === '/api/pagamento/checkout')?.body.plan).toBe('max');
  });

  it('sem a Max à venda, não se fala dela', async () => {
    licence({ state: 'free' });
    await open('/assinatura', week);
    await settle(20);
    expect(text()).not.toContain('Max');
  });

  it('quem paga a premium pode mudar para a Max, e quem tem a Max só a gere', async () => {
    licence({ state: 'paid', plan: 'premium', canManage: true, canBuyMax: true });
    await open('/assinatura', week);
    await settle(20);
    expect(button('Mudar para a Max')).toBeDefined();
    expect(button('Gerir ou cancelar')).toBeDefined();

    licence({ state: 'paid', plan: 'max', canManage: true, canBuyMax: true });
    await go('/hoje');
    await go('/assinatura');
    await settle(20);
    expect(text()).toContain('Tens a Max');
    expect(text()).not.toContain('5,99 €');
    expect(() => button('Mudar para a premium')).toThrow();
  });

  it('na Max, o resumo da semana faz-se com um toque no Hoje', async () => {
    licence({ state: 'paid', plan: 'max', questions: { left: 150, limit: 150, simple: { left: 30, limit: 30 } } });
    answers['/api/coach'] = () => Response.json({ turn, questions: null });
    const cheia = (repos: Repositories): void => {
      week(repos);
      saveManual(repos, {
        ...emptyManualEntry(addDaysToKey(startOfWeekKey(todayKey()), -3)), durationSec: 1800, distanceM: 5000,
      });
    };
    await open('/hoje', cheia);
    await settle(20);
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('.card')]
        .find((card) => card.textContent?.includes('Resumo da semana'))!.click();
    });
    await settle(40);
    const pedidos = asked.filter(({ path }) => path === '/api/coach');
    expect(pedidos).toHaveLength(1);
    expect((pedidos[0]!.body.week as { lines: string[] }).lines.join()).toContain('5,0 km');
    expect(text()).toContain('Resposta vinda do modelo.');
    expect(() => button('Resumo da minha semana')).toThrow();
    await go('/hoje');
    expect(text()).not.toContain('Resumo da semana');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('na premium não há resumo da semana, e no fim das perguntas mostra-se a Max', async () => {
    licence({ state: 'paid', plan: 'premium', canBuyMax: true, questions: { left: 1, limit: 100 } });
    answers['/api/coach'] = () => new Response('{"error":"question_limit"}', { status: 429 });
    await open('/ia', week);
    await settle(20);
    expect(text()).not.toContain('Resumo da minha semana');
    await ask();
    await tap('Ver a Max');
    expect(window.location.hash).toBe('#/assinatura');
  });

  it('um cartão que chegou ao fim renova-se sem a pessoa dar por isso', async () => {
    licence({ state: 'paid', questions: { left: 50, limit: 100 } });
    let tries = 0;
    answers['/api/coach'] = () => {
      tries += 1;
      return tries === 1
        ? new Response('{"error":"licence_required"}', { status: 402 })
        : Response.json({ turn });
    };
    await open('/ia', week);
    await settle(20);
    await ask();
    expect(text()).toContain('Resposta vinda do modelo.');
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('quem deixou de ter a premium a meio fica a saber porquê', async () => {
    licence({ state: 'paid' });
    answers['/api/coach'] = () => new Response('{"error":"licence_required"}', { status: 402 });
    await open('/ia', week);
    await settle(20);
    licence({ state: 'free' });
    await ask();
    expect(text()).toContain('já não tens a premium');
    expect(button('Ver a premium')).toBeDefined();
    expect(document.querySelector('input[aria-label="Mensagem"]')).toBeNull();
  });
});

describe('a conta', () => {
  it('cria-se no Perfil, depois de guardar o código', async () => {
    answers['/api/conta/ler'] = () => new Response('{"error":"no_account"}', { status: 404 });
    answers['/api/conta/guardar'] = () => Response.json({ version: 'v1', updatedAt: new Date().toISOString() });
    await open('/perfil', week);
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('button')]
        .find((item) => item.textContent?.includes('Criar conta'))!.click();
    });
    const code = document.querySelector('.account-code')!.textContent!;
    expect((button('Criar conta') as HTMLButtonElement).disabled).toBe(true);
    await tap('Já guardei o código');
    await tap('Criar conta');
    await settle(50);

    expect(text()).toContain('Ver o código');
    const saved = asked.find(({ path }) => path === '/api/conta/guardar')!;
    expect(JSON.stringify(saved.body)).not.toContain(code);
    expect(JSON.stringify(saved.body)).not.toContain('Rita');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('entra-se logo no primeiro ecrã', async () => {
    await open('/onboarding');
    await tap('Já tenho uma conta');
    await type('input[placeholder="PACE-…"]', 'PACE-123');
    await tap('Entrar');
    expect(text()).toContain('O código tem 20 letras e números');
  });

  const ACCOUNT = 'PACE-00000-11111-22222-33333';
  const recoverable = (): void => { answers['/health'] = () => Response.json({ ok: true, recovery: true }); };
  const withAccount = (repos: Repositories): void => {
    week(repos);
    repos.settings.updateAccount({ code: ACCOUNT, version: 'v1', savedAt: new Date().toISOString() });
  };
  const row = (label: string): HTMLElement | undefined =>
    [...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent?.includes(label));
  const tapRow = async (label: string): Promise<void> => {
    await act(async () => { row(label)!.click(); });
    await settle(20);
  };

  it('liga-se um email, com o código que lá chega, e tira-se', async () => {
    recoverable();
    let hint: string | null = null;
    answers['/api/conta/email/estado'] = () => Response.json({ email: hint });
    answers['/api/conta/email/pedir'] = () => Response.json({ ticket: 'bilhete' });
    answers['/api/conta/email/confirmar'] = () => new Response('{"error":"wrong_code"}', { status: 403 });
    answers['/api/conta/email/tirar'] = () => { hint = null; return Response.json({ ok: true }); };
    await open('/perfil', withAccount);
    await settle(30);

    await tapRow('Recuperar por email');
    expect(text()).toContain('guardar uma cópia cifrada do teu código');
    await type('.sheet input[type="email"]', 'rita@exemplo.pt');
    await tap('Enviar código');
    expect(asked.at(-1)).toMatchObject({ path: '/api/conta/email/pedir', body: { email: 'rita@exemplo.pt', language: 'pt' } });
    // O código da conta só sai do telemóvel ao confirmar.
    expect(JSON.stringify(asked)).not.toContain(ACCOUNT);

    await type('.sheet input[autocomplete="one-time-code"]', 'ABCD-1234');
    await tap('Ligar este email');
    expect(text()).toContain('Esse código não serve');
    answers['/api/conta/email/confirmar'] = () => { hint = 'r•••@exemplo.pt'; return Response.json({ email: hint }); };
    await tap('Ligar este email');
    await settle(20);
    expect(last('/api/conta/email/confirmar'))
      .toMatchObject({ ticket: 'bilhete', code: 'ABCD-1234', account: ACCOUNT });
    expect(document.querySelector('.sheet')).toBeNull();
    expect(row('Recuperar por email')!.textContent).toContain('r•••@exemplo.pt');

    await tapRow('Recuperar por email');
    await tap('Tirar o email');
    await settle(20);
    expect(row('Recuperar por email')!.textContent).toContain('Para voltares a entrar se perderes o código');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('quem perdeu o código pede outro pelo email', async () => {
    recoverable();
    answers['/api/conta/recuperar/pedir'] = () => Response.json({ ticket: 'bilhete' });
    answers['/api/conta/recuperar/abrir'] = () => new Response('{"error":"no_account"}', { status: 404 });
    await open('/onboarding');
    await tap('Já tenho uma conta');
    await settle(20);
    await tap('Perdi o código');
    await type('.sheet input[type="email"]', 'rita@exemplo.pt');
    await tap('Enviar código');
    expect(text()).toContain('Se rita@exemplo.pt estiver ligado a uma conta');
    await type('.sheet input[autocomplete="one-time-code"]', 'ABCD-1234');
    await tap('Entrar');
    expect(text()).toContain('Não encontro nenhuma conta com este email.');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('com um servidor que não sabe recuperar, não se oferece', async () => {
    await open('/perfil', withAccount);
    await settle(30);
    expect(row('Ver o código')).toBeDefined();
    expect(row('Recuperar por email')).toBeUndefined();
  });
});

describe('a ajuda e as páginas legais', () => {
  it('leem-se antes de haver perfil, a partir do primeiro ecrã', async () => {
    await open('/onboarding');
    await tap('política de privacidade');
    await settle(50);
    expect(window.location.hash).toBe('#/privacidade');
    expect(document.querySelector('h1')?.textContent).toBe('Privacidade');
    expect(text()).toContain('Atualizado a 31 de dezembro de 2026');
    expect(text()).toContain('Anthropic');
    expect(document.querySelector('.app')?.getAttribute('data-chrome')).toBe('bare');
    await go('/termos');
    await settle(50);
    expect(document.querySelector('h1')?.textContent).toBe('Termos de utilização');
    await go('/apagar-conta');
    await settle(50);
    expect(document.querySelector('h1')?.textContent).toBe('Apagar a conta e os dados');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('uma mensagem vai com o email, se a pessoa o deixar, e sem os registos', async () => {
    let reply = new Response('{"error":"invalid_email"}', { status: 400 });
    answers['/api/mensagem'] = () => reply;
    await open('/ajuda', week);
    expect((button('Enviar') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      const field = document.querySelector('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'Gosto muito');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await type('input[type="email"]', 'rita@exemplo');
    await tap('Enviar');
    expect(text()).toContain('Este email não parece estar bem escrito.');
    reply = Response.json({ ok: true });
    await type('input[type="email"]', 'rita@exemplo.pt');
    await tap('Enviar');
    expect(text()).toContain('Se for preciso, respondemos para rita@exemplo.pt.');
    const body = last('/api/mensagem');
    expect(Object.keys(body).sort()).toEqual(['build', 'device', 'email', 'failure', 'kind', 'language', 'place', 'text']);
    expect(body).toMatchObject({ kind: 'mensagem', text: 'Gosto muito', email: 'rita@exemplo.pt', failure: null, place: '/ajuda' });
    expect(consoleError.mock.calls).toEqual([]);
  });
});

describe('o tutorial', () => {
  const pending = (repos: Repositories): void => {
    repos.settings.updateCelebration({ tour: true });
  };
  // A Agenda, por trás, também tem um "Seguinte".
  const next = async (): Promise<void> => {
    await act(async () => { document.querySelector<HTMLElement>('.tour .btn-primary')!.click(); });
    await settle(10);
  };
  const where = (): string | null | undefined => document.querySelector('.nav-item[aria-current="page"] .label')?.textContent;

  it('passa por todos os separadores e acaba a perguntar por onde começar', async () => {
    await open('/hoje', pending);
    const seen: unknown[] = [];
    for (let step = 0; step < 6; step += 1) {
      seen.push(where());
      await next();
    }
    expect(seen).toEqual(['Hoje', 'Agenda', 'Treino', 'Alimentação', 'IA', 'Perfil']);
    expect(where()).toBe('Hoje');
    expect(text()).toContain('Por onde começamos?');
    await tap('Montar a minha semana');
    expect(window.location.hash).toBe('#/plano-inicial');
    await go('/hoje');
    expect(document.querySelector('.tour')).toBeNull();
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('salta-se, não volta sozinho, e revê-se a partir do perfil', async () => {
    await open('/hoje', pending);
    expect(text()).toContain('Olá, Rita!');
    expect(document.querySelector('.screens')?.hasAttribute('inert')).toBe(true);
    await next();
    await tap('Saltar');
    expect(document.querySelector('.tour')).toBeNull();
    expect(document.querySelector('.screens')?.hasAttribute('inert')).toBe(false);
    await go('/perfil');
    await tap('Ver o tutorialUma volta rápida pelos separadores');
    expect(where()).toBe('Hoje');
    expect(document.querySelector('.tour')).not.toBeNull();
  });
});

describe('registar uma refeição', () => {
  const picker = 'input[aria-label="Procurar alimento"]';
  const meals = (): { items: { quantity: number; unit: string; foodId: string }[] }[] => {
    const raw = Object.values({ ...localStorage }).map((value) => JSON.parse(value) as unknown);
    return raw.flatMap((entry) => (entry as { meals?: [] })?.meals ?? []);
  };
  const choose = async (start: string): Promise<void> => {
    const row = [...document.querySelectorAll<HTMLElement>('.food-row-main, .sheet .row-item')]
      .find((item) => item.textContent?.startsWith(start));
    if (!row) throw new Error(`Não há "${start}" em: ${text().slice(-600)}`);
    await act(async () => { row.click(); });
    await settle(10);
  };

  it('com um alimento comum, sem rede, e com as calorias à vista', async () => {
    await open('/alimentacao', week);
    await tap('Registar refeição');
    await tap('Adicionar alimento');
    await type(picker, 'banana');
    await choose('Banana');
    expect(text()).toContain('105');
    await tap('Mais');
    await tap('Juntar');
    await tap('Concluir');
    expect(document.querySelector('.meal-total')?.textContent).toContain('158 kcal');
    await tap('Guardar');
    await settle(400);
    expect(meals()[0]?.items[0]).toMatchObject({ quantity: 1.5, unit: 'unit' });
    expect(text()).toContain('158 kcal');

    // Da próxima vez já lá está, na mesma quantidade e a um toque.
    await tap('Registar refeição');
    await tap('Adicionar alimento');
    expect(text()).toContain('1,5 unidades · 158 kcal');
    await tap('Juntar Banana');
    expect(text()).toContain('1 alimento na refeição');
  });

  it('com um código que não existe: cria o alimento, e depois já o encontra', async () => {
    answers['/api/foods?barcode=96385074'] = () => new Response('{"foods":[]}');
    await open('/alimentacao', week);
    await tap('Registar refeição');
    await tap('Ler código de barras');
    await type('#barcode-number', '96385075');
    expect((button('Procurar') as HTMLButtonElement).disabled).toBe(true);
    await type('#barcode-number', '96385074');
    await tap('Procurar');
    expect(text()).toContain('Este produto não está na base de dados');
    await tap('Criar alimento');
    await type('#food-name', 'Bolachas da avó');
    await type('#kcalPer100g', '450');
    await tap('Guardar');
    await tap('Juntar');

    const before = asked.length;
    await tap('Ler código de barras');
    await type('#barcode-number', '96385074');
    await tap('Procurar');
    expect(document.querySelector('.sheet-head h2')?.textContent).toBe('Bolachas da avó');
    expect(asked).toHaveLength(before);
  });

  it('sem resposta do servidor, diz que não conseguiu procurar', async () => {
    await open('/alimentacao', week);
    await tap('Registar refeição');
    await tap('Ler código de barras');
    await type('#barcode-number', '3017620422003');
    await tap('Procurar');
    expect(text()).toContain('Não consegui procurar');
    expect(text()).not.toContain('não está na base de dados');
  });

  it('as metas do dia ficam no cartão, e vazias desaparecem', async () => {
    await open('/alimentacao', week);
    await tap('Definir metas');
    await type('#target-calories', '2000');
    await tap('Guardar');
    expect(text()).toContain('Meta de 2000 kcal');
    await tap('Metas');
    await type('#target-calories', '');
    await tap('Guardar');
    expect(text()).not.toContain('Meta de 2000 kcal');
  });
});

describe('a equipa', () => {
  const person = (patch: object) => ({
    id: 'a', nick: 'Rita', me: false, metres: 0, done: false, paused: false, touched: false, removable: false, ...patch,
  });
  const team = (patch: object = {}) => ({
    code: 'ABCD2345', name: 'Passo a passo', flame: { days: 6, best: 9, rest: 1, today: false },
    members: [person({ me: true, done: true, metres: 5000 }), person({ id: 'b', nick: 'Rui', metres: 31_000 })],
    metres: 300_000, touches: [], ...patch,
  });
  const inTeam = (repos: Repositories): void => {
    week(repos);
    updatePreferences(repos, { country: 'PT' });
    repos.settings.updateTeam({
      code: 'ABCD2345', member: 'a'.repeat(16), token: 'b'.repeat(64), nick: 'Rita', at: new Date().toISOString(), seen: 'PT.0',
    });
  };

  it('cria-se com um nome, e mostra logo o código a enviar', async () => {
    await open('/equipa', week);
    await tap('Criar equipa');
    expect(document.querySelector<HTMLInputElement>('.sheet input:nth-of-type(1)')).not.toBeNull();
    await type('.sheet input[placeholder]', 'Passo a passo');
    answers['/api/equipa/criar'] = () => Response.json({ error: 'rate_limited' }, { status: 429 });
    await act(async () => { document.querySelector<HTMLElement>('.sheet-foot button')!.click(); });
    await settle(10);
    expect(text()).toContain('Foram muitos pedidos seguidos');

    const alone = team({ members: [person({ me: true })], flame: { days: 0, best: 0, rest: 0, today: false } });
    answers['/api/equipa/criar'] = () => Response.json(alone);
    answers['/api/equipa/dia'] = () => Response.json(alone);
    await act(async () => { document.querySelector<HTMLElement>('.sheet-foot button')!.click(); });
    await settle(20);
    expect(asked.find((item) => item.path === '/api/equipa/criar')?.body).toMatchObject({ nick: 'Rita', name: 'Passo a passo' });
    expect(document.querySelector('h1')?.textContent).toBe('Passo a passo');
    expect(text()).toContain('ABCD-2345');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('mostra a chama, o total, a meta do país e quem falta, e dá um toque', async () => {
    answers['/api/equipa/dia'] = () => Response.json(team());
    await open('/equipa', inTeam);
    await settle(20);
    expect(text()).toContain('6 dias');
    expect(text()).toContain('Para o dia contar, falta: Rui.');
    expect(document.querySelector('.team-total')?.textContent).toBe('300 km');
    expect(text()).toContain('Metade do caminho!');
    expect(document.querySelector('.team-map')?.getAttribute('aria-label')).toMatch(/^Portugal: 51% do caminho/);

    await tap('Mudar de país');
    await act(async () => {
      const field = document.querySelector<HTMLSelectElement>('.sheet select')!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(field, 'ES');
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await tap('Guardar');
    expect(text()).toContain('Meta: Espanha de ponta a ponta');
    expect(document.querySelector('.team-total')?.textContent).toBe('300 km');

    answers['/api/equipa/toque'] = () => Response.json(team({
      members: [person({ me: true, done: true }), person({ id: 'b', nick: 'Rui', touched: true })],
    }));
    await tap('Dar um toque a Rui');
    expect(asked.at(-1)).toMatchObject({ path: '/api/equipa/toque', body: { to: 'b' } });
    expect((button('Já deste um toque a Rui') as HTMLButtonElement).disabled).toBe(true);
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('no Hoje, diz quem deu um toque', async () => {
    answers['/api/equipa/dia'] = () => Response.json(team({
      members: [person({ me: true }), person({ id: 'b', nick: 'Rui', done: true })],
      touches: [{ nick: 'Rui', at: new Date().toISOString() }],
    }));
    await open('/hoje', inTeam);
    await settle(20);
    expect(document.querySelector('.team-card')?.textContent).toContain('Rui deu-te um toque');
  });

  it('a ideia aparece no Hoje a quem não tem, e o "agora não" cala-a', async () => {
    await open('/hoje', week);
    expect(text()).toContain('Faz equipa com alguém');
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('.card')].find((card) => card.textContent?.includes('Faz equipa'))!
        .querySelector('button')!.click();
    });
    expect(text()).not.toContain('Faz equipa com alguém');
  });

  it('um convite espera por quem ainda não tem perfil', async () => {
    await open('/equipa/ABCD2345');
    expect(text()).toContain('Tens lugar numa equipa PACE');
    expect(text()).toContain('ABCD-2345');
    await tap('Começar');
    expect(window.location.hash).toBe('#/onboarding');
    expect(consoleError.mock.calls).toEqual([]);
  });

  it('e quem já tem vai direito a responder', async () => {
    await open('/equipa/ABCD2345', week);
    expect(window.location.hash).toBe('#/equipa');
    expect(document.querySelector('.sheet-head h2')?.textContent).toBe('Entrar numa equipa');
    expect(document.querySelector<HTMLInputElement>('.sheet input')?.value).toBe('ABCD-2345');
  });
});
