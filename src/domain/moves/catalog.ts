/**
 * PACE — como se fazem os exercícios.
 *
 * Cada entrada tem as poses, o que trabalha, os passos e o erro mais comum. É
 * técnica de base, escrita à mão e igual para toda a gente; o que depende da
 * pessoa — a carga, uma dor, uma variante — pergunta-se à IA.
 *
 * A ordem conta: o primeiro nome que bate certo ganha, por isso o específico
 * ("agachamento búlgaro") vem antes do geral ("agachamento").
 */

import {
  A, FLOOR, H, L, straight, type Figure, type Limb, type Pose, type Prop, type Zone,
} from './rig';
import { t } from '../../i18n';

export interface Move {
  id: string;
  /** Nome sem acentos e em minúsculas. */
  match: RegExp;
  figure: Figure;
  steps: readonly string[];
  /** O erro que mais estraga este exercício. */
  watch: string;
  /** A figura sem pesos, quando sem eles as mãos vão para outro sítio. */
  bare?: Figure;
  /** Também se faz só com o corpo: sem carga, a figura larga os pesos. */
  light?: boolean;
  /** Uma máquina com carga que a figura não mostra. */
  machine?: boolean;
}

const box = (x: number, y: number, w: number, h: number, tilt = 0): Prop =>
  ({ kind: 'box', x, y, w, h, tilt });
const hold = (
  what: 'barbell' | 'dumbbell' | 'kettlebell' | 'racket' | 'ball' | 'frontbar',
  at: 'hands' | 'near' | 'back' | 'hip' = 'hands',
): Prop => ({ kind: 'held', what, at });

/** Desce devagar, sobe com força: o tempo de quase todos os exercícios de força. */
const REP = [1100, 250, 800, 350] as const;
const down = (top: Pose, bottom: Pose): Pick<Figure, 'poses' | 'ms' | 'key'> =>
  ({ poses: [top, bottom, bottom, top], ms: REP, key: 1 });

const STAND = L(118, 174);
const HANG = A(4, 6);

/* --- Pernas -------------------------------------------------------------------------- */

const squatTop: Pose = { hip: [117, 102], lean: 4, arms: [A(20, 60)], legs: [STAND] };
const squatDown: Pose = { hip: [97, 140], lean: 36, arms: [A(82, 88)], legs: [L(120, 174)] };
const barArms = (lean: number): readonly [Limb] => [A(-28 - lean, 160 - lean)];

/** Um pé à frente e outro atrás, o joelho de trás quase no chão. */
const lunge = (backX: number, backY: number): { top: Pose; bottom: Pose } => ({
  top: {
    hip: [112, 107], lean: 3, arms: [HANG], legs: [L(146, 174), L(backX, backY)], foot: [0, 55],
  },
  bottom: {
    hip: [112, 135], lean: 4, arms: [HANG], legs: [L(146, 174), L(backX, backY)], foot: [0, 62],
  },
});
const step = lunge(80, 168);

/* --- Costas no banco, peito e ombros ---------------------------------------------------- */

const BENCH: Prop[] = [box(52, 141, 100, 9), box(64, 150, 6, 30), box(132, 150, 6, 30)];
const onBench = (arms: Limb): Pose =>
  ({ hip: [128, 130], lean: -90, arms: [arms], legs: [L(160, 174)] });

const pushTop: Pose = { ...straight([52, 169], [160, 129]), arms: [H(158, 176)] };
const pushDown: Pose = { ...straight([52, 169], [168, 160]), arms: [H(158, 176)] };

const bent = (arms: Limb, lean = 62): Pose =>
  ({ hip: [94, 114], lean, arms: [arms], legs: [STAND] });

const front = (arms: Limb, legs: Limb = A(5, 2)): Pose =>
  ({ hip: [120, 102], lean: 0, arms: [arms], legs: [legs] });

const upright = (arms: Limb): Pose => ({ hip: [118, 101], lean: 0, arms: [arms], legs: [STAND] });

/* --- Chão -------------------------------------------------------------------------------- */

const crunch = (lean: number): Pose => ({
  hip: [126, 167], lean, arms: [A(200 - (lean + 88), -22 - (lean + 88))], legs: [L(158, 174)],
});

/** De gatas. */
const allFours: Pose = {
  hip: [92, 131], lean: 90, arms: [A(0, 0), A(0, 0)], legs: [A(2, -90), A(2, -90)], foot: [90],
};

/* --- Correr e saltar ----------------------------------------------------------------------- */

const cycle = (
  legs: ReadonlyArray<readonly [number, number]>,
  arms: ReadonlyArray<readonly [number, number]>,
  options: { hipY: number; bob: number; lean: number },
): Pose[] => legs.map((leg, index) => {
  const other = (index + legs.length / 2) % legs.length;
  const far = legs[other]!;
  const nearArm = arms[other]!;
  const farArm = arms[index]!;
  return {
    hip: [118, options.hipY - (index % 2 ? options.bob : 0)],
    lean: options.lean,
    arms: [A(nearArm[0], nearArm[1]), A(farArm[0], farArm[1])],
    legs: [A(leg[0], leg[1]), A(far[0], far[1])],
    foot: [leg[1] < -20 ? 30 : 0, far[1] < -20 ? 30 : 0],
  };
});

const RUN_LEGS = [[34, 14], [4, -18], [-26, -52], [38, -52]] as const;
const RUN_ARMS = [[38, 122], [8, 92], [-42, 52], [-6, 84]] as const;
const WALK_LEGS = [[22, 12], [2, -4], [-20, -30], [14, -26]] as const;
const WALK_ARMS = [[20, 34], [4, 12], [-20, -8], [-4, 6]] as const;

const stand: Pose = { hip: [118, 101], lean: 2, arms: [H(124, 100), H(124, 100)], legs: [STAND] };

