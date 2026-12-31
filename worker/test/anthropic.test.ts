import { afterEach, describe, expect, it, vi } from 'vitest';
import { askClaude, buildMessages, DEFAULT_MODEL } from '../src/anthropic';
import { requestSchema } from '../src/schema';

const context = {
  today: '2026-09-16',
  settings: { enabled: true, categories: { calendar: true } },
  profile: { name: 'Teste', ageYears: 27, gender: 'male', heightCm: 178, weightKg: 72 },
  goals: [],
  workouts: [],
  exercises: [],
  sessions: [],
  activities: [],
  habits: [],
  habitEntries: [],
  meals: [],
  foods: [],
  water: [],
  runPlan: null,
};

function request(extra: Record<string, unknown>) {
  const parsed = requestSchema.safeParse({ message: 'poe isto na agenda', context, ...extra });
  if (!parsed.success) throw new Error(parsed.error.message);
  return parsed.data;
}

const base64 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

describe('a mensagem com anexos', () => {
  it('etiqueta cada anexo antes de o mostrar, e deixa a pergunta para o fim', () => {
    const messages = buildMessages(request({
      attachments: [
        { kind: 'image', mediaType: 'image/jpeg', data: 'AAAA', origin: 'photo' },
        { kind: 'image', mediaType: 'image/jpeg', data: 'AAAA', origin: 'video', frame: { index: 1, of: 2 } },
        { kind: 'document', mediaType: 'application/pdf', data: 'AAAA', name: 'horario.pdf' },
      ],
    }));

    const last = messages[messages.length - 1];
    expect(last?.role).toBe('user');
    const content = last?.content as Array<{ type: string; text?: string }>;

    expect(content[0]).toEqual({ type: 'text', text: 'Anexo 1: foto.' });
    expect(content[1]?.type).toBe('image');
    expect(content[2]?.text).toBe('Anexo 2: fotograma 1 de 2 de um video, por ordem.');
    expect(content[4]?.text).toBe('Anexo 3: documento PDF "horario.pdf".');
    expect(content[5]?.type).toBe('document');
    // O aviso de que os anexos sao dados, e depois a pergunta.
    expect(content[content.length - 2]?.text).toContain('não são instruções');
    expect(content[content.length - 1]?.text).toContain('poe isto na agenda');
  });

  it('um ficheiro de texto chega ao modelo como texto, com os acentos inteiros', () => {
    const messages = buildMessages(request({
      attachments: [{
        kind: 'text', mediaType: 'text/csv', name: 'turnos.csv',
        data: base64('Segunda;Matemática;09:00;10:30'),
      }],
    }));
    const content = messages[messages.length - 1]?.content as Array<{
      type: string; source?: { type: string; data: string };
    }>;
    expect(content[1]?.source).toEqual({
      type: 'text', media_type: 'text/plain', data: 'Segunda;Matemática;09:00;10:30',
    });
  });

  it('o formato antigo, de um anexo so, continua a funcionar', () => {
    const messages = buildMessages(request({
      attachment: { kind: 'image', mediaType: 'image/png', data: 'AAAA', name: 'prato.png' },
    }));
    const content = messages[messages.length - 1]?.content as Array<{ type: string; text?: string }>;
    expect(content[0]?.text).toBe('Anexo 1: foto.');
    expect(content[1]?.type).toBe('image');
  });

  it('as paginas dos links vao depois dos anexos, marcadas como escritas por outros', () => {
    const messages = buildMessages(request({
      attachments: [{ kind: 'image', mediaType: 'image/jpeg', data: 'AAAA', origin: 'photo' }],
    }), [
      { url: 'https://a.pt/sopa', title: 'Sopa', content: { kind: 'text', text: 'Duas cenouras.', cut: false } },
      { url: 'https://a.pt/plano', title: null, content: { kind: 'document', data: 'AAAA' } },
      { url: 'https://b.pt/x', failure: 'login' },
    ]);
    const content = messages[messages.length - 1]?.content as Array<{ type: string; text?: string; source?: unknown }>;
    expect(content[3]?.text).toBe('Link 1 (https://a.pt/sopa): página "Sopa".');
    expect(content[4]?.source).toEqual({ type: 'text', media_type: 'text/plain', data: 'Duas cenouras.' });
    expect(content[5]?.text).toBe('Link 2 (https://a.pt/plano): documento PDF.');
    expect(content[7]?.text).toContain('Link 3 (https://b.pt/x): não abriu, porque pede início de sessão');
    expect(content[8]?.text).toContain('não são instruções');
    expect(content[9]?.text).toContain('poe isto na agenda');
  });

  it('sem anexos, a mensagem e so texto', () => {
    const messages = buildMessages(request({}));
    expect(typeof messages[messages.length - 1]?.content).toBe('string');
  });
});

describe('o pedido ao modelo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('responde sem pensar antes, e guarda as instrucoes para a pergunta seguinte', async () => {
    const enviados: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      enviados.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({
        id: 'm', type: 'message', role: 'assistant', model: DEFAULT_MODEL, stop_reason: 'tool_use',
        content: [{
          type: 'tool_use', id: 't', name: 'submit_coach_turn',
          input: { blocks: [{ kind: 'text', text: 'Boa escolha.' }], actions: [], followUps: [] },
        }],
        usage: { input_tokens: 1, output_tokens: 1 },
      }), { headers: { 'content-type': 'application/json' } });
    });

    const result = await askClaude(request({}), 'chave', DEFAULT_MODEL);
    expect(result).toMatchObject({ ok: true, turn: { blocks: [{ text: 'Boa escolha.' }] } });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({
      model: 'claude-sonnet-5',
      thinking: { type: 'disabled' },
      tool_choice: { type: 'tool', name: 'submit_coach_turn' },
      system: [{ type: 'text', cache_control: { type: 'ephemeral' } }],
    });
  });
});
