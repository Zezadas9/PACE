import { describe, expect, it } from 'vitest';
import { summarizeContext } from '../src/context';
import { contextSchema } from '../src/schema';

const base = {
  today: '2026-12-29',
  settings: { enabled: true, categories: {} },
  profile: null,
};
const read = (extra: Record<string, unknown>): string =>
  summarizeContext(contextSchema.parse({ ...base, ...extra }));

describe('a alimentação que o modelo lê', () => {
  it('traz os totais de cada dia, e diz o que é desconhecido', () => {
    const text = read({
      nutrition: {
        days: [
          { date: '2026-12-29', kcal: 1240.4, protein: 80, carbs: 130, fat: 40, fiber: null, unknownItems: 0 },
          { date: '2026-12-28', kcal: 1900, protein: 120, carbs: 200, fat: 60, fiber: 25, unknownItems: 2 },
        ],
        targets: [{ metric: 'calories', target: 2200 }, { metric: 'water', target: 2000 }],
      },
    });
    expect(text).toContain('2026-12-29: 1240 kcal, 80 g proteína');
    expect(text).toContain('desconhecido g fibra');
    expect(text).toContain('falta o valor de 2 alimentos');
    expect(text).toContain('2200 kcal, 2000 ml de água');
  });

  it('aguenta uma aplicação antiga, que não manda o resumo', () => {
    expect(read({})).toContain('Alimentação: sem registos.');
    expect(read({})).not.toContain('Metas diárias');
  });
});
