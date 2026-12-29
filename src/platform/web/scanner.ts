/**
 * O leitor de códigos de barras no browser.
 *
 * O Safari não sabe ler códigos de barras sozinho, por isso a leitura faz-se aqui
 * com o ZXing em WebAssembly. São quase 1 MB, e só se descarregam quando alguém
 * abre o leitor pela primeira vez.
 *
 * A imagem da câmara é lida no telemóvel e deitada fora: não sai de cá nada.
 */

import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { normalizeBarcode } from '../../domain/barcode';
import type { ScannerFailure, ScannerPort, ScannerSession } from '../types';

type Reader = (image: ImageData | Blob) => Promise<string | null>;

let reader: Promise<Reader> | null = null;

function loadReader(): Promise<Reader> {
  reader ??= import('zxing-wasm/reader').then(({ prepareZXingModule, readBarcodes }) => {
    // Sem isto o ficheiro vinha de um servidor de terceiros, e não da PACE.
    prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) => (
          path.endsWith('.wasm') ? wasmUrl : prefix + path
        ),
      },
    });
    return async (image) => {
      const found = await readBarcodes(image, {
        formats: ['EAN13', 'EAN8', 'UPCA'],
        tryHarder: true,
        maxNumberOfSymbols: 1,
      });
      const result = found.find((code) => code.isValid);
      return result ? normalizeBarcode(result.text) : null;
    };
  });
  // Uma falha de rede não pode ficar guardada: a tentativa seguinte recomeça.
  reader.catch(() => { reader = null; });
  return reader;
}

/** Entre leituras, para a câmara continuar fluida e a bateria não sofrer. */
const PAUSE_MS = 120;
/** Mais larga do que isto não lê melhor, só mais devagar. */
const MAX_SIDE = 1600;

export class WebScannerPort implements ScannerPort {
  async isAvailable(): Promise<boolean> {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  async start(
    video: HTMLVideoElement,
    onCode: (code: string) => void,
  ): Promise<ScannerSession | ScannerFailure> {
    if (!await this.isAvailable()) return 'no_camera';

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
      return name === 'NotFoundError' || name === 'OverconstrainedError' ? 'no_camera' : 'failed';
    }

    const track = stream.getVideoTracks()[0];
    let running = true;
    const stop = (): void => {
      running = false;
      for (const each of stream.getTracks()) each.stop();
      video.srcObject = null;
    };

    let read: Reader;
    try {
      video.srcObject = stream;
      // Os dois ao mesmo tempo: a câmara acende enquanto o leitor chega.
      [read] = await Promise.all([loadReader(), video.play()]);
    } catch {
      stop();
      return 'failed';
    }

    void scan(video, read, () => running, onCode);

    const capabilities = track?.getCapabilities?.() as { torch?: boolean } | undefined;
    return {
      stop,
      torch: track && capabilities?.torch
        ? (on) => track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
        : null,
    };
  }

  async fromImage(image: Blob): Promise<string | null> {
    try {
      const read = await loadReader();
      return await read(await toImageData(image) ?? image);
    } catch {
      return null;
    }
  }
}

async function scan(
  video: HTMLVideoElement,
  read: Reader,
  isRunning: () => boolean,
  onCode: (code: string) => void,
): Promise<void> {
  const canvas = document.createElement('canvas');
  let last: string | null = null;
  while (isRunning()) {
    const image = grab(canvas, video, video.videoWidth, video.videoHeight);
    const code = image ? await read(image).catch(() => null) : null;
    if (!isRunning()) return;
    // Só conta quando duas leituras seguidas dizem o mesmo: uma embalagem a
    // mexer-se pode dar um número errado que até passa no algarismo de controlo.
    if (code && code === last) {
      onCode(code);
      return;
    }
    if (code) last = code;
    await new Promise((resolve) => setTimeout(resolve, code ? 0 : PAUSE_MS));
  }
}

function grab(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
): ImageData | null {
  if (width === 0 || height === 0) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function toImageData(image: Blob): Promise<ImageData | null> {
  try {
    const bitmap = await createImageBitmap(image);
    const data = grab(document.createElement('canvas'), bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return data;
  } catch {
    return null;
  }
}
