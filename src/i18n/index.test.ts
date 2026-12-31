import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comma, foodWords, guessLanguage, language, locale, startLanguage, t } from './index';

let kept: Map<string, string>;

function phone(languages: string[], before: Record<string, string> = {}): void {
  kept = new Map(Object.entries(before));
  vi.stubGlobal('navigator', { languages, language: languages[0] });
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  } });
}

beforeEach(() => phone(['pt-PT']));
afterEach(async () => {
  vi.unstubAllGlobals();
  await startLanguage('pt');
});

describe('a língua do telemóvel', () => {
  it('é a primeira que a PACE fala, e inglês quando não fala nenhuma', () => {
    expect(guessLanguage(['fr-CA', 'en'])).toBe('fr');
    expect(guessLanguage(['de-DE', 'es-MX', 'en'])).toBe('es');
    expect(guessLanguage(['pt-BR'])).toBe('pt');
    expect(guessLanguage(['ja'])).toBe('en');
    expect(guessLanguage([])).toBe('pt');
  });

  it('vale na primeira vez, e fica guardada para as seguintes', async () => {
    phone(['es-ES']);
    await startLanguage();
    expect(language()).toBe('es');

    // Já com dados, e o telemóvel noutra língua: fica a que estava.
    phone(['fr-FR'], { ...Object.fromEntries(kept), 'pace.snapshot': '{}' });
    await startLanguage();
    expect(language()).toBe('es');
  });

  it('quem já usava a PACE continua em português', async () => {
    phone(['en-GB'], { 'pace.snapshot': '{}' });
    await startLanguage();
    expect(language()).toBe('pt');
  });

  it('a escolhida ganha à do telemóvel, e uma estragada não conta', async () => {
    phone(['en-GB'], { 'pace.idioma': 'fr' });
    await startLanguage();
    expect(language()).toBe('fr');
    phone(['en-GB'], { 'pace.idioma': 'xx' });
    await startLanguage();
    expect(language()).toBe('en');
  });
});

describe('os textos', () => {
  it('saem na língua escolhida, com os valores no sítio de cada uma', async () => {
    expect(t('{0} de {1} sessões concluídas', 2, 9)).toBe('2 de 9 sessões concluídas');
    await startLanguage('fr');
    expect(locale()).toBe('fr-FR');
    expect(t('Guardar')).toBe('Enregistrer');
    expect(t('{0} de {1} sessões concluídas', 2, 9)).toBe('2 séances faites sur 9');
    expect(foodWords('09003')?.[0]).toBe('Pomme');
  });

  it('o que não está no dicionário fica em português', async () => {
    await startLanguage('en');
    const missing = 'Um texto que ninguém traduziu: {0}' as string;
    expect(t(missing, 3)).toBe('Um texto que ninguém traduziu: 3');
  });

  it('um valor vazio não aparece como "undefined"', async () => {
    expect(t('{0}. Faltam {1}{2}.', 'Meta', '', '5')).toBe('Meta. Faltam 5.');
  });

  it('a vírgula é ponto só em inglês', async () => {
    expect(comma('4.2')).toBe('4,2');
    await startLanguage('en');
    expect(comma('4.2')).toBe('4.2');
  });
});