export const MOVES: readonly Move[] = [
  {
    id: 'bulgarian',
    light: true,
    match: /bulgar|split squat/,
    figure: {
      ...down(
        { ...lunge(72, 138).top, legs: [L(136, 174), L(72, 138)], foot: [0, 170] },
        { ...lunge(72, 138).bottom, hip: [106, 132], lean: 12, legs: [L(136, 174), L(72, 138)], foot: [0, 170] },
      ),
      zones: ['quads', 'glutes'],
      props: [box(42, 148, 42, 32), hold('dumbbell')],
    },
    steps: [
      t('Pousa o peito do pé de trás num banco e dá um passo largo com o da frente.'),
      t('Desce a direito até a coxa da frente ficar perto da horizontal.'),
      t('Empurra o chão com o calcanhar da frente para subir.'),
    ],
    watch: t('O pé da frente demasiado perto do banco, que atira o joelho para a frente.'),
  },
  {
    id: 'jump-squat',
    match: /(agachamento|squat).*(salto|jump)|salto.*(agachamento|vertical)|jump squat|squat jump/,
    figure: {
      poses: [squatTop, squatDown,
        { hip: [120, 74], lean: 2, arms: [A(-20, -8)], legs: [L(119, 147)], foot: [52] }, squatTop],
      ms: [800, 380, 380, 500], key: 1, zones: ['quads', 'glutes', 'calves'],
    },
    steps: [
      t('Agacha até meio com o peito levantado.'),
      t('Salta a direito, a empurrar o chão com os pés inteiros.'),
      t('Aterra sem barulho, a dobrar os joelhos, e entra logo no seguinte.'),
    ],
    watch: t('Aterrar com as pernas esticadas ou com os joelhos a cair para dentro.'),
  },
  {
    id: 'thruster',
    match: /thruster|agachamento.*(press|desenvolvimento)/,
    figure: {
      poses: [
        { ...squatTop, arms: [H(134, 58)] },
        { ...squatDown, arms: [H(140, 104)] },
        { ...squatTop, lean: 0, arms: [H(120, 8)] },
        { ...squatTop, arms: [H(134, 58)] },
      ],
      ms: [1000, 900, 700, 300], key: 1, zones: ['quads', 'glutes', 'shoulders'],
      props: [hold('dumbbell')],
    },
    steps: [
      t('Pesos à altura dos ombros, cotovelos à frente.'),
      t('Agacha com o peito levantado.'),
      t('Sobe com força e aproveita o balanço para esticar os braços por cima da cabeça.'),
    ],
    watch: t('Empurrar com os braços antes de as pernas acabarem de subir.'),
  },
  {
    id: 'goblet',
    match: /goblet|agachamento.*(halter|kettlebell)|sumo squat/,
    figure: {
      ...down({ ...squatTop, arms: [H(136, 72)] }, { ...squatDown, arms: [H(141, 116)] }),
      zones: ['quads', 'glutes'], props: [hold('kettlebell', 'near')],
    },
    steps: [
      t('Segura o peso junto ao peito, com os cotovelos para baixo.'),
      t('Senta-te para trás e para baixo, entre os joelhos.'),
      t('Sobe a empurrar o chão, sem deixar o peso afastar-se do peito.'),
    ],
    watch: t('Os calcanhares a levantar do chão.'),
  },
  {
    id: 'wall-sit',
    match: /wall sit|cadeira (isometrica|na parede|imaginaria)|agachamento (isometrico|na parede)/,
    figure: {
      poses: [
        { hip: [98, 137], lean: 0, arms: [A(10, 40)], legs: [L(134, 174)] },
        { hip: [98, 137.8], lean: 0, arms: [A(10, 40)], legs: [L(134, 174)] },
      ],
      ms: [1400, 1400], key: 0, zones: ['quads'],
      props: [{ kind: 'line', from: [84, 40], to: [84, FLOOR] }],
    },
    steps: [
      t('Encosta as costas à parede e desce até os joelhos fazerem um ângulo reto.'),
      t('Pés à largura das ancas, joelhos por cima dos tornozelos.'),
      t('Aguenta aí, a respirar devagar.'),
    ],
    watch: t('Apoiar as mãos nas coxas para aliviar.'),
  },
  {
    id: 'leg-press',
    match: /leg ?press|prensa/,
    figure: {
      ...down(
        { hip: [88, 150], lean: -38, arms: [A(20, 60)], legs: [L(143, 104)], foot: [-120] },
        { hip: [88, 150], lean: -38, arms: [A(20, 60)], legs: [L(117, 122)], foot: [-120] },
      ),
      zones: ['quads', 'glutes'],
      props: [box(36, 134, 62, 9, 52), box(70, 162, 44, 8), { kind: 'platform' }],
    },
    steps: [
      t('Pés à largura das ancas, a meio da plataforma.'),
      t('Desce até os joelhos chegarem perto do ângulo reto, com as costas coladas.'),
      t('Empurra com os pés inteiros, sem trancar os joelhos no fim.'),
    ],
    watch: t('Descer tanto que o rabo descola do banco.'),
  },
  {
    id: 'leg-extension',
    machine: true,
    match: /extens(ao|oes) (de |das )?(pernas?|joelhos?|quadricep)|leg extension|cadeira extensora/,
    figure: {
      ...down(
        { hip: [98, 126], lean: -8, arms: [A(6, 20)], legs: [A(88, 82)], foot: [-70] },
        { hip: [98, 126], lean: -8, arms: [A(6, 20)], legs: [A(88, -4)] },
      ),
      key: 0, zones: ['quads'],
      props: [box(76, 137, 48, 9), box(80, 82, 8, 56, -8), box(94, 146, 8, 34)],
    },
    steps: [
      t('Joelhos alinhados com o eixo da máquina e costas encostadas.'),
      t('Estica as pernas até quase ao fim e aguenta um segundo.'),
      t('Desce devagar, a controlar o peso.'),
    ],
    watch: t('Balançar o tronco para ajudar a subir.'),
  },
  {
    id: 'leg-curl',
    machine: true,
    match: /leg curl|(flexao|curl|flexoes) (de |das )?(pernas?|joelhos?|femora)|mesa flexora|cadeira flexora|femorais/,
    figure: {
      ...down(
        { hip: [112, 130], lean: 90, arms: [A(30, 70)], legs: [A(-90, -168)], foot: [120] },
        { hip: [112, 130], lean: 90, arms: [A(30, 70)], legs: [A(-90, -92)], foot: [62] },
      ),
      key: 0, zones: ['hams'],
      props: [box(66, 142, 118, 9), box(80, 151, 6, 29), box(162, 151, 6, 29)],
    },
    steps: [
      t('De barriga para baixo, com o rolo logo acima dos calcanhares.'),
      t('Puxa os calcanhares ao rabo sem levantar a anca.'),
      t('Volta devagar até quase esticar.'),
    ],
    watch: t('A anca a levantar do banco quando o peso é demais.'),
  },
  {
    id: 'side-lunge',
    match: /(lunge|afundo|passada|agachamento).*lateral|side lunge|cossaco/,
    figure: {
      view: 'front',
      poses: [
        { hip: [120, 112], lean: 0, arms: [H(124, 84, 1)], legs: [L(158, 174), L(158, 174)] },
        { hip: [144, 134], lean: 6, arms: [H(150, 104, 1), H(92, 104, 1)], legs: [L(158, 174), L(158, 174)] },
        { hip: [144, 134], lean: 6, arms: [H(150, 104, 1), H(92, 104, 1)], legs: [L(158, 174), L(158, 174)] },
        { hip: [120, 112], lean: 0, arms: [H(124, 84, 1)], legs: [L(158, 174), L(158, 174)] },
      ],
      ms: REP, key: 1, zones: ['quads', 'glutes'],
    },
    steps: [
      t('Pés bem afastados, a apontar para a frente.'),
      t('Senta-te para um lado e deixa a outra perna esticada.'),
      t('Empurra com o pé dobrado para voltar ao meio.'),
    ],
    watch: t('O joelho a cair para dentro do pé.'),
  },
  {
    id: 'step-up',
    match: /step ?up|subida.*(caixa|banco|degrau)|subir.*(caixa|banco|degrau)/,
    figure: {
      ...down(
        { hip: [140, 74], lean: 2, arms: [HANG], legs: [L(143, 146), L(139, 146)] },
        { hip: [110, 110], lean: 14, arms: [HANG], legs: [L(143, 146), L(100, 172)], foot: [0, 30] },
      ),
      zones: ['quads', 'glutes'], props: [box(122, 152, 62, 28)],
    },
    steps: [
      t('Pousa o pé inteiro em cima da caixa.'),
      t('Sobe a empurrar com essa perna, sem dar balanço com a de trás.'),
      t('Desce devagar, com controlo.'),
    ],
    watch: t('Saltar com o pé que está no chão em vez de subir com o de cima.'),
  },
  {
    id: 'box-jump',
    match: /box jump|salto.*caixa/,
    figure: {
      poses: [
        { hip: [88, 128], lean: 40, arms: [A(-40, -30)], legs: [L(98, 174)] },
        { hip: [118, 78], lean: 12, arms: [A(110, 120)], legs: [L(126, 134)], foot: [20] },
        { hip: [140, 112], lean: 30, arms: [A(60, 70)], legs: [L(154, 146)] },
        { hip: [152, 74], lean: 2, arms: [HANG], legs: [L(154, 146)] },
      ],
      ms: [420, 380, 600, 900], key: 2, zones: ['quads', 'glutes', 'calves'],
      props: [box(132, 152, 58, 28)],
    },
    steps: [
      t('Agacha a meio e leva os braços atrás.'),
      t('Salta com os braços a puxar para cima.'),
      t('Aterra com os pés inteiros e os joelhos dobrados. Desce a pé, sem saltar.'),
    ],
    watch: t('Uma caixa alta demais: vê-se quando aterras com os joelhos no peito.'),
  },
  {
    id: 'lunge',
    light: true,
    match: /lunge|afundo|passada|avanco/,
    figure: {
      ...down(step.top, step.bottom), zones: ['quads', 'glutes'], props: [hold('dumbbell')],
    },
    steps: [
      t('Dá um passo largo e fica com o tronco direito.'),
      t('Desce até o joelho de trás quase tocar no chão.'),
      t('Empurra com o calcanhar da frente para subir.'),
    ],
    watch: t('Os dois pés na mesma linha: afasta-os um pouco para não perderes o equilíbrio.'),
  },
  {
    id: 'squat',
    match: /agachamento|squat/,
    figure: {
      ...down({ ...squatTop, arms: barArms(4) }, { ...squatDown, arms: barArms(36) }),
      zones: ['quads', 'glutes'], props: [hold('barbell', 'back')],
    },
    bare: { ...down(squatTop, squatDown), zones: ['quads', 'glutes'] },
    steps: [
      t('Pés à largura dos ombros, com as pontas um pouco para fora.'),
      t('Leva a anca atrás e desce com o peito levantado.'),
      t('Sobe a empurrar o chão com o pé inteiro.'),
    ],
    watch: t('Os joelhos a cair para dentro ou os calcanhares a levantar.'),
  },
  {
    id: 'romanian',
    match: /romeno|romanian|rdl|stiff|bom dia|good morning/,
    figure: {
      ...down(
        { hip: [116, 102], lean: 2, arms: [A(4, 4)], legs: [L(117, 174)] },
        { hip: [90, 111], lean: 72, arms: [A(-2, 0)], legs: [L(116, 174)] },
      ),
      zones: ['hams', 'glutes', 'back'], props: [hold('barbell', 'near')],
    },
    steps: [
      t('Joelhos ligeiramente dobrados, e assim ficam até ao fim.'),
      t('Leva a anca atrás com as costas direitas e o peso junto às pernas.'),
      t('Quando sentires puxar atrás das coxas, empurra a anca para a frente.'),
    ],
    watch: t('Arredondar as costas para chegar mais abaixo.'),
  },
  {
    id: 'swing',
    match: /swing|balanco.*kettlebell/,
    figure: {
      poses: [
        { hip: [88, 114], lean: 62, arms: [A(-30, -34)], legs: [L(116, 174)] },
        { hip: [119, 101], lean: -4, arms: [A(86, 88)], legs: [STAND] },
      ],
      ms: [620, 760], key: 0, zones: ['glutes', 'hams', 'core'], props: [hold('kettlebell', 'near')],
    },
    steps: [
      t('Dobra pela anca e leva o peso para trás, entre as pernas.'),
      t('Estica a anca de repente: é ela que atira o peso.'),
      t('Os braços só acompanham, até à altura do peito.'),
    ],
    watch: t('Levantar com os braços ou transformar isto num agachamento.'),
  },
  {
    id: 'deadlift',
    match: /peso morto|deadlift|levantamento terra/,
    figure: {
      ...down(
        { hip: [115, 102], lean: 2, arms: [A(3, 3)], legs: [STAND] },
        { hip: [89, 131], lean: 60, arms: [A(1, 1)], legs: [STAND] },
      ),
      zones: ['hams', 'glutes', 'back'], props: [hold('barbell', 'near')],
    },
    steps: [
      t('Barra por cima do meio do pé, braços esticados, costas direitas.'),
      t('Empurra o chão com as pernas e deixa a barra subir encostada a elas.'),
      t('Acaba de pé, com a anca esticada, sem te inclinares para trás.'),
    ],
    watch: t('As costas a arredondar logo no arranque. Se acontecer, baixa a carga.'),
  },
  {
    id: 'hip-thrust',
    light: true,
    match: /hip thrust|elevacao pelvica.*(banco|barra)/,
    figure: {
      ...down(
        { hip: [118, 137], lean: -87, arms: [A(60, 90)], legs: [L(150, 174)] },
        { hip: [106, 158], lean: -58, arms: [A(60, 90)], legs: [L(150, 174)] },
      ),
      key: 0, zones: ['glutes', 'hams'], props: [box(40, 144, 42, 36), hold('barbell', 'hip')],
    },
    steps: [
      t('Costas apoiadas no banco, logo abaixo das omoplatas.'),
      t('Empurra com os calcanhares até a anca ficar à altura dos joelhos.'),
      t('Aperta os glúteos um segundo em cima e desce devagar.'),
    ],
    watch: t('Arquear as costas em cima em vez de esticar a anca.'),
  },
  {
    id: 'bridge',
    match: /ponte|glute bridge|elevac(ao|oes) (de |da )?(ancas?|quadril|pelvicas?)/,
    figure: {
      ...down(
        { hip: [110, 142], lean: -121, neck: 31, arms: [A(88, 92)], legs: [L(148, 174)] },
        { hip: [116, 166], lean: -90, arms: [A(88, 92)], legs: [L(148, 174)] },
      ),
      key: 0, zones: ['glutes', 'hams'],
    },
    steps: [
      t('De costas no chão, pés assentes perto do rabo.'),
      t('Sobe a anca até fazeres uma linha dos ombros aos joelhos.'),
      t('Aperta os glúteos em cima e desce sem pousar de repente.'),
    ],
    watch: t('Empurrar com as costas: a força vem dos glúteos.'),
  },
  {
    id: 'calf',
    match: /gemeos|panturrilha|calf|gemelos|elevac(ao|oes) (de |dos )?(calcanhar|pes)/,
    figure: {
      ...down(
        { hip: [118, 92], lean: 0, arms: [HANG], legs: [L(118, 164.5)], foot: [44] },
        { hip: [118, 101], lean: 0, arms: [HANG], legs: [L(118, 174)], foot: [0] },
      ),
      key: 0, zones: ['calves'],
    },
    steps: [
      t('De pé, com o peso na parte da frente dos pés.'),
      t('Sobe o mais alto que conseguires e aguenta um segundo.'),
      t('Desce devagar até o calcanhar tocar no chão.'),
    ],
    watch: t('Fazer depressa, a saltitar: perde-se metade do trabalho.'),
  },

  /* --- Peito -------------------------------------------------------------------------- */
  {
    id: 'incline-press',
    match: /(supino|press).*inclinado|incline/,
    figure: {
      ...down(
        { hip: [128, 150], lean: -48, arms: [A(176, 178)], legs: [L(160, 174)] },
        { hip: [128, 150], lean: -48, arms: [A(28, 176)], legs: [L(160, 174)] },
      ),
      zones: ['chest', 'shoulders'],
      props: [box(70, 132, 74, 9, 42), box(108, 160, 40, 8), hold('dumbbell')],
    },
    steps: [
      t('Banco a cerca de 30 a 45 graus, pés bem assentes.'),
      t('Desce até os pesos chegarem à parte de cima do peito.'),
      t('Empurra para cima, com as omoplatas sempre juntas.'),
    ],
    watch: t('Banco demasiado direito: passa a ser um exercício de ombros.'),
  },
  {
    id: 'bench-press',
    match: /supino|bench press|chest press|press (de |do )?peito/,
    figure: {
      ...down(onBench(A(180, 180)), onBench(A(50, 184))),
      zones: ['chest', 'triceps'], props: [...BENCH, hold('barbell', 'near')],
    },
    steps: [
      t('Pés no chão, omoplatas juntas e coladas ao banco.'),
      t('Desce a barra até à linha do peito, com os cotovelos a 45 graus do corpo.'),
      t('Empurra para cima até esticar os braços.'),
    ],
    watch: t('Cotovelos abertos em T, que carregam os ombros.'),
  },
  {
    id: 'fly',
    match: /abertura|crucifixo|\bfly\b|flies|peck|pec deck|(crossover|cruzamento).*(polia|cabo)|cable crossover/,
    figure: {
      view: 'front',
      poses: [front(A(88, 96)), front(H(124, 74, 1)), front(H(124, 74, 1)), front(A(88, 96))].map((pose, i) =>
        (i === 0 || i === 3 ? { ...pose, arms: [H(180, 62, 1)] as const } : pose)),
      ms: [900, 300, 1100, 300], key: 0, zones: ['chest'], props: [hold('dumbbell')],
    },
    steps: [
      t('Braços abertos com os cotovelos ligeiramente dobrados.'),
      t('Junta as mãos à frente do peito, como num abraço.'),
      t('Abre devagar, só até sentires esticar o peito.'),
    ],
    watch: t('Dobrar e esticar os cotovelos: aí já é um supino.'),
  },
  {
    id: 'burpee',
    match: /burpee/,
    figure: {
      poses: [
        stand,
        { hip: [96, 146], lean: 62, arms: [H(142, 174), H(142, 174)], legs: [L(114, 174)] },
        { ...straight([52, 169], [156, 130]), arms: [H(154, 176), H(154, 176)] },
        { hip: [96, 146], lean: 62, arms: [H(142, 174), H(142, 174)], legs: [L(114, 174)] },
        { hip: [119, 78], lean: 0, arms: [H(124, -14, 1), H(124, -14, 1)], legs: [L(119, 151)], foot: [55] },
      ],
      ms: [520, 420, 460, 420, 480], key: 2, zones: ['chest', 'quads', 'core'],
    },
    steps: [
      t('Agacha e pousa as mãos no chão.'),
      t('Leva os pés atrás até à posição de prancha.'),
      t('Volta com os pés às mãos e salta com os braços no ar.'),
    ],
    watch: t('A anca a cair quando chegas à prancha.'),
  },
  {
    id: 'knee-push-up',
    match: /(flexao|flexoes|push).*(joelho|knee)/,
    figure: {
      ...down(
        { hip: [102, 152], lean: 68, arms: [H(146, 176)], legs: [A(-58, -120)], foot: [150] },
        { hip: [104, 164], lean: 84, arms: [H(146, 176)], legs: [A(-74, -120)], foot: [150] },
      ),
      zones: ['chest', 'triceps'],
    },
    steps: [
      t('Joelhos no chão e corpo direito dos joelhos aos ombros.'),
      t('Desce o peito até perto do chão.'),
      t('Empurra o chão até esticar os braços.'),
    ],
    watch: t('O rabo espetado: a linha tem de ir dos joelhos à cabeça.'),
  },
  {
    id: 'push-up',
    match: /flexao|flexoes|push ?-?up/,
    figure: { ...down(pushTop, pushDown), zones: ['chest', 'triceps', 'core'] },
    steps: [
      t('Mãos por baixo dos ombros e corpo numa linha só.'),
      t('Desce o peito até perto do chão, com os cotovelos a 45 graus.'),
      t('Empurra o chão até esticar os braços.'),
    ],
    watch: t('A anca a cair ou a subir. Se acontecer, apoia os joelhos.'),
  },
  {
    id: 'bench-dip',
    match: /(fundos|dips?|triceps).*(banco|cadeira|bench)|(banco|cadeira).*fundos/,
    figure: {
      ...down(
        { hip: [104, 126], lean: -8, arms: [H(92, 127)], legs: [L(166, 172)], foot: [-50] },
        { hip: [106, 152], lean: -8, arms: [H(92, 127)], legs: [L(166, 172)], foot: [-50] },
      ),
      zones: ['triceps', 'shoulders'], props: [box(48, 132, 48, 48)],
    },
    steps: [
      t('Mãos na borda do banco, ao lado das ancas.'),
      t('Desce a dobrar os cotovelos para trás, com as costas perto do banco.'),
      t('Empurra até esticar os braços.'),
    ],
    watch: t('Descer demais: pára quando os cotovelos fizerem um ângulo reto.'),
  },
  {
    id: 'dips',
    match: /fundos|\bdips?\b|paralelas/,
    figure: {
      ...down(
        { hip: [116, 98], lean: 8, arms: [H(120, 100)], legs: [A(12, -62)], foot: [40] },
        { hip: [112, 126], lean: 20, arms: [H(120, 100)], legs: [A(14, -72)], foot: [40] },
      ),
      zones: ['triceps', 'chest'],
      props: [{ kind: 'line', from: [84, 105], to: [160, 105] }, box(150, 105, 6, 75), box(88, 105, 6, 75)],
    },
    steps: [
      t('Braços esticados e ombros longe das orelhas.'),
      t('Desce com o corpo um pouco inclinado, até os braços ficarem na horizontal.'),
      t('Empurra até esticar outra vez.'),
    ],
    watch: t('Deixar os ombros subir para as orelhas em baixo.'),
  },

  /* --- Costas -------------------------------------------------------------------------- */
  {
    id: 'pulldown',
    machine: true,
    match: /puxada|pulldown|pull ?down|polia alta|lat pull/,
    figure: {
      view: 'front',
      ...down(
        { hip: [120, 130], lean: 0, arms: [H(152, 38, 1)], legs: [L(146, 174)] },
        { hip: [120, 130], lean: 0, arms: [H(150, 84, 1)], legs: [L(146, 174)] },
      ),
      ms: [900, 300, 1100, 300], zones: ['back', 'biceps'],
      props: [box(92, 142, 56, 9), box(116, 151, 8, 29), hold('frontbar', 'near')],
    },
    steps: [
      t('Agarra a barra um pouco mais aberto do que os ombros.'),
      t('Puxa para a parte de cima do peito, com os cotovelos para baixo.'),
      t('Deixa subir devagar até esticares os braços.'),
    ],
    watch: t('Deitares-te para trás para puxar mais peso.'),
  },
  {
    id: 'pull-up',
    match: /^elevac(ao|oes)( (na barra|assistid|australian|pronad|supinad|com elastico).*)?$|pull ?ups?|chin ?ups?|barra fixa/,
    figure: {
      view: 'front',
      ...down(
        { hip: [120, 124], lean: 0, arms: [H(152, 36, 1)], legs: [A(4, -2)], foot: [40] },
        { hip: [120, 94], lean: 0, arms: [H(152, 36, 1)], legs: [A(4, -2)], foot: [40] },
      ),
      ms: [900, 300, 1200, 300], zones: ['back', 'biceps'],
      props: [{ kind: 'line', from: [58, 32], to: [182, 32] }],
    },
    steps: [
      t('Pendura-te com os braços esticados e os ombros para baixo.'),
      t('Puxa os cotovelos para as costelas até o queixo passar a barra.'),
      t('Desce devagar até ao fim.'),
    ],
    watch: t('Balançar as pernas. Se ainda não consegues, usa um elástico ou faz só a descida.'),
  },
  {
    id: 'seated-row',
    match: /remada.*(sentad|baixa|polia|cabo)|seated row|remo (ergometro|indoor|maquina)|remador|rowing(?! (barre|haltere|buste|unilateral|un bras|inverse))/,
    figure: {
      ...down(
        { hip: [92, 142], lean: -4, arms: [A(-46, 74)], legs: [L(150, 146)], foot: [-70] },
        { hip: [92, 142], lean: 16, arms: [A(76, 84)], legs: [L(150, 146)], foot: [-70] },
      ),
      key: 0, zones: ['back', 'biceps'],
      props: [box(66, 153, 58, 9), box(158, 120, 7, 60), { kind: 'cable', from: [206, 118] }],
    },
    steps: [
      t('No banco, com as costas direitas e os joelhos ligeiramente dobrados.'),
      t('Puxa para a barriga e junta as omoplatas.'),
      t('Deixa ir devagar, sem arredondar as costas.'),
    ],
    watch: t('Balançar o tronco para a frente e para trás.'),
  },
  {
    id: 'row',
    match: /remada(?! alta)|\brow\b|\brows\b|serrote/,
    figure: {
      ...down(bent(A(-74, 10)), bent(A(2, 2))),
      key: 0, zones: ['back', 'biceps'], props: [hold('dumbbell')],
    },
    steps: [
      t('Inclina-te pela anca, com as costas direitas e os joelhos dobrados.'),
      t('Puxa os cotovelos para trás, junto ao corpo.'),
      t('Junta as omoplatas em cima e desce devagar.'),
    ],
    watch: t('Endireitares-te a cada repetição para dar balanço.'),
  },
  {
    id: 'face-pull',
    match: /face ?pull|puxada.*(rosto|cara)/,
    figure: {
      ...down(upright(A(-84, 96)), upright(A(88, 90))),
      key: 0, zones: ['shoulders', 'back'], props: [{ kind: 'cable', from: [214, 46] }],
    },
    steps: [
      t('Cabo à altura da cara, braços esticados.'),
      t('Puxa para a testa com os cotovelos altos.'),
      t('Volta devagar, sem deixar os ombros ir atrás do cabo.'),
    ],
    watch: t('Peso a mais: aqui conta o controlo.'),
  },
  {
    id: 'superman',
    match: /superman|extensao (lombar|de costas|do tronco)|hiperextens/,
    figure: {
      ...down(
        { hip: [112, 166], lean: 74, arch: -4, neck: -8, arms: [A(108, 112)], legs: [A(-102, -104)], foot: [10] },
        { hip: [112, 168], lean: 90, arms: [A(90, 90)], legs: [A(-90, -90)], foot: [10] },
      ),
      key: 0, zones: ['back', 'glutes'],
    },
    steps: [
      t('De barriga para baixo, braços à frente.'),
      t('Levanta ao mesmo tempo os braços, o peito e as pernas.'),
      t('Aguenta um segundo e desce devagar.'),
    ],
    watch: t('Atirar a cabeça para trás: olha para o chão.'),
  },

  /* --- Ombros e braços ------------------------------------------------------------------- */
  {
    id: 'lateral-raise',
    match: /elevac(ao|oes) laterais|elevacao lateral|lateral raise/,
    figure: {
      view: 'front', ...down(front(A(86, 82)), front(A(8, 10))),
      key: 0, zones: ['shoulders'], props: [hold('dumbbell')],
    },
    steps: [
      t('Braços ao lado do corpo, cotovelos ligeiramente dobrados.'),
      t('Sobe os braços para os lados até à altura dos ombros.'),
      t('Desce mais devagar do que subiste.'),
    ],
    watch: t('Encolher os ombros ou dar balanço com o corpo.'),
  },
  {
    id: 'front-raise',
    match: /elevac(ao|oes) fronta(l|is)|front raise/,
    figure: {
      ...down(upright(A(88, 90)), upright(A(6, 8))),
      key: 0, zones: ['shoulders'], props: [hold('dumbbell')],
    },
    steps: [
      t('De pé, com os pesos à frente das coxas.'),
      t('Sobe os braços para a frente até à altura dos ombros.'),
      t('Desce devagar.'),
    ],
    watch: t('Inclinares-te para trás para ajudar.'),
  },
  {
    id: 'press',
    match: /press.*(militar|ombro|overhead|arnold)|desenvolvimento|shoulder press|military|overhead press|press de ombros/,
    figure: {
      view: 'front', ...down(front(H(137, 12, 1)), front(H(148, 52, 1))),
      key: 0, zones: ['shoulders', 'triceps'], props: [hold('dumbbell')],
    },
    steps: [
      t('Pesos à altura dos ombros e abdominais apertados.'),
      t('Empurra para cima até esticares os braços.'),
      t('Desce devagar até aos ombros.'),
    ],
    watch: t('Arquear as costas: aperta os glúteos e os abdominais.'),
  },
  {
    id: 'overhead-triceps',
    match: /triceps.*(frances|cabeca|nuca|overhead)|frances/,
    figure: {
      ...down(upright(A(176, 178)), upright(A(172, 338))),
      zones: ['triceps'], props: [hold('dumbbell', 'near')],
    },
    steps: [
      t('Peso por cima da cabeça, braços esticados.'),
      t('Dobra só os cotovelos e leva o peso atrás da cabeça.'),
      t('Estica outra vez, com os cotovelos a apontar para a frente.'),
    ],
    watch: t('Os cotovelos a abrir para os lados.'),
  },
  {
    id: 'skullcrusher',
    match: /testa|skull/,
    figure: {
      ...down(onBench(A(184, 180)), onBench(A(192, 278))),
      zones: ['triceps'], props: [...BENCH, hold('dumbbell', 'near')],
    },
    steps: [
      t('De costas no banco, com os braços esticados por cima do peito.'),
      t('Dobra só os cotovelos e baixa o peso até perto da testa.'),
      t('Estica os braços sem mexer os ombros.'),
    ],
    watch: t('Mexer os braços todos em vez de só os antebraços.'),
  },
  {
    id: 'pushdown',
    match: /triceps|pushdown/,
    figure: {
      ...down(upright(A(-6, 4)), upright(A(-6, 108))),
      key: 0, zones: ['triceps'], props: [{ kind: 'cable', from: [152, -12] }],
    },
    steps: [
      t('Cotovelos colados às costelas.'),
      t('Empurra para baixo até esticares os braços.'),
      t('Volta devagar até os antebraços passarem a horizontal.'),
    ],
    watch: t('Os cotovelos a fugir para a frente.'),
  },
  {
    id: 'curl',
    match: /bicep|curl|rosca|martelo|hammer/,
    figure: {
      ...down(upright(A(6, 146)), upright(A(0, 8))),
      key: 0, zones: ['biceps'], props: [hold('dumbbell')],
    },
    steps: [
      t('De pé, cotovelos junto ao corpo.'),
      t('Sobe os pesos até aos ombros sem mexer os cotovelos.'),
      t('Desce devagar até esticares os braços.'),
    ],
    watch: t('Balançar as costas para subir: é sinal de peso a mais.'),
  },
  {
    id: 'arm-circles',
    match: /(rotac|circul).*(bracos?|ombros?)|(bracos?|ombros?).*(rotac|circul)|arm circle|mobilidade.*ombro/,
    figure: {
      poses: [0, 120, 240, 360].map((deg) => upright(A(deg, deg))),
      ms: [620, 620, 620, 0], key: 1, zones: ['shoulders'], steady: true,
    },
    steps: [
      t('De pé, com os braços soltos.'),
      t('Faz círculos grandes com os braços esticados.'),
      t('A meio do tempo, troca o sentido.'),
    ],
    watch: t('Ir depressa demais. É para soltar, não para cansar.'),
  },

  /* --- Abdominais e estabilidade ------------------------------------------------------------ */
  {
    id: 'side-plank',
    match: /prancha.*lateral|side plank/,
    figure: {
      poses: [
        { ...straight([46, 170], [156, 134]), arms: [A(178, 180), A(4, 40)] },
        { ...straight([46, 170], [156, 136]), arms: [A(178, 180), A(4, 40)] },
      ],
      ms: [1500, 1500], key: 0, zones: ['core'],
    },
    steps: [
      t('De lado, com o cotovelo por baixo do ombro.'),
      t('Sobe a anca até o corpo ficar numa linha.'),
      t('Aguenta a respirar, e troca de lado.'),
    ],
    watch: t('A anca a descer com o cansaço. Se precisares, apoia o joelho de baixo.'),
  },
  {
    id: 'plank',
    match: /prancha|plank/,
    figure: {
      poses: [
        { ...straight([46, 169], [160, 150]), arms: [A(0, 92)] },
        { ...straight([46, 169], [160, 151.4]), arms: [A(0, 92)] },
      ],
      ms: [1500, 1500], key: 0, zones: ['core'],
    },
    steps: [
      t('Cotovelos por baixo dos ombros, pés à largura das ancas.'),
      t('Corpo numa linha, com abdominais e glúteos apertados.'),
      t('Respira devagar e olha para o chão.'),
    ],
    watch: t('A anca a cair: quando isso acontecer, a série acabou.'),
  },
  {
    id: 'climber',
    match: /mountain|climber|escalador|alpinista/,
    figure: {
      poses: [
        { hip: [118, 138], lean: 80, arms: [H(160, 176)], legs: [L(146, 160), L(54, 168)], foot: [50, 62] },
        { hip: [118, 138], lean: 80, arms: [H(160, 176)], legs: [L(54, 168), L(146, 160)], foot: [62, 50] },
      ],
      ms: [360, 360], key: 0, zones: ['core', 'quads'],
    },
    steps: [
      t('Posição de flexão, com os ombros por cima das mãos.'),
      t('Traz um joelho ao peito e troca depressa.'),
      t('Mantém a anca baixa e quieta.'),
    ],
    watch: t('O rabo a subir quando aceleras.'),
  },
  {
    id: 'bicycle',
    match: /abdomina.*bicicleta|bicicleta.*abdomina|bicycle|bicicleta no chao/,
    figure: {
      poses: [
        { ...crunch(-64), legs: [A(150, 62), A(98, 96)], foot: [20, 20] },
        { ...crunch(-64), legs: [A(98, 96), A(150, 62)], foot: [20, 20] },
      ],
      ms: [620, 620], key: 0, zones: ['core'],
    },
    steps: [
      t('De costas no chão, com as mãos ao lado da cabeça e os ombros levantados.'),
      t('Leva um cotovelo ao joelho contrário enquanto esticas a outra perna.'),
      t('Troca de lado devagar.'),
    ],
    watch: t('Puxar o pescoço com as mãos.'),
  },
  {
    id: 'twist',
    match: /russian|russo|torcao|twist|rotacao (de |do )?tronco/,
    figure: {
      poses: [
        { hip: [104, 164], lean: -34, arms: [H(124, 146)], legs: [A(126, 66)], foot: [10] },
        { hip: [104, 164], lean: -34, arms: [H(98, 156)], legs: [A(126, 66)], foot: [10] },
      ],
      ms: [640, 640], key: 0, zones: ['core'], props: [hold('ball', 'near')],
    },
    steps: [
      t('No chão, com o tronco inclinado para trás e as costas direitas.'),
      t('Roda os ombros para um lado e depois para o outro.'),
      t('Se custar, pousa os calcanhares no chão.'),
    ],
    watch: t('Mexer só os braços: quem roda é o tronco.'),
  },
  {
    id: 'leg-raise',
    match: /elevac(ao|oes) (de |das )?pernas|leg raise|abdomina.*(inferior|infra)/,
    figure: {
      ...down(
        { hip: [112, 168], lean: -90, arms: [A(88, 90)], legs: [A(172, 170)], foot: [-60] },
        { hip: [112, 168], lean: -90, arms: [A(88, 90)], legs: [A(97, 96)], foot: [-30] },
      ),
      key: 0, zones: ['core'],
    },
    steps: [
      t('De costas no chão, com as mãos ao lado do corpo.'),
      t('Sobe as pernas até ficarem na vertical.'),
      t('Desce devagar, sem deixar as costas descolar do chão.'),
    ],
    watch: t('As costas a arquear: desce só até onde as consegues manter coladas.'),
  },
  {
    id: 'dead-bug',
    match: /dead ?bug|inseto morto/,
    figure: {
      poses: [
        { hip: [112, 168], lean: -90, arms: [A(180, 180), A(262, 264)], legs: [A(100, 97), A(180, 92)], foot: [-20, 0] },
        { hip: [112, 168], lean: -90, arms: [A(262, 264), A(180, 180)], legs: [A(180, 92), A(100, 97)], foot: [0, -20] },
      ],
      ms: [1300, 1300], key: 0, zones: ['core'],
    },
    steps: [
      t('De costas, braços para o teto e joelhos dobrados por cima da anca.'),
      t('Estica um braço atrás e a perna contrária, sem tocar no chão.'),
      t('Volta ao meio e troca.'),
    ],
    watch: t('As costas a descolar do chão.'),
  },
  {
    id: 'bird-dog',
    match: /bird ?-?dog|perdigueiro|quatro apoios/,
    figure: {
      ...down(
        { ...allFours, arms: [A(0, 0), A(94, 94)], legs: [A(-88, -90), A(2, -90)], foot: [40, 90] },
        allFours,
      ),
      key: 0, zones: ['core', 'back', 'glutes'],
    },
    steps: [
      t('De gatas, com as mãos por baixo dos ombros.'),
      t('Estica um braço e a perna contrária até à horizontal.'),
      t('Aguenta dois segundos e troca.'),
    ],
    watch: t('Rodar a anca para subir mais a perna.'),
  },
  {
    id: 'cat-cow',
    match: /\bgato\b|\bcat\b|camelo/,
    figure: {
      poses: [
        { ...allFours, arch: 9, neck: 46 }, { ...allFours, arch: -8, neck: -34 },
      ],
      ms: [1700, 1700], key: 0, zones: ['back'],
    },
    steps: [
      t('De gatas, mãos por baixo dos ombros e joelhos por baixo da anca.'),
      t('Empurra as costas para o teto e deixa cair a cabeça.'),
      t('Depois deixa descer a barriga e olha em frente. Devagar, com a respiração.'),
    ],
    watch: t('Forçar: vai só até onde é confortável.'),
  },
  {
    id: 'sit-up',
    match: /sit ?-?up|abdomina.*complet/,
    figure: { ...down(crunch(-22), crunch(-88)), key: 0, zones: ['core'] },
    steps: [
      t('De costas no chão, joelhos dobrados e pés no chão.'),
      t('Sobe o tronco todo, até as costas ficarem direitas.'),
      t('Desce devagar, costas por costas.'),
    ],
    watch: t('Atirar os braços para dar balanço.'),
  },
  {
    id: 'crunch',
    match: /abdomina|crunch/,
    figure: { ...down(crunch(-60), crunch(-88)), key: 0, zones: ['core'] },
    steps: [
      t('De costas no chão, joelhos dobrados, mãos ao lado da cabeça.'),
      t('Levanta os ombros do chão a expirar.'),
      t('Desce devagar sem pousar a cabeça.'),
    ],
    watch: t('Puxar a cabeça com as mãos.'),
  },

  /* --- Cardio --------------------------------------------------------------------------- */
  {
    id: 'jumping-jack',
    match: /jumping ?jack|polichinelo|saltos? de estrela/,
    figure: {
      view: 'front',
      poses: [front(A(8, 10), A(1, 1)), { ...front(A(156, 170), A(24, 22)), hip: [120, 105] }],
      ms: [380, 380], key: 1, zones: ['shoulders', 'calves'],
    },
    steps: [
      t('De pé, pés juntos e braços em baixo.'),
      t('Salta a abrir as pernas enquanto levas os braços acima da cabeça.'),
      t('Salta de volta ao início, sempre com os joelhos soltos.'),
    ],
    watch: t('Aterrar com os joelhos trancados.'),
  },
  {
    id: 'rope',
    match: /corda|jump rope|skipping rope/,
    figure: {
      poses: [
        { hip: [118, 101], lean: 2, arms: [A(-8, 58)], legs: [STAND], rope: -1 },
        { hip: [118, 88], lean: 2, arms: [A(-8, 66)], legs: [L(118, 160)], foot: [42], rope: 1 },
      ],
      ms: [300, 300], key: 1, zones: ['calves', 'shoulders'],
    },
    steps: [
      t('Cotovelos junto ao corpo: quem roda a corda são os pulsos.'),
      t('Saltos baixos, só o suficiente para a corda passar.'),
      t('Aterra na parte da frente dos pés.'),
    ],
    watch: t('Saltar alto demais: cansa mais e tropeças mais.'),
  },
  {
    id: 'high-knees',
    match: /skipping|joelhos? (altos?|ao peito|acima)|high knee|corrida (no lugar|parad)/,
    figure: {
      poses: [
        { hip: [118, 100], lean: 2, arms: [A(-40, 60), A(40, 128)], legs: [A(92, -4), A(-3, -6)], foot: [10, 20] },
        { hip: [118, 100], lean: 2, arms: [A(40, 128), A(-40, 60)], legs: [A(-3, -6), A(92, -4)], foot: [20, 10] },
      ],
      ms: [320, 320], key: 0, zones: ['quads', 'core'],
    },
    steps: [
      t('Corre no lugar, a levar os joelhos à altura da anca.'),
      t('Apoia só a parte da frente do pé.'),
      t('Os braços acompanham, dobrados.'),
    ],
    watch: t('Inclinares-te para trás para levantar os joelhos.'),
  },
  {
    id: 'butt-kicks',
    match: /calcanhar|butt kick/,
    figure: {
      poses: [
        { hip: [118, 101], lean: 5, arms: [A(-40, 60), A(40, 128)], legs: [A(2, -150), A(2, -4)], foot: [120, 10] },
        { hip: [118, 101], lean: 5, arms: [A(40, 128), A(-40, 60)], legs: [A(2, -4), A(2, -150)], foot: [10, 120] },
      ],
      ms: [320, 320], key: 0, zones: ['hams', 'calves'],
    },
    steps: [
      t('Corre no lugar, a levar os calcanhares ao rabo.'),
      t('Joelhos a apontar para o chão.'),
      t('Passos curtos e rápidos.'),
    ],
    watch: t('Dobrar o tronco para a frente.'),
  },
  {
    id: 'cycling',
    match: /bicicleta|cycling|spinning|\bbike\b|pedalar/,
    figure: {
      poses: [0, 90, 180, 270].map((deg): Pose => {
        const at = (angle: number): Limb => L(
          122 + 13 * Math.cos((angle * Math.PI) / 180), 150 + 13 * Math.sin((angle * Math.PI) / 180),
        );
        return { hip: [94, 92], lean: 38, arms: [H(154, 90)], legs: [at(deg), at(deg + 180)], foot: [10, 10] };
      }),
      ms: [220, 220, 220, 220], key: 0, zones: ['quads', 'glutes'], steady: true,
      props: [box(80, 101, 26, 6), box(90, 106, 6, 62), box(150, 92, 6, 76), box(70, 168, 104, 7)],
    },
    steps: [
      t('Selim à altura da anca: em baixo, o joelho fica só um pouco dobrado.'),
      t('Pedala redondo, a empurrar e a puxar.'),
      t('Ombros soltos e costas direitas.'),
    ],
    watch: t('Selim baixo demais, que castiga os joelhos.'),
  },
  {
    id: 'farmer',
    match: /farmer|carry|agricultor/,
    figure: {
      poses: cycle(WALK_LEGS, [[2, 4], [2, 4], [2, 4], [2, 4]], { hipY: 102, bob: 2, lean: 1 }),
      ms: [260, 260, 260, 260], key: 0, zones: ['core', 'back'], steady: true,
      props: [hold('kettlebell')],
    },
    steps: [
      t('Agarra um peso em cada mão e endireita-te.'),
      t('Anda com passos curtos, ombros para trás.'),
      t('Aperta os abdominais para o corpo não abanar.'),
    ],
    watch: t('Deixar os ombros cair para a frente.'),
  },

  /* --- Desportos com bola --------------------------------------------------------------- */
  {
    id: 'serve',
    match: /servico|\bserve\b|\bsaque/,
    figure: {
      poses: [
        { hip: [114, 102], lean: 6, arms: [A(20, 60), A(40, 60)], legs: [L(104, 174), L(134, 174)], ball: [152, 78] },
        { hip: [112, 108], lean: -12, arms: [A(-110, -160), A(168, 172)], legs: [L(104, 174), L(134, 174)], ball: [142, -4] },
        { hip: [122, 98], lean: 6, arms: [A(164, 168), A(40, 80)], legs: [L(110, 172), L(136, 174)], foot: [30, 0], ball: [150, -6] },
        { hip: [124, 104], lean: 34, arms: [A(20, -20), A(-10, 20)], legs: [L(112, 170), L(144, 174)], foot: [40, 0], ball: [212, 60] },
      ],
      ms: [900, 480, 420, 900], key: 1, zones: ['shoulders', 'core'], props: [hold('racket', 'near')],
    },
    steps: [
      t('De lado para a rede, lança a bola um pouco à frente e acima do alcance.'),
      t('Dobra os joelhos e leva a raquete atrás das costas.'),
      t('Sobe e bate no ponto mais alto, com o braço esticado. Acaba do outro lado do corpo.'),
    ],
    watch: t('Lançar a bola para trás da cabeça, que obriga a dobrar as costas.'),
  },
  {
    id: 'forehand',
    match: /forehand|backhand|raquete|\bvolei\b|\bvolley\b|bater bola|^(direitas?|esquerdas?)\b|(golpes?|batidas?|pancadas?) de (direita|esquerda)/,
    figure: {
      poses: [
        { hip: [106, 110], lean: 6, arms: [A(-62, -84), A(60, 80)], legs: [L(92, 174), L(134, 174)], ball: [206, 92] },
        { hip: [116, 110], lean: 8, arms: [A(48, 78), A(20, 80)], legs: [L(94, 172), L(134, 174)], foot: [20, 0], ball: [168, 88] },
        { hip: [120, 106], lean: 6, arms: [A(126, 196), A(-10, 60)], legs: [L(98, 168), L(136, 174)], foot: [44, 0], ball: [220, 50] },
      ],
      ms: [560, 420, 900], key: 1, zones: ['shoulders', 'core', 'quads'], props: [hold('racket', 'near')],
    },
    steps: [
      t('Roda os ombros cedo e leva a raquete atrás.'),
      t('Entra com o pé da frente e bate a bola à frente do corpo.'),
      t('Acaba o gesto por cima do ombro contrário.'),
    ],
    watch: t('Bater tarde, com a bola já ao lado do corpo.'),
  },
  {
    id: 'shoot',
    match: /lancamento|jump ?shot|lance livre|arremesso/,
    figure: {
      poses: [
        { hip: [108, 122], lean: 14, arms: [H(140, 82), H(138, 84)], legs: [L(116, 174), L(110, 174)], ball: [146, 76] },
        { hip: [118, 92], lean: 0, arms: [H(132, 18), H(128, 22)], legs: [L(119, 164), L(116, 164)], foot: [40, 40], ball: [136, 8] },
        { hip: [118, 86], lean: 0, arms: [A(156, 130), A(150, 160)], legs: [L(119, 158), L(116, 158)], foot: [50, 50], ball: [206, -4] },
        { hip: [116, 104], lean: 4, arms: [A(40, 80), A(40, 80)], legs: [L(117, 174), L(113, 174)], ball: [250, 60] },
      ],
      ms: [620, 260, 560, 700], key: 1, zones: ['shoulders', 'quads', 'triceps'],
    },
    steps: [
      t('Pés à largura dos ombros, joelhos dobrados, cotovelo por baixo da bola.'),
      t('Sobe com as pernas e estica o braço num movimento só.'),
      t('Acaba com o pulso dobrado, a apontar para o cesto.'),
    ],
    watch: t('O cotovelo aberto para o lado.'),
  },
  {
    id: 'dribble',
    match: /drible|dribble|ball ?handling|manejo de bola|crossover/,
    figure: {
      poses: [
        { hip: [102, 118], lean: 26, arms: [A(24, 62), A(30, 80)], legs: [L(124, 174), L(96, 174)], ball: [152, 122] },
        { hip: [102, 120], lean: 26, arms: [A(20, 44), A(30, 80)], legs: [L(124, 174), L(96, 174)], ball: [152, 170] },
      ],
      ms: [300, 300], key: 0, zones: ['quads', 'shoulders'],
    },
    steps: [
      t('Joelhos dobrados e cabeça levantada.'),
      t('Empurra a bola com os dedos, não com a palma.'),
      t('Dribla baixo, ao lado do pé, e treina as duas mãos.'),
    ],
    watch: t('Olhar para a bola.'),
  },
  {
    id: 'kick',
    match: /remates?\b|\bpasses?\b(?! de peito)|conducao|\bchutos?\b|toques? (de|com|na) bola|finalizac/,
    figure: {
      poses: [
        { hip: [108, 104], lean: 8, arms: [A(30, 50), A(-40, -20)], legs: [A(-36, -92), L(112, 174)], foot: [40, 0], ball: [142, 170] },
        { hip: [114, 103], lean: 2, arms: [A(-30, 0), A(40, 60)], legs: [A(20, 24), L(112, 174)], foot: [10, 0], ball: [142, 170] },
        { hip: [116, 102], lean: -6, arms: [A(-46, -20), A(50, 70)], legs: [A(58, 66), L(114, 174)], foot: [-30, 0], ball: [226, 150] },
      ],
      ms: [420, 260, 900], key: 1, zones: ['quads', 'core'],
    },
    steps: [
      t('Pé de apoio ao lado da bola, a apontar para o alvo.'),
      t('No passe, bate com a parte de dentro do pé; no remate, com o peito do pé.'),
      t('Acompanha a bola com a perna depois do toque.'),
    ],
    watch: t('O pé de apoio longe da bola, que tira força e direção.'),
  },

  /* --- Alongamentos ------------------------------------------------------------------------ */
  {
    id: 'down-dog',
    match: /cao.*(baixo|olhando)|downward|down ?dog/,
    figure: {
      poses: [
        { hip: [116, 107], lean: 135, arms: [A(44, 45)], legs: [L(79, 172)] },
        { hip: [116, 105], lean: 136, arms: [A(44, 45)], legs: [L(79, 172)], foot: [16] },
      ],
      ms: [1800, 1800], key: 0, zones: ['hams', 'shoulders'],
    },
    steps: [
      t('Mãos e pés no chão, anca para o teto.'),
      t('Empurra o chão com as mãos e alonga as costas.'),
      t('Dobra um pouco os joelhos se puxar demais atrás das pernas.'),
    ],
    watch: t('Arredondar as costas para esticar os joelhos.'),
  },
  {
    id: 'cobra',
    match: /cobra|esfinge|along.*abdom/,
    figure: {
      poses: [
        { hip: [106, 169], lean: 62, arch: -5, neck: -26, arms: [H(150, 176)], legs: [A(-90, -90)], foot: [10] },
        { hip: [106, 169], lean: 48, arch: -6, neck: -30, arms: [H(150, 176)], legs: [A(-90, -90)], foot: [10] },
      ],
      ms: [1900, 1900], key: 1, zones: ['core'],
    },
    steps: [
      t('De barriga para baixo, mãos ao lado do peito.'),
      t('Sobe o peito devagar, com a anca no chão.'),
      t('Ombros longe das orelhas.'),
    ],
    watch: t('Forçar a zona lombar. Se incomodar, fica apoiado nos antebraços.'),
  },
  {
    id: 'child',
    match: /crianca|child/,
    figure: {
      poses: [
        { hip: [84, 150], lean: 104, neck: 8, arms: [A(86, 94)], legs: [A(51, -90)], foot: [80] },
        { hip: [82, 151], lean: 105, neck: 8, arms: [A(86, 94)], legs: [A(51, -90)], foot: [80] },
      ],
      ms: [2000, 2000], key: 0, zones: ['back'],
    },
    steps: [
      t('De joelhos, senta-te nos calcanhares.'),
      t('Leva o tronco à frente e estica os braços no chão.'),
      t('Respira fundo e deixa o peso cair.'),
    ],
    watch: t('Prender a respiração.'),
  },
  {
    id: 'quad-stretch',
    match: /along.*(quadri|coxa)|quad stretch/,
    figure: {
      poses: [
        { hip: [118, 101], lean: 2, arms: [A(-30, -14), A(70, 80)], legs: [A(-4, -164), STAND], foot: [120, 0] },
        { hip: [119, 101], lean: 1, arms: [A(-32, -16), A(70, 80)], legs: [A(-8, -168), STAND], foot: [120, 0] },
      ],
      ms: [1800, 1800], key: 0, zones: ['quads'],
    },
    steps: [
      t('De pé, agarra um pé atrás e leva o calcanhar ao rabo.'),
      t('Joelhos juntos e anca para a frente.'),
      t('Apoia-te numa parede se perderes o equilíbrio.'),
    ],
    watch: t('Afastar o joelho para o lado.'),
  },
  {
    id: 'hip-flexor',
    match: /flexor|psoas|along.*(anca|quadril)/,
    figure: {
      poses: [
        { hip: [106, 137], lean: 0, arms: [A(20, 60)], legs: [L(146, 174), A(-12, -90)], foot: [0, 80] },
        { hip: [116, 139], lean: -3, arms: [A(20, 60)], legs: [L(146, 174), A(-26, -90)], foot: [0, 80] },
      ],
      ms: [1700, 1700], key: 1, zones: ['quads', 'glutes'],
    },
    steps: [
      t('Um joelho no chão e o outro pé à frente.'),
      t('Aperta o glúteo de trás e leva a anca para a frente.'),
      t('Sente esticar à frente da coxa de trás. Troca de lado.'),
    ],
    watch: t('Arquear as costas em vez de avançar a anca.'),
  },
  {
    id: 'seated-hamstring',
    match: /along.*sentad|sentad.*along/,
    figure: {
      poses: [
        { hip: [86, 168], lean: 18, arms: [A(66, 84)], legs: [A(90, 90)], foot: [-90] },
        { hip: [86, 168], lean: 46, arms: [A(80, 92)], legs: [A(90, 90)], foot: [-90] },
      ],
      ms: [1900, 1900], key: 1, zones: ['hams', 'back'],
    },
    steps: [
      t('No chão, com as pernas esticadas à frente.'),
      t('Inclina-te pela anca, a levar o peito em direção aos pés.'),
      t('Fica onde sentes esticar, sem balançar.'),
    ],
    watch: t('Arredondar as costas para chegar com as mãos.'),
  },
  {
    id: 'forward-fold',
    match: /along.*(isquio|femora|posterior|pernas)|isquiotibia|tocar.*pes|flexao.*tronco/,
    figure: {
      poses: [
        { hip: [106, 103], lean: 88, arms: [A(-4, 0)], legs: [L(117, 174)] },
        { hip: [104, 103], lean: 116, neck: 20, arms: [A(-8, -4)], legs: [L(117, 174)] },
      ],
      ms: [1900, 1900], key: 1, zones: ['hams', 'back'],
    },
    steps: [
      t('De pé, joelhos soltos.'),
      t('Dobra pela anca e deixa cair o tronco e os braços.'),
      t('Respira fundo e fica aí, sem balançar.'),
    ],
    watch: t('Trancar os joelhos.'),
  },
  {
    id: 'walk',
    match: /caminha|\bandar\b|\bwalk|marcha|retorno a calma|volta a calma/,
    figure: {
      poses: cycle(WALK_LEGS, WALK_ARMS, { hipY: 102, bob: 2, lean: 2 }),
      ms: [280, 280, 280, 280], key: 0, zones: ['calves', 'glutes'], steady: true,
    },
    steps: [
      t('Passos naturais, a pousar primeiro o calcanhar.'),
      t('Ombros soltos e olhar em frente.'),
      t('Os braços acompanham.'),
    ],
    watch: t('Olhar para o telemóvel: puxa o pescoço para a frente.'),
  },
  {
    id: 'run',
    match: /corrida|correr|\brun|sprint|trote|jogging|passadeira/,
    figure: {
      poses: cycle(RUN_LEGS, RUN_ARMS, { hipY: 98, bob: 5, lean: 9 }),
      ms: [170, 170, 170, 170], key: 0, zones: ['quads', 'calves', 'glutes'], steady: true,
    },
    steps: [
      t('Passos curtos, com o pé a cair por baixo do corpo.'),
      t('Tronco ligeiramente inclinado para a frente.'),
      t('Ombros soltos e braços dobrados a acompanhar.'),
    ],
    watch: t('Passadas demasiado largas, que travam a cada apoio.'),
  },
];

