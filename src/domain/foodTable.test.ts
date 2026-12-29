import { describe, expect, it } from 'vitest';
import { kcalFromMacros } from './nutrition';
import { TABLE_FOODS, fold, matchScore, searchTable } from './foodTable';

const names = (query: string): string[] => searchTable(query).map(({ food }) => food.name);

describe('a tabela de alimentos comuns', () => {
  it('não repete nomes nem registos', () => {
    expect(new Set(TABLE_FOODS.map(({ food }) => fold(food.name))).size).toBe(TABLE_FOODS.length);
    expect(new Set(TABLE_FOODS.map(({ code }) => code)).size).toBe(TABLE_FOODS.length);
  });

  it('tem calorias e os três macros em todos', () => {
    for (const { food } of TABLE_FOODS) {
      expect([food.name, food.kcalPer100g, food.proteinPer100g, food.carbsPer100g, food.fatPer100g])
        .not.toContain(null);
    }
  });

  /**
   * Os valores vêm de um ficheiro gerado: esta é a rede para um registo trocado
   * ou uma coluna fora do sítio. O álcool também tem calorias, e não é um macro;
   * o cacau e o farelo digerem-se mal, e o USDA desconta isso.
   */
  it('as calorias batem certo com os macros', () => {
    const special = /vinho|cerveja|cacau|farelo/i;
    for (const { food } of TABLE_FOODS) {
      if (special.test(food.name)) continue;
      const fromMacros = kcalFromMacros(food.proteinPer100g!, food.carbsPer100g!, food.fatPer100g!)
        + 2 * (food.fiberPer100g ?? 0);
      const gap = Math.abs(food.kcalPer100g! - fromMacros);
      expect([food.name, gap <= Math.max(15, food.kcalPer100g! * 0.25)]).toEqual([food.name, true]);
    }
  });

  it('só os líquidos se medem em ml', () => {
    const liquids = TABLE_FOODS.filter(({ food }) => food.gramsPerMl != null);
    expect(liquids.map(({ food }) => food.name)).toContain('Azeite');
    for (const { food } of liquids) {
      expect(food.gramsPerMl).toBeGreaterThan(0.85);
      expect(food.gramsPerMl).toBeLessThan(1.3);
    }
  });
});

describe('procurar na tabela', () => {
  it('ignora acentos e maiúsculas', () => {
    expect(names('PAO')[0]).toMatch(/^Pão/);
    expect(names('maçã')[0]).toBe('Maçã');
    expect(names('maca')[0]).toBe('Maçã');
  });

  it('encontra pelo plural, pelo singular e por outra palavra', () => {
    expect(names('ovos').some((name) => name.startsWith('Ovo'))).toBe(true);
    expect(names('morango')).toContain('Morangos');
    expect(names('esparguete')).toContain('Massa cozida');
  });

  it('já responde a meio da palavra, com as palavras por qualquer ordem', () => {
    expect(names('arr br')[0]).toBe('Arroz branco cozido');
    expect(names('frango peito')).toContain('Peito de frango grelhado');
  });

  it('põe primeiro o que se chama mesmo assim', () => {
    expect(names('banana')[0]).toBe('Banana');
    expect(names('batata')[0]).toMatch(/^Batata/);
  });

  it('não inventa resultados', () => {
    expect(names('xyz')).toEqual([]);
    expect(names('')).toEqual([]);
    expect(matchScore('arroz doce', 'Arroz branco')).toBeNull();
  });
});
