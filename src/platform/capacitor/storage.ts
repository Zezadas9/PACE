/**
 * Os dados, em ficheiros da app.
 *
 * Não no localStorage: o iPhone pode apagá-lo quando lhe falta espaço.
 *
 * Cada chave tem dois ficheiros, e escreve-se sempre no mais antigo. Se o sistema
 * matar a app a meio de uma escrita, esse fica estragado e lê-se o outro, que tem
 * tudo menos a última alteração. Um número a subir diz qual é o mais recente.
 */

import { Encoding, Filesystem } from '@capacitor/filesystem';
import type { StoragePort } from '../types';
import { PRIVATE, isMissing } from './files';

const FOLDER = 'dados';
const SLOTS = ['a', 'b'] as const;
type Slot = typeof SLOTS[number];

interface Kept { n: number; v: unknown }
interface Place { slot: Slot; n: number }

type Reading =
  | { state: 'ok'; slot: Slot; kept: Kept }
  | { state: 'missing' | 'damaged'; slot: Slot }
  | { state: 'failed'; slot: Slot; error: unknown };

const pathOf = (key: string, slot: Slot): string => `${FOLDER}/${key}.${slot}.json`;

function parse(text: string): Kept | null {
  try {
    const kept = JSON.parse(text) as Kept | null;
    return kept && typeof kept.n === 'number' && 'v' in kept ? kept : null;
  } catch {
    return null;
  }
}

export class FileStoragePort implements StoragePort {
  readonly name = 'files';
  private readonly current = new Map<string, Place>();
  /** Uma coisa de cada vez: duas escritas ao mesmo tempo caíam no mesmo ficheiro. */
  private turn: Promise<unknown> = Promise.resolve();

  async isAvailable(): Promise<boolean> {
    try {
      await Filesystem.writeFile({
        path: `${FOLDER}/prova.txt`, data: '1', directory: PRIVATE, encoding: Encoding.UTF8, recursive: true,
      });
      return true;
    } catch {
      return false;
    }
  }

  get<T>(key: string): Promise<T | null> {
    return this.inTurn(async () => (await this.newest(key)) as T | null);
  }

  set<T>(key: string, value: T): Promise<void> {
    // Escrito já, e não quando chegar a vez: o valor pode mudar entretanto.
    const text = JSON.stringify(value);
    return this.inTurn(async () => {
      if (!this.current.has(key)) await this.newest(key);
      const before = this.current.get(key);
      const next: Place = { slot: before?.slot === 'a' ? 'b' : 'a', n: (before?.n ?? 0) + 1 };
      await Filesystem.writeFile({
        path: pathOf(key, next.slot),
        data: `{"n":${next.n},"v":${text}}`,
        directory: PRIVATE,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      this.current.set(key, next);
    });
  }

  remove(key: string): Promise<void> {
    return this.inTurn(async () => {
      this.current.delete(key);
      for (const slot of SLOTS) {
        await Filesystem.deleteFile({ path: pathOf(key, slot), directory: PRIVATE })
          .catch((error: unknown) => { if (!isMissing(error)) throw error; });
      }
    });
  }

  keys(): Promise<string[]> {
    return this.inTurn(async () => {
      const { files } = await Filesystem.readdir({ path: FOLDER, directory: PRIVATE })
        .catch((error: unknown) => {
          if (isMissing(error)) return { files: [] };
          throw error;
        });
      const names = files.map(({ name }) => /^(.+)\.[ab]\.json$/.exec(name)?.[1]);
      return [...new Set(names.filter((name) => name !== undefined))];
    });
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.turn.then(work);
    this.turn = done.catch(() => {});
    return done;
  }

  /**
   * O valor mais recente que se consegue ler.
   *
   * Um ficheiro que existe e não se deixa ler é um erro, e não uma aplicação
   * vazia: abrir como se não houvesse nada acabava a escrever por cima de tudo.
   */
  private async newest(key: string): Promise<unknown> {
    const readings = await Promise.all(SLOTS.map((slot) => this.read(key, slot)));
    const best = readings
      .filter((reading) => reading.state === 'ok')
      .sort((x, y) => y.kept.n - x.kept.n)[0];
    if (best) {
      this.current.set(key, { slot: best.slot, n: best.kept.n });
      return best.kept.v;
    }
    const failed = readings.find((reading) => reading.state === 'failed');
    if (failed) throw failed.error;

    // Nenhum se lê: põem-se de lado, em vez de se escrever por cima deles.
    for (const { state, slot } of readings) {
      if (state !== 'damaged') continue;
      await Filesystem.rename({
        from: pathOf(key, slot), to: `${FOLDER}/${key}.${slot}.estragado`, directory: PRIVATE, toDirectory: PRIVATE,
      }).catch(() => {});
    }
    return null;
  }

  private async read(key: string, slot: Slot): Promise<Reading> {
    try {
      const { data } = await Filesystem.readFile({
        path: pathOf(key, slot), directory: PRIVATE, encoding: Encoding.UTF8,
      });
      const kept = parse(String(data));
      return kept ? { state: 'ok', slot, kept } : { state: 'damaged', slot };
    } catch (error) {
      return isMissing(error) ? { state: 'missing', slot } : { state: 'failed', slot, error };
    }
  }
}
