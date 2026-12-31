/**
 * As fotografias do corpo, em IndexedDB.
 *
 * O localStorage não aguenta imagens, e o que lá está vai para a conta e para a
 * cópia de segurança. Aqui ficam só neste browser. Guardam-se os bytes, e não o
 * Blob: há versões do Safari que devolvem um Blob vazio.
 */

import type { BodyPhoto, PhotoPort } from '../types';
import { openShelf } from './idb';

const DATABASE = 'pace-photos';
const STORE = 'body';

interface Stored {
  id: string;
  date: string;
  type: string;
  bytes: ArrayBuffer;
}

const { run, isAvailable } = openShelf(DATABASE, STORE, 'id');

export class WebPhotoPort implements PhotoPort {
  isAvailable(): Promise<boolean> {
    return isAvailable();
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
