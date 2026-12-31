import { describe, expect, it } from 'vitest';
import { answered, AVOID_MAX, DAYS, DIETS, LEVELS, NO_ANSWERS, PLACES, requestLines, requestText, STEPS } from './questions';

const FULL = {
  days: [5, 1, 3], place: PLACES[1]!.value, minutes: 45, level: LEVELS[0]!.value,
  diet: ['Sem carne nem peixe', 'Sem lactose'], avoid: ' amendoins ',
};

describe('as perguntas da primeira semana', () => {
  it('só a comida pode ficar em branco', () => {
    const open = Array.from({ length: STEPS }, (_, step) => answered(step, NO_ANSWERS));
    expect(open).toEqual([false, false, false, false, true, true]);
    expect(Array.from({ length: STEPS }, (_, step) => answered(step, FULL)).every(Boolean)).toBe(true);
  });

  it('o pedido leva as respostas, com os dias por ordem', () => {
    expect(requestLines(FULL, ['Perder peso'])).toEqual([
      'Dias para treinar: segunda, quarta e sexta',
      'Onde treino: em casa, com pesos ou elásticos',
      'Tempo por treino: 45 minutos',
      'Experiência: a começar agora',
      'O que quero: perder peso',
      'Alimentação: sem carne nem peixe e sem lactose',
      'Não como: amendoins',
    ]);
    expect(requestLines({ ...FULL, diet: [], avoid: '' }, []).at(-1)).toBe('Alimentação: como de tudo');
  });

  it('cabe sempre no que o servidor aceita', () => {
    const most = { ...FULL, days: DAYS.map((day) => day.value), diet: [...DIETS], avoid: 'a'.repeat(AVOID_MAX) };
    expect(requestText(most, Array.from({ length: 8 }, () => 'x'.repeat(60))).length).toBeLessThan(2000);
  });
});
