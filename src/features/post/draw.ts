/**
 * Desenha uma publicação: o treino por cima de um fundo.
 *
 * São duas camadas. O fundo é uma cor, uma fotografia ou um vídeo; por cima vai
 * sempre o mesmo desenho, transparente. É o que deixa os números irem também num
 * vídeo, imagem a imagem, e saírem sozinhos para se colarem noutra story.
 */

import fontUrl from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2?url';
import { fromKey, MONTHS_SHORT } from '../../core/utils/date';
import { heavierThan, type Post, type PostBackdrop, type PostLayout } from '../../domain/post';
import { glyphOfSport } from '../../ui/sportGlyph';
import { tintOf, type Tint } from '../../ui/tints';
import { locale, t } from '../../i18n';
import { BODY_HEIGHT, BODY_WIDTH, cropOf, drawBody, sidesOf, type BodyLook } from './body';
import { figuresOf, muscleNames, splitText, type Figure, type Units } from './words';

export const FORMATS = { story: [1080, 1920], post: [1080, 1350] } as const;
export type Format = keyof typeof FORMATS;

export interface PostLook { format: Format; layout: PostLayout; backdrop: PostBackdrop }

/* --- As letras ------------------------------------------------------------------------ */

const DISPLAY = '"Pace Display"';
const TEXT = '-apple-system, BlinkMacSystemFont, "Segoe UI Variable Display", "Segoe UI", Roboto, Arial, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

let loading: Promise<void> | null = null;

/** Sem a letra, o cartaz sai com a do telemóvel: é pior, mas sai. */
export function loadPostFont(): Promise<void> {
  loading ??= new FontFace('Pace Display', `url(${fontUrl})`, { weight: '800', style: 'italic' }).load()
    .then((face) => { document.fonts.add(face); })
    .catch(() => { loading = null; });
  return loading;
}

const display = (size: number): string => `italic 800 ${size}px ${DISPLAY}, ${TEXT}`;
const text = (size: number, weight = 600): string => `${weight} ${size}px ${TEXT}`;

/* --- As tintas ------------------------------------------------------------------------- */

interface Ink {
  main: string; soft: string; line: string; tint: Tint; body: BodyLook;
  /** A cor onde o percurso acaba: clara num fundo escuro, e escura num claro. */
  end: string;
  /** O contorno do percurso, quando o fundo pode ser qualquer um. */
  shadow: string | null;
  backdropShade: string;
}

function inkOf(backdrop: PostBackdrop, tint: Tint): Ink {
  const hot = (share: number): string => mix(tint[1], tint[0], 0.35 + share * 0.65);
  switch (backdrop) {
    case 'light': return {
      main: '#121318', soft: 'rgba(18,19,24,0.62)', line: 'rgba(18,19,24,0.14)', tint, end: tint[1], shadow: null, backdropShade: '#F6F4EF',
      body: { skin: '#E4E2DD', idle: '#D0CDC6', worked: hot, glow: null },
    };
    case 'color': return {
      main: '#FFFFFF', soft: 'rgba(255,255,255,0.82)', line: 'rgba(255,255,255,0.28)', tint: ['#FFFFFF', '#FFFFFF'], end: '#FFFFFF', shadow: null, backdropShade: 'rgba(0,0,0,0.35)',
      body: {
        skin: 'rgba(0,0,0,0.2)', idle: 'rgba(0,0,0,0.2)', glow: null,
        worked: (share) => `rgba(255,255,255,${0.45 + share * 0.55})`,
      },
    };
    case 'night': return {
      main: '#FFFFFF', soft: 'rgba(255,255,255,0.66)', line: 'rgba(255,255,255,0.16)', tint, end: mix(tint[0], '#FFFFFF', 0.55), shadow: null, backdropShade: '#07070A',
      body: { skin: '#1B1B22', idle: '#30303A', worked: hot, glow: tint[0] },
    };
    // Por cima de uma fotografia, ou sozinho: tem de se ler sobre qualquer coisa.
    default: return {
      main: '#FFFFFF', soft: 'rgba(255,255,255,0.88)', line: 'rgba(255,255,255,0.34)', tint, end: mix(tint[0], '#FFFFFF', 0.55), shadow: 'rgba(0,0,0,0.55)', backdropShade: 'rgba(0,0,0,0.7)',
      body: { skin: 'rgba(12,12,16,0.62)', idle: 'rgba(255,255,255,0.24)', worked: hot, glow: null },
    };
  }
}