const plain = (name: string): string =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-–/()]/g, ' ')
    .replace(/\s+/g, ' ').trim();

/**
 * Os mesmos exercícios como se dizem em inglês, em espanhol e em francês, quando
 * a palavra portuguesa já não os apanha. A ordem que conta é a dos movimentos.
 */
const ALSO: Record<string, RegExp> = {
  'jump-squat': /sentadillas?.*salto|squats? saute/,
  thruster: /sentadilla.*press/,
  goblet: /sentadilla.*(mancuerna|kettlebell|pesa rusa|copa|sumo)|squat.*(haltere|kettlebell)/,
  'wall-sit': /sentadilla (isometrica|en la pared|contra la pared)|silla (isometrica|en la pared)|^chaise\b|chaise (contre|au|murale)/,
  'leg-press': /presse a cuisses|^presse$/,
  'leg-extension': /extension(es)? de (piernas?|rodillas?|cuadriceps)|extensions? (de |des )?(jambes?|quadriceps)/,
  'leg-curl': /curl femoral|curl de piernas?|flexion(es)? de piernas?|flexions? des? jambes? allonge|leg curl|ischio.*(machine|curl)/,
  'side-lunge': /(zancadas?|estocadas?).*lateral|fentes?.*laterales?|cossack/,
  'step-up': /subidas? al? (cajon|banco|escalon)|montees? (sur|de) (banc|caisse|marche|box)/,
  'box-jump': /salto.*cajon|saut.*(box|caisse)/,
  lunge: /zancada|estocada|\bfentes?\b/,
  squat: /sentadilla|flexions? de jambes/,
  romanian: /rumano|roumain|buenos dias|piernas rigidas|jambes tendues.*terre/,
  deadlift: /peso muerto|souleve de terre/,
  swing: /balanceo.*(kettlebell|pesa)/,
  'hip-thrust': /empuje de cadera|releve de bassin.*(banc|barre)/,
  bridge: /puente|\bpont\b|releve de bassin|elevacion(es)? (de )?(cadera|pelvis|pelvica)/,
  calf: /heel raise|pantorrilla|mollets?|elevacion(es)? de (talones|gemelos|puntas)|pointes de pieds/,
  'incline-press': /inclinado.*(banca|press)|(developpe|press).*incline/,
  'bench-press': /press (de )?(banca|pecho)|developpe couche|developpe.*halteres? (couche|au sol)/,
  fly: /apertura|cruces? (en|de) poleas?|\becartes?\b|\bflys?\b|vis a vis/,
  'knee-push-up': /knee push|flexion(es)?.*rodilla|pompes?.*genoux/,
  'push-up': /flexion(es)?( (de brazos|de pecho|inclinad|declinad|diamante|cerrad|abiert).*)?$|lagartijas?|\bpompes?\b/,
  'bench-dip': /bench dips?|chair dips?|fondos.*(banco|silla)|dips?.*(banc|chaise)/,
  dips: /\bfondos\b|paralelas|barres paralleles/,
  pulldown: /jalon(?!.*(cara|rostro))|polea alta|tirage (vertical|poulie haute|poitrine|nuque|haut)|poulie haute/,
  'pull-up': /dominadas?|\btractions?\b|barra de dominadas/,
  'seated-row': /(seated|cable).*\brow|remo.*(sentad|polea|maquina)|tirage (horizontal|poulie basse|assis)|\brameur\b|remo en maquina/,
  row: /^remo\b|remo (con|de|inclinado|unilateral|invertido)|rowing (barre|haltere|buste|unilateral|un bras|inverse)|tirage (buste|menton|bucheron)/,
  'face-pull': /jalon.*(cara|rostro)|tirage.*visage/,
  superman: /extension(es)? (lumbar|de espalda|du dos|lombaire)|extensions? (au banc|lombaires?)|hyperextension/,
  'lateral-raise': /elevacion(es)? laterale?s|elevations? laterales?/,
  'front-raise': /elevacion(es)? frontales|elevations? frontales?/,
  press: /press.*hombro|developpe.*(militaire|epaule|haltere)/,
  skullcrusher: /rompecraneos|barre au front/,
  curl: /flexion de biceps/,
  'arm-circles': /circulos.*brazos?|rotaciones? de (brazos?|hombros?)|(cercles?|rotations?).*(bras|epaules?)/,
  'side-plank': /plancha.*lateral|(gainage|planche).*(laterale?|cote)/,
  plank: /\bplancha\b|gainage|\bplanche\b/,
  climber: /grimpeur|escalador/,
  bicycle: /abdos?.*(velo|bicyclette)|abdominales.*bicicleta|bicyclette/,
  twist: /giros? rusos?|giros? de (tronco|torso)|rotations? (du |de )?(buste|tronc)/,
  'leg-raise': /elevacion(es)? de piernas|releves? de jambes|elevations? de jambes/,
  'dead-bug': /bicho muerto|insecte mort/,
  'bird-dog': /perro de caza|cuadrupedia|quatre pattes/,
  'cat-cow': /\bchat\b/,
  'sit-up': /releves? de buste|abdominales completos/,
  crunch: /encogimientos? abdominal|\babdos\b/,
  'jumping-jack': /saltos? de tijera|sauts? (d etoile|ecartes?)/,
  rope: /comba|cuerda|corde a sauter/,
  'high-knees': /(course|courir) sur place|(carrera|correr) en el (sitio|lugar)|run(ning)? in place|rodillas? (arriba|al pecho|elevadas|altas)|montees? de genoux|genoux hauts/,
  'butt-kicks': /talones? (al|a los) (gluteo|culo)|talons? fesses/,
  cycling: /\bvelo\b|pedalear|\bpedaler\b|cyclisme/,
  farmer: /granjero|paseo del|marche du fermier/,
  serve: /\bsaques?\b|\bservices?\b/,
  forehand: /raqueta|raquette|\bderecha\b|\breves\b|coup droit|\brevers\b/,
  shoot: /free throws?|lay ?ups?|lanzamiento|tiros? (libres?|a canasta|en suspension)|\btirs?\b.*(suspension|panier|franc)|lancers? francs?/,
  dribble: /\bregates?\b|\bbotes?\b (de|del|con)|manejo de balon|maniement/,
  kick: /\bpassing\b|\bshooting\b|finishing|\bdisparos?\b|\btiros? a (puerta|porteria)|\bpases?\b(?! de pecho)|toques? de balon|conduccion|\bfrappes?\b|jongl|conduite de balle/,
  'down-dog': /perro.*(abajo|boca)|chien.*(bas|tete)/,
  cobra: /esfinge|sphinx|estiramiento.*abdom|etirement.*abdo/,
  child: /\bnino\b|\benfant\b/,
  'quad-stretch': /(estir|etir|stretch).*(cuadri|muslo|quadri|cuisse)|quad.*stretch/,
  'hip-flexor': /(estir|etir|stretch).*(cadera|hanche|\bhip)/,
  'seated-hamstring': /(estir|etir|stretch).*(sentad|assis|seated)|(seated|sitting).*stretch/,
  'forward-fold': /(estir|etir|stretch).*(isquio|femoral|pierna|jambe|ischio|hamstring)|hamstring|tocar.*pies|flexion.*(tronco|avant)|forward fold/,
  walk: /caminar|caminata|\bandando\b|\bmarche(r)?\b|vuelta a la calma|retour au calme|cool ?down/,
  run: /\bjog\b|\bcarrera|courir|\bcourse\b|footing|cinta de correr|treadmill/,
};

