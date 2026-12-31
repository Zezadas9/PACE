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

  it('diz o que se comeu, com o nome, a quantidade e os valores', () => {
    const text = read({
      nutrition: {
        meals: [{
          date: '2026-12-29', type: 'snack', time: '16:40', notes: 'antes\ndo treino',
          items: [
            { name: 'Iogurte grego', brand: 'Marca X', quantity: 1, unit: 'portion', kcal: 120.25, protein: 10, carbs: null },
            { name: 'Bolo da avó', brand: null, quantity: 2, unit: 'unit', kcal: 610, estimated: true },
          ],
        }],
      },
    });
    expect(text).toContain(
      '2026-12-29 às 16:40, snack: Iogurte grego (Marca X), 1 porção: 120.3 kcal, 10 g proteína; '
      + 'Bolo da avó, 2 unidades: 610 kcal (valores estimados). Nota: antes do treino',
    );
    expect(text).toContain('a primeira é a última refeição registada');
  });

  it('manda a semana toda, e não só oito refeições', () => {
    const meals = Array.from({ length: 30 }, (_, i) => ({
      date: '2026-12-28', type: 'lunch', items: [{ name: `Prato ${i}`, quantity: 1, unit: 'unit' }],
    }));
    expect(read({ nutrition: { meals } })).toContain('Prato 29, 1 unidade: sem valores nutricionais');
  });

  it('aguenta uma aplicação antiga, que não manda o resumo', () => {
    expect(read({})).toContain('Alimentação: sem registos.');
    expect(read({})).not.toContain('Metas diárias');
  });
});

describe('o sono que o modelo lê', () => {
  it('uma linha por noite, com o que foi escrito', () => {
    const text = read({
      sleep: [
        { date: '2026-12-29', bedtime: '23:30', wakeTime: '07:00', durationMin: 450, quality: 4, awakenings: 2 },
        { date: '2026-12-28', bedtime: null, wakeTime: null, durationMin: null, quality: 2, awakenings: null },
      ],
    });
    expect(text).toContain('2026-12-29: 7 h 30 min (das 23:30 às 07:00), qualidade 4 de 5, acordou 2 vezes');
    expect(text).toContain('2026-12-28: duração por registar, qualidade 2 de 5');
    expect(read({})).toContain('Sono, por noite (escrito à mão, não é uma medição): sem dados.');
  });
});

describe('o calendário e o que a pessoa pode tirar', () => {
  it('diz em que dia da semana caem hoje e os dias a seguir', () => {
    const text = read({ today: '2026-12-31' });
    expect(text).toContain('Data de hoje: quinta 2026-12-31.');
    expect(text).toContain('sexta 2027-01-01, sábado 2027-01-02, domingo 2027-01-03, segunda 2027-01-04');
  });

  it('mostra os treinos todos, e não só oito', () => {
    const workouts = Array.from({ length: 12 }, (_, i) => ({ title: `Treino ${i}`, weekdays: [], blocks: [] }));
    expect(read({ workouts })).toContain('Treino 11');
  });
});
