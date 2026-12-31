/**
 * O corpo, de frente e de costas, com os músculos por zonas.
 *
 * Desenhado à mão, e só metade: a outra é o espelho. Cada forma são os pontos por
 * onde a linha passa, e a curva entre eles é calculada. É um corpo sem género e
 * sem cara, porque é o de toda a gente.
 */

import type { Zone } from '../../domain/moves/rig';

type Shape = ReadonlyArray<readonly [number, number]>;
interface Muscle { zone: Zone | null; shape: Shape }

/** O tamanho da tela de cada corpo. O meio está em x = 100. */
export const BODY_WIDTH = 200;
export const BODY_HEIGHT = 430;

/** O contorno do lado direito, do pescoço ao meio das pernas. */
const OUTLINE: Shape = [
  [100, 44], [109, 47], [110, 60], [122, 68], [141, 73], [155, 82], [161, 100], [165, 124], [168, 148],
  [175, 172], [177, 198], [175, 218], [180, 234], [176, 251], [168, 253], [164, 238], [163, 219],
  [157, 194], [151, 164], [147, 138], [143, 118], [140, 138], [133, 162], [131, 182], [137, 206],
  [142, 236], [143, 268], [138, 300], [134, 322], [138, 346], [135, 374], [127, 402], [131, 418],
  [122, 425], [111, 420], [113, 402], [109, 366], [110, 332], [108, 300], [104, 262], [100, 234],
];

const ARM_LOW: Muscle = {
  zone: null, shape: [[154, 162], [165, 156], [173, 176], [174, 200], [169, 212], [161, 194]],
};
const SHOULDER: Muscle = {
  zone: 'shoulders', shape: [[139, 77], [151, 82], [159, 95], [160, 109], [151, 109], [143, 99]],
};

const FRONT: readonly Muscle[] = [
  { zone: null, shape: [[104, 60], [111, 63], [130, 73], [116, 76], [103, 74]] },
  { zone: 'chest', shape: [[102, 81], [118, 78], [135, 83], [141, 97], [135, 109], [119, 115], [102, 111]] },
  SHOULDER,
  { zone: 'biceps', shape: [[147, 113], [158, 113], [163, 129], [163, 147], [154, 152], [149, 135]] },
  ARM_LOW,
  { zone: 'core', shape: [[102, 117], [115, 119], [116, 132], [102, 131]] },
  { zone: 'core', shape: [[102, 134], [116, 135], [116, 148], [102, 147]] },
  { zone: 'core', shape: [[102, 150], [116, 151], [115, 165], [102, 165]] },
  { zone: 'core', shape: [[102, 168], [115, 168], [113, 190], [102, 208]] },
  { zone: 'core', shape: [[120, 119], [138, 112], [136, 138], [129, 162], [128, 182], [119, 186], [119, 150]] },
  { zone: 'quads', shape: [[107, 236], [120, 214], [123, 244], [122, 282], [116, 306], [110, 290]] },
  { zone: 'quads', shape: [[126, 206], [136, 212], [140, 240], [140, 270], [133, 306], [125, 302], [127, 256]] },
  { zone: 'calves', shape: [[124, 332], [134, 334], [135, 356], [129, 386], [124, 372]] },
  { zone: 'calves', shape: [[112, 334], [120, 334], [120, 370], [117, 390], [112, 360]] },
];

const BACK: readonly Muscle[] = [
  { zone: 'back', shape: [[102, 56], [109, 62], [132, 74], [121, 90], [102, 126]] },
  SHOULDER,
  { zone: 'triceps', shape: [[146, 113], [158, 112], [164, 130], [163, 148], [154, 152], [149, 136]] },
  ARM_LOW,
  { zone: 'back', shape: [[109, 118], [124, 94], [140, 98], [142, 116], [137, 138], [127, 160], [116, 156], [108, 140]] },
  { zone: 'back', shape: [[102, 134], [107, 146], [117, 162], [120, 180], [102, 188]] },
  { zone: 'glutes', shape: [[102, 196], [121, 187], [135, 201], [140, 222], [126, 236], [104, 232]] },
  { zone: 'hams', shape: [[105, 240], [120, 242], [122, 272], [121, 306], [112, 310], [107, 276]] },
  { zone: 'hams', shape: [[124, 242], [141, 234], [141, 268], [136, 306], [125, 306], [125, 272]] },
  { zone: 'calves', shape: [[111, 324], [121, 328], [122, 356], [116, 370], [110, 352]] },
  { zone: 'calves', shape: [[124, 328], [134, 324], [138, 346], [134, 366], [125, 358]] },
];

const mirror = (shape: Shape): Shape => shape.map(([x, y]) => [BODY_WIDTH - x, y] as const);

