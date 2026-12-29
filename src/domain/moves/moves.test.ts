import { describe, expect, it } from 'vitest';
import { MOVES, moveFor, wantsLoad } from './catalog';
import { cycleMs, drawPose, poseAt, solveLimb } from './rig';

const idOf = (name: string, bodyweight = false): string | null =>
  moveFor(name, bodyweight)?.id ?? null;

describe('que figura leva cada exercício', () => {
  it.each([
    ['Agachamento', 'squat'],
    ['Agachamento búlgaro', 'bulgarian'],
    ['Agachamento com salto', 'jump-squat'],
    ['Agachamento goblet', 'goblet'],
    ['Afundos alternados', 'lunge'],
    ['Lunge lateral', 'side-lunge'],
    ['Peso morto', 'deadlift'],
    ['Peso morto romeno', 'romanian'],
    ['Supino plano com barra', 'bench-press'],
    ['Supino inclinado', 'incline-press'],
    ['Flexões', 'push-up'],
    ['Flexões com joelhos no chão', 'knee-push-up'],
    ['Flexão de pernas', 'leg-curl'],
    ['Extensão de pernas', 'leg-extension'],
    ['Elevações', 'pull-up'],
    ['Elevações na barra', 'pull-up'],
    ['Elevações laterais', 'lateral-raise'],
    ['Elevações frontais', 'front-raise'],
    ['Elevação de pernas', 'leg-raise'],
    ['Elevação de calcanhares', 'calf'],
    ['Elevação pélvica', 'bridge'],
    ['Remada curvada', 'row'],
    ['Remada sentada na polia', 'seated-row'],
    ['Puxada alta', 'pulldown'],
    ['Press militar', 'press'],
    ['Leg press', 'leg-press'],
    ['Curl de bíceps', 'curl'],
    ['Tríceps na polia', 'pushdown'],
    ['Tríceps testa', 'skullcrusher'],
    ['Fundos no banco', 'bench-dip'],
    ['Prancha', 'plank'],
    ['Prancha lateral', 'side-plank'],
    ['Abdominais', 'crunch'],
    ['Abdominais bicicleta', 'bicycle'],
    ['Corrida no lugar', 'high-knees'],
    ['Corrida leve', 'run'],
    ['Saltar à corda', 'rope'],
    ['Jumping jacks', 'jumping-jack'],
    ['Serviço', 'serve'],
    ['Direita cruzada', 'forehand'],
    ['Drible com mudança de mão', 'dribble'],
    ['Passe contra a parede', 'kick'],
    ['Alongamento de quadríceps', 'quad-stretch'],
    ['Alongamento dos isquiotibiais', 'forward-fold'],
  ])('%s', (name, id) => expect(idOf(name)).toBe(id));

  it.each([
    'Remada alta', 'Passe de peito', 'Avaliação', 'Aquecimento geral', 'Indicação',
  ])('%s não tem figura, e não inventa uma', (name) => expect(idOf(name)).toBeNull());

  it('sabe quais pedem carga', () => {
    expect(['Supino', 'Leg press', 'Puxada alta', 'Leg curl', 'Exercício novo'].map(wantsLoad))
      .toEqual([true, true, true, true, true]);
    expect(['Flexões', 'Prancha', 'Corrida', 'Serviço'].map(wantsLoad))
      .toEqual([false, false, false, false]);
  });

  it('sem carga, larga a barra onde também se faz sem ela', () => {
    const held = (name: string): number =>
      (moveFor(name, true)?.figure.props ?? []).filter((prop) => prop.kind === 'held').length;
    expect(held('Agachamento')).toBe(0);
    expect(held('Afundos')).toBe(0);
    expect(held('Serviço')).toBe(1);
    expect(held('Supino')).toBe(1);
  });
});

describe('o boneco', () => {
  it('nunca estica os ossos, mesmo com a mão fora do alcance', () => {
    const [joint, end] = solveLimb([0, 0], { p: [500, 0], b: 1 }, 25, 23);
    expect(Math.hypot(joint[0], joint[1])).toBeCloseTo(25, 1);
    expect(Math.hypot(end[0] - joint[0], end[1] - joint[1])).toBeCloseTo(23, 1);
  });

  it.each(MOVES.map((move) => [move.id, move] as const))(
    '%s tem um tempo por pose e desenha sempre as mesmas formas',
    (_, move) => {
      for (const figure of [move.figure, move.bare].filter((item) => item != null)) {
        expect(figure.ms).toHaveLength(figure.poses.length);
        expect(figure.poses[figure.key]).toBeDefined();
        const count = drawPose(figure, figure.poses[figure.key]!).length;
        const total = cycleMs(figure);
        for (let step = 0; step < 12; step += 1) {
          const shapes = drawPose(figure, poseAt(figure, (total * step) / 12));
          expect(shapes).toHaveLength(count);
          expect(shapes.every((shape) => !shape.d.includes('NaN'))).toBe(true);
        }
      }
      expect(move.steps.length).toBeGreaterThanOrEqual(3);
      expect(move.watch).not.toBe('');
    },
  );
});
