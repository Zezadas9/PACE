import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import { createUser } from '../core/factories';
import type { CoachMessage } from '../core/types';
import { todayKey } from '../core/utils/date';
import { AssistantFailure } from '../platform/web/remoteAssistant';
import type { AssistantPort, AssistantRequest, Platform, StoragePort } from '../platform/types';
import {
  aiSettings, applyAction, ask, buildContext, compactHistory, grantAll, grantedCount, history, pendingWeek,
  proposedFood, replacedBy, setCategory, setEnabled, summarizeWeek,
} from './coach';
import { activePlan, previousPlan, switchPlan } from './nutrition';
import { plannedForDay } from './training';
import type { CoachAction, CoachTurn } from '../domain/coach/types';

function memoryStorage(): StoragePort {
  const map = new Map<string, unknown>();
  return {
    name: 'memory',
    isAvailable: async () => true,
    get: async <T,>(key: string) => (map.get(key) as T) ?? null,
    set: async (key, value) => { map.set(key, value); },
    remove: async (key) => { map.delete(key); },
    keys: async () => [...map.keys()],
  };
}

let repos: Repositories;
const PREFERENCES = createUser().preferences;

beforeEach(async () => {
  const store = new Store(memoryStorage());
  await store.load();
  repos = createRepositories(store);
});

describe('grantAll', () => {
  it('parte de tudo desligado', () => {
    const counts = grantedCount(aiSettings(repos));
    expect(counts.on).toBe(0);
    expect(counts.total).toBeGreaterThan(0);
  });

  it('liga o assistente e todas as categorias com dados', () => {
    const settings = grantAll(repos);
    expect(settings.enabled).toBe(true);
    const counts = grantedCount(settings);
    expect(counts.on).toBe(counts.total);
  });

  it('o sono só vai com autorização, e já com a duração feita', () => {
    const today = todayKey();
    repos.sleepEntries.create({ date: today, bedtime: '23:30', wakeTime: '07:00' });
    grantAll(repos);
    expect(buildContext(repos, PREFERENCES).sleep[0]?.durationMin).toBe(450);
    setCategory(repos, 'sleep', false);
    expect(buildContext(repos, PREFERENCES).sleep).toEqual([]);
  });

  it('regista quando foi aceite', () => {
    expect(grantAll(repos).acceptedAt).not.toBeNull();
  });

  it('não impede desligar uma categoria a seguir', () => {
    grantAll(repos);
    setCategory(repos, 'nutrition', false);
    expect(aiSettings(repos).categories.nutrition).toBe(false);
    expect(aiSettings(repos).categories.training).toBe(true);
  });

  it('não conta categorias enquanto o assistente estiver desligado', () => {
    grantAll(repos);
    setEnabled(repos, false);
    expect(grantedCount(aiSettings(repos)).on).toBe(0);
  });
});

describe('o resumo da semana', () => {
  // Uma terça-feira: a semana que acabou é a de 21 a 27.
  const HOJE = '2026-12-29';
  const TURN = { blocks: [{ kind: 'text' as const, text: 'Boa semana.' }], actions: [], followUps: [] };
  const ligada = (respond: AssistantPort['respond']): Platform => ({ assistant: { respond } }) as unknown as Platform;
  const treinar = (date: string): void => {
    repos.workoutSessions.create({ date, title: 'Pernas', completed: true, durationSec: 2400 });
  };

  it('só há quando a semana que acabou tem registos, e a IA os pode ler', () => {
    treinar('2026-12-28');
    grantAll(repos);
    expect(pendingWeek(repos, HOJE)).toBeNull();
    treinar('2026-12-23');
    expect(pendingWeek(repos, HOJE)).toBe('21 – 27 de dezembro');
    setCategory(repos, 'training', false);
    expect(pendingWeek(repos, HOJE)).toBeNull();
    setCategory(repos, 'training', true);
    setEnabled(repos, false);
    expect(pendingWeek(repos, HOJE)).toBeNull();
  });

  it('pede-se com as contas feitas, fica na conversa, e faz-se uma vez por semana', async () => {
    treinar('2026-12-23');
    treinar('2026-12-16');
    grantAll(repos);
    const respond = vi.fn(async (_request: AssistantRequest) => ({ turn: TURN, elapsedMs: 1 }));
    await summarizeWeek(repos, ligada(respond), PREFERENCES, HOJE);

    const { week } = respond.mock.calls[0]![0];
    expect(week?.label).toBe('21 – 27 de dezembro');
    expect(week?.lines[0]).toBe('Treinos: 1 feito, 40 min ao todo.');
    expect(week?.previous[0]).toBe('Treinos: 1 feito, 40 min ao todo.');
    expect(history(repos).map(({ text, turn }) => text || turn)).toEqual([
      'Resumo da semana: 21 – 27 de dezembro', TURN,
    ]);
    expect(pendingWeek(repos, HOJE)).toBeNull();
    expect(pendingWeek(repos, '2026-12-31')).toBeNull();
    treinar('2026-12-30');
    expect(pendingWeek(repos, '2027-01-04')).toBe('28 dez – 3 jan');
  });

  it('se a IA falhar, continua por fazer e nada fica escrito', async () => {
    treinar('2026-12-23');
    grantAll(repos);
    const falha = ligada(async () => { throw new AssistantFailure('demorou'); });
    await expect(summarizeWeek(repos, falha, PREFERENCES, HOJE)).rejects.toThrow('demorou');
    expect(history(repos)).toEqual([]);
    expect(pendingWeek(repos, HOJE)).not.toBeNull();
  });
});

