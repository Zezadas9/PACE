/**
 * PACE — o boneco que mostra os exercícios.
 *
 * Um exercício são duas ou três poses e o tempo entre elas; tudo o resto é
 * calculado. As poses dizem onde está a anca, quanto o tronco inclina e onde
 * estão mãos e pés — os joelhos e os cotovelos saem daí, com o comprimento dos
 * ossos sempre igual. É o que faz um agachamento parecer um agachamento em vez
 * de um desenho a esticar.
 *
 * Desenhado, e não filmado, por três razões: funciona sem rede, pesa menos do
 * que uma fotografia, e não depende de imagens de ninguém.
 */

export type Point = readonly [number, number];

/** Um braço ou uma perna: por ângulos, ou pelo sítio onde a mão ou o pé está. */
export type Limb =
  /** Graus dos dois ossos. 0 é para baixo, 90 para a frente, 180 para cima. */
  | { a: readonly [number, number] }
  /** O ponto, e para que lado dobra: 1 para a frente, -1 para trás. */
  | { p: Point; b: 1 | -1 };

export interface Pose {
  hip: Point;
  /** Inclinação do tronco: 0 direito, 90 deitado para a frente, -90 para trás. */
  lean: number;
  /** Quanto a cabeça roda além do tronco. */
  neck?: number;
  /** Costas arredondadas (positivo) ou arqueadas (negativo). */
  arch?: number;
  /** Ombros encolhidos. */
  rise?: number;
  /** O de cá e o de lá. Um só vale para os dois. */
  arms: readonly [Limb, Limb?];
  legs: readonly [Limb, Limb?];
  /** Para onde aponta o pé: 0 assente, positivo com o calcanhar levantado. */
  foot?: readonly [number, number?];
  /** Uma bola solta, quando ela anda sozinha. */
  ball?: Point;
  /** A corda de saltar: -1 por cima da cabeça, 1 por baixo dos pés. */
  rope?: number;
}

export type Zone = 'chest' | 'back' | 'core' | 'glutes' | 'quads' | 'hams' | 'calves'
  | 'shoulders' | 'biceps' | 'triceps';

export type Held = 'barbell' | 'dumbbell' | 'kettlebell' | 'racket' | 'ball' | 'frontbar';

export type Prop =
  /** Na mão, nos ombros, na anca ou nos pés; anda com o corpo. */
  | { kind: 'held'; what: Held; at: 'hands' | 'near' | 'back' | 'hip' }
  | { kind: 'platform' }
  /** Um cabo entre um ponto fixo e a mão. */
  | { kind: 'cable'; from: Point }
  /** O que está parado no sítio. */
  | { kind: 'box'; x: number; y: number; w: number; h: number; tilt?: number }
  | { kind: 'line'; from: Point; to: Point };

export interface Figure {
  view?: 'side' | 'front';
  poses: readonly Pose[];
  /** Milissegundos de cada pose até à seguinte; a última volta à primeira. */
  ms: readonly number[];
  /** A pose que melhor explica o exercício, para quando está parado. */
  key: number;
  zones: readonly Zone[];
  props?: readonly Prop[];
  /** Movimento contínuo, sem abrandar em cada pose: correr, pedalar. */
  steady?: boolean;
}

const TORSO = 46;
const NECK = 19.5;
const HEAD = 10.5;
const UPPER_ARM = 25;
const FOREARM = 23;
const THIGH = 37;
const SHIN = 37;
const FOOT = 13;
export const FLOOR = 180;
const AXIS = 120;

const rad = (deg: number): number => (deg * Math.PI) / 180;
const dirOf = (deg: number): Point => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const add = (p: Point, d: Point, k: number): Point => [p[0] + d[0] * k, p[1] + d[1] * k];
const mirror = (p: Point): Point => [2 * AXIS - p[0], p[1]];

