/**
 * Preparar um vídeo, aqui no telemóvel.
 *
 * Um vídeo sai daqui sempre feito de novo: mais curto, mais leve, e sem o que a
 * câmara lá escreve sem se ver, como o sítio onde foi filmado. Quando leva os
 * números do treino por cima, é aqui que eles se juntam, imagem a imagem.
 *
 * A ferramenta é grande, e só se vai buscar quando há mesmo um vídeo.
 */

export const MAX_SECONDS = 30;

export interface VideoJob {
  width: number;
  height: number;
  /** O desenho que vai por cima, do mesmo tamanho do vídeo. */
  overlay?: HTMLCanvasElement;
  /** Mais leve, para publicar na equipa sem gastar dados a ninguém. */
  light?: boolean;
  onProgress?: (share: number) => void;
  signal?: AbortSignal;
}

export interface VideoResult {
  blob: Blob;
  /** O som não coube neste telemóvel, e o vídeo ficou mudo. */
  muted: boolean;
}

export class VideoError extends Error {
  constructor(readonly reason: 'unsupported' | 'unreadable' | 'cancelled') { super(reason); }
}

/** Dá para preparar vídeos neste telemóvel? */
export const canMakeVideos = (): boolean => (
  typeof VideoEncoder === 'function' && typeof VideoDecoder === 'function' && typeof OffscreenCanvas === 'function');

export async function makeVideo(file: Blob, job: VideoJob): Promise<VideoResult> {
  if (!canMakeVideos()) throw new VideoError('unsupported');
  const {
    ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat,
    getFirstEncodableVideoCodec, QUALITY_HIGH, QUALITY_MEDIUM,
  } = await import('mediabunny');
  const { width, height, overlay } = job;

  // O que toda a gente consegue ver vem primeiro. O WebM é o que há sem ele.
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'vp8'], { width, height });
  if (!codec) throw new VideoError('unsupported');
  const webm = codec === 'vp9' || codec === 'vp8';

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const sheet = overlay ? new OffscreenCanvas(width, height) : null;
  const ctx = sheet?.getContext('2d') ?? null;

  let conversion: Awaited<ReturnType<typeof Conversion.init>>;
  let sound: boolean;
  try {
    const start = await input.getFirstTimestamp();
    const end = Math.min(await input.computeDuration(), start + MAX_SECONDS);
    sound = await input.getPrimaryAudioTrack() !== null;
    conversion = await Conversion.init({
      input, output, tracks: 'primary', trim: { start, end },
      // Sem isto, o que a câmara escreveu no ficheiro passava para o novo.
      tags: {},
      showWarnings: false,
      video: {
        width, height, fit: 'cover', codec, frameRate: 30, quality: job.light ? QUALITY_MEDIUM : QUALITY_HIGH,
        forceTranscode: true, allowTransformationMetadata: false,
        ...(ctx && sheet && overlay ? {
          process: (sample) => {
            sample.draw(ctx, 0, 0, width, height);
            ctx.drawImage(overlay, 0, 0);
            return sheet;
          },
        } : {}),
      },
    });
  } catch {
    input.dispose();
    throw new VideoError('unreadable');
  }
  const picture = conversion.utilizedTracks.some((track) => track.isVideoTrack());
  if (!conversion.isValid || !picture) {
    input.dispose();
    throw new VideoError('unreadable');
  }
  const stop = (): void => { void conversion.cancel(); };
  job.signal?.addEventListener('abort', stop, { once: true });
  conversion.onProgress = (share) => job.onProgress?.(share);
  try {
    if (job.signal?.aborted) throw new VideoError('cancelled');
    await conversion.execute();
  } catch (error) {
    if (job.signal?.aborted) throw new VideoError('cancelled');
    throw error instanceof VideoError ? error : new VideoError('unreadable');
  } finally {
    job.signal?.removeEventListener('abort', stop);
    input.dispose();
  }
  if (!target.buffer) throw new VideoError('unreadable');
  return {
    blob: new Blob([target.buffer], { type: webm ? 'video/webm' : 'video/mp4' }),
    muted: sound && !conversion.utilizedTracks.some((track) => track.isAudioTrack()),
  };
}