describe('applyAction — uma playlist', () => {
  const faixas = [
    { title: 'Eye of the Tiger', artist: 'Survivor' },
    { title: 'Lose Yourself', artist: 'Eminem' },
    { title: 'Stronger', artist: 'Kanye West' },
  ];

  it('guarda a lista, liga-a ao treino, e devolve-a para o ecra a abrir', () => {
    const treino = repos.workouts.create({ title: 'Forca A' });
    const result = applyAction(repos, {
      kind: 'create_playlist',
      label: 'Guardar playlist',
      draft: { title: 'Forca total', forWorkout: 'Forca A', forRun: false, tracks: faixas, note: null },
    });
    expect(result.ok).toBe(true);
    expect(result.message).toContain('Forca A');
    expect(result.ref).toBe(repos.playlists.all()[0]?.id);
    expect(repos.workouts.byId(treino.id)?.playlistId).toBe(result.ref);
  });

  it('recusa uma lista curta de mais ou com musicas sem artista', () => {
    const curta = { title: 'X', forWorkout: null, forRun: false, tracks: faixas.slice(0, 2), note: null };
    expect(applyAction(repos, { kind: 'create_playlist', label: 'x', draft: curta }).ok).toBe(false);
    const semArtista = { ...curta, tracks: [...faixas, { title: 'Sem artista', artist: ' ' }] };
    expect(applyAction(repos, { kind: 'create_playlist', label: 'x', draft: semArtista }).ok).toBe(false);
    expect(repos.playlists.all()).toHaveLength(0);
  });
});

describe('applyAction — um horario', () => {
  const horario = {
    title: 'Horario do 12.o B',
    startDate: null,
    until: null,
    unreadable: [],
    items: [
      { title: 'Matematica', category: 'school' as const, weekdays: [1], startTime: '09:00', endTime: '10:30', location: 'Sala 2' },
      { title: 'Matematica', category: 'school' as const, weekdays: [3], startTime: '09:00', endTime: '10:30', location: 'Sala 2' },
      { title: 'Fisica', category: 'school' as const, weekdays: [2], startTime: '11:00', endTime: '12:30', location: null },
    ],
  };

  it('poe cada aula na agenda uma vez, a repetir-se nos dias dela', () => {
    const result = applyAction(repos, { kind: 'create_events', label: 'Por na agenda', draft: horario });
    expect(result.ok).toBe(true);
    // A agenda abre na semana da primeira aula, nao em hoje.
    const primeira = repos.events.all().map((evento) => evento.date).sort()[0];
    expect(result.path).toBe(`/agenda?dia=${primeira}&vista=semana`);
    const eventos = repos.events.all();
    expect(eventos).toHaveLength(2);
    expect(eventos.find((evento) => evento.title === 'Matematica')?.recurrence.weekdays).toEqual([1, 3]);
  });

  it('nao toca no que ja estava', () => {
    const antes = repos.events.create({ title: 'Ginasio', startTime: '09:30', endTime: '10:30' });
    applyAction(repos, { kind: 'create_events', label: 'Por na agenda', draft: horario });
    expect(repos.events.byId(antes.id)).toMatchObject({ title: 'Ginasio', startTime: '09:30' });
  });

  it('recusa uma hora que nao e hora, ou uma aula sem dia', () => {
    const errado = { ...horario, items: [{ ...horario.items[0]!, startTime: '9h' }] };
    expect(applyAction(repos, { kind: 'create_events', label: 'x', draft: errado }).ok).toBe(false);
    const semDia = { ...horario, items: [{ ...horario.items[0]!, weekdays: [] }] };
    expect(applyAction(repos, { kind: 'create_events', label: 'x', draft: semDia }).ok).toBe(false);
    expect(repos.events.all()).toHaveLength(0);
  });
});

