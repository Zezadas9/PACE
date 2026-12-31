/**
 * Partilhar uma imagem.
 *
 * No telemóvel, `navigator.share` abre o menu do sistema — o mesmo das
 * fotografias, com as aplicações que a pessoa lá tiver. Não se escolhe por ela
 * o destino, nem se fala com o Instagram: a imagem sai daqui para onde ela
 * tocar, e não passa por servidor nenhum.
 */

import type { ShareOutcome, SharePort } from '../types';

export class WebSharePort implements SharePort {
  async isAvailable(): Promise<boolean> {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
  }

  async image(blob: Blob, filename: string): Promise<ShareOutcome> {
    const file = new File([blob], filename, { type: blob.type });
    // Só o ficheiro, sem texto ao lado: com os dois, há aplicações que ficam
    // com o texto e deitam a imagem fora.
    const data: ShareData = { files: [file] };
    if (typeof navigator.canShare !== 'function' || !navigator.canShare(data)) {
      return this.save(blob, filename);
    }
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error) {
      // Fechar o menu sem escolher nada não é um erro.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      return this.save(blob, filename);
    }
  }

  async text(text: string): Promise<boolean> {
    if (typeof navigator.share !== 'function') return false;
    // Fechar o menu sem escolher também é uma resposta: o menu abriu.
    await navigator.share({ text }).catch(() => {});
    return true;
  }

  async save(blob: Blob, filename: string): Promise<ShareOutcome> {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'saved';
  }
}
