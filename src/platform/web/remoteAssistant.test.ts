import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSettings, createUser } from '../../core/factories';
import type { CoachContext } from '../../domain/coach/types';
import type { AssistantRequest } from '../types';
import { ACTION_KINDS, RemoteAssistantPort, UnavailableAssistantPort } from './remoteAssistant';

function context(): CoachContext {
  return {
    today: '2026-09-02',
    settings: {
      ...createSettings().ai,
      enabled: true,
      categories: {
        profile: true, goals: true, training: true, activity: true,
        nutrition: true, habits: true, sleep: true, feedback: true,
      },
    },
    preferences: createUser().preferences,
    profile: null,
    goals: [], workouts: [], exercises: [], sessions: [], activities: [],
    habits: [], habitEntries: [], meals: [], foods: [], water: [],
    runPlan: null, sleep: [],
  };
}

function request(): AssistantRequest {
  return {
    message: 'Cria-me um treino de 45 minutos',
    context: context(),
    history: [{ role: 'user', text: 'olá' }],
  };
}

const turn = {
  blocks: [{ kind: 'text', text: 'Aqui está uma sugestão.' }],
  actions: [],
  followUps: ['E amanhã?'],
};

afterEach(() => vi.unstubAllGlobals());

describe('RemoteAssistantPort', () => {
  it('uma fotografia sem texto leva uma pergunta, porque o servidor recusa o vazio', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ turn }));
    vi.stubGlobal('fetch', fetchMock);
    await new RemoteAssistantPort('https://worker.dev').respond({ ...request(), message: '  ' });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body as string).message.trim()).not.toBe('');
  });

  it('envia mensagem, contexto e histórico para o endpoint do Worker', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ turn }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const reply = await new RemoteAssistantPort('https://worker.dev/').respond(request());

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://worker.dev/api/coach');
    const body = JSON.parse(init.body as string);
    expect(body.message).toBe('Cria-me um treino de 45 minutos');
    expect(body.history).toHaveLength(1);
    expect(body.context.today).toBe('2026-09-02');
    expect(reply.remote).toBe(true);
    expect(reply.turn.blocks[0]).toMatchObject({ kind: 'text' });
  });

  it('não envia chave nenhuma nos cabeçalhos', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ turn }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new RemoteAssistantPort('https://worker.dev').respond(request());

    const headers = fetchMock.mock.calls[0]![1].headers as Record<string, string>;
    expect(Object.keys(headers).map((key) => key.toLowerCase())).toEqual(['content-type']);
    expect(JSON.stringify(headers).toLowerCase()).not.toContain('api-key');
  });

  it('recusa uma ação sem carga útil', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ turn: { ...turn, actions: [{ kind: 'create_workout', label: 'X' }] } }),
      { status: 200 },
    )));

    const reply = await new RemoteAssistantPort('https://worker.dev').respond(request());
    expect(reply.turn.actions).toEqual([]);
    expect(reply.turn.blocks).toHaveLength(1);
  });

  it('recusa uma ação de tipo desconhecido', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ turn: { ...turn, actions: [{ kind: 'apagar_tudo', label: 'X' }] } }),
      { status: 200 },
    )));

    const reply = await new RemoteAssistantPort('https://worker.dev').respond(request());
    expect(reply.turn.actions).toEqual([]);
    expect(reply.turn.blocks).toHaveLength(1);
  });

  it('recusa levar o utilizador para fora da aplicação', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({
        turn: { ...turn, actions: [{ kind: 'open', label: 'Ir', path: 'https://exemplo.pt' }] },
      }),
      { status: 200 },
    )));

    const reply = await new RemoteAssistantPort('https://worker.dev').respond(request());
    expect(reply.turn.actions).toEqual([]);
    expect(reply.turn.blocks).toHaveLength(1);
  });

  it('aceita uma proposta de treino bem formada', async () => {
    const action = {
      kind: 'create_workout',
      label: 'Criar treino de pernas',
      draft: { title: 'Pernas', type: 'strength', estimatedMin: 45, weekdays: [1], blocks: [{}] },
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ turn: { ...turn, actions: [action] } }),
      { status: 200 },
    )));

    const reply = await new RemoteAssistantPort('https://worker.dev').respond(request());
    expect(reply.turn.actions).toHaveLength(1);
    expect(reply.turn.actions[0]?.kind).toBe('create_workout');
  });

  it('conhece as mesmas ações que o servidor', async () => {
    const schema = await import('../../../worker/src/schema');
    expect([...ACTION_KINDS].sort()).toEqual([...schema.ACTION_KINDS].sort());
  });

  it('volta a pedir uma vez quando a rede falha de repente', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValue(new Response(JSON.stringify({ turn }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const reply = await new RemoteAssistantPort('https://worker.dev').respond(request());
    expect(reply.remote).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('um erro que chega com o código 200 continua a ser um erro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('   {"error":"upstream_error"}', { status: 200 })));
    await expect(new RemoteAssistantPort('https://worker.dev').respond(request()))
      .rejects.toMatchObject({ reason: 'recusado' });
  });

  it('recusa uma resposta fora do formato', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ turn: { blocks: 'texto solto' } }),
      { status: 200 },
    )));

    await expect(new RemoteAssistantPort('https://worker.dev').respond(request()))
      .rejects.toThrow();
  });
});