/** Onde ficam o joelho (ou o cotovelo) e a ponta. */
export function solveLimb(from: Point, limb: Limb, l1: number, l2: number): [Point, Point] {
  if ('a' in limb) {
    const joint = add(from, dirOf(limb.a[0]), l1);
    return [joint, add(joint, dirOf(limb.a[1]), l2)];
  }
  const dx = limb.p[0] - from[0];
  const dy = limb.p[1] - from[1];
  const real = Math.hypot(dx, dy) || 0.001;
  // Um ponto fora do alcance fica no fim do alcance: os ossos não esticam.
  const reach = Math.min(real, l1 + l2 - 0.05);
  const u: Point = [dx / real, dy / real];
  const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * limb.b;
  const joint: Point = [
    from[0] + u[0] * along + u[1] * out,
    from[1] + u[1] * along - u[0] * out,
  ];
  return [joint, add(from, u, reach)];
}

/* --- Entre duas poses ------------------------------------------------------------- */

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

function mixLimb(a: Limb, b: Limb, t: number): Limb {
  if ('a' in a && 'a' in b) return { a: [mix(a.a[0], b.a[0], t), mix(a.a[1], b.a[1], t)] };
  if ('p' in a && 'p' in b) return { p: mixPoint(a.p, b.p, t), b: a.b };
  return t < 0.5 ? a : b;
}

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const pair = (x: Pose['arms'], y: Pose['arms']): Pose['arms'] =>
    [mixLimb(x[0], y[0], t), mixLimb(x[1] ?? x[0], y[1] ?? y[0], t)];
  const af = a.foot ?? [0];
  const bf = b.foot ?? [0];
  return {
    hip: mixPoint(a.hip, b.hip, t),
    lean: mix(a.lean, b.lean, t),
    neck: mix(a.neck ?? 0, b.neck ?? 0, t),
    arch: mix(a.arch ?? 0, b.arch ?? 0, t),
    rise: mix(a.rise ?? 0, b.rise ?? 0, t),
    arms: pair(a.arms, b.arms),
    legs: pair(a.legs, b.legs),
    foot: [mix(af[0], bf[0], t), mix(af[1] ?? af[0], bf[1] ?? bf[0], t)],
    ball: a.ball && b.ball ? mixPoint(a.ball, b.ball, t) : a.ball,
    rope: a.rope != null && b.rope != null ? mix(a.rope, b.rope, t) : a.rope,
  };
}

export const cycleMs = (figure: Figure): number => figure.ms.reduce((sum, ms) => sum + ms, 0);

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

/** A pose ao fim de `elapsed` milissegundos, a repetir sem fim. */
export function poseAt(figure: Figure, elapsed: number): Pose {
  let left = elapsed % cycleMs(figure);
  for (let index = 0; index < figure.poses.length; index += 1) {
    const span = figure.ms[index] ?? 0;
    if (left < span) {
      const from = figure.poses[index]!;
      const to = figure.poses[(index + 1) % figure.poses.length]!;
      const t = left / span;
      return mixPose(from, to, figure.steady ? t : ease(t));
    }
    left -= span;
  }
  return figure.poses[0]!;
}

/* --- Do esqueleto ao desenho ------------------------------------------------------- */

export type Tone = 'far' | 'body' | 'shirt' | 'shorts' | 'farShorts' | 'shoe' | 'farShoe'
  | 'work' | 'gear' | 'gearSoft' | 'wire' | 'ball';

export interface Shape { d: string; tone: Tone; line?: number }

const n = (value: number): string => String(Math.round(value * 10) / 10);

/** Um membro: mais grosso onde nasce, mais fino onde acaba. */
export function capsule(a: Point, ra: number, b: Point, rb: number): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (length <= Math.abs(ra - rb) + 0.01) return disc(ra >= rb ? a : b, Math.max(ra, rb));
  const angle = Math.atan2(dy, dx);
  const spread = Math.acos((ra - rb) / length);
  const at = (p: Point, r: number, t: number): string =>
    `${n(p[0] + r * Math.cos(t))} ${n(p[1] + r * Math.sin(t))}`;
  return `M${at(a, ra, angle + spread)}`
    + `A${n(ra)} ${n(ra)} 0 1 1 ${at(a, ra, angle - spread)}`
    + `L${at(b, rb, angle - spread)}`
    + `A${n(rb)} ${n(rb)} 0 0 1 ${at(b, rb, angle + spread)}Z`;
}