/** Entre duas cores "#RRGGBB". */
function mix(from: string, to: string, share: number): string {
  const part = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16);
  const channels = [1, 3, 5].map((at) => Math.round(part(from, at) + (part(to, at) - part(from, at)) * share));
  return `rgb(${channels.join(',')})`;
}

/* --- O fundo ------------------------------------------------------------------------------ */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawBackdrop(ctx: Ctx, width: number, height: number, backdrop: PostBackdrop, tint: Tint): void {
  if (backdrop === 'none' || backdrop === 'media') return;
  ctx.save();
  if (backdrop === 'color') {
    const fill = ctx.createLinearGradient(0, 0, width, height);
    fill.addColorStop(0, tint[0]);
    fill.addColorStop(1, tint[1]);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    // O texto é branco: o véu garante que se lê também sobre um amarelo.
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = backdrop === 'light' ? '#F6F4EF' : '#07070A';
    ctx.fillRect(0, 0, width, height);
  }
  const glow = (x: number, y: number, radius: number, color: string, alpha: number): void => {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
  };
  if (backdrop === 'night') {
    glow(width * 0.95, height * 0.12, width * 0.95, tint[1], 0.75);
    glow(width * 0.02, height * 0.7, width * 0.8, tint[1], 0.42);
  } else if (backdrop === 'color') {
    glow(width * 0.9, height * 0.05, width, '#FFFFFF', 0.32);
  }
  // Riscos de velocidade, muito ao de leve: dão movimento sem se notarem.
  ctx.globalAlpha = backdrop === 'light' ? 0.05 : 0.07;
  ctx.strokeStyle = backdrop === 'light' ? '#000000' : '#FFFFFF';
  ctx.lineWidth = 2;
  for (let at = -height; at < width; at += 46) {
    ctx.beginPath();
    ctx.moveTo(at, height);
    ctx.lineTo(at + height * 0.42, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/** Uma fotografia ou uma imagem de vídeo, a encher tudo sem se esticar. */
export function drawCover(
  ctx: Ctx, source: CanvasImageSource, from: { width: number; height: number }, width: number, height: number,
): void {
  const scale = Math.max(width / from.width, height / from.height);
  const [w, h] = [from.width * scale, from.height * scale];
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
}

/** O escuro por baixo do texto, para os números se lerem em cima de uma fotografia. */
function veil(ctx: CanvasRenderingContext2D, width: number, height: number, layout: PostLayout): void {
  const bottom = ctx.createLinearGradient(0, height * (layout === 'art' ? 0.3 : 0.45), 0, height);
  bottom.addColorStop(0, 'rgba(0,0,0,0)');
  bottom.addColorStop(0.55, 'rgba(0,0,0,0.5)');
  bottom.addColorStop(1, 'rgba(0,0,0,0.86)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 0, width, height);
  const top = ctx.createLinearGradient(0, 0, 0, height * 0.24);
  top.addColorStop(0, 'rgba(0,0,0,0.5)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, width, height);
}

/* --- As peças ------------------------------------------------------------------------------ */

/** O maior corpo de letra em que o texto cabe. */
function fit(ctx: CanvasRenderingContext2D, value: string, max: number, from: number, to: number, font: (size: number) => string): number {
  ctx.font = font(from);
  const size = Math.min(from, Math.max(to, Math.floor((from * max) / Math.max(1, ctx.measureText(value).width))));
  ctx.font = font(size);
  return size;
}

function clipped(ctx: CanvasRenderingContext2D, value: string, max: number): string {
  if (ctx.measureText(value).width <= max) return value;
  let cut = value;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Um título, no maior corpo em que cabe nas linhas que tem. */
function titleLines(
  ctx: CanvasRenderingContext2D, title: string, max: number, from: number, most = 2,
): { lines: string[]; size: number } {
  const words = title.trim().toLocaleUpperCase(locale()).split(/\s+/);
  for (let size = from; size >= 58; size -= 4) {
    ctx.font = display(size);
    const lines: string[] = [];
    for (const word of words) {
      const next = lines.length > 0 ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length > 0 && ctx.measureText(next).width <= max) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (lines.length <= most && lines.every((line) => ctx.measureText(line).width <= max)) return { lines, size };
  }
  return { lines: [clipped(ctx, words.join(' '), max)], size: 58 };
}

/** Os músculos que couberem, inteiros: um nome a meio não diz nada. */
function namesThatFit(ctx: CanvasRenderingContext2D, names: readonly string[], max: number): string {
  let shown = names.length;
  while (shown > 1 && ctx.measureText(names.slice(0, shown).join(' · ')).width > max) shown -= 1;
  return clipped(ctx, names.slice(0, shown).join(' · '), max);
}

/** O sinal da PACE: o P com a seta a subir. */
function mark(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 250, height / 250);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 21;
  ctx.stroke(new Path2D('M25 72V39a16 16 0 0 1 16-16h85a75 75 0 0 1 0 150H96M25 115v104'));
  ctx.lineWidth = 11;
  ctx.stroke(new Path2D('M27 224 120 117M91 117h29v29'));
  ctx.restore();
}

function header(ctx: CanvasRenderingContext2D, post: Post, ink: Ink, width: number, y: number, pad: number): void {
  mark(ctx, pad - 6, y - 42, 56, ink.main);
  ctx.textAlign = 'left';
  ctx.fillStyle = ink.main;
  ctx.font = display(50);
  ctx.fillText('PACE', pad + 58, y + 4);
  const day = fromKey(post.date);
  if (!day) return;
  ctx.textAlign = 'right';
  ctx.fillStyle = ink.soft;
  ctx.font = text(32);
  ctx.fillText(`${day.getDate()} ${MONTHS_SHORT[day.getMonth()]} ${day.getFullYear()}`, width - pad, y);
  ctx.textAlign = 'left';
}

interface Box { x: number; y: number; width: number; height: number }

/** A linha do percurso. As pontas desvanecem: o princípio e o fim não estão lá. */
function drawRoute(ctx: CanvasRenderingContext2D, post: Post, ink: Ink, box: Box, thick: number): void {
  const route = post.route!;
  const size = Math.min(box.width, box.height);
  const xs = route.map(([x]) => x);
  const ys = route.map(([, y]) => y);
  const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  // Um percurso deitado aproveita a largura, e um de pé a altura.
  const scale = Math.min(box.width / Math.max(w, 1), box.height / Math.max(h, 1), (size * 1.5) / 1000);
  const at = ([x, y]: readonly [number, number]): [number, number] => [
    box.x + box.width / 2 + (x - Math.min(...xs) - w / 2) * scale,
    box.y + box.height / 2 + (y - Math.min(...ys) - h / 2) * scale,
  ];
  const points = route.map(at);
  const line = (upTo = points.length): Path2D => {
    const path = new Path2D();
    path.moveTo(...points[0]!);
    // Cada ponto puxa a curva, e a linha passa a meio caminho: sem bicos do GPS.
    for (let index = 1; index < upTo - 1; index += 1) {
      const [now, next] = [points[index]!, points[index + 1]!];
      path.quadraticCurveTo(now[0], now[1], (now[0] + next[0]) / 2, (now[1] + next[1]) / 2);
    }
    return path;
  };
  const whole = line();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (ink.shadow) {
    ctx.strokeStyle = ink.shadow;
    ctx.lineWidth = thick * 1.9;
    ctx.stroke(whole);
  }
  if (ink.body.glow) {
    ctx.shadowColor = ink.tint[0];
    ctx.shadowBlur = thick * 3.2;
    ctx.strokeStyle = ink.tint[1];
    ctx.lineWidth = thick * 1.5;
    ctx.stroke(whole);
    ctx.shadowBlur = 0;
  }
  const [from, to] = [points[0]!, points[points.length - 1]!];
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]) > size * 0.2;
  const color = far ? ctx.createLinearGradient(...from, ...to)
    : ctx.createLinearGradient(box.x, box.y + box.height, box.x + box.width, box.y);
  color.addColorStop(0, ink.tint[0]);
  color.addColorStop(1, ink.end);
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.stroke(whole);
  for (const [index, point] of [from, to].entries()) {
    ctx.beginPath();
    ctx.arc(point[0], point[1], thick * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = index === 0 ? ink.tint[0] : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = thick * 0.5;
    ctx.strokeStyle = index === 0 ? '#FFFFFF' : ink.tint[1] === '#FFFFFF' ? 'rgba(0,0,0,0.5)' : ink.tint[1];
    ctx.stroke();
  }
  ctx.restore();
}

/** O percurso, o corpo, ou a figura do desporto: o que este treino tiver. */
function drawArt(
  ctx: CanvasRenderingContext2D, post: Post, ink: Ink, box: Box, options: { bodies: 1 | 2; thick: number; art: CanvasImageSource | null },
): void {
  if (post.route) {
    drawRoute(ctx, post, ink, box, options.thick);
    return;
  }
  if (Object.keys(post.muscles).length > 0) {
    const sides = sidesOf(post.muscles).slice(0, options.bodies);
    const crop = cropOf(post.muscles);
    const shape = BODY_WIDTH / (crop[1] - crop[0]);
    const height = Math.min(box.height, box.width / options.bodies / shape);
    const step = height * shape * 1.02;
    sides.forEach((side, index) => {
      drawBody(
        ctx, side, post.muscles,
        box.x + box.width / 2 + (index - (sides.length - 1) / 2) * step, box.y + (box.height - height) / 2, height, ink.body, crop,
      );
    });
    return;
  }
  const size = Math.min(box.width, box.height) * 0.8;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const glyph = glyphOfSport(post.sport);
  if (options.art) ctx.drawImage(options.art, x - size / 2, y - size / 2, size, size);
  else if (glyph.emoji) {
    ctx.save();
    ctx.font = `400 ${size * 0.86}px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph.emoji, x, y);
    ctx.restore();
  }
}

/** Até três números, em colunas, com um traço entre elas. Devolve onde acaba. */
function columns(ctx: CanvasRenderingContext2D, figures: readonly Figure[], ink: Ink, x: number, y: number, width: number): void {
  const shown = figures.slice(0, 3);
  const step = width / Math.max(shown.length, 2);
  shown.forEach((figure, index) => {
    const left = x + index * step;
    if (index > 0) {
      ctx.fillStyle = ink.line;
      ctx.fillRect(left - 26, y - 62, 3, 108);
    }
    const room = step - 44;
    ctx.fillStyle = ink.main;
    const size = fit(ctx, figure.value + (figure.unit ? ` ${figure.unit}` : ''), room, 76, 44, display);
    ctx.fillText(figure.value, left, y);
    if (figure.unit) {
      const from = left + ctx.measureText(`${figure.value} `).width;
      ctx.fillStyle = ink.soft;
      ctx.font = display(Math.round(size * 0.62));
      ctx.fillText(figure.unit, from, y);
    }
    ctx.fillStyle = ink.soft;
    ctx.font = text(30);
    ctx.fillText(clipped(ctx, figure.label, room), left, y + 44);
  });
}

/**
 * O ritmo de cada quilómetro: a barra maior é a do mais rápido, a cheio.
 *
 * O `y` é a linha de baixo. Devolve a altura que ocupou.
 */
function splitBars(
  ctx: CanvasRenderingContext2D, splits: NonNullable<Post['splits']>, ink: Ink, x: number, y: number, width: number, tall: number,
): number {
  const known = splits.filter((split): split is number => split !== null);
  const [fast, slow] = [Math.min(...known), Math.max(...known)];
  const step = Math.min(150, width / splits.length);
  const bar = step - Math.min(14, step * 0.24);
  const floor = y - 36;
  // Com muitos quilómetros os ritmos não cabem todos: fica só o do mais rápido.
  ctx.font = text(26);
  const widest = Math.max(...known.map((split) => ctx.measureText(splitText(split)).width));
  const every = splits.length <= 21 ? 1 : 5;
  const best = splits.indexOf(fast);
  ctx.textAlign = 'center';
  splits.forEach((split, index) => {
    const middle = x + index * step + bar / 2;
    const height = split === null ? 6 : tall * (slow === fast ? 0.8 : 0.35 + 0.65 * ((slow - split) / (slow - fast)));
    ctx.save();
    ctx.globalAlpha = split === null ? 0.35 : index === best ? 1 : 0.45;
    ctx.fillStyle = split === null ? ink.main : ink.tint[0];
    ctx.beginPath();
    ctx.moveTo(middle - bar / 2, floor);
    ctx.arcTo(middle - bar / 2, floor - height, middle, floor - height, Math.min(8, bar / 2, height));
    ctx.arcTo(middle + bar / 2, floor - height, middle + bar / 2, floor, Math.min(8, bar / 2, height));
    ctx.lineTo(middle + bar / 2, floor);
    ctx.fill();
    ctx.restore();
    if (split !== null && (index === best || widest <= step - 4)) {
      ctx.fillStyle = index === best ? ink.main : ink.soft;
      ctx.font = text(26, index === best ? 800 : 600);
      const half = ctx.measureText(splitText(split)).width / 2;
      ctx.fillText(splitText(split), Math.max(x + half, Math.min(x + width - half, middle)), floor - height - 12);
    }
    if (index === 0 || (index + 1) % every === 0) {
      ctx.fillStyle = ink.soft;
      ctx.font = text(24);
      ctx.fillText(String(index + 1), middle, y);
    }
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = ink.soft;
  ctx.font = text(30);
  const title = floor - tall - 56;
  ctx.fillText(t('Ritmo por km'), x, title);
  return y - title + 30;
}

/** O número grande, com a unidade ao lado. */
function hero(ctx: CanvasRenderingContext2D, figure: Figure, ink: Ink, x: number, y: number, max: number, size: number): number {
  const both = figure.value + (figure.unit ? ` ${figure.unit}` : '');
  // A unidade leva um terço do tamanho: mede-se o conjunto como se fosse todo grande, com folga.
  const fitted = Math.min(size, fit(ctx, both, max * (figure.unit ? 1.18 : 1), size, 110, display));
  ctx.font = display(fitted);
  ctx.fillStyle = ink.main;
  ctx.fillText(figure.value, x, y);
  if (figure.unit) {
    const from = x + ctx.measureText(figure.value).width + fitted * 0.1;
    ctx.fillStyle = ink.tint[0];
    ctx.font = display(Math.round(fitted * 0.42));
    ctx.fillText(figure.unit, from, y);
  }
  return fitted;
}

/* --- Tudo junto ------------------------------------------------------------------------------- */

export interface DrawInput {
  post: Post;
  look: PostLook;
  units: Units;
  /** A figura do desporto, quando a casa tem uma. Só se usa sem percurso nem músculos. */
  art?: CanvasImageSource | null;
}

/** O treino, sem fundo. Está aqui tudo o que se lê. */
export function drawOverlay(ctx: CanvasRenderingContext2D, { post, look, units, art = null }: DrawInput): void {
  const [width, height] = FORMATS[look.format];
  const story = look.format === 'story';
  const tint = tintOf(post.sport);
  const ink = inkOf(look.backdrop, tint);
  const pad = 84;
  // O Instagram tapa o cimo e o fundo de uma story com os botões dele.
  const top = story ? 264 : 118;
  const bottom = height - (story ? 330 : 96);
  const figures = figuresOf(post, units);
  const [main, ...rest] = figures;
  const names = muscleNames(post);
  const phrase = heavierThan(post.loadKg);

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  if (look.backdrop === 'media') veil(ctx, width, height, look.layout);
  if (look.backdrop === 'none') {
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 18;
  }
  header(ctx, post, ink, width, top, pad);

  const inner = width - pad * 2;
  if (look.layout === 'number') {
    // O cartaz: o número enche a largura, e o desenho fica por trás dele.
    const { lines, size: letters } = titleLines(ctx, post.title, inner, 104);
    const first = top + 76 + letters * 0.74;
    // As barras leem-se mal com o percurso a passar-lhes por trás.
    const floor = post.splits ? bottom - (rest.length > 0 ? 206 : 46) - (story ? 236 : 208) : bottom;
    ctx.fillStyle = ink.main;
    ctx.font = display(letters);
    lines.forEach((line, index) => ctx.fillText(line, pad, first + index * letters * 0.98));
    if (post.route || names.length > 0) {
      const from = first + (lines.length - 1) * letters * 0.98 + 40;
      drawArt(ctx, post, ink, { x: 40, y: from, width: width - 80, height: Math.min((bottom - from) * 0.68, floor - from) }, { bodies: 2, thick: 20, art });
    }
    let y = bottom - 46;
    if (rest.length > 0) {
      columns(ctx, rest, ink, pad, y, inner);
      y -= 160;
    }
    if (post.splits) y -= splitBars(ctx, post.splits, ink, pad, y, inner, story ? 84 : 56) + 46;
    if (names.length > 0) {
      ctx.fillStyle = ink.soft;
      ctx.font = text(38);
      ctx.fillText(namesThatFit(ctx, names, inner), pad, y);
      y -= 70;
    }
    if (main) {
      const wide = figures[0]!;
      ctx.font = display(420);
      const natural = ctx.measureText(wide.value).width;
      const size = Math.min(story ? 520 : 440, Math.floor((420 * inner) / Math.max(1, natural)));
      // Uma sombra separa o número do desenho que lhe passa por trás.
      ctx.shadowColor = ink.backdropShade;
      ctx.shadowBlur = 36;
      ctx.fillStyle = ink.tint[0];
      ctx.font = display(76);
      ctx.fillText(`${wide.unit ? `${wide.unit.toLocaleUpperCase(locale())} · ` : ''}${wide.label.toLocaleUpperCase(locale())}`, pad, y);
      ctx.fillStyle = ink.main;
      ctx.font = display(size);
      ctx.shadowBlur = 60;
      ctx.fillText(wide.value, pad - size * 0.02, y - 112);
    }
    ctx.restore();
    return;
  }

  // De baixo para cima: o que está em baixo tem sempre lugar, e o desenho fica com o que sobra.
  const corner = look.layout === 'corner';
  // Um corpo inteiro precisa de altura: numa publicação, vai ao lado do texto e não por cima.
  const beside = !corner && !story && !post.route && names.length > 0 && cropOf(post.muscles)[1] - cropOf(post.muscles)[0] === BODY_HEIGHT;
  const hasArt = corner ? post.route !== null || names.length > 0 : true;
  const side = corner && hasArt ? 330 : beside ? 400 : 0;
  let y = bottom - 46;
  if (rest.length > 0) {
    columns(ctx, rest, ink, pad, y, inner);
    y -= 150;
  }
  if (post.splits) y -= splitBars(ctx, post.splits, ink, pad, y, inner, story ? 84 : 56) + 46;
  const floor = y;
  if (phrase && !corner) {
    ctx.fillStyle = ink.soft;
    fit(ctx, phrase, inner - side * 0.9, 38, 24, (size) => text(size, 500));
    ctx.fillText(phrase, pad, y);
    y -= 66;
  }
  if (main) y -= hero(ctx, main, ink, pad - 4, y, inner - side, corner ? 210 : 270) * 0.74 + 26;
  if (names.length > 0) {
    // Letra pequena e de cor não se lê por cima de uma fotografia.
    ctx.fillStyle = ink.shadow ? ink.main : ink.tint[0];
    ctx.font = text(38, 700);
    ctx.fillText(namesThatFit(ctx, names, inner - side), pad, y);
    y -= 62;
  }
  const { lines, size } = titleLines(ctx, post.title, inner - side, corner ? 84 : 104, beside ? 4 : 2);
  ctx.fillStyle = ink.main;
  ctx.font = display(size);
  [...lines].reverse().forEach((line, index) => ctx.fillText(line, pad, y - index * size * 0.98));
  y -= lines.length * size * 0.98;

  if (corner) {
    if (hasArt) {
      const tall = Math.min(post.route ? side : 460, floor - y + 60);
      drawArt(ctx, post, ink, { x: width - pad - side + 40, y: floor - tall + 8, width: side - 30, height: tall }, { bodies: 1, thick: 12, art });
    }
  } else if (beside) {
    drawArt(
      ctx, post, ink, { x: width - pad - side + 30, y: top + 60, width: side, height: floor - top - 40 }, { bodies: 1, thick: 0, art },
    );
  } else {
    const from = top + 54;
    drawArt(ctx, post, ink, { x: pad, y: from, width: inner, height: Math.max(120, y - from - 28) }, { bodies: 2, thick: 18, art });
  }
  ctx.restore();
}

function canvasFor(format: Format): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = FORMATS[format];
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este browser não desenha imagens.');
  return { canvas, ctx };
}

/** Só o treino, transparente: é o que vai por cima de cada imagem de um vídeo. */
export async function overlayCanvas(input: DrawInput): Promise<HTMLCanvasElement> {
  await loadPostFont();
  const { canvas, ctx } = canvasFor(input.look.format);
  drawOverlay(ctx, input);
  return canvas;
}

/** A publicação inteira. Com uma fotografia, ou uma imagem parada de um vídeo, por trás. */
export async function postCanvas(
  input: DrawInput, photo: { source: CanvasImageSource; width: number; height: number } | null,
): Promise<HTMLCanvasElement> {
  await loadPostFont();
  const { canvas, ctx } = canvasFor(input.look.format);
  if (photo && input.look.backdrop === 'media') drawCover(ctx, photo.source, photo, canvas.width, canvas.height);
  else drawBackdrop(ctx, canvas.width, canvas.height, input.look.backdrop, tintOf(input.post.sport));
  drawOverlay(ctx, input);
  return canvas;
}

export function toImage(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('A imagem não foi criada.'))), type, 0.92);
  });
}

/** O que se lê em voz alta no lugar da imagem. */
export function describe(post: Post, units: Units): string {
  return [
    post.title,
    ...figuresOf(post, units).map((figure) => `${figure.label}: ${figure.value} ${figure.unit}`.trim()),
    post.splits ? `${t('Ritmo por km')}: ${post.splits.map((split) => (split === null ? '—' : splitText(split))).join(', ')}` : null,
    muscleNames(post, 10).length > 0 ? t('Músculos: {0}', muscleNames(post, 10).join(', ')) : null,
  ].filter(Boolean).join('. ');
}