describe('quando a IA não responde', () => {
  const port = new RemoteAssistantPort('https://worker.dev');

  // O que interessa em todos: não sai resposta nenhuma, sai o motivo.
  it('diz que o servidor recusou', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
    await expect(port.respond(request())).rejects.toMatchObject({ reason: 'recusado', status: 502 });
  });

  it('diz que não há rede, e nem tenta quando o telemóvel já o sabe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('failed to fetch'); }));
    await expect(port.respond(request())).rejects.toMatchObject({ reason: 'sem-rede' });

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', { onLine: false });
    await expect(port.respond(request())).rejects.toMatchObject({ reason: 'sem-rede' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('diz que demorou', async () => {
    // A promessa nunca resolve: quem termina o pedido é o AbortController do
    // porto, ao fim do tempo que ele se dá.
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise<Response>(
      (_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('abortado')));
      },
    )));
    vi.useFakeTimers();
    const pending = expect(port.respond(request())).rejects.toMatchObject({ reason: 'demorou' });
    await vi.advanceTimersByTimeAsync(151_000);
    vi.useRealTimers();
    await pending;
  });

  it('sem servidor configurado, diz isso', async () => {
    await expect(new UnavailableAssistantPort().respond())
      .rejects.toMatchObject({ reason: 'sem-configuracao' });
  });
});

describe('tamanho do pedido', () => {
  function bigContext(rows: number): AssistantRequest {
    const base = request();
    const habitEntries = Array.from({ length: rows }, (_, i) => ({
      id: `h${i}`, habitId: 'x', date: '2026-08-01', completed: true, value: 1,
    }));
    return { ...base, context: { ...base.context, habitEntries } as never };
  }

  it('deixa passar um pedido normal por inteiro', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ turn }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new RemoteAssistantPort('https://worker.dev').respond(bigContext(10));

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.context.habitEntries).toHaveLength(10);
  });

  it('corta o contexto quando o pedido nao cabe', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ turn }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new RemoteAssistantPort('https://worker.dev').respond(bigContext(40_000));

    const sent = fetchMock.mock.calls[0]![1].body as string;
    const body = JSON.parse(sent);
    expect(sent.length).toBeLessThanOrEqual(900 * 1024);
    expect(body.context.habitEntries.length).toBeLessThan(40_000);
    // A mensagem e o perfil sobrevivem sempre: sao eles que fazem a pergunta
    // ter sentido.
    expect(body.message).toBe('Cria-me um treino de 45 minutos');
    expect(body.context.today).toBe('2026-09-02');
  });
});
