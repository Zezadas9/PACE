import { describe, expect, it } from 'vitest';
import { asLink, hostOf, linksIn } from './links';

describe('os links de uma mensagem', () => {
  it('encontra-os no meio da frase, sem a pontuação e sem repetidos', () => {
    expect(linksIn('Vê https://receitas.pt/sopa?x=1, e www.plano.pt/a_(b). Outra vez https://receitas.pt/sopa?x=1!'))
      .toEqual(['https://receitas.pt/sopa?x=1', 'https://www.plano.pt/a_(b)']);
    expect(linksIn('(está em https://receitas.pt/sopa).')).toEqual(['https://receitas.pt/sopa']);
    expect(linksIn('Fiz 3.5 km em 20.30 min e como bem.Já está')).toEqual([]);
  });

  it('no campo do link aceita o que se escreve à mão', () => {
    expect(asLink(' receitas.pt/sopa ')).toBe('https://receitas.pt/sopa');
    expect(asLink('http://receitas.pt')).toBe('http://receitas.pt/');
    for (const wrong of ['', 'uma receita', 'sopa', 'javascript:alert(1)', 'ftp://a.pt/x', 'http://192.168.1.1/']) {
      expect(asLink(wrong), wrong).toBeNull();
    }
  });

  it('no ecrã mostra-se o site', () => {
    expect(hostOf('https://www.receitas.pt/sopa?x=1')).toBe('receitas.pt');
  });
});
