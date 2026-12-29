/**
 * O boneco a fazer o exercício.
 *
 * O React monta as formas uma vez; a partir daí cada quadro só muda o traço de
 * cada uma. Pára quando sai do ecrã, e com "reduzir movimento" ligado mostra a
 * pose que melhor explica o exercício, parada.
 */

import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import { FLOOR, drawPose, poseAt, scenery, type Figure, type Shape } from '../domain/moves/rig';

const VIEW = '20 -16 200 204';

function Piece({ shape }: { shape: Shape }): ReactElement {
  return shape.line
    ? <path d={shape.d} className={`fig-line fig-${shape.tone}`} strokeWidth={shape.line} />
    : <path d={shape.d} className={`fig-${shape.tone}`} />;
}

export function MoveFigure({ figure, playing = true, label, floor = true }: {
  figure: Figure;
  playing?: boolean;
  /** Ausente quando o nome do exercício já está escrito ao lado. */
  label?: string;
  floor?: boolean;
}): ReactElement {
  const host = useRef<SVGSVGElement>(null);
  const body = useRef<SVGGElement>(null);
  const still = useMemo(() => drawPose(figure, figure.poses[figure.key]!), [figure]);
  const behind = useMemo(() => scenery(figure), [figure]);

  useEffect(() => {
    const svg = host.current;
    const paths = body.current ? Array.from(body.current.children) : [];
    if (!playing || !svg || paths.length === 0) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let frame = 0;
    let elapsed = 0;
    let last: number | null = null;
    const tick = (now: number): void => {
      // Um salto grande é o separador a voltar de segundo plano, não movimento.
      if (last !== null) elapsed += Math.min(now - last, 80);
      last = now;
      drawPose(figure, poseAt(figure, elapsed)).forEach((shape, index) => {
        paths[index]?.setAttribute('d', shape.d);
      });
      frame = requestAnimationFrame(tick);
    };
    const start = (): void => { if (!frame) { last = null; frame = requestAnimationFrame(tick); } };
    const stop = (): void => { cancelAnimationFrame(frame); frame = 0; };

    if (typeof IntersectionObserver === 'undefined') { start(); return stop; }
    const seen = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()));
    seen.observe(svg);
    return () => { seen.disconnect(); stop(); };
  }, [figure, playing]);

  return (
    <svg
      ref={host} className="move-figure" viewBox={VIEW}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      {floor ? <path d={`M26 ${FLOOR + 1}H214`} className="fig-floor" /> : null}
      <g>{behind.map((shape, index) => <Piece key={index} shape={shape} />)}</g>
      <g ref={body}>{still.map((shape, index) => <Piece key={index} shape={shape} />)}</g>
    </svg>
  );
}
