import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeFailure, placeOf } from './report';

afterEach(() => { vi.unstubAllGlobals(); });

describe('o que vai com um problema', () => {
  it('diz o ecrã, sem o código da equipa nem o que vem a seguir', () => {
    expect(placeOf('#/hoje')).toBe('/hoje');
    expect(placeOf('#/equipa/ABCD2345')).toBe('/equipa');
    expect(placeOf('#/ia?pergunta=estou%20mal')).toBe('/ia');
    expect(placeOf('#/atividade/detalhe/act_123')).toBe('/atividade/detalhe');
    expect(placeOf('#/mes/2026-12')).toBe('/mes');
    expect(placeOf('')).toBe('/');
  });

  it('fica curto, e só com o nome dos ficheiros', () => {
    const error = new TypeError('x is undefined');
    error.stack = ['TypeError: x is undefined', ...Array.from({ length: 30 }, (_, line) =>
      `    at f (https://zz.github.io/PACE/assets/index-abc.js:1:${line})`)].join('\n');
    const text = describeFailure(error, '\n    at Hoje (https://zz.github.io/PACE/assets/index-abc.js:2:3)\n    at main');
    expect(text.split('\n')[0]).toBe('TypeError: x is undefined');
    expect(text).toContain('at f (index-abc.js:1:0)');
    expect(text).toContain('at Hoje (index-abc.js:2:3)');
    expect(text).not.toContain('https://');
    expect(text.split('\n').length).toBeLessThan(20);
  });
});
