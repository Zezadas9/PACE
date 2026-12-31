import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { ACTION_KINDS, actionSchema } from '../src/schema';
import { repairTurn } from '../src/repair';
import { respondWhenReady } from '../src/slow';

const text = { kind: 'text', text: 'Aqui está.' };

const workout = {
  kind: 'create_workout',
  label: 'Criar treino',
  draft: {
    title: 'Pernas', type: 'strength', estimatedMin: 45,
    blocks: [{ section: 'main', exerciseName: 'Agachamento', sets: 3, reps: 10 }],
  },
};

describe('as ações que o modelo pode propor', () => {
  it('são todas as que o schema conhece — playlists e horários incluídos', () => {
    expect(ACTION_KINDS).toContain('create_playlist');
    expect(ACTION_KINDS).toContain('create_events');
    expect(ACTION_KINDS).toContain('remove');
    expect(ACTION_KINDS).toHaveLength(actionSchema.options.length);
    // O telemovel tem a sua copia da lista, e uma acao que ele nao conheca nao
    // aparece. Le-se o ficheiro em vez de o importar: sao pacotes separados, e o
    // GitHub compila o frontend sem as dependencias do Worker.
    const client = readFileSync(fileURLToPath(new URL('../../src/platform/web/remoteAssistant.ts', import.meta.url).href), 'utf8');
    const list = client.match(/const ACTION_KINDS = \[([^\]]*)\]/)?.[1] ?? '';
    expect([...list.matchAll(/'(\w+)'/g)].map((match) => match[1]).sort()).toEqual([...ACTION_KINDS].sort());
  });
});

describe('aproveitar uma resposta com defeitos', () => {
  it('uma resposta certa passa inteira, com os campos omitidos preenchidos', () => {
    const result = repairTurn({ blocks: [text], actions: [workout], followUps: ['E amanhã?'] });
    expect(result?.lostActions).toBe(false);
    expect(result?.turn.actions[0]).toMatchObject({
      kind: 'create_workout', draft: { blocks: [{ restSec: null, note: null }] },
    });
  });

  it('corta uma nota comprida em vez de deitar fora o treino', () => {
    const action = structuredClone(workout) as typeof workout & { draft: { blocks: Array<{ note?: string }> } };
    action.draft.blocks[0]!.note = 'x'.repeat(400);
    const turn = repairTurn({ blocks: [text], actions: [action] })?.turn;
    const kept = turn?.actions[0];
    expect(kept?.kind === 'create_workout' && kept.draft.blocks[0]?.note).toHaveLength(160);
  });

  it('tira o músculo que não existe e fica com o exercício', () => {
    const action = structuredClone(workout) as unknown as {
      draft: { blocks: Array<{ muscleGroups?: string[] }> };
    };
    action.draft.blocks[0]!.muscleGroups = ['legs', 'glutes'];
    const kept = repairTurn({ blocks: [text], actions: [action] })?.turn.actions[0];
    expect(kept?.kind === 'create_workout' && kept.draft.blocks[0]?.muscleGroups).toEqual(['legs']);
  });

  it('desembrulha uma carga útil que veio como texto', () => {
    const action = { ...workout, draft: JSON.stringify(workout.draft) };
    expect(repairTurn({ blocks: [text], actions: [action] })?.turn.actions).toHaveLength(1);
  });

  it('uma ação perdida não leva as outras, nem o texto', () => {
    const result = repairTurn({ blocks: [text], actions: [{ kind: 'apagar_tudo', label: 'X' }, workout] });
    expect(result?.turn.blocks).toHaveLength(1);
    expect(result?.turn.actions.map((action) => action.kind)).toEqual(['create_workout']);
    expect(result?.lostActions).toBe(false);
  });

  it('diz quando havia uma proposta e nenhuma se aproveitou', () => {
    expect(repairTurn({ blocks: [text], actions: [{ kind: 'create_workout', label: 'X' }] })?.lostActions)
      .toBe(true);
  });

  it('uma aula com a hora trocada sai do horário, e fica dito qual foi', () => {
    const lesson = { category: 'school', weekdays: [1], startTime: '09:00' };
    const kept = repairTurn({
      blocks: [text],
      actions: [{
        kind: 'create_events',
        label: 'Pôr na agenda',
        draft: {
          title: 'Horário',
          items: [
            { ...lesson, title: 'Matemática', endTime: '10:00' },
            { ...lesson, title: 'Física', endTime: '08:00' },
          ],
        },
      }],
    })?.turn.actions[0];
    if (kept?.kind !== 'create_events') throw new Error('sem horário');
    expect(kept.draft.items.map((item) => item.title)).toEqual(['Matemática']);
    expect(kept.draft.unreadable[0]).toContain('Física');
  });

  it('nunca acerta calorias impossíveis: o alimento sai', () => {
    const result = repairTurn({
      blocks: [text],
      actions: [{
        kind: 'create_foods',
        label: 'Guardar',
        drafts: [{ name: 'Arroz', kcalPer100g: 130 }, { name: 'Erro', kcalPer100g: 9000 }],
      }],
    });
    const kept = result?.turn.actions[0];
    expect(kept?.kind === 'create_foods' && kept.drafts.map((food) => food.name)).toEqual(['Arroz']);
  });

  it('o que não tem nada de aproveitável continua a ser recusado', () => {
    expect(repairTurn('texto solto')).toBeNull();
    expect(repairTurn({ blocks: [{ kind: 'video' }], actions: [] })).toBeNull();
  });
});

