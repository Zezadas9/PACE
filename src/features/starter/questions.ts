/**
 * As cinco perguntas com que a IA monta a semana, e o pedido que sai delas.
 *
 * O pedido é texto que a pessoa lê antes de seguir: o que vai para a IA é
 * exatamente o que está no ecrã.
 */

import type { BrandIconName } from '../../ui/BrandIcon';

export interface Answers {
  /** 0 = domingo .. 6 = sábado. */
  days: number[];
  place: string | null;
  minutes: number | null;
  level: string | null;
  diet: string[];
  avoid: string;
}

export const NO_ANSWERS: Answers = {
  days: [], place: null, minutes: null, level: null, diet: [], avoid: '',
};

export const AVOID_MAX = 160;

export interface Choice<T> {
  value: T;
  label: string;
  sub?: string;
  art?: BrandIconName;
}

export const DAYS: ReadonlyArray<{ value: number; label: string; name: string }> = [
  { value: 1, label: 'Seg', name: 'segunda' },
  { value: 2, label: 'Ter', name: 'terça' },
  { value: 3, label: 'Qua', name: 'quarta' },
  { value: 4, label: 'Qui', name: 'quinta' },
  { value: 5, label: 'Sex', name: 'sexta' },
  { value: 6, label: 'Sáb', name: 'sábado' },
  { value: 0, label: 'Dom', name: 'domingo' },
];

export const PLACES: ReadonlyArray<Choice<string>> = [
  { value: 'num ginásio', label: 'Num ginásio', art: 'treinos' },
  { value: 'em casa, com pesos ou elásticos', label: 'Em casa, com pesos ou elásticos', art: 'objetivos' },
  { value: 'em casa, sem material', label: 'Em casa, sem material', art: 'relaxamento' },
  { value: 'na rua ou num parque', label: 'Na rua ou num parque', art: 'hiking' },
];

export const MINUTES: ReadonlyArray<Choice<number>> = [
  { value: 20, label: '20 minutos' },
  { value: 30, label: '30 minutos' },
  { value: 45, label: '45 minutos' },
  { value: 60, label: '1 hora' },
];

export const LEVELS: ReadonlyArray<Choice<string>> = [
  { value: 'a começar agora', label: 'Estou a começar', sub: 'Ou a voltar depois de muito tempo' },
  { value: 'treino há alguns meses', label: 'Treino há uns meses', sub: 'Já conheço os exercícios principais' },
  { value: 'treino há mais de um ano', label: 'Treino há mais de um ano', sub: 'Com regularidade' },
];

export const DIETS = [
  'Sem carne nem peixe', 'Sem nada de origem animal', 'Sem lactose', 'Sem glúten', 'Sem peixe nem marisco', 'Sem carne de porco',
] as const;

/** Quantos passos há, com o último a mostrar o pedido. */
export const STEPS = 6;

/** Já se pode seguir deste passo? A comida é a única que pode ficar em branco. */
export function answered(step: number, answers: Answers): boolean {
  switch (step) {
    case 0: return answers.days.length > 0;
    case 1: return answers.place !== null;
    case 2: return answers.minutes !== null;
    case 3: return answers.level !== null;
    default: return true;
  }
}

const together = (items: string[]): string => (items.length < 2
  ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`);

/** O pedido, linha a linha. */
export function requestLines(answers: Answers, goals: string[]): string[] {
  const days = DAYS.filter((day) => answers.days.includes(day.value)).map((day) => day.name);
  const avoid = answers.avoid.trim();
  return [
    `Dias para treinar: ${together(days)}`,
    `Onde treino: ${answers.place}`,
    `Tempo por treino: ${answers.minutes} minutos`,
    `Experiência: ${answers.level}`,
    ...(goals.length > 0 ? [`O que quero: ${together(goals.map((goal) => goal.toLowerCase()))}`] : []),
    `Alimentação: ${answers.diet.length > 0 ? together(answers.diet.map((diet) => diet.toLowerCase())) : 'como de tudo'}`,
    ...(avoid ? [`Não como: ${avoid}`] : []),
  ];
}

export function requestText(answers: Answers, goals: string[]): string {
  return [
    'Monta-me a semana na PACE: os treinos para estes dias e um plano alimentar para os sete dias.',
    ...requestLines(answers, goals).map((line) => `- ${line}`),
  ].join('\n');
}
