import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { FOOD_ROWS } from '../domain/foodTableData';
import { fold } from '../domain/foodTable';
import en from './en.json';
import es from './es.json';
import foodsEn from './foods.en.json';
import foodsEs from './foods.es.json';
import foodsFr from './foods.fr.json';
import fr from './fr.json';

const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*', '!./index.ts'], {
  query: '?raw', import: 'default', eager: true,
});

/** Todos os textos passados a `t` e a `tx`, lidos do código. */
function textsInCode(): { texts: Set<string>; unreadable: string[] } {
  const texts = new Set<string>();
  const unreadable: string[] = [];
  for (const [file, code] of Object.entries(sources)) {
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^tx?$/.test(node.expression.text)) {
        const [text] = node.arguments;
        if (text && ts.isStringLiteralLike(text)) texts.add(text.text);
        else unreadable.push(`${file}: ${node.getText().slice(0, 60)}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { texts, unreadable };
}

const { texts, unreadable } = textsInCode();
const holes = (text: string): string[] => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort();
const edges = (text: string): string[] => [/^\s*/.exec(text)![0], /\s*$/.exec(text)![0]];

/** "De 2 em 2 dias" diz o número duas vezes. As outras línguas só uma. */
const SAID_TWICE = /^De \{0\} em \{1\} /;

describe.each(Object.entries({ en, es, fr } as Record<string, Record<string, string>>))('o dicionário %s', (_, words) => {
  it('tem todos os textos da aplicação, e só esses', () => {
    expect([...texts].filter((text) => !(text in words))).toEqual([]);
    expect(Object.keys(words).filter((text) => !texts.has(text))).toEqual([]);
  });

  it('leva os mesmos valores, e os mesmos espaços nas pontas', () => {
    const wrong = Object.entries(words).filter(([text, found]) =>
      found.trim() === ''
      || String(edges(found)) !== String(edges(text))
      || String(holes(found)) !== String(SAID_TWICE.test(text) ? ['{0}'] : holes(text)));
    expect(wrong).toEqual([]);
  });

  /** Os textos servem a toda a gente, sem barras nem parênteses a emendar o género. */
  it('não escreve o género às metades', () => {
    expect(Object.values(words).filter((found) => /·e\b|\(e\)|\(a\)|o\/a\b/.test(found))).toEqual([]);
  });
});

it('os textos escrevem-se por inteiro no código, para se poderem traduzir', () => {
  expect(unreadable).toEqual([]);
});

describe.each(Object.entries({ en: foodsEn, es: foodsEs, fr: foodsFr } as unknown as
  Record<string, Record<string, [string, string]>>))('os alimentos em %s', (_, foods) => {
  it('estão lá todos, cada um com o seu nome', () => {
    expect(Object.keys(foods).sort()).toEqual(FOOD_ROWS.map(([code]) => code).sort());
    expect(new Set(Object.values(foods).map(([name]) => fold(name))).size).toBe(FOOD_ROWS.length);
  });
});