describe('applyAction — a última barreira antes de escrever', () => {
  it('recusa um treino sem exercícios', () => {
    const result = applyAction(repos, {
      kind: 'create_workout',
      label: 'Criar treino',
      draft: { title: 'Pernas', type: 'strength', estimatedMin: 45, weekdays: [], blocks: [] },
    });
    expect(result.ok).toBe(false);
    expect(repos.workouts.all()).toHaveLength(0);
  });

  it('recusa um exercício sem nome', () => {
    const result = applyAction(repos, {
      kind: 'create_workout',
      label: 'Criar treino',
      draft: {
        title: 'Pernas',
        type: 'strength',
        estimatedMin: 45,
        weekdays: [],
        blocks: [{
          section: 'main', exerciseName: '', muscleGroups: ['legs'], isBodyweight: false,
          sets: 3, reps: 10, durationSec: null, restSec: 60, note: null,
        }],
      },
    });
    expect(result.ok).toBe(false);
  });

  it('aceita um treino completo e escreve-o', () => {
    const result = applyAction(repos, {
      kind: 'create_workout',
      label: 'Criar treino',
      draft: {
        title: 'Pernas',
        type: 'strength',
        estimatedMin: 45,
        weekdays: [1, 4],
        blocks: [{
          section: 'main', exerciseName: 'Agachamento', muscleGroups: ['legs'],
          isBodyweight: false, sets: 4, reps: 8, durationSec: null, restSec: 90, note: null,
        }],
      },
    });
    expect(result.ok).toBe(true);
    expect(repos.workouts.all()).toHaveLength(1);
    expect(repos.exercises.all()[0]?.name).toBe('Agachamento');
  });

  it('reutiliza um exercício que já existe em vez de o duplicar', () => {
    const existing = repos.exercises.create({
      name: 'Agachamento', muscleGroups: ['legs'], isBodyweight: false,
    });
    applyAction(repos, {
      kind: 'create_workout',
      label: 'Criar treino',
      draft: {
        title: 'Pernas', type: 'strength', estimatedMin: 45, weekdays: [],
        blocks: [{
          section: 'main', exerciseName: 'agachamento', muscleGroups: ['legs'],
          isBodyweight: false, sets: 3, reps: 10, durationSec: null, restSec: 60, note: null,
        }],
      },
    });
    expect(repos.exercises.all()).toHaveLength(1);
    expect(repos.workouts.all()[0]?.blocks[0]?.exerciseId).toBe(existing.id);
  });

  it('recusa uma lista de hábitos vazia', () => {
    expect(applyAction(repos, { kind: 'create_habits', label: 'Criar', drafts: [] }).ok)
      .toBe(false);
  });

  it('recusa um plano de corrida sem sessões', () => {
    const result = applyAction(repos, {
      kind: 'create_run_plan',
      label: 'Criar plano',
      draft: {
        title: '10 km', goalDistanceM: 10000, weeks: 8, weekdays: [2, 5],
        startDate: '2026-09-07', sessions: [],
      },
    });
    expect(result.ok).toBe(false);
  });
});