describe('respostas demoradas', () => {
  it('uma resposta rápida sai com o código HTTP dela', async () => {
    const response = await respondWhenReady(Promise.resolve({ status: 502, body: { error: 'x' } }), {});
    expect(response.status).toBe(502);
  });

  it('uma demorada vai dando sinal de vida, e continua a ser JSON', async () => {
    const slow = new Promise<{ status: number; body: unknown }>((resolve) => {
      setTimeout(() => resolve({ status: 200, body: { turn: 'ok' } }), 70);
    });
    const response = await respondWhenReady(slow, { Vary: 'Origin' }, 20);
    expect(response.status).toBe(200);
    expect(response.headers.get('vary')).toBe('Origin');
    const raw = await response.text();
    expect(raw).toMatch(/^ {2,}\{/);
    expect(JSON.parse(raw)).toEqual({ turn: 'ok' });
  });

  it('uma falha a meio chega como erro, e não como silêncio', async () => {
    const failing = new Promise<never>((_, reject) => { setTimeout(() => reject(new Error('x')), 40); });
    const response = await respondWhenReady(failing, {}, 10);
    expect(await response.json()).toEqual({ error: 'unavailable' });
    vi.useRealTimers();
  });

  it('uma proposta para tirar tem de dizer o quê', () => {
    const remove = (draft: unknown): unknown => ({ kind: 'remove', label: 'Tirar', draft });
    expect(repairTurn({ blocks: [text], actions: [remove({ workouts: ['Peito + Tríceps'] })] })?.turn.actions[0])
      .toMatchObject({ draft: { workouts: ['Peito + Tríceps'], habits: [], runPlan: false } });
    expect(repairTurn({ blocks: [text], actions: [remove({})] })?.turn.actions).toEqual([]);
  });

  it('guarda quando o treino começa, e uma data estragada não o deita fora', () => {
    const com = (startDate: string): unknown => ({ ...workout, draft: { ...workout.draft, startDate } });
    const turn = repairTurn({ blocks: [text], actions: [com('2027-01-04'), com('segunda')] })?.turn;
    expect(turn?.actions).toMatchObject([
      { draft: { startDate: '2027-01-04' } }, { draft: { startDate: null } },
    ]);
  });
});
