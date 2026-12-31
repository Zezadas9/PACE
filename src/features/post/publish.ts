/** Publicar na equipa: preparar cada ficheiro, enviá-los, e só depois a publicação. */

import type { Post, PostDraft, PostFile } from '../../domain/post';
import type { TeamProblem } from '../../platform/types';
import { keepFile, publishPost, uploadPostFile, type PostsContext } from '../../services/posts';
import { reducePhoto } from '../body/photo';
import type { PostMedia } from './media';
import { makeVideo, VideoError } from './video';

const hex = (): string => [...crypto.getRandomValues(new Uint8Array(8))]
  .map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** O que o servidor aceita. Ver `MAX_IMAGE_BYTES` e `MAX_VIDEO_BYTES` no Worker. */
const MAX_PHOTO = 1_500_000;
const MAX_VIDEO = 20_000_000;
/** O lado mais curto de um vídeo na equipa. Chega para um telemóvel, e pesa pouco. */
const VIDEO_SIDE = 720;

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

async function prepare(
  item: PostMedia, onProgress: (share: number) => void, signal: AbortSignal,
): Promise<{ file: PostFile; blob: Blob }> {
  if (item.kind === 'photo') {
    const blob = item.blob.size > MAX_PHOTO ? await reducePhoto(item.blob, 1080) : item.blob;
    return { file: { id: `${hex()}.jpg`, width: item.width, height: item.height }, blob };
  }
  const scale = Math.min(1, VIDEO_SIDE / Math.min(item.width, item.height));
  const [width, height] = [even(item.width * scale), even(item.height * scale)];
  const { blob } = await makeVideo(item.blob, { width, height, light: true, onProgress, signal });
  return { file: { id: `${hex()}.${blob.type === 'video/webm' ? 'webm' : 'mp4'}`, width, height }, blob };
}

export type PublishProblem = TeamProblem | VideoError['reason'];

/** Null quando correu bem. O mesmo `id` repetido não publica duas vezes. */
export async function publish(
  context: PostsContext,
  input: { id: string; post: Post; text: string; look: PostDraft['look']; media: readonly PostMedia[] },
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<PublishProblem | null> {
  const files: PostFile[] = [];
  try {
    for (const [index, item] of input.media.entries()) {
      const { file, blob } = await prepare(item, (share) => onProgress((index + share * 0.8) / input.media.length), signal);
      if (blob.size > MAX_VIDEO) return 'payload_too_large';
      if (signal.aborted) return 'cancelled';
      const problem = await uploadPostFile(context, file.id, blob);
      if (problem) return problem;
      keepFile(file.id, blob);
      files.push(file);
      onProgress((index + 1) / input.media.length);
    }
  } catch (error) {
    return error instanceof VideoError ? error.reason : 'unreadable';
  }
  if (signal.aborted) return 'cancelled';
  const { id, post, text, look } = input;
  return publishPost(context, { id, post, text, look, files });
}

export const newPostId = hex;