describe('registar uma refeição a partir de uma proposta', () => {
  const refeicao = {
    kind: 'log_meal' as const,
    label: 'Registar almoço',
    draft: {
      date: '2026-09-05',
      type: 'lunch' as const,
      time: '13:00',
      notes: null,
      items: [{
        foodName: 'Arroz cozido',
        quantity: 150,
        unit: 'g' as const,
        food: {
          name: 'Arroz cozido', brand: null, kcalPer100g: 130, proteinPer100g: 2.7,
          carbsPer100g: 28, fatPer100g: 0.3, fiberPer100g: 0.4,
          gramsPerUnit: null, gramsPerMl: null,
        },
      }],
    },
  };

  it('cria a refeição e o alimento', () => {
    const result = applyAction(repos, refeicao);
    expect(result.ok).toBe(true);
    expect(repos.meals.all()).toHaveLength(1);
    expect(repos.foods.all()).toHaveLength(1);
  });

  it('marca os valores como estimativa, e não como medição', () => {
    applyAction(repos, refeicao);
    expect(repos.foods.all()[0]?.source).toBe('ai_estimate');
    expect(repos.foods.all()[0]?.kcalPer100g).toBe(130);
  });

  it('reutiliza um alimento que já existe em vez de o duplicar', () => {
    applyAction(repos, refeicao);
    applyAction(repos, refeicao);
    expect(repos.foods.all()).toHaveLength(1);
    expect(repos.meals.all()).toHaveLength(2);
  });

  it('mostra as calorias com que o alimento vai mesmo ficar', () => {
    const item = refeicao.draft.items[0]!;
    expect(proposedFood(repos, item).kcalPer100g).toBe(130);
    const meu = repos.foods.create({ name: 'arroz cozido', kcalPer100g: null });
    expect(proposedFood(repos, item)).toMatchObject({ id: meu.id, kcalPer100g: 130 });
    repos.foods.update(meu.id, { kcalPer100g: 111 });
    expect(proposedFood(repos, item).kcalPer100g).toBe(111);
  });

  it('a conversa leva as quantidades propostas, para se poder corrigir uma', () => {
    const turn = { blocks: [], actions: [refeicao], followUps: [] };
    const message = repos.coachMessages.create({ role: 'coach', text: '', turn });
    expect(compactHistory([message])[0]?.text).toContain('Arroz cozido 150 g');
  });

  it('não escreve por cima dos valores que o utilizador já tinha', () => {
    const meu = repos.foods.create({
      name: 'Arroz cozido', brand: null, kcalPer100g: 111, proteinPer100g: null,
      carbsPer100g: null, fatPer100g: null, fiberPer100g: null, gramsPerMl: null,
      gramsPerUnit: null, barcode: null, source: 'manual',
    });
    applyAction(repos, refeicao);
    expect(repos.foods.byId(meu.id)?.kcalPer100g).toBe(111);
    expect(repos.foods.byId(meu.id)?.source).toBe('manual');
  });

  it('preenche um alimento que estava sem valores', () => {
    const vazio = repos.foods.create({
      name: 'Arroz cozido', brand: null, kcalPer100g: null, proteinPer100g: null,
      carbsPer100g: null, fatPer100g: null, fiberPer100g: null, gramsPerMl: null,
      gramsPerUnit: null, barcode: null, source: 'manual',
    });
    applyAction(repos, refeicao);
    expect(repos.foods.byId(vazio.id)?.kcalPer100g).toBe(130);
    expect(repos.foods.byId(vazio.id)?.source).toBe('ai_estimate');
  });

  it('recusa uma refeição sem alimentos', () => {
    const vazia = { ...refeicao, draft: { ...refeicao.draft, items: [] } };
    expect(applyAction(repos, vazia).ok).toBe(false);
    expect(repos.meals.all()).toHaveLength(0);
  });
});

