import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUser } from '../core/factories';
import { createRepositories, type Repositories } from '../data/repositories';
import { Store } from '../data/store';
import { WebChatFilesPort } from '../platform/web/chatFiles';
import { AssistantFailure } from '../platform/web/remoteAssistant';
import type {
  AssistantAttachment, AssistantPort, AssistantRequest, ChatFiles, Platform, StoragePort,
} from '../platform/types';
import { GONE, MAX_PARTS, MAX_TOTAL_CHARS, carry, goneNote } from './chatFiles';
import { ask, clearHistory } from './coach';

const doc = (name: string, data = 'dGV4dG8='): AssistantAttachment =>
  ({ kind: 'text', mediaType: 'text/plain', data, name, origin: 'file', frame: null });
const photo = (data = 'Zm90bw=='): AssistantAttachment =>
  ({ kind: 'image', mediaType: 'image/jpeg', data, name: null, origin: 'photo', frame: null });
const kept = (messageId: string, parts: AssistantAttachment[], links: string[] = []): ChatFiles =>
  ({ messageId, parts, links });
const NOTHING = { parts: [], links: [] };

describe('o que volta a seguir com a pergunta seguinte', () => {
  it('os documentos e os links voltam por ordem, e cada mensagem diz onde estão', () => {
    const result = carry([
      kept('a', [doc('plano.docx'), doc('datas.csv')]),
      kept('b', [doc('horario.pdf')], ['https://receitas.pt/']),
    ], NOTHING);
    expect(result.parts.map((part) => part.name)).toEqual(['plano.docx', 'datas.csv', 'horario.pdf']);
    expect(result.links).toEqual(['https://receitas.pt/']);
    expect(result.notes.get('a')).toContain('Anexos 1 a 2.]');
    expect(result.notes.get('b')).toContain('Anexo 3 e Link 1.]');
  });

  it('das fotografias voltam só as últimas, e nenhuma quando vêm outras', () => {
    const all = [kept('almoço', [photo('YQ==')]), kept('plano', [doc('plano.docx')]), kept('jantar', [photo('Yg==')])];
    expect(carry(all, NOTHING).parts.map((part) => part.data)).toEqual(['dGV4dG8=', 'Yg==']);
    expect(carry(all, { parts: [photo()], links: [] }).parts.map((part) => part.name)).toEqual(['plano.docx']);
  });

  it('nunca passa do que o servidor aceita, e fica o mais recente', () => {
    const big = 'a'.repeat(MAX_TOTAL_CHARS / 2);
    const heavy = carry([kept('a', [doc('a', big)]), kept('b', [doc('b', big)]), kept('c', [doc('c')])], NOTHING);
    expect(heavy.parts.map((part) => part.name)).toEqual(['b', 'c']);
    expect(heavy.notes.has('a')).toBe(false);

    const many = Array.from({ length: MAX_PARTS }, () => doc('x'));
    expect(carry([kept('a', [doc('a')])], { parts: many, links: [] }).parts).toEqual([]);

    const links = (from: number): string[] => [from, from + 1].map((n) => `https://a.pt/${n}`);
    expect(carry([kept('a', [], links(1)), kept('b', [], links(3))], { parts: [], links: ['https://a.pt/3'] }).links)
      .toEqual(['https://a.pt/1', 'https://a.pt/4']);
  });

  it('reconhece uma mensagem antiga que levou ficheiros', () => {
    for (const text of ['Põe isto na agenda (Plano (1).docx)', '(2 fotos e horario.pdf)', 'E esta? (1 foto)']) {
      expect(goneNote(text)).toBe(GONE);
    }
    for (const text of ['Quero treinar (só à segunda)', 'Vi o plano.docx', 'Olá', '(3 dias)']) {
      expect(goneNote(text)).toBeNull();
    }
  });
});

