/**
 * O que foi junto às últimas mensagens da conversa com a IA, em IndexedDB.
 *
 * Num separador privado pode não haver onde guardar. Fica então só em memória:
 * serve para as perguntas seguintes, e perde-se ao fechar a aplicação.
 */

import type { ChatFiles, ChatFilesPort } from '../types';
import { openShelf } from './idb';

export class WebChatFilesPort implements ChatFilesPort {
  private readonly shelf = openShelf('pace-conversa', 'files', 'messageId');
  private readonly memory = new Map<string, ChatFiles>();

  async list(): Promise<ChatFiles[]> {
    const stored = await this.shelf
      .run<ChatFiles[]>('readonly', (store) => store.getAll()).catch(() => []);
    const all = new Map([...stored.map((files) => [files.messageId, files] as const), ...this.memory]);
    return [...all.values()];
  }

  async save(files: ChatFiles): Promise<void> {
    await this.shelf.run('readwrite', (store) => store.put(files))
      .catch(() => { this.memory.set(files.messageId, files); });
  }

  async remove(messageId: string): Promise<void> {
    this.memory.delete(messageId);
    await this.shelf.run('readwrite', (store) => store.delete(messageId)).catch(() => {});
  }

  async clear(): Promise<void> {
    this.memory.clear();
    await this.shelf.run('readwrite', (store) => store.clear()).catch(() => {});
  }
}
