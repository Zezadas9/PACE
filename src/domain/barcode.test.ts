import { describe, expect, it } from 'vitest';
import { isStoreCode, normalizeBarcode, sameBarcode } from './barcode';

describe('códigos de barras', () => {
  it('aceita um EAN-13 e um EAN-8 que batem certo', () => {
    expect(normalizeBarcode('3017620422003')).toBe('3017620422003');
    expect(normalizeBarcode('96385074')).toBe('96385074');
  });

  it('ignora os espaços com que o número vem impresso', () => {
    expect(normalizeBarcode('3 017620 422003')).toBe('3017620422003');
  });

  it('recusa um algarismo trocado', () => {
    expect(normalizeBarcode('3017620422004')).toBeNull();
    expect(normalizeBarcode('3017620422030')).toBeNull();
  });

  it('recusa um número que não tem tamanho de código', () => {
    expect(normalizeBarcode('')).toBeNull();
    expect(normalizeBarcode('12345')).toBeNull();
    expect(normalizeBarcode('30176204220031')).toBeNull();
  });

  it('põe um UPC-A na forma de EAN-13, que é o mesmo produto', () => {
    expect(normalizeBarcode('036000291452')).toBe('0036000291452');
    expect(sameBarcode('036000291452', '0036000291452')).toBe(true);
  });

  it('não confunde produtos, nem um alimento sem código', () => {
    expect(sameBarcode('3017620422003', '0036000291452')).toBe(false);
    expect(sameBarcode(null, '3017620422003')).toBe(false);
  });

  it('reconhece os códigos que a loja imprime', () => {
    expect(isStoreCode('2100000012345')).toBe(true);
    expect(isStoreCode('5601234567890')).toBe(false);
  });
});
