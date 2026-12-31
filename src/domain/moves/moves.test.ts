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

describe('os mesmos exercícios noutras línguas', () => {
  it.each([
    // inglês
    ['Squats', 'squat'], ['Bulgarian split squat', 'bulgarian'], ['Goblet squat', 'goblet'], ['Reverse lunges', 'lunge'],
    ['Romanian deadlift', 'romanian'], ['Hip thrust', 'hip-thrust'], ['Glute bridge', 'bridge'], ['Calf raises', 'calf'],
    ['Heel raises', 'calf'], ['Incline dumbbell press', 'incline-press'], ['Bench press', 'bench-press'], ['Push-ups', 'push-up'],
    ['Knee push-ups', 'knee-push-up'], ['Bench dips', 'bench-dip'], ['Lat pulldown', 'pulldown'], ['Pull-ups', 'pull-up'],
    ['Bent-over row', 'row'], ['Seated cable row', 'seated-row'], ['Lateral raises', 'lateral-raise'],
    ['Overhead press', 'press'], ['Biceps curl', 'curl'], ['Side plank', 'side-plank'], ['Mountain climbers', 'climber'],
    ['Crunches', 'crunch'], ['High knees', 'high-knees'], ['Jump rope', 'rope'], ['Brisk walk', 'walk'], ['Easy run', 'run'],
    ['Seated hamstring stretch', 'seated-hamstring'], ['Child’s pose', 'child'],
    // espanhol
    ['Sentadillas', 'squat'], ['Sentadilla búlgara', 'bulgarian'], ['Sentadilla con salto', 'jump-squat'],
    ['Zancadas alternas', 'lunge'], ['Zancada lateral', 'side-lunge'], ['Peso muerto', 'deadlift'],
    ['Peso muerto rumano', 'romanian'], ['Empuje de cadera con barra', 'hip-thrust'], ['Puente de glúteos', 'bridge'],
    ['Elevación de talones', 'calf'], ['Press de banca', 'bench-press'], ['Press inclinado', 'incline-press'],
    ['Flexiones', 'push-up'], ['Flexiones de rodillas', 'knee-push-up'], ['Fondos en banco', 'bench-dip'], ['Fondos', 'dips'],
    ['Jalón al pecho', 'pulldown'], ['Dominadas', 'pull-up'], ['Remo con barra', 'row'], ['Remo sentado en polea', 'seated-row'],
    ['Elevaciones laterales', 'lateral-raise'], ['Elevaciones frontales', 'front-raise'], ['Press militar', 'press'],
    ['Curl de bíceps', 'curl'], ['Extensión de tríceps en polea', 'pushdown'], ['Plancha', 'plank'], ['Plancha lateral', 'side-plank'],
    ['Abdominales', 'crunch'], ['Giros rusos', 'twist'], ['Elevación de piernas', 'leg-raise'], ['Saltos de tijera', 'jumping-jack'],
    ['Saltar a la comba', 'rope'], ['Rodillas al pecho', 'high-knees'], ['Talones a los glúteos', 'butt-kicks'],
    ['Caminar suave', 'walk'], ['Carrera suave', 'run'], ['Estiramiento de cuádriceps', 'quad-stretch'], ['Postura del niño', 'child'],
    // francês
    ['Squats', 'squat'], ['Squat bulgare', 'bulgarian'], ['Squats sautés', 'jump-squat'], ['Fentes avant', 'lunge'],
    ['Fentes latérales', 'side-lunge'], ['Presse à cuisses', 'leg-press'], ['Chaise contre le mur', 'wall-sit'],
    ['Soulevé de terre', 'deadlift'], ['Soulevé de terre roumain', 'romanian'], ['Pont fessier', 'bridge'],
    ['Élévation des mollets', 'calf'], ['Développé couché', 'bench-press'], ['Développé incliné', 'incline-press'],
    ['Écartés avec haltères', 'fly'], ['Pompes', 'push-up'], ['Pompes sur les genoux', 'knee-push-up'],
    ['Dips sur banc', 'bench-dip'], ['Tirage poitrine', 'pulldown'], ['Tractions', 'pull-up'], ['Rowing barre', 'row'],
    ['Tirage horizontal', 'seated-row'], ['Élévations latérales', 'lateral-raise'], ['Développé militaire', 'press'],
    ['Gainage', 'plank'], ['Gainage latéral', 'side-plank'], ['Relevés de jambes', 'leg-raise'], ['Relevés de buste', 'sit-up'],
    ['Corde à sauter', 'rope'], ['Montées de genoux', 'high-knees'], ['Talons-fesses', 'butt-kicks'], ['Vélo', 'cycling'],
    ['Marche rapide', 'walk'], ['Course à pied', 'run'], ['Étirement des ischio-jambiers', 'forward-fold'],
    ['Posture de l’enfant', 'child'],
  ])('%s leva a figura %s', (name, id) => {
    expect(moveFor(name)?.id).toBe(id);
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
