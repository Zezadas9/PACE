/** Os ficheiros da PACE no telemóvel: onde ficam, e como passam pela ponte. */

import { Directory } from '@capacitor/filesystem';

/**
 * A pasta privada da app. No iPhone fica de fora da cópia do iCloud: os textos da
 * privacidade dizem que os dados estão só neste telemóvel, e é aqui que se cumpre.
 */
export const PRIVATE = Directory.LibraryNoCloud;

/** O código com que o plugin diz que o ficheiro, ou a pasta, não existe. */
export const isMissing = (error: unknown): boolean => (
  (error as { code?: string } | null)?.code === 'OS-PLUG-FILE-0008'
);

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('unreadable'));
    reader.readAsDataURL(blob);
  });
}

export function toBlob(base64: string, type: string): Blob {
  const binary = atob(base64);
  return new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))], { type });
}