describe('guardar um plano alimentar proposto', () => {
  const plano = (title: string): Extract<CoachAction, { kind: 'create_meal_plan' }> => ({
    kind: 'create_meal_plan',
    label: 'Guardar as refeições',
    draft: {
      title,
      foods: [{
        name: 'Sopa de legumes', brand: null, kcalPer100g: 40, proteinPer100g: 1.2, carbsPer100g: 6,
        fatPer100g: 1.1, fiberPer100g: 1.5, gramsPerUnit: 250, gramsPerMl: null,
      }],
      entries: [
        {
          weekdays: [1, 2, 2], type: 'breakfast', time: '08:00',
          items: [{ foodName: 'flocos de aveia', quantity: 50, unit: 'g' }],
        },
        { weekdays: [1], type: 'dinner', time: null, items: [{ foodName: 'Sopa de legumes', quantity: 1, unit: 'portion' }] },
      ],
    },
  });

  it('fica com uma refeição por dia, e cada alimento entra uma vez', () => {
    expect(applyAction(repos, plano('Semana 1')).ok).toBe(true);
    const entries = activePlan(repos)!.entries;
    expect(entries.map((entry) => [entry.weekday, entry.type])).toEqual([[1, 'breakfast'], [2, 'breakfast'], [1, 'dinner']]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(3);
    // O que a tabela conhece leva os valores medidos; o resto diz que é estimativa.
    expect(repos.foods.all().map((food) => [food.name, food.source])).toEqual([
      ['Flocos de aveia', 'table'], ['Sopa de legumes', 'ai_estimate'],
    ]);
  });

  it('o plano que havia fica guardado, e volta-se a ele', () => {
    expect(replacedBy(repos, plano('Semana 1'))).toBeNull();
    applyAction(repos, plano('Semana 1'));
    expect(replacedBy(repos, plano('Semana 2'))).toContain('fica guardado');
    applyAction(repos, plano('Semana 2'));
    expect(activePlan(repos)?.title).toBe('Semana 2');
    const antes = previousPlan(repos)!;
    expect(antes.title).toBe('Semana 1');
    switchPlan(repos, antes.id);
    expect(repos.mealPlans.where((plan) => plan.active).map((plan) => plan.title)).toEqual(['Semana 1']);
  });

  it('recusa um dia que não existe ou uma refeição vazia, sem escrever nada', () => {
    const mau = plano('Semana 1');
    mau.draft.entries[0]!.weekdays = [7];
    expect(applyAction(repos, mau).ok).toBe(false);
    const vazio = plano('Semana 1');
    vazio.draft.entries[0]!.items = [];
    expect(applyAction(repos, vazio).ok).toBe(false);
    expect(repos.mealPlans.all()).toEqual([]);
    expect(repos.foods.all()).toEqual([]);
  });
});

describe('tirar o que já lá está', () => {
  const pede = async (draft: object): Promise<CoachTurn> => {
    const turn = {
      blocks: [{ kind: 'text', text: 'Posso tirar estes.' }], followUps: [],
      actions: [{ kind: 'remove', label: 'Tirar treinos antigos', draft: { workouts: [], habits: [], runPlan: false, ...draft } }],
    } as unknown as CoachTurn;
    const platform = {
      assistant: { respond: async () => ({ turn, elapsedMs: 1 }) },
      chatFiles: { list: async () => [], save: async () => {}, remove: async () => {}, clear: async () => {} },
    } as unknown as Platform;
    return ask(repos, platform, PREFERENCES, 'Tira os outros treinos');
  };
  const nomes = (): string[] => repos.workouts.where((workout) => !workout.archived).map((workout) => workout.title);

  it('tira só os que foram ditos, e o histórico fica', async () => {
    const peito = repos.workouts.create({ title: 'Peito + Tríceps', weekdays: [1] });
    repos.workouts.create({ title: 'Costas + Bíceps' });
    repos.habits.create({ title: 'Beber água' });
    const feito = repos.workoutSessions.create({ workoutId: peito.id, date: '2026-01-05', completed: true });
    const marcado = repos.workoutSessions.create({ workoutId: peito.id, date: todayKey() });

    const turn = await pede({ workouts: ['peito + triceps '], habits: ['Beber água'] });
    expect(nomes()).toHaveLength(2);
    expect(replacedBy(repos, turn.actions[0]!)).toContain('Peito + Tríceps, Beber água');

    expect(applyAction(repos, turn.actions[0]!).ok).toBe(true);
    expect(nomes()).toEqual(['Costas + Bíceps']);
    expect(repos.habits.all()[0]?.archived).toBe(true);
    expect(repos.workoutSessions.byId(feito.id)).toBeTruthy();
    expect(repos.workoutSessions.byId(marcado.id)).toBeFalsy();
  });

  it('não leva o treino novo que ficou com o nome do antigo', async () => {
    const antigo = repos.workouts.create({ title: 'Pernas' });
    const { actions } = await pede({ workouts: ['Pernas'] });
    const novo = repos.workouts.create({ title: 'Pernas' });
    applyAction(repos, actions[0]!);
    expect(repos.workouts.byId(antigo.id)?.archived).toBe(true);
    expect(repos.workouts.byId(novo.id)?.archived).toBe(false);
  });

  it('desliga o plano de corrida, e diz quando não encontra nada', async () => {
    const plan = repos.runPlans.create({ title: '10 km', active: true });
    applyAction(repos, (await pede({ runPlan: true })).actions[0]!);
    expect(repos.runPlans.byId(plan.id)?.active).toBe(false);

    const turn = await pede({ workouts: ['Isto não existe'] });
    expect(turn.actions).toEqual([]);
    expect(turn.blocks.at(-1)).toMatchObject({ kind: 'notice' });
  });
});

describe('organizar a semana com vários treinos', () => {
  const semana = (...linhas: Array<[string, number]>): CoachAction => ({
    kind: 'apply_schedule', label: 'Marcar os treinos',
    draft: {
      items: linhas.map(([label, weekday]) => ({ label, weekday, kind: 'workout', time: '18:00', durationMin: 60 })),
      untouched: [], unplaced: [], summary: [],
    },
  });
  const dias = (): Record<string, number[]> => Object.fromEntries(
    repos.workouts.all().map((workout) => [workout.title, workout.weekdays]));

  it('cada treino fica no seu dia, e o de segunda não aparece à quinta', () => {
    repos.workouts.create({ title: 'Superior A' });
    repos.workouts.create({ title: 'Inferior A', weekdays: [2] });
    repos.workouts.create({ title: 'Superior B' });
    expect(applyAction(repos, semana(['Superior A', 1], ['inferior a', 2], ['Superior B', 4])).ok).toBe(true);
    expect(dias()).toEqual({ 'Superior A': [1], 'Inferior A': [2], 'Superior B': [4] });
    // 31 de dezembro de 2026 é quinta.
    expect(plannedForDay(repos, '2026-12-31').workout?.title).toBe('Superior B');
    expect(plannedForDay(repos, '2027-01-04').workout?.title).toBe('Superior A');
  });

  it('um nome que podia ser de dois treinos não muda nenhum: fica como compromisso', () => {
    repos.workouts.create({ title: 'Superior A' });
    repos.workouts.create({ title: 'Superior B' });
    applyAction(repos, semana(['Superior', 3], ['Superior B (ginásio)', 5]));
    expect(dias()).toEqual({ 'Superior A': [], 'Superior B': [5] });
    expect(repos.habits.all().map((habit) => [habit.title, habit.weekdays])).toEqual([['Superior', [3]]]);
  });

  it('com um treino só, os dias são dele', () => {
    repos.workouts.create({ title: 'Corpo inteiro', weekdays: [1] });
    applyAction(repos, semana(['Treino', 3], ['Treino', 5]));
    expect(dias()).toEqual({ 'Corpo inteiro': [1, 3, 5] });
  });

  it('um treino que só começa na segunda não aparece antes', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T10:00:00') });
    applyAction(repos, {
      kind: 'create_workout', label: 'Criar treino',
      draft: {
        title: 'Superior B', type: 'strength', estimatedMin: 60, weekdays: [4], startDate: '2027-01-04',
        blocks: [{
          section: 'main', exerciseName: 'Remada', muscleGroups: [], isBodyweight: false,
          sets: 3, reps: 10, durationSec: null, restSec: null, note: null,
        }],
      },
    });
    vi.useRealTimers();
    expect(plannedForDay(repos, '2026-12-31').workout).toBeNull();
    expect(plannedForDay(repos, '2027-01-07').workout?.title).toBe('Superior B');
  });
});

describe('a conversa que a IA recebe', () => {
  it('leva o que ela propôs, para uma correção fazer sentido', () => {
    const message = (over: object): CoachMessage => ({
      id: 'x', createdAt: '', updatedAt: '', role: 'assistant', text: '', turn: null, ...over,
    }) as unknown as CoachMessage;
    const [entry] = compactHistory([message({
      turn: {
        blocks: [{ kind: 'text', text: 'Aqui tens.' }],
        actions: [{
          kind: 'create_workout', label: 'Adicionar treino',
          draft: {
            title: 'Corpo inteiro', estimatedMin: 45,
            blocks: [{ exerciseName: 'Agachamento', sets: 3, reps: 10 }],
          },
        }],
      },
    })]);
    expect(entry?.text).toContain('Corpo inteiro, 45 min: Agachamento 3x10');
    expect(entry?.text).toContain('Aqui tens.');

    const [broken] = compactHistory([message({
      turn: { blocks: [], actions: [{ kind: 'create_workout', label: 'Adicionar treino', draft: {} }] },
    })]);
    expect(broken?.text).toBe('[Proposta: Adicionar treino]');
  });
});
