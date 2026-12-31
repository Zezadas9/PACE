/**
 * Os ícones da casa, desenhados em vetor.
 *
 * Eram fotografias pequenas recortadas de uma folha: bonitas a quarenta píxeis,
 * com franjas à volta quando o fundo era preto, e inteiriças — um haltere que só
 * se podia abanar todo ao mesmo tempo. Em vetor cada parte é uma peça. As pernas
 * andam, a tampa do caixote abre, o ponteiro roda, e a aresta é limpa em
 * qualquer tamanho e em qualquer tema.
 *
 * Como se lê este ficheiro: cada desenho tem as suas tintas (`paints`, os
 * gradientes) e o seu corpo (`draw`), numa tela de 96 por 96 com a luz a vir de
 * cima e da esquerda. As classes `a-…` são as peças que mexem; o movimento está
 * todo em `styles/art.css`, para quem pede menos movimento o poder desligar de
 * uma vez.
 */

import { useId, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import type { FlameColor } from '../core/types';
import { t } from '../i18n';

/* --- As cores da chama ----------------------------------------------------------- */

export interface FlamePalette {
  /** Fora, do topo para a base; depois o meio; depois o coração. */
  outer: readonly [string, string];
  mid: readonly [string, string];
  core: readonly [string, string];
}

export const FLAME_PALETTES: Record<Exclude<FlameColor, 'auto'>, FlamePalette> = {
  laranja: { outer: ['#FF8A34', '#F0341C'], mid: ['#FFBE3D', '#FF7A1A'], core: ['#FFF6C2', '#FFD23F'] },
  vermelho: { outer: ['#FF5A52', '#B90E22'], mid: ['#FF9A4D', '#FF4F2B'], core: ['#FFEBB8', '#FFB74D'] },
  rosa: { outer: ['#FF74B1', '#CE1D66'], mid: ['#FFB0D3', '#FF5C9E'], core: ['#FFF4F9', '#FFCBE2'] },
  roxo: { outer: ['#B07CFF', '#5320B4'], mid: ['#D6B6FF', '#8B5CF6'], core: ['#FAF5FF', '#E0CBFF'] },
  azul: { outer: ['#4FB3FF', '#143FB8'], mid: ['#8EDCFF', '#2F8BFF'], core: ['#F3FCFF', '#BDEBFF'] },
  verde: { outer: ['#48E0A6', '#04704F'], mid: ['#A0F5BE', '#22B573'], core: ['#F7FFEF', '#D0F9B9'] },
  dourado: { outer: ['#FFD54A', '#CF7A00'], mid: ['#FFE98F', '#FFB300'], core: ['#FFFDF0', '#FFF3B0'] },
};

export const FLAME_LABELS: Record<FlameColor, string> = {
  auto: t('Automática'), laranja: t('Laranja'), vermelho: t('Vermelha'), rosa: t('Rosa'), roxo: t('Roxa'),
  azul: t('Azul'), verde: t('Verde'), dourado: t('Dourada'),
};

/** A cor de cada marco, para o caminho se ver e não só se contar. */
export function flameOfDays(days: number): Exclude<FlameColor, 'auto'> {
  if (days >= 365) return 'dourado';
  if (days >= 100) return 'verde';
  if (days >= 60) return 'azul';
  if (days >= 30) return 'roxo';
  if (days >= 14) return 'rosa';
  if (days >= 7) return 'vermelho';
  return 'laranja';
}

export function paletteFor(choice: FlameColor | undefined, days: number): FlamePalette {
  return FLAME_PALETTES[!choice || choice === 'auto' ? flameOfDays(days) : choice];
}

/** As variáveis que pintam uma chama com uma cor escolhida. Ver `flameStops`. */
export function flameVars(palette: FlamePalette): Record<`--flame-${string}`, string> {
  return {
    '--flame-o1': palette.outer[0], '--flame-o2': palette.outer[1],
    '--flame-m1': palette.mid[0], '--flame-m2': palette.mid[1],
    '--flame-c1': palette.core[0], '--flame-c2': palette.core[1],
  };
}

/* --- Ferramentas ------------------------------------------------------------------- */

type Direction = 'v' | 'h' | 'd' | 'r';
/** [nome, direção, cor de início, cor de fim, cor do meio] */
type Paint = readonly [string, Direction, string, string, string?];
type Use = (name: string) => string;

interface Drawing {
  paints: ReadonlyArray<Paint>;
  draw: (paint: Use) => ReactNode;
}

const AXIS: Record<Exclude<Direction, 'r'>, { x1: number; y1: number; x2: number; y2: number }> = {
  v: { x1: 0, y1: 0, x2: 0, y2: 1 },
  h: { x1: 0, y1: 0, x2: 1, y2: 0 },
  d: { x1: 0, y1: 0, x2: 1, y2: 1 },
};

function Gradient({ id, paint }: { id: string; paint: Paint }): ReactElement {
  const [, direction, from, to, middle] = paint;
  // `style`, e não o atributo: só assim uma variável de CSS serve de cor.
  const stops = (
    <>
      <stop offset="0" style={{ stopColor: from }} />
      {middle ? <stop offset="0.5" style={{ stopColor: middle }} /> : null}
      <stop offset="1" style={{ stopColor: to }} />
    </>
  );
  if (direction === 'r') {
    return <radialGradient id={id} cx="0.35" cy="0.3" r="0.8">{stops}</radialGradient>;
  }
  return <linearGradient id={id} {...AXIS[direction]}>{stops}</linearGradient>;
}

/** Um brilho branco, o mesmo em todos: é ele que dá o volume. */
const Shine = ({ d, o = 0.4 }: { d: string; o?: number }): ReactElement => (
  <path d={d} fill="#fff" opacity={o} />
);

const star = (cx: number, cy: number, r: number, inner = 0.42): string => {
  const points: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
};

/** A estrela de quatro pontas dos brilhos. */
const spark = (cx: number, cy: number, r: number): string => {
  const k = r * 0.16;
  return `M${cx} ${cy - r}C${cx + k} ${cy - k} ${cx + k} ${cy - k} ${cx + r} ${cy}`
    + `C${cx + k} ${cy + k} ${cx + k} ${cy + k} ${cx} ${cy + r}`
    + `C${cx - k} ${cy + k} ${cx - k} ${cy + k} ${cx - r} ${cy}`
    + `C${cx - k} ${cy - k} ${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
};

/* --- A chama -------------------------------------------------------------------------- */

const FLAME_OUTER = 'M49 5C53 20 71 29 75 48C77 44 78 40 77 35C87 46 90 58 85 70C80 84 66 92 48 92'
  + 'C30 92 16 84 11 70C7 58 11 46 20 35C20 41 22 46 26 49C27 33 41 24 49 5Z';
const FLAME_MID = 'M50 37C52 48 65 54 66 68C67 81 59 89 48 89C37 89 29 81 30 69C30 62 34 57 38 52'
  + 'C38 57 40 60 43 61C42 52 46 45 50 37Z';
const FLAME_CORE = 'M48 60C50 67 57 70 57 78C57 84 53 88 48 88C43 88 39 84 39 78C39 70 46 67 48 60Z';

/** A cor escolhida pela pessoa, se houver; senão, a deste marco. */
function flameStops(palette: FlamePalette): ReadonlyArray<Paint> {
  return [
    ['o', 'v', `var(--flame-o1, ${palette.outer[0]})`, `var(--flame-o2, ${palette.outer[1]})`],
    ['m', 'v', `var(--flame-m1, ${palette.mid[0]})`, `var(--flame-m2, ${palette.mid[1]})`],
    ['c', 'v', `var(--flame-c1, ${palette.core[0]})`, `var(--flame-c2, ${palette.core[1]})`],
    ['l', 'v', '#FFE27A', '#D98B00'],
  ];
}

const HEART = 'M48 86C20 66 8 50 8 33C8 19 18 10 30 10C38 10 44 14 48 21C52 14 58 10 66 10C78 10 88 19 88 33C88 50 76 66 48 86Z';

function heart(from: string, to: string, pulse = false): Drawing {
  return {
    paints: [['h', 'd', from, to]],
    draw: (p) => (
      <g className="a-beat">
        <path d={HEART} fill={p('h')} />
        <Shine d="M17 32C17 24 22 18 30 18C35 18 35 23 31 24C26 25 24 28 24 34C24 39 17 38 17 32Z" o={0.55} />
        {pulse ? (
          <path d="M18 46H34L41 32L51 60L58 46H78" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
      </g>
    ),
  };
}

const LAUREL = [[13, 84, -62], [6, 72, -84], [4, 59, -104], [7, 46, -124]] as const;

function flame(days: number): Drawing {
  const scale = days >= 30 ? 0.86 : days >= 7 ? 1 : days >= 3 ? 0.95 : 0.84;
  const sparks = days >= 100 ? 4 : days >= 60 ? 3 : days >= 30 ? 2 : 0;
  const laurel = days >= 365;
  return {
    paints: flameStops(FLAME_PALETTES[flameOfDays(days)]),
    draw: (p) => (
      <>
        {laurel ? [1, -1].map((side) => (
          <g key={side} transform={side === 1 ? undefined : 'matrix(-1 0 0 1 96 0)'}>
            {LAUREL.map(([x, y, angle]) => (
              <ellipse
                key={y} cx={x + 4} cy={y} rx="7" ry="3.4" fill={p('l')}
                transform={`rotate(${angle} ${x + 4} ${y})`}
              />
            ))}
          </g>
        )) : null}
        <g transform={`translate(48 92) scale(${laurel ? 0.74 : scale}) translate(-48 -92)`}>
          <path className="a-flame-outer" d={FLAME_OUTER} fill={p('o')} />
          <g className="a-flame-outer">
            <Shine d="M24 56C19 64 20 73 26 79C23 71 23 64 27 57C28 54 26 53 24 56Z" o={0.32} />
          </g>
          <path className="a-flame-mid" d={FLAME_MID} fill={p('m')} />
          <path className="a-flame-core" d={FLAME_CORE} fill={p('c')} />
        </g>
        {[[80, 18, 7], [14, 24, 5.5], [88, 40, 4.5], [22, 10, 4]].slice(0, sparks).map(([x, y, r], i) => (
          <path
            key={x} className="a-twinkle" d={spark(x!, y!, r!)} fill={p('m')}
            style={{ '--n': i } as CSSProperties}
          />
        ))}
      </>
    ),
  };
}

/* --- Peças que se repetem ---------------------------------------------------------------- */

function calendar(p: Use, mark: ReactNode): ReactNode {
  return (
    <>
      <rect x="13" y="17" width="70" height="69" rx="14" fill={p('page')} stroke="#BAC4D6" strokeWidth="1.2" />
      <path d="M13 31C13 23 19 17 27 17H69C77 17 83 23 83 31V38H13Z" fill={p('head')} />
      <Shine d="M20 25C21 22 24 20 28 20H60C50 23 32 23 20 29Z" o={0.35} />
      {[31, 65].map((x) => (
        <rect key={x} x={x - 3.5} y="9" width="7" height="17" rx="3.5" fill={p('ring')} />
      ))}
      {[46, 58, 70].map((y) => [23, 37, 51, 65].map((x) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="8.5" height="8" rx="2.5" fill="#AEB7C9" opacity="0.75" />
      )))}
      {mark}
    </>
  );
}

const CALENDAR_PAINTS: ReadonlyArray<Paint> = [
  ['page', 'v', '#FFFFFF', '#D9DFEA'], ['head', 'v', '#FF6B5E', '#DB2A2A'], ['ring', 'v', '#F4F6FA', '#9AA5BA'],
];

/**
 * Uma pessoa de lado, com ombros, ancas e joelhos a sério.
 *
 * As pernas são duas peças encaixadas: a coxa roda na anca, e a canela roda no
 * joelho por cima disso. É o que faz isto andar, em vez de deslizar.
 */
function person(p: Use, running: boolean): ReactNode {
  const leg = (side: 'near' | 'far'): ReactNode => (
    <g
      className={`a-thigh a-${side}`} stroke={p(side)}
      transform={`rotate(${side === 'near' ? -24 : 22} 46 54)`}
    >
      <path d="M46 54V70" />
      <g className="a-shin" transform={`rotate(${running ? 34 : 8} 46 70)`}><path d="M46 70V85M46 86H51" /></g>
    </g>
  );
  const arm = (side: 'near' | 'far'): ReactNode => (
    <g
      className={`a-arm a-${side}`} stroke={p(side)} strokeWidth="7.5"
      transform={`rotate(${side === 'near' ? 24 : -24} 49 32)`}
    >
      <path d={running ? 'M49 32L46 45L57 47' : 'M49 32L47 45L51 56'} />
    </g>
  );
  return (
    <g
      className={running ? 'a-person is-running' : 'a-person'}
      fill="none" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round"
    >
      {arm('far')}
      {leg('far')}
      <path d={running ? 'M50 33L46 53' : 'M49 33L46 53'} stroke={p('near')} strokeWidth="14" />
      {leg('near')}
      <circle cx={running ? 55 : 51} cy="15" r="9.5" fill={p('head')} />
      {arm('near')}
    </g>
  );
}

const speedLines = (p: Use, y: ReadonlyArray<number>): ReactNode => y.map((line, i) => (
  <rect
    key={line} className="a-speed" x={i % 2 === 0 ? 2 : 8} y={line} width={i % 2 === 0 ? 20 : 14}
    height="5" rx="2.5" fill={p('speed')} style={{ '--n': i } as CSSProperties}
  />
));

function ball(body: ReactNode): ReactNode {
  return (
    <>
      <ellipse className="a-ball-shadow" cx="48" cy="90" rx="22" ry="3.5" fill="#000" opacity="0.2" />
      <g className="a-ball">{body}</g>
    </>
  );
}

function bars(p: Use, heights: ReadonlyArray<readonly [number, number, string]>, width: number): ReactNode {
  return heights.map(([x, height, paint], i) => (
    <g key={x} className="a-bar" style={{ '--n': i } as CSSProperties}>
      <rect x={x} y={86 - height} width={width} height={height} rx="5" fill={p(paint)} />
      <rect x={x + 3} y={90 - height} width="3" height={Math.max(4, height - 12)} rx="1.5" fill="#fff" opacity="0.4" />
    </g>
  ));
}

function saladBowl(p: Use): ReactNode {
  return (
    <>
      <g className="a-leaf-left" fill={p('leaf')}>
        <path d="M30 50C14 46 9 32 15 22C20 25 21 21 26 19C28 23 33 21 37 24C35 29 41 31 41 38C41 44 37 49 30 50Z" />
        <path d="M17 27C23 32 27 39 30 48" stroke="#D7F7B8" strokeWidth="2.2" fill="none" opacity="0.7" strokeLinecap="round" />
      </g>
      <g className="a-leaf-right" fill={p('leaf2')}>
        <path d="M58 50C44 44 42 28 50 16C55 20 58 15 64 16C64 21 71 21 73 26C70 30 74 35 72 41C70 47 64 51 58 50Z" />
        <path d="M56 22C59 30 60 39 59 48" stroke="#D7F7B8" strokeWidth="2.2" fill="none" opacity="0.7" strokeLinecap="round" />
      </g>
      <g className="a-bob" style={{ '--n': 1 } as CSSProperties}>
        <ellipse cx="72" cy="42" rx="12" ry="15" fill={p('avocado')} transform="rotate(24 72 42)" />
        <ellipse cx="72" cy="42" rx="8.6" ry="11.4" fill="#F0F3A6" transform="rotate(24 72 42)" />
        <circle cx="70.5" cy="45" r="5" fill={p('pit')} />
      </g>
      <g className="a-bob">
        <circle cx="33" cy="44" r="12.5" fill={p('tomato')} />
        <Shine d="M25 40C26 36 29 34 33 34C30 36 28 38 27 42C26 43 25 42 25 40Z" o={0.55} />
      </g>
      <g className="a-bob" style={{ '--n': 2 } as CSSProperties}>
        <circle cx="50" cy="42" r="7" fill={p('berry')} />
        <circle cx="48" cy="39.5" r="1.9" fill="#fff" opacity="0.6" />
      </g>
      <path d="M8 49C8 46 10 45 12 45H84C86 45 88 46 88 49C88 72 71 87 48 87C25 87 8 72 8 49Z" fill={p('bowl')} />
      <Shine d="M15 53C17 66 24 75 34 80C25 71 21 63 20 53C20 50 15 50 15 53Z" o={0.45} />
      <rect x="8" y="45" width="80" height="6.5" rx="3.2" fill="#fff" opacity="0.35" />
    </>
  );
}

const SALAD_PAINTS: ReadonlyArray<Paint> = [
  ['leaf', 'd', '#7BD74A', '#1F8A32'], ['leaf2', 'd', '#9BE35C', '#2B9A3A'],
  ['tomato', 'r', '#FF7A66', '#D11F1F'], ['avocado', 'd', '#7CB342', '#33691E'],
  ['pit', 'r', '#B9794A', '#6B3B1C'], ['berry', 'r', '#7F8CF5', '#2C2F92'],
];

/* --- Os desenhos --------------------------------------------------------------------------- */

const ART = {
  'sequencia': flame(3),
  'streak-1': flame(1),
  'streak-3': flame(3),
  'streak-7': flame(7),
  'streak-14': flame(14),
  'streak-30': flame(30),
  'streak-60': flame(60),
  'streak-100': flame(100),
  'streak-365': flame(365),

  'agenda': {
    paints: [...CALENDAR_PAINTS, ['today', 'd', '#FF7A66', '#D42A2A']],
    draw: (p) => calendar(p, (
      <g className="a-pop" style={{ transformOrigin: '55.5px 62px' }}>
        <rect x="48.5" y="55" width="14" height="14" rx="4.5" fill={p('today')} />
        <path d="M52 62L54.8 64.8L59.4 59.4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    )),
  },
  'dias-perfeitos': {
    paints: [...CALENDAR_PAINTS, ['gold', 'd', '#FFD95A', '#F08A00']],
    draw: (p) => calendar(p, (
      <g className="a-badge" style={{ transformOrigin: '71px 72px' }}>
        <circle cx="71" cy="72" r="17" fill={p('gold')} />
        <circle cx="71" cy="72" r="13.5" fill="none" stroke="#fff" strokeWidth="1.5" opacity="0.55" />
        <path d={star(71, 72, 9.5)} fill="#fff" strokeLinejoin="round" stroke="#fff" strokeWidth="2" />
      </g>
    )),
  },

  'treinos': {
    paints: [
      ['bar', 'v', '#F5F7FB', '#8791A5'], ['plate', 'h', '#FF7A5C', '#D1242B', '#FF4B3E'],
      ['small', 'h', 'var(--art-ink-1)', 'var(--art-ink-2)'],
    ],
    draw: (p) => (
      <g className="a-lift">
        <g transform="rotate(-18 48 48)">
          <rect x="6" y="43.5" width="84" height="9" rx="4.5" fill={p('bar')} />
          {[42, 46, 50, 54].map((x) => <path key={x} d={`M${x} 45V51`} stroke="#5D667A" strokeWidth="1.4" opacity="0.6" />)}
          {[[24, 20, 12, 56, 'plate'], [60, 20, 12, 56, 'plate'], [13, 28, 11, 40, 'small'], [72, 28, 11, 40, 'small']]
            .map(([x, y, w, h, paint]) => (
              <g key={String(x)}>
                <rect x={x} y={y} width={w} height={h} rx="5" fill={p(String(paint))} />
                <rect x={Number(x) + 2.4} y={Number(y) + 6} width="2.6" height={Number(h) - 18} rx="1.3" fill="#fff" opacity="0.45" />
              </g>
            ))}
        </g>
      </g>
    ),
  },

  'corrida': {
    paints: [
      ['speed', 'h', '#FFC14D', '#FF5A3C'], ['upper', 'd', '#FF8A4C', '#E3245C', '#FF4F57'],
      ['sole', 'v', '#FFFFFF', '#C9D1E0'], ['heel', 'v', '#6D28D9', '#3B1390'],
    ],
    draw: (p) => (
      <>
        {speedLines(p, [44, 55, 66])}
        <g className="a-shoe">
          <g transform="rotate(-16 54 56) translate(6 0)">
            <path d="M20 38C20 32 25 29 30 32C35 36 41 35 45 30L49 26C52 24 55 25 57 28C62 39 70 45 79 48C87 51 90 56 89 63H18C17 55 19 47 20 38Z" fill={p('upper')} />
            <path d="M20 38C20 32 25 29 30 32C31 42 31 53 29 63H18C17 55 19 47 20 38Z" fill={p('heel')} />
            <path d="M34 60C47 59 57 53 63 43L69 47C63 57 52 62 40 63Z" fill="#fff" opacity="0.95" />
            <path d="M50 33L58 29M54 39L62 35M59 44L67 40" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            <Shine d="M36 37C41 38 46 35 49 30C48 38 43 42 36 42Z" o={0.3} />
            <path d="M15 62H90C92 62 92 65 91 67C89 73 85 75 79 75H25C18 75 14 71 14 65C14 63 14 62 15 62Z" fill={p('sole')} />
            <path d="M24 70H82" stroke="#FF6A3D" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      </>
    ),
  },
  'bicicleta': {
    paints: [['frame', 'd', '#3FD8F0', '#0A84C6'], ['tyre', 'v', 'var(--art-ink-1)', 'var(--art-ink-2)']],
    draw: (p) => (
      <g className="a-ride">
        {[22, 74].map((x) => (
          <g key={x} className="a-wheel" style={{ transformOrigin: `${x}px 63px` }}>
            <circle cx={x} cy="63" r="17" fill="none" stroke={p('tyre')} strokeWidth="5" />
            {[0, 45, 90, 135].map((angle) => (
              <path key={angle} d={`M${x - 14} 63H${x + 14}`} stroke="#9AA5BA" strokeWidth="1.4" transform={`rotate(${angle} ${x} 63)`} />
            ))}
            <circle cx={x} cy="63" r="3" fill="#C9D1E0" />
          </g>
        ))}
        <g fill="none" stroke={p('frame')} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 63L35 39H64L45 63H22ZM45 63L33 31M74 63L62 28" />
        </g>
        <path d="M26 30H40" stroke={p('tyre')} strokeWidth="6" strokeLinecap="round" />
        <path d="M62 28L60 23H70C73 23 74 26 72 28" fill="none" stroke={p('tyre')} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <g className="a-wheel" style={{ transformOrigin: '45px 63px' }}>
          <path d="M45 55V71M41 55H49M41 71H49" stroke="#FFB020" strokeWidth="3.4" strokeLinecap="round" />
        </g>
        <circle cx="45" cy="63" r="4.4" fill="#FFB020" />
      </g>
    ),
  },
  'caminhada': {
    paints: [['near', 'v', '#3ADFA6', '#0B8F6C'], ['far', 'v', '#1E9B78', '#07573F'], ['head', 'r', '#7BF0C6', '#12A47C']],
    draw: (p) => person(p, false),
  },
  'caminhada-rapida': {
    paints: [
      ['near', 'v', '#5B9DFF', '#2746D8'], ['far', 'v', '#3A64D8', '#172A86'],
      ['head', 'r', '#93C1FF', '#2F62EA'], ['speed', 'h', '#8EC5FF', '#3B7BFF'],
    ],
    draw: (p) => <>{speedLines(p, [34, 46, 58])}{person(p, true)}</>,
  },
  'hiking': {
    paints: [
      ['back', 'd', '#7ED9C3', '#2D8C86'], ['front', 'd', '#4FB99F', '#1C5F63'],
      ['snow', 'v', '#FFFFFF', '#D5E8F2'], ['sun', 'r', '#FFE27A', '#FF9D1E'],
    ],
    draw: (p) => (
      <>
        <circle className="a-sunrise" cx="72" cy="24" r="11" fill={p('sun')} />
        <path d="M6 82C3 82 2 79 4 76L34 23C36 19 40 19 42 23L72 76C74 79 73 82 70 82Z" fill={p('back')} />
        <path d="M34 23C36 19 40 19 42 23L51 39C48 43 45 38 42 42C39 46 36 39 33 42C30 45 28 41 25 39Z" fill={p('snow')} />
        <path d="M40 84C37 84 36 81 38 78L62 41C64 38 67 38 69 41L92 78C94 81 93 84 90 84Z" fill={p('front')} />
        <path d="M62 41C64 38 67 38 69 41L76 52C73 55 71 51 68 54C65 57 62 52 60 54C58 55 56 53 55 52Z" fill={p('snow')} />
      </>
    ),
  },

  'alimentacao': {
    paints: [...SALAD_PAINTS, ['bowl', 'v', '#8FD0FF', '#2F6FE0']],
    draw: saladBowl,
  },
  'refeicoes': {
    paints: [...SALAD_PAINTS, ['bowl', 'v', '#FFC27A', '#EE6C2A']],
    draw: saladBowl,
  },
  'hidratacao': {
    paints: [['drop', 'd', '#6FD3FF', '#1554D6', '#2B93FF'], ['wave', 'v', '#BDEBFF', '#4FB3FF']],
    draw: (p) => (
      <g className="a-drop">
        <path d="M48 7C52 20 78 40 78 62C78 79 65 90 48 90C31 90 18 79 18 62C18 40 44 20 48 7Z" fill={p('drop')} />
        <path className="a-wave" d="M22 66C30 60 36 60 44 65C52 70 60 70 74 63C74 78 63 87 48 87C34 87 23 79 22 66Z" fill={p('wave')} opacity="0.55" />
        <Shine d="M35 38C28 47 25 55 27 65C28 69 33 68 32 64C31 56 34 49 39 42C41 38 38 35 35 38Z" o={0.65} />
        <circle cx="62" cy="52" r="3" fill="#fff" opacity="0.5" />
      </g>
    ),
  },

  'sono': {
    paints: [['moon', 'd', '#8E9BFF', '#7A2BD0', '#5A5BEA'], ['gold', 'd', '#FFE27A', '#FFA51E']],
    draw: (p) => (
      <>
        <g className="a-rock">
          <path d="M56 9C35 9 15 26 15 50C15 73 33 89 54 89C69 89 80 81 85 70C82 71 78 72 74 72C55 72 41 58 41 40C41 27 47 16 56 9Z" fill={p('moon')} />
          <Shine d="M30 27C22 36 20 50 24 62C26 66 30 64 29 60C26 49 28 38 35 29C38 25 33 23 30 27Z" o={0.4} />
          <circle cx="36" cy="66" r="4" fill="#fff" opacity="0.14" /><circle cx="49" cy="78" r="3" fill="#fff" opacity="0.14" />
        </g>
        <path className="a-twinkle" d={star(66, 31, 10)} fill={p('gold')} stroke={p('gold')} strokeWidth="2" strokeLinejoin="round" />
        <path className="a-twinkle" style={{ '--n': 1 } as CSSProperties} d={star(83, 48, 6.5)} fill={p('gold')} />
        <path className="a-twinkle" style={{ '--n': 2 } as CSSProperties} d={star(82, 17, 4.5)} fill={p('gold')} />
      </>
    ),
  },
  'ia': {
    paints: [['big', 'd', '#7CC8FF', '#E04BC3', '#7A5CFF'], ['a', 'd', '#FFD36E', '#FF7A45'], ['b', 'd', '#7CF0D0', '#2AA9FF']],
    draw: (p) => (
      <>
        <g className="a-spin-pulse">
          <path d={spark(43, 52, 38)} fill={p('big')} stroke={p('big')} strokeWidth="7" strokeLinejoin="round" />
          <Shine d="M42 26C41 40 35 47 22 50C32 45 38 38 42 26Z" o={0.5} />
        </g>
        <path className="a-twinkle" d={spark(77, 21, 14)} fill={p('a')} stroke={p('a')} strokeWidth="3" strokeLinejoin="round" />
        <path className="a-twinkle" style={{ '--n': 1 } as CSSProperties} d={spark(80, 77, 10)} fill={p('b')} stroke={p('b')} strokeWidth="3" strokeLinejoin="round" />
      </>
    ),
  },
  'perfil': {
    paints: [['disc', 'd', '#5FD6B0', '#15705A'], ['skin', 'v', '#FFFFFF', '#DCE8E4']],
    draw: (p) => (
      <>
        <circle cx="48" cy="48" r="40" fill={p('disc')} />
        <path d="M21 77.5C24 64 35 58 48 58C61 58 72 64 75 77.5C68 84 58 88 48 88C38 88 28 84 21 77.5Z" fill={p('skin')} />
        <g className="a-nod"><circle cx="48" cy="38" r="15.5" fill={p('skin')} /></g>
        <Shine d="M17 40C20 26 31 16 45 14C32 20 24 29 22 42C21 46 16 45 17 40Z" o={0.35} />
      </>
    ),
  },
  'equipa': {
    paints: [
      ['left', 'd', '#A98BFF', '#5B32D6'], ['right', 'd', '#FFD15C', '#F08A00'], ['front', 'd', '#FF8A70', '#D92B4B'],
    ],
    draw: (p) => (
      <>
        <g className="a-nod" style={{ '--n': 1 } as CSSProperties}>
          <circle cx="25" cy="30" r="12.5" fill={p('left')} />
          <path d="M5 73C5 56 13 47 25 47C37 47 45 56 45 73C45 76 43 78 40 78H10C7 78 5 76 5 73Z" fill={p('left')} />
        </g>
        <g className="a-nod" style={{ '--n': 2 } as CSSProperties}>
          <circle cx="71" cy="30" r="12.5" fill={p('right')} />
          <path d="M51 73C51 56 59 47 71 47C83 47 91 56 91 73C91 76 89 78 86 78H56C53 78 51 76 51 73Z" fill={p('right')} />
        </g>
        <g className="a-nod">
          <circle cx="48" cy="36" r="15" fill={p('front')} />
          <path d="M22 84C22 64 32 55 48 55C64 55 74 64 74 84C74 87 72 89 69 89H27C24 89 22 87 22 84Z" fill={p('front')} />
          <Shine d="M37 34C38 28 42 24 48 24C44 26 41 30 40 36C39 39 36 38 37 34Z" o={0.5} />
        </g>
      </>
    ),
  },

  'progresso': {
    paints: [
      ['1', 'v', '#FFD15C', '#F59300'], ['2', 'v', '#FF7FB0', '#DB1F66'], ['3', 'v', '#A98BFF', '#5B32D6'],
      ['4', 'v', '#5CE0A0', '#11935A'], ['arrow', 'h', '#FF9A3D', '#FF3D55'],
    ],
    draw: (p) => (
      <>
        {bars(p, [[9, 22, '1'], [29, 34, '2'], [49, 44, '3'], [69, 58, '4']], 17)}
        <g className="a-arrow" fill="none" stroke={p('arrow')} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path className="a-trace" pathLength="1" d="M10 50L30 36L44 40L74 14" />
          <path d="M62 12H76V26" />
        </g>
      </>
    ),
  },
  'consistencia': {
    paints: [['1', 'v', '#8CD0FF', '#2F86F0'], ['2', 'v', '#5FAEFF', '#1C5FE0'], ['3', 'v', '#4C8DFF', '#1238B8']],
    draw: (p) => bars(p, [[12, 34, '1'], [38, 54, '2'], [64, 76, '3']], 21),
  },
  'melhor-sequencia': {
    paints: [['cup', 'h', '#FFE27A', '#E88A00', '#FFC02E'], ['base', 'v', '#B8651B', '#6E3508'], ['white', 'v', '#FFFFFF', '#FFF0C2']],
    draw: (p) => (
      <g className="a-trophy">
        <path d="M27 20H14C11 20 9 22 9 25C9 39 18 48 31 49M69 20H82C85 20 87 22 87 25C87 39 78 48 65 49" fill="none" stroke={p('cup')} strokeWidth="6.5" strokeLinecap="round" />
        <path d="M43 58H53L56 74H40Z" fill={p('cup')} />
        <path d="M23 13C23 11 25 9 27 9H69C71 9 73 11 73 13C73 38 66 61 48 61C30 61 23 38 23 13Z" fill={p('cup')} />
        <Shine d="M31 17C31 32 34 44 41 52C36 43 35 31 36 18C36 14 31 14 31 17Z" o={0.6} />
        <path className="a-pop" style={{ transformOrigin: '49px 31px' }} d={star(49, 31, 11)} fill={p('white')} stroke={p('white')} strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="31" y="72" width="34" height="8" rx="4" fill={p('cup')} />
        <rect x="25" y="79" width="46" height="10" rx="4" fill={p('base')} />
      </g>
    ),
  },
  'objetivos': {
    paints: [['red', 'r', '#FF7364', '#CE1B26'], ['white', 'v', '#FFFFFF', '#E4E9F2'], ['shaft', 'h', '#FFC04D', '#F07A1A']],
    draw: (p) => (
      <>
        <g className="a-target">
          <circle cx="44" cy="52" r="37" fill={p('red')} />
          <circle cx="44" cy="52" r="28" fill={p('white')} />
          <circle cx="44" cy="52" r="19" fill={p('red')} />
          <circle cx="44" cy="52" r="10" fill={p('white')} />
          <circle cx="44" cy="52" r="4.5" fill={p('red')} />
          <Shine d="M14 41C18 28 28 20 41 18C30 23 22 31 19 43C18 47 13 45 14 41Z" o={0.45} />
        </g>
        <g className="a-dart">
          <path d="M44 52L76 20" stroke={p('shaft')} strokeWidth="5" strokeLinecap="round" />
          <path d="M72 24L72 12L82 3L84 12L93 14L84 24Z" fill={p('shaft')} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
        </g>
      </>
    ),
  },
  'estatisticas': {
    paints: [['1', 'd', '#A98BFF', '#5B32D6'], ['2', 'd', '#FF7FB0', '#DB1F66'], ['3', 'd', '#FFD15C', '#F07F00'], ['4', 'd', '#4FE0C8', '#0E8A80']],
    draw: (p) => (
      <>
        <path className="a-slice" style={{ '--dx': '3px', '--dy': '-3px' } as CSSProperties} d="M51 44V8C71 8 87 24 87 44Z" fill={p('1')} />
        <path className="a-slice" style={{ '--dx': '4px', '--dy': '1px', '--n': 1 } as CSSProperties} d="M53 49H87C87 60 82 70 75 77Z" fill={p('2')} />
        <path className="a-slice" style={{ '--dx': '0px', '--dy': '4px', '--n': 2 } as CSSProperties} d="M48 52L70 80C58 91 36 91 23 79Z" fill={p('3')} />
        <path className="a-slice" style={{ '--dx': '-4px', '--dy': '0px', '--n': 3 } as CSSProperties} d="M45 9V47L19 75C4 56 6 18 45 9Z" fill={p('4')} />
      </>
    ),
  },

  'cadeado': {
    // Mais escuro nas pontas: em branco, a perna da esquerda desaparecia no
    // fundo claro e o cadeado fechado parecia aberto.
    paints: [['steel', 'h', '#98A4B8', '#76829A', '#D3DAE6'], ['body', 'd', '#FFDA6B', '#E58600', '#FFB52E'], ['hole', 'v', '#7A3E04', '#4A2402']],
    draw: (p) => (
      <g className="a-lock">
        <path className="a-shackle" d="M29 48V31C29 19 37 11 48 11C59 11 67 19 67 31V48" fill="none" stroke={p('steel')} strokeWidth="9" strokeLinecap="round" />
        <rect x="17" y="41" width="62" height="47" rx="13" fill={p('body')} />
        <Shine d="M24 53C24 49 27 47 31 47H56C44 50 33 53 29 64C27 68 24 66 24 62Z" o={0.45} />
        <g className="a-pop" style={{ transformOrigin: '48px 65px' }}>
          <circle cx="48" cy="60" r="6.5" fill={p('hole')} /><path d="M45 62H51L53 76H43Z" fill={p('hole')} strokeLinejoin="round" />
        </g>
      </g>
    ),
  },
  'caixote': {
    paints: [['body', 'h', '#FF7364', '#C81A26', '#F23B3B'], ['lid', 'v', '#FF8A7A', '#D92530']],
    draw: (p) => (
      <>
        <path d="M20 32H76L71 82C70 87 67 89 62 89H34C29 89 26 87 25 82Z" fill={p('body')} />
        {[37, 48, 59].map((x) => <path key={x} d={`M${x} 43V77`} stroke="#8E0F18" strokeWidth="4.5" strokeLinecap="round" opacity="0.55" />)}
        <Shine d="M27 38L31 78C32 81 34 80 34 77L32 38Z" o={0.3} />
        <g className="a-lid">
          <path d="M37 20V15C37 11 39 9 43 9H53C57 9 59 11 59 15V20" fill="none" stroke={p('lid')} strokeWidth="5.5" />
          <rect x="13" y="19" width="70" height="12" rx="6" fill={p('lid')} />
          <rect x="19" y="21.5" width="40" height="3" rx="1.5" fill="#fff" opacity="0.45" />
        </g>
      </>
    ),
  },
  'planos': {
    paints: [['page', 'v', '#FFFFFF', '#D5DDEA'], ['pencil', 'h', '#FFD15C', '#F58A00'], ['clip', 'v', '#7FA8FF', '#2F55DB']],
    draw: (p) => (
      <>
        <rect x="13" y="13" width="60" height="75" rx="12" fill={p('page')} stroke="#BAC4D6" strokeWidth="1.2" />
        <rect x="30" y="7" width="26" height="13" rx="6" fill={p('clip')} />
        {[[33, 40], [47, 34], [61, 24]].map(([y, w], i) => (
          <path
            key={y} className="a-trace" pathLength="1" d={`M24 ${y}H${24 + w!}`} stroke="#6F86B8"
            strokeWidth="5.5" strokeLinecap="round" style={{ '--n': i } as CSSProperties}
          />
        ))}
        <g className="a-pencil">
          <path d="M56 64L82 34C84 32 87 32 89 34L92 37C94 39 94 42 92 44L65 73Z" fill={p('pencil')} />
          <path d="M78 38.5L82 34C84 32 87 32 89 34L92 37C94 39 94 42 92 44L88 48Z" fill="#FF6F91" />
          <path d="M56 64L65 73L52 78Z" fill="#FFE3BF" /><path d="M53.6 73L57 76.2L52 78Z" fill="#3B3F4A" />
        </g>
      </>
    ),
  },
  'saude': heart('#FF6B7F', '#C4123A', true),
  'imc-baixo': heart('#6FC8FF', '#1554D6'),
  'imc-normal': heart('#7BE08F', '#12803F'),
  'imc-alto': heart('#FFB259', '#D9480F'),
  'relaxamento': {
    paints: [['back', 'v', '#FFB6D6', '#E0558F'], ['mid', 'v', '#FFCDE3', '#EE6FA5'], ['front', 'v', '#FFE8F2', '#F58DBA'], ['leaf', 'd', '#6FE0A0', '#0B7A4B']],
    draw: (p) => (
      <>
        <path d="M8 68C24 64 38 68 48 80C34 88 16 84 8 68ZM88 68C72 64 58 68 48 80C62 88 80 84 88 68Z" fill={p('leaf')} />
        <g className="a-lift">
          <path d="M48 78C28 76 14 64 9 44C24 44 40 54 48 78ZM48 78C68 76 82 64 87 44C72 44 56 54 48 78Z" fill={p('back')} />
          <path d="M48 78C30 68 23 50 26 28C40 36 49 54 48 78ZM48 78C66 68 73 50 70 28C56 36 47 54 48 78Z" fill={p('mid')} />
          <path d="M48 78C34 62 34 38 48 16C62 38 62 62 48 78Z" fill={p('front')} />
          <Shine d="M45 32C39 44 39 56 43 65C45 68 48 66 47 62C44 53 45 43 48 35C49 31 47 29 45 32Z" o={0.55} />
        </g>
      </>
    ),
  },
  'frequencia': {
    paints: [['wave', 'v', '#A79BFF', '#4B2FD8']],
    draw: (p) => (
      <>
        {[[8, 16], [23, 36], [38, 60], [53, 76], [68, 40], [83, 18]].map(([x, height], i) => (
          <rect
            key={x} className="a-level" style={{ '--n': i } as CSSProperties}
            x={x! - 3} y={48 - height! / 2} width="11" height={height} rx="5.5" fill={p('wave')}
          />
        ))}
      </>
    ),
  },
  'relogio': {
    paints: [['case', 'd', '#FF9A5C', '#E0341F'], ['face', 'v', '#FFFFFF', '#DDE4EF'], ['steel', 'h', '#F1F4F9', '#8490A6']],
    draw: (p) => (
      <>
        <rect x="41" y="4" width="14" height="13" rx="4" fill={p('steel')} />
        <rect x="70" y="16" width="13" height="8" rx="4" fill={p('steel')} transform="rotate(45 76.5 20)" />
        <circle cx="48" cy="53" r="37" fill={p('case')} />
        <circle cx="48" cy="53" r="28.5" fill={p('face')} />
        {[0, 90, 180, 270].map((angle) => (
          <path key={angle} d="M48 29V34" stroke="#8490A6" strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${angle} 48 53)`} />
        ))}
        <path className="a-hand" d="M48 53V34" stroke="#E0341F" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="48" cy="53" r="4.5" fill="#2B2F3A" />
      </>
    ),
  },
  'lembretes': {
    paints: [['bell', 'd', '#FFE07A', '#EA8500', '#FFBB2E'], ['clapper', 'r', '#FFB347', '#B75B00'], ['badge', 'd', '#FF6B6B', '#D01F3C']],
    draw: (p) => (
      <>
        <g className="a-bell">
          <path d="M43 12C43 5 53 5 53 12" fill="none" stroke={p('bell')} strokeWidth="5" />
          <circle className="a-clapper" cx="48" cy="80" r="9" fill={p('clapper')} />
          <path d="M48 11C64 11 72 24 72 40C72 56 77 62 82 67C85 70 83 75 79 75H17C13 75 11 70 14 67C19 62 24 56 24 40C24 24 32 11 48 11Z" fill={p('bell')} />
          <Shine d="M36 21C31 27 30 36 30 45C30 50 35 50 35 45C35 36 36 29 41 23C44 19 39 17 36 21Z" o={0.55} />
        </g>
        <g className="a-pop" style={{ transformOrigin: '74px 24px' }}>
          <circle cx="74" cy="24" r="13" fill={p('badge')} />
          <path d="M71 20L75 17.5V30.5" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </>
    ),
  },
  'som': {
    paints: [['tile', 'd', '#FF7FC0', '#6B35E8'], ['note', 'v', '#FFFFFF', '#F0E4FF']],
    draw: (p) => (
      <>
        <rect x="10" y="10" width="76" height="76" rx="21" fill={p('tile')} />
        <Shine d="M18 31C18 23 23 18 31 18H60C40 22 26 30 23 48C22 53 18 52 18 47Z" o={0.28} />
        <g className="a-note">
          <path d="M39 64V31L66 25V58" fill="none" stroke={p('note')} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M39 39L66 33" stroke={p('note')} strokeWidth="6" />
          <ellipse cx="32.5" cy="65" rx="9.5" ry="7.5" fill={p('note')} /><ellipse cx="59.5" cy="59" rx="9.5" ry="7.5" fill={p('note')} />
        </g>
      </>
    ),
  },
  'vibracao': {
    paints: [['shell', 'd', 'var(--art-ink-1)', 'var(--art-ink-2)'], ['screen', 'd', '#6FD3FF', '#5B32D6'], ['wave', 'v', '#5CC8FF', '#1C6FE8']],
    draw: (p) => (
      <>
        <g className="a-buzz-waves" fill="none" stroke={p('wave')} strokeWidth="5" strokeLinecap="round">
          <path d="M17 35C12 43 12 53 17 61M79 35C84 43 84 53 79 61" /><path d="M7 28C0 41 0 55 7 68M89 28C96 41 96 55 89 68" opacity="0.5" />
        </g>
        <g className="a-buzz">
          <rect x="27" y="9" width="42" height="78" rx="11" fill={p('shell')} />
          <rect x="32" y="16" width="32" height="64" rx="6" fill={p('screen')} />
          <Shine d="M36 21H50L38 50C36 52 35 50 35 48V23Z" o={0.35} />
        </g>
      </>
    ),
  },

  /* As bolas dos desportos. */
  'basquetebol': {
    paints: [['ball', 'r', '#FFB05C', '#D9480F', '#F97B22']],
    draw: (p) => ball((
      <>
        <circle cx="48" cy="46" r="37" fill={p('ball')} />
        <g fill="none" stroke="#5B1F06" strokeWidth="3.4" strokeLinecap="round" opacity="0.85">
          <path d="M48 9V83M11 46H85M22 20C36 32 36 60 22 72M74 20C60 32 60 60 74 72" />
        </g>
        <Shine d="M19 36C22 25 30 17 40 14C32 21 26 28 24 38C23 42 18 40 19 36Z" o={0.5} />
      </>
    )),
  },
  'futebol': {
    paints: [['ball', 'r', '#FFFFFF', '#AEB9CC', '#EEF2F8']],
    draw: (p) => ball((
      <>
        <circle cx="48" cy="46" r="37" fill={p('ball')} stroke="#9AA5BA" strokeWidth="1.2" />
        <g fill="#232733">
          <path d="M48 32L61 41.5L56 57H40L35 41.5Z" />
          <path d="M37 11C44 8.5 52 8.5 59 11L55 20L48 24L41 20Z" />
          <path d="M82 32C85 39 85.5 47 84 54L74 51L70 43L74 35Z" /><path d="M14 32C11 39 10.5 47 12 54L22 51L26 43L22 35Z" />
          <path d="M71 75C66 79 60 81.5 55 82.3L55 73L61 66L70 67Z" /><path d="M25 75C30 79 36 81.5 41 82.3L41 73L35 66L26 67Z" />
        </g>
        <g stroke="#232733" strokeWidth="2.2" opacity="0.75">
          <path d="M48 24V32M70 43L61 41.5M26 43L35 41.5M61 66L56 57M35 66L40 57" />
        </g>
        <Shine d="M19 32C23 23 30 16 38 13C31 20 27 26 25 34C24 38 18 36 19 32Z" o={0.9} />
      </>
    )),
  },
  'tenis': {
    paints: [['ball', 'r', '#F2FF7A', '#8DBB12', '#CDEB2D']],
    draw: (p) => ball((
      <>
        <circle cx="48" cy="46" r="37" fill={p('ball')} />
        <g fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round"><path d="M24 18C41 29 41 63 24 74M72 18C55 29 55 63 72 74" /></g>
        <Shine d="M18 38C20 27 28 18 37 14C30 22 25 30 23 40C22 44 17 42 18 38Z" o={0.6} />
      </>
    )),
  },
  'voleibol': {
    paints: [['ball', 'r', '#FFE88A', '#F0A400', '#FFCF3D'], ['blue', 'd', '#5AA2FF', '#1C49C9']],
    draw: (p) => ball((
      <>
        <circle cx="48" cy="46" r="37" fill={p('ball')} />
        <path d="M48 46C38 38 34 24 39 10.2C27 13 17 22 13 33C22 42 35 47 48 46Z" fill={p('blue')} />
        <path d="M48 46C50 59 44 72 32 79.4C43 85 57 84 67 77.8C69 65 62 53 48 46Z" fill={p('blue')} />
        <path d="M48 46C60 40 74 43 84 53.3C86 41 82 28 73 19C61 23 51 33 48 46Z" fill={p('blue')} />
        <g fill="none" stroke="#fff" strokeWidth="2.6"><path d="M48 46C38 38 34 24 39 10M48 46C35 47 22 42 13 33M48 46C50 59 44 72 32 79M48 46C62 53 69 65 67 78M48 46C60 40 74 43 84 53M48 46C51 33 61 23 73 19" /></g>
        <Shine d="M19 40C20 30 26 21 34 16C29 24 25 32 24 41C23 45 18 44 19 40Z" o={0.45} />
      </>
    )),
  },
} satisfies Record<string, Drawing>;

export type ArtName = keyof typeof ART;

export function hasArt(name: string): name is ArtName {
  return Object.prototype.hasOwnProperty.call(ART, name);
}

/** A partir deste tamanho o ícone mexe sempre; abaixo, mexe ao chegar e pára. */
const ALWAYS_MOVES_FROM = 34;

export function Art({
  name, size, className, label, style,
}: {
  name: ArtName;
  size: number;
  className?: string;
  label?: string;
  style?: CSSProperties;
}): ReactElement {
  // O id do React traz caracteres que um `url(#…)` não aceita.
  const scope = useId().replace(/[^\w-]/g, '');
  const drawing: Drawing = ART[name];
  return (
    <svg
      viewBox="0 0 96 96"
      width={size}
      height={size}
      className={`art ${className ?? ''}`}
      data-motion={size >= ALWAYS_MOVES_FROM ? 'loop' : 'once'}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        {drawing.paints.map((paint) => (
          <Gradient key={paint[0]} id={`${scope}-${paint[0]}`} paint={paint} />
        ))}
      </defs>
      {drawing.draw((paint) => `url(#${scope}-${paint})`)}
    </svg>
  );
}
