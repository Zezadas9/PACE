/** As fotografias e os vídeos que vão numa publicação, enquanto ela se prepara. */

import { createId } from '../../core/utils/id';
import { reducePhoto } from '../body/photo';

export const MAX_MEDIA = 4;
/** Um ficheiro maior do que isto não cabe na memória de muitos telemóveis. */
const MAX_VIDEO_BYTES = 400 * 1024 * 1024;
const MAX_SIDE = 1600;

export interface PostMedia {
  id: string;
  kind: 'photo' | 'video';
  /** A fotografia já reduzida, ou o vídeo tal como veio. */
  blob: Blob;
  url: string;
  width: number;
  height: number;
  /** A fotografia, ou uma imagem do vídeo. */
  still: CanvasImageSource;
}

async function openPhoto(file: Blob): Promise<PostMedia> {
  const blob = await reducePhoto(file, MAX_SIDE);
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  await image.decode();
  return { id: createId(), kind: 'photo', blob, url, width: image.naturalWidth, height: image.naturalHeight, still: image };
}

/** Espera por um acontecimento do vídeo. Há ficheiros que nunca respondem. */
function until(video: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('sem resposta')), 12_000);
    const done = (action: () => void) => (): void => { window.clearTimeout(timer); action(); };
    video.addEventListener(event, done(resolve), { once: true });
    video.addEventListener('error', done(() => reject(new Error('vídeo ilegível'))), { once: true });
  });
}

async function openVideo(file: Blob): Promise<PostMedia> {
  if (file.size > MAX_VIDEO_BYTES) throw new Error('vídeo grande demais');
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const loaded = until(video, 'loadeddata');
    video.src = url;
    video.load();
    await loaded;
    // A primeira imagem costuma ser um borrão da mão a baixar.
    const sought = until(video, 'seeked');
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await sought;
    const still = document.createElement('canvas');
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    still.width = Math.round(video.videoWidth * scale);
    still.height = Math.round(video.videoHeight * scale);
    const ctx = still.getContext('2d');
    if (!ctx || still.width === 0) throw new Error('sem imagem');
    ctx.drawImage(video, 0, 0, still.width, still.height);
    return { id: createId(), kind: 'video', blob: file, url, width: still.width, height: still.height, still };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export const openMedia = (file: File): Promise<PostMedia> => (
  file.type.startsWith('video/') ? openVideo(file) : openPhoto(file));