/** Uma linha fechada que passa por todos os pontos, sem bicos. */
function smooth(path: Path2D, shape: Shape, tension = 0.5): void {
  const at = (index: number): readonly [number, number] => shape[(index + shape.length) % shape.length]!;
  path.moveTo(...at(0));
  for (let i = 0; i < shape.length; i += 1) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const k = tension / 3;
    path.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k,
      p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k,
      p2[0], p2[1],
    );
  }
  path.closePath();
}

function outline(): Path2D {
  const path = new Path2D();
  // As duas metades juntas numa linha só, para o meio não ficar com um risco.
  smooth(path, [...OUTLINE, ...[...mirror(OUTLINE)].reverse().slice(1, -1)], 0.62);
  path.moveTo(117, 27);
  path.ellipse(100, 27, 16.5, 21, 0, 0, Math.PI * 2);
  return path;
}

export type BodySide = 'front' | 'back';

export interface BodyLook {
  /** O corpo por trás dos músculos. */
  skin: string;
  /** Um músculo que não trabalhou. */
  idle: string;
  /** A cor de um músculo, de 0 a 1 conforme o que trabalhou. */
  worked: (share: number) => string;
  glow: string | null;
}

/** Que lado mostra melhor o que se treinou. */
export function sidesOf(muscles: Partial<Record<Zone, number>>): readonly BodySide[] {
  const seen = (list: readonly Muscle[]): number => {
    const zones = new Set(list.map((muscle) => muscle.zone).filter((zone): zone is Zone => zone !== null));
    return [...zones].reduce((sum, zone) => sum + (muscles[zone] ?? 0), 0);
  };
  return seen(BACK) > seen(FRONT) * 1.15 ? ['back', 'front'] : ['front', 'back'];
}

const LOWER: ReadonlySet<Zone> = new Set<Zone>(['glutes', 'quads', 'hams', 'calves']);

/** De onde a onde se mostra o corpo. Quem só treinou pernas não precisa de ver a cabeça. */
export function cropOf(muscles: Partial<Record<Zone, number>>): readonly [number, number] {
  const zones = Object.keys(muscles) as Zone[];
  if (zones.length === 0) return [0, BODY_HEIGHT];
  if (zones.every((zone) => LOWER.has(zone))) return [150, BODY_HEIGHT];
  if (zones.every((zone) => !LOWER.has(zone))) return [0, 236];
  return [0, BODY_HEIGHT];
}

/** Desenha um corpo, ou uma parte dele, com o cimo ao meio de (x, y). Uma parte acaba a desvanecer. */
export function drawBody(
  ctx: CanvasRenderingContext2D, side: BodySide, muscles: Partial<Record<Zone, number>>,
  x: number, y: number, height: number, look: BodyLook, crop: readonly [number, number] = [0, BODY_HEIGHT],
): void {
  const [from, to] = crop;
  const scale = height / (to - from);
  // À parte, com folga para o brilho: o corte desvanece o corpo e não o que está por trás.
  const room = 24;
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil((BODY_WIDTH + room * 2) * scale);
  sheet.height = Math.ceil((to - from + room * 2) * scale);
  const paper = sheet.getContext('2d');
  if (!paper) return;
  paper.scale(scale, scale);
  paper.translate(room, room - from);
  paint(paper, side, muscles, look, scale);
  paper.globalCompositeOperation = 'destination-in';
  const fade = paper.createLinearGradient(0, from - room, 0, to + room);
  const length = to - from + room * 2;
  fade.addColorStop(0, from > 0 ? 'rgba(0,0,0,0)' : '#000');
  if (from > 0) fade.addColorStop((room + 34) / length, '#000');
  if (to < BODY_HEIGHT) fade.addColorStop((length - room - 40) / length, '#000');
  fade.addColorStop(1, to < BODY_HEIGHT ? 'rgba(0,0,0,0)' : '#000');
  paper.fillStyle = fade;
  paper.fillRect(-room, from - room, BODY_WIDTH + room * 2, length);
  ctx.drawImage(sheet, x - sheet.width / 2, y - room * scale);
}

function paint(
  ctx: CanvasRenderingContext2D, side: BodySide, muscles: Partial<Record<Zone, number>>, look: BodyLook, scale: number,
): void {
  ctx.fillStyle = look.skin;
  ctx.fill(outline());
  for (const lit of [false, true]) {
    for (const { zone, shape } of side === 'front' ? FRONT : BACK) {
      const share = zone ? muscles[zone] ?? 0 : 0;
      if (share > 0 !== lit) continue;
      const path = new Path2D();
      smooth(path, shape);
      smooth(path, mirror(shape));
      ctx.fillStyle = lit ? look.worked(share) : look.idle;
      ctx.shadowColor = lit && look.glow ? look.glow : 'transparent';
      ctx.shadowBlur = lit && look.glow ? 16 * share * scale : 0;
      ctx.fill(path);
    }
  }
}