describe('a conversa', () => {
  const PREFERENCES = createUser().preferences;
  const TURN = { blocks: [{ kind: 'text' as const, text: 'Está aqui.' }], actions: [], followUps: [] };
  let repos: Repositories;
  let respond: ReturnType<typeof vi.fn<AssistantPort['respond']>>;
  let platform: Platform;
  const asked = (): AssistantRequest => respond.mock.calls.at(-1)![0];

  beforeEach(async () => {
    const storage = {
      name: 'memory', isAvailable: async () => true, get: async () => null,
      set: async () => {}, remove: async () => {}, keys: async () => [],
    } as StoragePort;
    const store = new Store(storage);
    await store.load();
    repos = createRepositories(store);
    respond = vi.fn<AssistantPort['respond']>(async (request) => ({
      turn: TURN, elapsedMs: 1,
      links: (request.links ?? []).map((url) => ({ url, failure: url.includes('fechado') ? 'login' : null })),
    }));
    platform = { assistant: { respond }, chatFiles: new WebChatFilesPort() } as unknown as Platform;
  });

  it('a segunda pergunta sobre um ficheiro leva o ficheiro', async () => {
    await ask(repos, platform, PREFERENCES, 'Vê isto', [doc('Plano.docx')], 'Plano.docx');
    expect(asked().attachments).toHaveLength(1);
    await ask(repos, platform, PREFERENCES, 'E consegues pôr na agenda?');
    expect(asked().attachments).toEqual([doc('Plano.docx')]);
    expect(asked().carried).toBe(1);
    expect(asked().history?.[0]?.text)
      .toBe('Vê isto (Plano.docx) [O que foi junto a esta mensagem continua disponível: Anexo 1.]');
    // O que se lê no ecrã é só o que a pessoa escreveu.
    expect(repos.coachMessages.all()[0]?.text).toBe('Vê isto (Plano.docx)');
  });

  it('um link que abriu volta, e um que não abriu não se repete nem se torna a avisar', async () => {
    const links = ['https://receitas.pt/', 'https://fechado.pt/'];
    const first = await ask(repos, platform, PREFERENCES, 'Vê', [], '', links);
    expect(first.blocks[0]).toMatchObject({ kind: 'notice' });
    const second = await ask(repos, platform, PREFERENCES, 'E quantas calorias?');
    expect(asked().links).toEqual(['https://receitas.pt/']);
    expect(second.blocks).toEqual(TURN.blocks);
  });

  it('quando a mensagem sai da conversa, o ficheiro vai com ela', async () => {
    await ask(repos, platform, PREFERENCES, 'Vê isto', [doc('Plano.docx')], 'Plano.docx');
    for (let index = 0; index < 5; index += 1) await ask(repos, platform, PREFERENCES, `Pergunta ${index}`);
    expect(asked().attachments).toHaveLength(1);
    await ask(repos, platform, PREFERENCES, 'Mais uma');
    expect(asked().attachments).toEqual([]);
    expect(await platform.chatFiles.list()).toEqual([]);
  });

  it('o que falhou não fica guardado, e apagar a conversa apaga os ficheiros', async () => {
    respond.mockRejectedValueOnce(new AssistantFailure('demorou'));
    await expect(ask(repos, platform, PREFERENCES, 'Vê', [doc('a.docx')], 'a.docx')).rejects.toThrow();
    expect(await platform.chatFiles.list()).toEqual([]);

    await ask(repos, platform, PREFERENCES, 'Vê', [doc('a.docx')], 'a.docx');
    expect(await platform.chatFiles.list()).toHaveLength(1);
    await clearHistory(repos, platform);
    expect(await platform.chatFiles.list()).toEqual([]);
    expect(repos.coachMessages.all()).toEqual([]);
  });

  it('um ficheiro que já não está guardado é dito à IA como tal', async () => {
    await ask(repos, platform, PREFERENCES, 'Vê', [doc('a.docx')], 'a.docx');
    await platform.chatFiles.clear();
    await ask(repos, platform, PREFERENCES, 'E agora?');
    expect(asked().history?.[0]?.text).toBe(`Vê (a.docx) ${GONE}`);
  });

  it('uma mensagem comprida não passa do limite do servidor com a nota', async () => {
    await ask(repos, platform, PREFERENCES, 'a'.repeat(1500), [doc('a.docx')], 'a.docx');
    await ask(repos, platform, PREFERENCES, 'E agora?');
    const [first] = asked().history ?? [];
    expect(first?.text.length).toBe(1200);
    expect(first?.text.endsWith('Anexo 1.]')).toBe(true);
  });
});
