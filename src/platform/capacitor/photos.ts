/**
 * As fotografias do corpo, em ficheiros da app.
 *
 * Como no site, ficam à parte de tudo o resto: não vão para a conta, nem para a
 * cópia de segurança, nem para a IA. Também não aparecem na galeria do telemóvel.
 */

import { Filesystem } from '@capacitor/filesystem';
import type { BodyPhoto, PhotoPort } from '../types';
import { PRIVATE, isMissing, toBase64, toBlob } from './files';

const FOLDER = 'fotografias';
/** O dia e o id vão no nome: não há outro sítio onde os guardar em dia. */
const NAME = /^(\d{4}-\d{2}-\d{2})_(.+)\.jpg$/;

async function names(): Promise<string[]> {
  try {
    const { files } = await Filesystem.readdir({ path: FOLDER, directory: PRIVATE });
    return files.map(({ name }) => name).filter((name) => NAME.test(name)).sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

async function open(name: string): Promise<BodyPhoto | null> {
  const [, date, id] = NAME.exec(name)!;
  try {
    const { data } = await Filesystem.readFile({ path: `${FOLDER}/${name}`, directory: PRIVATE });
    return { id: id!, date: date!, image: toBlob(String(data), 'image/jpeg') };
  } catch {
    // Uma que não abre não pode esconder as outras.
    return null;
  }
}

export class FilePhotoPort implements PhotoPort {
  async isAvailable(): Promise<boolean> {
    return true;
  }

  async list(): Promise<BodyPhoto[]> {
    const photos = await Promise.all((await names()).map(open));
    return photos.filter((photo) => photo !== null);
  }

  async add(photo: BodyPhoto): Promise<void> {
    await Filesystem.writeFile({
      path: `${FOLDER}/${photo.date}_${photo.id}.jpg`,
      data: await toBase64(photo.image),
      directory: PRIVATE,
      recursive: true,
    });
  }

  async remove(id: string): Promise<void> {
    for (const name of await names()) {
      if (NAME.exec(name)![2] === id) await Filesystem.deleteFile({ path: `${FOLDER}/${name}`, directory: PRIVATE });
    }
  }

  async clear(): Promise<void> {
    await Filesystem.rmdir({ path: FOLDER, directory: PRIVATE, recursive: true })
      .catch((error: unknown) => { if (!isMissing(error)) throw error; });
  }
}
