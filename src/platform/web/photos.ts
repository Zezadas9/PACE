/**
 * As fotografias do corpo, em IndexedDB.
 *
 * O localStorage não aguenta imagens, e o que lá está vai para a conta e para a
 * cópia de segurança. Aqui ficam só neste browser. Guardam-se os bytes, e não o
 * Blob: há versões do Safari que devolvem um Blob vazio.
 */

import type { BodyPhoto, PhotoPort } from '../types';

const DATABASE = 'pace-photos';
const STORE = 'body';

interface Stored {
  id: string;
  date: string;
  type: string;
  bytes: ArrayBuffer;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: 'id' }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}

/** Faz uma coisa e espera que fique mesmo escrita: só o fim da transação o garante. */
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export class WebPhotoPort implements PhotoPort {
  async isAvailable(): Promise<boolean> {
    try {
      (await open()).close();
      return true;
    } catch {
      return false;
    }
  }

  async list(): Promise<BodyPhoto[]> {
    const stored = await run<Stored[]>('readonly', (store) => store.getAll());
    return stored
      .map(({ id, date, type, bytes }) => ({ id, date, image: new Blob([bytes], { type }) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async add(photo: BodyPhoto): Promise<void> {
    const stored: Stored = {
      id: photo.id, date: photo.date, type: photo.image.type, bytes: await photo.image.arrayBuffer(),
    };
    await run('readwrite', (store) => store.put(stored));
  }

  async remove(id: string): Promise<void> {
    await run('readwrite', (store) => store.delete(id));
  }

  async clear(): Promise<void> {
    await run('readwrite', (store) => store.clear());
  }
}
