import { describe, expect, it } from 'vitest';
import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';
import fr from '../../src/i18n/fr.json';
import { LANGUAGES, languageOf } from '../src/linguas';
import { SYSTEM_PROMPT, languagePrompt } from '../src/prompt';
import { repairTurn } from '../src/repair';
import { requestSchema } from '../src/schema';

const APP: Record<string, Record<string, string>> = { en, es, fr };
const SCREENS = ['Hoje', 'Agenda', 'Treino', 'Atividade', 'Alimentação', 'Sono', 'IA', 'Perfil'];

describe('a lingua da conversa', () => {
  it('as instrucoes compridas nao falam dela, para servirem a todas', () => {
    expect(SYSTEM_PROMPT).not.toMatch(/português de Portugal/);
    expect(new Set(LANGUAGES.map(languagePrompt)).size).toBe(LANGUAGES.length);
  });

  it.each(Object.keys(APP))('em %s, a IA chama aos ecras o que a aplicacao lhes chama', (code) => {
    const names = SCREENS.map((name) => APP[code]![name]);
    expect(names).not.toContain(undefined);
    expect(languagePrompt(languageOf(code))).toContain(`: ${names.join(', ')}.`);
  });

  it('uma aplicacao antiga nao a diz, e fala portugues', () => {
    expect(languageOf(undefined)).toBe('pt');
    expect(requestSchema.shape.language.parse(undefined)).toBe('pt');
    expect(requestSchema.shape.language.parse('de')).toBe('pt');
    expect(requestSchema.shape.language.parse('es')).toBe('es');
  });

  it('so com uma proposta e sem texto, a frase do servidor vai na lingua certa', () => {
    const remove = {
      kind: 'remove', label: 'OK', draft: { habits: ['Ler'] },
    };
    const turn = repairTurn({ blocks: [], actions: [remove] }, 'fr')?.turn;
    expect(turn?.blocks).toEqual([{ kind: 'text', text: 'Voici ce que j’ai préparé, à toi de confirmer.' }]);
  });
});