const matches = (move: Move, clean: string): boolean =>
  move.match.test(clean) || (ALSO[move.id]?.test(clean) ?? false);

const WEIGHTS = new Set(['barbell', 'dumbbell', 'kettlebell']);

/**
 * Como se faz este exercício, ou null quando não há figura para ele.
 *
 * Sem carga, a figura larga os pesos nos exercícios que também se fazem assim:
 * mostrar uma barra a quem vai agachar só com o corpo era ensinar outra coisa.
 */
export function moveFor(name: string, bodyweight = false): Move | null {
  const clean = plain(name);
  const move = MOVES.find((candidate) => matches(candidate, clean)) ?? null;
  if (!move || !bodyweight || !(move.bare || move.light)) return move;
  const props = move.figure.props?.filter((prop) => prop.kind !== 'held' || !WEIGHTS.has(prop.what));
  return { ...move, figure: move.bare ?? { ...move.figure, props } };
}

/** Este exercício pede carga? Se não se conhece, pergunta-se à mesma. */
export function wantsLoad(name: string): boolean {
  const move = MOVES.find((candidate) => matches(candidate, plain(name)));
  if (!move) return true;
  return move.machine === true || (move.figure.props ?? []).some((prop) => prop.kind === 'cable'
    || prop.kind === 'platform' || (prop.kind === 'held' && WEIGHTS.has(prop.what)));
}

export const ZONE_LABELS: Record<Zone, string> = {
  chest: t('Peito'), back: t('Costas'), core: t('Abdominais'), glutes: t('Glúteos'), quads: t('Coxas à frente'),
  hams: t('Coxas atrás'), calves: t('Gémeos'), shoulders: t('Ombros'), biceps: t('Bíceps'), triceps: t('Tríceps'),
};
