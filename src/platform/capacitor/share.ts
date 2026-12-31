/**
 * Partilhar pelo menu do telemóvel.
 *
 * O menu só aceita ficheiros: a imagem escreve-se numa pasta temporária, que se
 * limpa na partilha seguinte.
 */

import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share, type ShareOptions } from '@capacitor/share';
import type { ShareOutcome, SharePort } from '../types';
import { toBase64 } from './files';

const FOLDER = 'partilha';

async function open(options: ShareOptions): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await Share.share(options);
    return 'shared';
  } catch (error) {
    // Fechar o menu sem escolher nada não é um erro.
    return /cancel/i.test(error instanceof Error ? error.message : '') ? 'cancelled' : 'failed';
  }
}

export class CapacitorSharePort implements SharePort {
  async isAvailable(): Promise<boolean> {
    return true;
  }

  async image(blob: Blob, filename: string): Promise<ShareOutcome> {
    try {
      await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => {});
      const { uri } = await Filesystem.writeFile({
        path: `${FOLDER}/${filename}`, data: await toBase64(blob), directory: Directory.Cache, recursive: true,
      });
      return await open({ files: [uri] });
    } catch {
      return 'failed';
    }
  }

  async text(text: string): Promise<boolean> {
    return await open({ text }) !== 'failed';
  }

  /**
   * No Android, uma imagem vai direta para a galeria. No resto abre-se o menu, que
   * é onde o iPhone tem o "Guardar imagem" e o "Guardar em Ficheiros".
   */
  async save(blob: Blob, filename: string): Promise<ShareOutcome> {
    if (Capacitor.getPlatform() === 'android' && blob.type.startsWith('image/')) {
      try {
        await Filesystem.writeFile({
          path: `Pictures/PACE/${filename.replace(/(\.\w+)$/, `-${Date.now()}$1`)}`,
          data: await toBase64(blob),
          directory: Directory.ExternalStorage,
          recursive: true,
        });
        return 'saved';
      } catch {
        // Antes do Android 11 é preciso uma autorização que não se pede só por isto.
      }
    }
    return this.image(blob, filename);
  }
}
