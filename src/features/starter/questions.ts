/**
 * As cinco perguntas com que a IA monta a semana, e o pedido que sai delas.
 *
 * O pedido é texto que a pessoa lê antes de seguir: o que vai para a IA é
 * exatamente o que está no ecrã.
 */

import type { BrandIconName } from '../../ui/BrandIcon';
import { t } from '../../i18n';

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
  { value: 1, label: t('Seg'), name: t('segunda') },
  { value: 2, label: t('Ter'), name: t('terça') },
  { value: 3, label: t('Qua'), name: t('quarta') },
  { value: 4, label: t('Qui'), name: t('quinta') },
  { value: 5, label: t('Sex'), name: t('sexta') },
  { value: 6, label: t('Sáb'), name: t('sábado') },
  { value: 0, label: t('Dom'), name: t('domingo') },
];

export const PLACES: ReadonlyArray<Choice<string>> = [
  { value: t('num ginásio'), label: t('Num ginásio'), art: 'treinos' },
  { value: t('em casa, com pesos ou elásticos'), label: t('Em casa, com pesos ou elásticos'), art: 'objetivos' },
  { value: t('em casa, sem material'), label: t('Em casa, sem material'), art: 'relaxamento' },
  { value: t('na rua ou num parque'), label: t('Na rua ou num parque'), art: 'hiking' },
];

export const MINUTES: ReadonlyArray<Choice<number>> = [
  { value: 20, label: t('20 minutos') },
  { value: 30, label: t('30 minutos') },
  { value: 45, label: t('45 minutos') },
  { value: 60, label: t('1 hora') },
];

export const LEVELS: ReadonlyArray<Choice<string>> = [
  { value: t('a começar agora'), label: t('Estou a começar'), sub: t('Ou a voltar depois de muito tempo') },
  { value: t('treino há alguns meses'), label: t('Treino há uns meses'), sub: t('Já conheço os exercícios principais') },
  { value: t('treino há mais de um ano'), label: t('Treino há mais de um ano'), sub: t('Com regularidade') },
];

export const DIETS = [
  t('Sem carne nem peixe'), t('Sem nada de origem animal'), t('Sem lactose'), t('Sem glúten'), t('Sem peixe nem marisco'), t('Sem carne de porco'),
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
  ? items.join('') : t('{0} e {1}', items.slice(0, -1).join(', '), items.at(-1)));

/** O pedido, linha a linha. */
export function requestLines(answers: Answers, goals: string[]): string[] {
  const days = DAYS.filter((day) => answers.days.includes(day.value)).map((day) => day.name);
  const avoid = answers.avoid.trim();
  return [
    t('Dias para treinar: {0}', together(days)),
    t('Onde treino: {0}', answers.place),
    t('Tempo por treino: {0} minutos', answers.minutes),
    t('Experiência: {0}', answers.level),
    ...(goals.length > 0 ? [t('O que quero: {0}', together(goals.map((goal) => goal.toLowerCase())))] : []),
    t('Alimentação: {0}', answers.diet.length > 0 ? together(answers.diet.map((diet) => diet.toLowerCase())) : t('como de tudo')),
    ...(avoid ? [t('Não como: {0}', avoid)] : []),
  ];
}

export function requestText(answers: Answers, goals: string[]): string {
  return [
    t('Monta-me a semana na PACE: os treinos para estes dias e um plano alimentar para os sete dias.'),
    ...requestLines(answers, goals).map((line) => `- ${line}`),
  ].join('\n');
}
