import { describe, expect, it } from 'vitest';
import { areaOf } from './area';

describe('a área de cada ecrã', () => {
  it('vale para o ecrã e para o que está dentro dele', () => {
    expect(areaOf('/treino')).toBe('treino');
    expect(areaOf('/atividade/detalhe/1')).toBe('atividade');
    expect(areaOf('/ia/dados')).toBe('ia');
    expect(areaOf('/assinatura')).toBe('ia');
    expect(areaOf('/equipa/ABCD2345')).toBe('equipa');
  });

  it('o resto é o Hoje, e um nome parecido não conta', () => {
    expect(areaOf('/hoje')).toBe('hoje');
    expect(areaOf('/onboarding')).toBe('hoje');
    expect(areaOf('/iates')).toBe('hoje');
  });
});
