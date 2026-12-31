import { describe, expect, it } from 'vitest';
import { countryLength, countryList, countryName, countryShape, crossing, guessCountry, MAP_HEIGHT, MAP_WIDTH } from '.';
import { COUNTRY_KM } from './lengths';

describe('os países', () => {
  it('têm todos nome, comprimento e mapa, com as pontas lá dentro', async () => {
    const list = countryList();
    expect(list.length).toBeGreaterThan(220);
    for (const { code, name } of list) {
      expect(name, code).not.toBe(code);
      expect(countryLength(code), code).toBeGreaterThan(0);
      const shape = await countryShape(code);
      expect(shape?.land, code).toMatch(/^M/);
      for (const { x, y } of shape!.ends) {
        expect(x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT, code).toBe(true);
      }
    }
    expect(await countryShape('AQ')).toBeNull();
  });

  it('medem o que se espera, sem as ilhas longe nem o que fica noutro continente', () => {
    const near = (code: string, km: number): void => {
      expect(Math.abs(COUNTRY_KM[code]! - km), `${code}: ${COUNTRY_KM[code]}`).toBeLessThan(km * 0.05);
    };
    near('PT', 580);
    near('ES', 1080);
    near('FR', 1080);
    near('GB', 970);
    near('BR', 4395);
    near('CL', 4200);
  });

  it('dizem-se por ordem alfabética, com os acentos no sítio', () => {
    const names = countryList().map(({ name }) => name);
    expect(names.indexOf('África do Sul')).toBeLessThan(names.indexOf('Brasil'));
    expect(countryName('PT')).toBe('Portugal');
  });
});

describe('o país de quem usa', () => {
  it('sai do fuso horário, e só depois da língua', () => {
    expect(guessCountry('Europe/Lisbon', ['en-US'])).toBe('PT');
    expect(guessCountry('Atlantic/Madeira', ['pt-PT'])).toBe('PT');
    expect(guessCountry('America/Sao_Paulo', ['pt-BR'])).toBe('BR');
    expect(guessCountry('UTC', ['en', 'fr-CH'])).toBe('CH');
    expect(guessCountry(null, ['es'])).toBe('ES');
    expect(guessCountry(null, [])).toBe('PT');
  });
});

describe('a meta', () => {
  it('conta as voltas inteiras, e o que falta para a seguinte', () => {
    const length = countryLength('PT');
    expect(crossing('PT', 0)).toEqual({ length, times: 0, ratio: 0, left: length });
    expect(crossing('PT', length * 2.25)).toMatchObject({ times: 2, ratio: 0.25, left: length * 0.75 });
    expect(crossing('PT', length)).toMatchObject({ times: 1, ratio: 0 });
    expect(crossing('PT', -5)?.ratio).toBe(0);
    expect(crossing('XX', 5000)).toBeNull();
  });
});
