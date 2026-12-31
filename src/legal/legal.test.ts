import { describe, expect, it } from 'vitest';
import en from './en';
import es from './es';
import fr from './fr';
import { LEGAL_IDS, pieces, withOwner, type LegalDoc, type LegalTexts } from './index';
import { legalPages } from './pages';
import pt from './pt';

const LANGUAGES: Record<string, LegalTexts> = { pt, en, es, fr };
const HELP = '#/ajuda';
const OWNER = { name: 'Fulana de Tal', email: 'ola@exemplo.pt' };

const texts = (doc: LegalDoc): string[] => [doc.intro, ...doc.sections.flatMap(({ body }) => body.flat())];
/** Quantos parágrafos e pontos tem cada parte, e que buracos: tem de bater certo nas quatro. */
const shape = (doc: LegalDoc): unknown => doc.sections.map(({ body }) => body.map((block) => (
  typeof block === 'string' ? block.match(/\{\w+\}/g) ?? [] : block.length)));

describe('os textos legais', () => {
  it('dizem o mesmo nas quatro línguas, parte por parte', () => {
    for (const [language, all] of Object.entries(LANGUAGES)) {
      expect(all.updated, language).toContain('{0}');
      for (const id of LEGAL_IDS) expect(shape(all.docs[id]), `${language} ${id}`).toEqual(shape(pt.docs[id]));
    }
  });

  it('sem nome nem email, não ficam buracos e o contacto é a página de ajuda', () => {
    for (const all of Object.values(LANGUAGES)) {
      for (const id of LEGAL_IDS) {
        const doc = withOwner(all, id, HELP, { name: '', email: '' });
        const written = texts(doc).join(' ');
        expect(written).not.toMatch(/[{}]/);
        expect(written).toContain(`[${all.help}](${HELP})`);
        expect(doc.sections.every(({ body }) => body.length > 0)).toBe(true);
      }
    }
  });

  it('com nome e email, aparecem', () => {
    const written = texts(withOwner(pt, 'privacidade', HELP, OWNER)).join(' ');
    expect(written).toContain('responde pelos teus dados é Fulana de Tal.');
    expect(written).toContain('[ola@exemplo.pt](mailto:ola@exemplo.pt)');
    expect(written).not.toContain(HELP);
  });

  it('parte o negrito e as ligações, sem perder texto', () => {
    expect(pieces('**Conta.** Ver [aqui](https://a.pt/b) já.')).toEqual([
      { text: 'Conta.', bold: true }, { text: ' Ver ' }, { text: 'aqui', href: 'https://a.pt/b' }, { text: ' já.' },
    ]);
    for (const all of Object.values(LANGUAGES)) {
      for (const id of LEGAL_IDS) {
        const plain = texts(withOwner(all, id, HELP, OWNER)).flatMap(pieces).map(({ text }) => text).join('');
        expect(plain).not.toMatch(/\*\*|\]\(/);
      }
    }
  });
});

describe('as páginas públicas', () => {
  const pages = legalPages();

  it('são três em cada língua, e as ligações entre elas existem', () => {
    expect(pages).toHaveLength(12);
    const names = new Set(pages.map(({ fileName }) => fileName));
    for (const { fileName, source } of pages) {
      const folder = new URL(fileName, 'https://pace.test/');
      for (const [, href] of source.matchAll(/href="([^"#]+\.html)"/g)) {
        expect(names, `${fileName} aponta para ${href}`).toContain(new URL(href!, folder).pathname.slice(1));
      }
    }
  });

  it('não têm scripts nem buracos, e dizem o nome da aplicação', () => {
    for (const { source } of pages) {
      expect(source).not.toMatch(/<script|\{(nome|contacto|0)\}|\*\*/);
      expect(source).toMatch(/<title>PACE: [^<]+<\/title>/);
    }
  });
});