export function disc(c: Point, r: number): string {
  return `M${n(c[0] - r)} ${n(c[1])}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0`
    + `a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
}

function rect(c: Point, w: number, h: number, deg: number): string {
  const cos = Math.cos(rad(deg));
  const sin = Math.sin(rad(deg));
  const corner = (x: number, y: number): string =>
    `${n(c[0] + x * cos - y * sin)} ${n(c[1] + x * sin + y * cos)}`;
  return `M${corner(-w / 2, -h / 2)}L${corner(w / 2, -h / 2)}L${corner(w / 2, h / 2)}L${corner(-w / 2, h / 2)}Z`;
}

const between = (a: Point, b: Point, t: number): Point => mixPoint(a, b, t);

/** O lado da frente de um osso: a barriga da perna fica atrás, a coxa à frente. */
function front(a: Point, b: Point): Point {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
}

interface Side { root: Point; joint: Point; end: Point }

function held(what: Held, at: Point, along: Point, other: Point | null): Shape[] {
  const angle = (Math.atan2(along[1], along[0]) * 180) / Math.PI;
  switch (what) {
    case 'barbell': return [
      { d: disc(at, 17), tone: 'gear' }, { d: disc(at, 10.5), tone: 'gearSoft' },
      { d: disc(at, 3.2), tone: 'gear' },
    ];
    case 'dumbbell': return [
      { d: rect(at, 20, 3.4, angle + 90), tone: 'gearSoft' },
      { d: rect(add(at, dirOf(-angle), 8.5), 5.5, 12, angle + 90), tone: 'gear' },
      { d: rect(add(at, dirOf(-angle), -8.5), 5.5, 12, angle + 90), tone: 'gear' },
    ];
    case 'kettlebell': return [
      { d: disc(add(at, along, 7), 6), tone: 'gearSoft', line: 3 },
      { d: disc(add(at, along, 16), 10), tone: 'gear' },
    ];
    case 'racket': return [
      { d: capsule(at, 1.8, add(at, along, 15), 1.6), tone: 'gear' },
      { d: disc(add(at, along, 27), 11.5), tone: 'gear', line: 3 },
    ];
    case 'ball': return [{ d: disc(add(at, along, 9), 10), tone: 'ball' }];
    case 'frontbar': {
      if (!other) return [];
      const left: Point = [Math.min(at[0], other[0]) - 22, (at[1] + other[1]) / 2];
      const right: Point = [Math.max(at[0], other[0]) + 22, (at[1] + other[1]) / 2];
      return [
        { d: capsule(left, 1.7, right, 1.7), tone: 'gearSoft' },
        { d: rect(add(left, [1, 0], 4), 5, 26, 0), tone: 'gear' },
        { d: rect(add(right, [1, 0], -4), 5, 26, 0), tone: 'gear' },
      ];
    }
    default: return [];
  }
}

/** O que está parado fica atrás de tudo. */
export function scenery(figure: Figure): Shape[] {
  return (figure.props ?? []).flatMap((prop): Shape[] => {
    if (prop.kind === 'box') {
      return [{
        d: rect([prop.x + prop.w / 2, prop.y + prop.h / 2], prop.w, prop.h, prop.tilt ?? 0),
        tone: 'gearSoft',
      }];
    }
    if (prop.kind === 'line') return [{ d: capsule(prop.from, 2.4, prop.to, 2.4), tone: 'gear' }];
    return [];
  });
}

/**
 * As formas do boneco numa pose, de trás para a frente.
 *
 * Sempre as mesmas e pela mesma ordem para uma figura: é o que deixa a animação
 * mudar só o traço de cada uma, sem voltar a montar nada.
 */
export function drawPose(figure: Figure, pose: Pose): Shape[] {
  const frontal = figure.view === 'front';
  const spine: Point = [Math.sin(rad(pose.lean)), -Math.cos(rad(pose.lean))];
  const rise = pose.rise ?? 0;
  const shoulder = add(pose.hip, spine, TORSO + rise);
  const tilt = pose.lean + (pose.neck ?? 0);
  const head = add(shoulder, [Math.sin(rad(tilt)), -Math.cos(rad(tilt))], NECK - rise);

  const nearArm = pose.arms[0];
  const farArm = pose.arms[1] ?? nearArm;
  const nearLeg = pose.legs[0];
  const farLeg = pose.legs[1] ?? nearLeg;
  const feet = pose.foot ?? [0];

  // De frente, o segundo membro é o espelho do primeiro.
  const limb = (root: Point, value: Limb, l1: number, l2: number, flip: boolean): Side => {
    if (!flip) {
      const [joint, end] = solveLimb(root, value, l1, l2);
      return { root, joint, end };
    }
    const [joint, end] = solveLimb(mirror(root), value, l1, l2);
    return { root, joint: mirror(joint), end: mirror(end) };
  };
  const wide = frontal ? 14 : 0;
  const hips = frontal ? 7.5 : 0;
  const armA = limb([shoulder[0] + wide, shoulder[1] + (frontal ? 4 : 2)], nearArm, UPPER_ARM, FOREARM, false);
  const armB = limb([shoulder[0] - wide, shoulder[1] + (frontal ? 4 : 2)], farArm, UPPER_ARM, FOREARM, frontal);
  const legA = limb([pose.hip[0] + hips, pose.hip[1]], nearLeg, THIGH, SHIN, false);
  const legB = limb([pose.hip[0] - hips, pose.hip[1]], farLeg, THIGH, SHIN, frontal);

  const works = (zone: Zone): boolean => figure.zones.includes(zone);
  const shapes: Shape[] = [];

  const foot = (leg: Side, deg: number, tone: Tone, outward: 1 | -1): void => {
    const toe: Point = frontal
      ? [leg.end[0] + 5 * outward, leg.end[1] + 3]
      : add(leg.end, [Math.cos(rad(deg)), Math.sin(rad(deg))], FOOT);
    shapes.push({ d: capsule(leg.end, 4.6, toe, 3.6), tone });
  };
  const leg = (side: Side, deg: number, near: boolean, outward: 1 | -1): void => {
    const body: Tone = near ? 'body' : 'far';
    foot(side, deg, near ? 'shoe' : 'farShoe', outward);
    shapes.push({ d: capsule(side.joint, 6, side.end, 4), tone: body });
    if (works('calves')) {
      const back = front(side.joint, side.end);
      const off = frontal ? 0 : -2.2;
      shapes.push({
        d: capsule(add(between(side.joint, side.end, 0.16), back, off), 3.8,
          add(between(side.joint, side.end, 0.6), back, off * 0.5), 2.4),
        tone: near ? 'work' : body,
      });
    }
    shapes.push({ d: capsule(side.root, 8.6, side.joint, 6.2), tone: body });
    shapes.push({
      d: capsule(side.root, 9.4, between(side.root, side.joint, 0.55), 8.4),
      tone: near ? 'shorts' : 'farShorts',
    });
    if (works('quads') || works('hams')) {
      const forward = front(side.root, side.joint);
      const off = frontal ? 0 : works('quads') ? 3.2 : -3.2;
      shapes.push({
        d: capsule(add(between(side.root, side.joint, 0.24), forward, off), 4.6,
          add(between(side.root, side.joint, 0.86), forward, off * 0.7), 3.2),
        tone: near || frontal ? 'work' : 'farShorts',
      });
    }
  };
  const arm = (side: Side, near: boolean): void => {
    const body: Tone = near ? 'body' : 'far';
    shapes.push({ d: capsule(side.root, 6.4, side.joint, 4.6), tone: body });
    if (works('biceps') || works('triceps')) {
      const forward = front(side.root, side.joint);
      const off = works('biceps') ? 1.8 : -1.8;
      shapes.push({
        d: capsule(add(between(side.root, side.joint, 0.3), forward, off), 3.6,
          add(between(side.root, side.joint, 0.8), forward, off), 3),
        tone: near || frontal ? 'work' : body,
      });
    }
    shapes.push({ d: capsule(side.joint, 4.5, side.end, 3.2), tone: body });
    shapes.push({ d: disc(side.end, 4), tone: body });
    if (works('shoulders')) {
      shapes.push({ d: disc(side.root, 6.6), tone: near || frontal ? 'work' : body });
    }
  };
  const gear = (which: 'far' | 'near'): void => {
    for (const prop of figure.props ?? []) {
      if (prop.kind === 'cable' && which === 'near') {
        shapes.push({ d: capsule(prop.from, 0.8, armA.end, 0.8), tone: 'wire' });
      }
      if (prop.kind === 'platform' && which === 'near') {
        const push = dirOf(0);
        const out = add(legA.end, [0.8, -0.6], 9);
        shapes.push({ d: rect(out, 5, 44, -37 + push[0]), tone: 'gear' });
      }
      if (prop.kind !== 'held') continue;
      const far = prop.at === 'hands' && prop.what !== 'barbell' && prop.what !== 'frontbar';
      if (which === 'far') {
        if (far) shapes.push(...held(prop.what, armB.end, unit(armB.joint, armB.end), null));
        continue;
      }
      if (prop.at === 'hands' || prop.at === 'near') {
        shapes.push(...held(prop.what, armA.end, unit(armA.joint, armA.end), armB.end));
      } else if (prop.at === 'back') {
        const behind: Point = [spine[1], -spine[0]];
        shapes.push(...held(prop.what, add(add(shoulder, spine, 5), behind, 9), [0, 1], null));
      } else {
        const ahead: Point = [-spine[1], spine[0]];
        shapes.push(...held(prop.what, add(pose.hip, ahead, 13), [0, 1], null));
      }
    }
  };

  const ahead: Point = [-spine[1], spine[0]];
  const middle = add(between(pose.hip, shoulder, 0.5), ahead, -(pose.arch ?? 0));

  arm(armB, false);
  gear('far');
  leg(legB, feet[1] ?? feet[0], false, -1);
  shapes.push({ d: capsule(shoulder, 5, head, 5), tone: 'body' });
  if (frontal) {
    const top = shoulder[1] + 2;
    shapes.push({
      d: `M${n(shoulder[0] - 15)} ${n(top + 1)}Q${n(shoulder[0])} ${n(top - 7)} ${n(shoulder[0] + 15)} ${n(top + 1)}`
        + `L${n(pose.hip[0] + 11)} ${n(pose.hip[1] - 2)}Q${n(pose.hip[0])} ${n(pose.hip[1] + 7)} ${n(pose.hip[0] - 11)} ${n(pose.hip[1] - 2)}Z`,
      tone: 'shirt',
    });
  } else {
    shapes.push({ d: capsule(pose.hip, 10, middle, 11), tone: 'shirt' });
    shapes.push({ d: capsule(middle, 11, shoulder, 10.5), tone: 'shirt' });
  }
  const patch = (from: number, to: number, off: number, ra: number, rb: number): void => {
    if (frontal) return;
    const a = from < 0.5 ? between(pose.hip, middle, from * 2) : between(middle, shoulder, from * 2 - 1);
    const b = to < 0.5 ? between(pose.hip, middle, to * 2) : between(middle, shoulder, to * 2 - 1);
    shapes.push({ d: capsule(add(a, ahead, off), ra, add(b, ahead, off), rb), tone: 'work' });
  };
  if (works('chest')) {
    if (frontal) {
      shapes.push({ d: capsule([shoulder[0] + 4, shoulder[1] + 13], 5, [shoulder[0] + 9, shoulder[1] + 11], 4), tone: 'work' });
      shapes.push({ d: capsule([shoulder[0] - 4, shoulder[1] + 13], 5, [shoulder[0] - 9, shoulder[1] + 11], 4), tone: 'work' });
    } else patch(0.66, 0.92, 5.4, 4.6, 4.2);
  }
  if (works('back')) {
    if (frontal) {
      shapes.push({ d: capsule([shoulder[0] + 9, shoulder[1] + 12], 4.4, [shoulder[0] + 5, shoulder[1] + 28], 2.6), tone: 'work' });
      shapes.push({ d: capsule([shoulder[0] - 9, shoulder[1] + 12], 4.4, [shoulder[0] - 5, shoulder[1] + 28], 2.6), tone: 'work' });
    } else patch(0.42, 0.9, -5.6, 3.6, 4.6);
  }
  if (works('core')) {
    if (frontal) shapes.push({ d: capsule([shoulder[0], shoulder[1] + 24], 5, [pose.hip[0], pose.hip[1] - 8], 4.4), tone: 'work' });
    else patch(0.16, 0.56, 5.4, 4, 4.4);
  }
  shapes.push({ d: disc(head, HEAD), tone: 'body' });
  if (!frontal) {
    const face: Point = [Math.cos(rad(tilt)), Math.sin(rad(tilt))];
    shapes.push({ d: disc(add(head, face, HEAD - 0.6), 2.3), tone: 'body' });
  }
  if (frontal) {
    // De frente os dois lados contam o mesmo: nenhum fica na sombra.
    leg(legA, feet[0], true, 1);
    gear('near');
    arm(armA, true);
    return shapes.map((shape) => (shape.tone === 'far' ? { ...shape, tone: 'body' as const }
      : shape.tone === 'farShorts' ? { ...shape, tone: 'shorts' as const }
        : shape.tone === 'farShoe' ? { ...shape, tone: 'shoe' as const } : shape));
  }
  leg(legA, feet[0], true, 1);
  if (works('glutes')) {
    shapes.push({ d: disc(add(add(pose.hip, ahead, -4.4), spine, -1), 6.2), tone: 'work' });
  }
  if (pose.rope != null) {
    const y = pose.rope > 0 ? mix(armA.end[1], FLOOR + 34, pose.rope) : mix(armA.end[1], -64, -pose.rope);
    const bulge = 46 * (1 - Math.abs(pose.rope) * 0.55);
    shapes.push({
      d: `M${n(armA.end[0])} ${n(armA.end[1])}Q${n(armA.end[0] + bulge)} ${n(y)} ${n(pose.hip[0])} ${n(mix(armA.end[1], y, 0.56))}`,
      tone: 'gear', line: 2.4,
    });
  }
  gear('near');
  arm(armA, true);
  if (pose.ball) shapes.push({ d: disc(pose.ball, 10), tone: 'ball' });
  return shapes;
}

function unit(a: Point, b: Point): Point {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
}

/* --- Atalhos para escrever poses ----------------------------------------------------- */

export const A = (upper: number, lower: number): Limb => ({ a: [upper, lower] });
/** Uma perna pelo sítio do pé: o joelho dobra para a frente. */
export const L = (x: number, y: number): Limb => ({ p: [x, y], b: 1 });
/** Um braço pelo sítio da mão: o cotovelo dobra para trás. */
export const H = (x: number, y: number, b: 1 | -1 = -1): Limb => ({ p: [x, y], b });

/** O corpo em linha reta dos pés aos ombros: prancha e flexões. */
export function straight(ankle: Point, shoulder: Point): Pick<Pose, 'hip' | 'lean' | 'legs' | 'foot'> {
  const dx = shoulder[0] - ankle[0];
  const dy = shoulder[1] - ankle[1];
  const length = Math.hypot(dx, dy);
  const u: Point = [dx / length, dy / length];
  const hip = add(shoulder, u, -TORSO);
  return {
    hip,
    lean: (Math.atan2(u[0], -u[1]) * 180) / Math.PI,
    legs: [{ p: ankle, b: 1 }],
    foot: [62],
  };
}
