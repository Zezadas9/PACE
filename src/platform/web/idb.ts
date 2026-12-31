/** Uma base de dados com um só armário, para o que é grande de mais para o localStorage. */

export interface Shelf {
  run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T>;
  isAvailable(): Promise<boolean>;
}

export function openShelf(database: string, name: string, keyPath: string): Shelf {
  const open = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(name, { keyPath }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });

  return {
    /** Faz uma coisa e espera que fique mesmo escrita: só o fim da transação o garante. */
    async run(mode, action) {
      const opened = await open();
      try {
        return await new Promise((resolve, reject) => {
          const transaction = opened.transaction(name, mode);
          const request = action(transaction.objectStore(name));
          transaction.oncomplete = () => resolve(request.result);
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        opened.close();
      }
    },

    async isAvailable() {
      try {
        (await open()).close();
        return true;
      } catch {
        return false;
      }
    },
  };
}
