import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileStoragePort } from './storage';

const disk = vi.hoisted(() => ({ files: new Map<string, string>(), failing: false }));

vi.mock('@capacitor/filesystem', () => {
  const missing = (): Error => Object.assign(new Error('missing'), { code: 'OS-PLUG-FILE-0008' });
  const at = (path: string): string => {
    if (disk.failing) throw Object.assign(new Error('locked'), { code: 'OS-PLUG-FILE-0013' });
    const text = disk.files.get(path);
    if (text === undefined) throw missing();
    return text;
  };
  return {
    Directory: { LibraryNoCloud: 'LIBRARY_NO_CLOUD' },
    Encoding: { UTF8: 'utf8' },
    Filesystem: {
      readFile: async ({ path }: { path: string }) => ({ data: at(path) }),
      writeFile: async ({ path, data }: { path: string; data: string }) => {
        await Promise.resolve();
        disk.files.set(path, data);
      },
      deleteFile: async ({ path }: { path: string }) => { at(path); disk.files.delete(path); },
      rename: async ({ from, to }: { from: string; to: string }) => { disk.files.set(to, at(from)); disk.files.delete(from); },
      readdir: async ({ path }: { path: string }) => {
        const names = [...disk.files.keys()].filter((name) => name.startsWith(`${path}/`));
        if (names.length === 0) throw missing();
        return { files: names.map((name) => ({ name: name.slice(path.length + 1) })) };
      },
    },
  };
});

const open = (): FileStoragePort => new FileStoragePort();

beforeEach(() => {
  disk.files.clear();
  disk.failing = false;
});

describe('os dados em ficheiros', () => {
  it('uma app acabada de instalar não tem nada', async () => {
    expect(await open().get('snapshot')).toBeNull();
    expect(await open().keys()).toEqual([]);
  });

  it('abre com o último valor escrito', async () => {
    const storage = open();
    for (const n of [1, 2, 3]) await storage.set('snapshot', { n });
    expect(await open().get('snapshot')).toEqual({ n: 3 });
    expect(await open().keys()).toEqual(['snapshot']);
  });

  it('muitas escritas de seguida acabam na última', async () => {
    const storage = open();
    await Promise.all(Array.from({ length: 9 }, (_, n) => storage.set('snapshot', n)));
    expect(await open().get('snapshot')).toBe(8);
    expect(disk.files.size).toBe(2);
  });

  it('uma escrita interrompida perde só a última alteração', async () => {
    const storage = open();
    await storage.set('snapshot', 'antes');
    await storage.set('snapshot', 'depois');
    disk.files.set('dados/snapshot.b.json', '{"n":2,"v":"dep');

    const again = open();
    expect(await again.get('snapshot')).toBe('antes');
    // A seguir escreve-se por cima do estragado, e não do bom.
    await again.set('snapshot', 'agora');
    expect(disk.files.get('dados/snapshot.a.json')).toContain('antes');
    expect(await open().get('snapshot')).toBe('agora');
  });

  it('escrever sem ter lido não baralha a ordem', async () => {
    const storage = open();
    for (const n of [1, 2, 3, 4]) await storage.set('snapshot', n);
    await open().set('snapshot', 5);
    expect(await open().get('snapshot')).toBe(5);
  });

  it('um ficheiro que não se deixa ler é um erro, e não uma aplicação vazia', async () => {
    await open().set('snapshot', 'tudo');
    disk.failing = true;
    await expect(open().get('snapshot')).rejects.toThrow('locked');
  });

  it('com os dois estragados, começa de novo e põe-nos de lado', async () => {
    disk.files.set('dados/snapshot.a.json', 'xx');
    disk.files.set('dados/snapshot.b.json', '');
    const storage = open();
    expect(await storage.get('snapshot')).toBeNull();
    await storage.set('snapshot', 'novo');
    expect(await open().get('snapshot')).toBe('novo');
    expect(disk.files.get('dados/snapshot.a.estragado')).toBe('xx');
  });

  it('apagar não deixa nada para trás', async () => {
    const storage = open();
    await storage.set('snapshot', 1);
    await storage.set('snapshot', 2);
    await storage.remove('snapshot');
    expect(disk.files.size).toBe(0);
    expect(await storage.get('snapshot')).toBeNull();
  });
});
