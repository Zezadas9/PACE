/** A imagem de uma publicação, refeita sempre que muda alguma coisa nela. */

import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Post } from '../../domain/post';
import { Art, type ArtName } from '../../ui/art';
import { glyphOfSport } from '../../ui/sportGlyph';
import { rasterize } from '../share/draw';
import { overlayCanvas, postCanvas, toImage, type PostLook } from './draw';
import type { Units } from './words';

export interface Photo { source: CanvasImageSource; width: number; height: number }
export interface PostImage { blob: Blob; url: string }

export function usePostImage({ post, look, units, photo, overlay = false, active = true }: {
  post: Post;
  look: PostLook;
  units: Units;
  photo: Photo | null;
  /** Só o que vai por cima, para se pôr em cima de um vídeo. */
  overlay?: boolean;
  /** Fora da vista não vale a pena desenhar. */
  active?: boolean;
}): { image: PostImage | null; failed: boolean; source: ReactElement } {
  const [image, setImage] = useState<PostImage | null>(null);
  const [failed, setFailed] = useState(false);
  const source = useRef<HTMLDivElement>(null);
  const { format, layout, backdrop } = look;
  const { distance, weight } = units;

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    let url: string | null = null;
    const draw = async (): Promise<Blob> => {
      const svg = source.current?.querySelector('svg') ?? null;
      const input = {
        post, look: { format, layout, backdrop }, units: { distance, weight }, art: svg ? await rasterize(svg, 640) : null,
      };
      const canvas = overlay ? await overlayCanvas(input) : await postCanvas(input, photo);
      return toImage(canvas, overlay || backdrop === 'none' ? 'image/png' : 'image/jpeg');
    };
    draw().then((blob) => {
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setFailed(false);
      setImage({ blob, url });
    }).catch(() => { if (alive) setFailed(true); });
    return () => {
      alive = false;
      const old = url;
      // A imagem antiga ainda está no ecrã até a nova aparecer.
      if (old) window.setTimeout(() => URL.revokeObjectURL(old), 4000);
    };
  }, [post, format, layout, backdrop, distance, weight, photo, overlay, active]);

  const glyph = glyphOfSport(post.sport);
  const drawn = post.route !== null || Object.keys(post.muscles).length > 0;
  return {
    image,
    failed,
    // O desenho do desporto, de onde a imagem o tira. Fora da vista, mas na página.
    source: (
      <div ref={source} className="share-source" aria-hidden="true">
        {!drawn && glyph.brand ? <Art name={glyph.brand as ArtName} size={96} /> : null}
      </div>
    ),
  };
}
