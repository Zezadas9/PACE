/**
 * A privacidade, os termos e como apagar tudo.
 *
 * Um texto só, em dois sítios: dentro da aplicação, e em páginas soltas que as
 * lojas e qualquer pessoa abrem sem ela (ver `pages.ts`). Vivem fora dos
 * dicionários porque são textos inteiros, e não frases de botões.
 *
 * Quando a PACE passar a guardar ou a enviar mais alguma coisa, muda-se aqui no
 * mesmo dia, nas quatro línguas, com a data de `UPDATED`.
 */

import type { Language } from '../i18n';
import { OWNER } from './owner';

export const UPDATED = '2026-12-31';

export type LegalId = 'privacidade' | 'termos' | 'apagar';
export const LEGAL_IDS: readonly LegalId[] = ['privacidade', 'termos', 'apagar'];

/** Um parágrafo, ou uma lista. `**negrito**` e `[texto](endereço)` funcionam. */
export type Block = string | readonly string[];

export interface LegalDoc {
  title: string;
  intro: string;
  sections: ReadonlyArray<{ title: string; body: readonly Block[] }>;
}

export interface LegalTexts {
  /** "Atualizado a {0}" */
  updated: string;
  /** Como se chama a página de ajuda, para pôr no lugar do email. */
  help: string;
  docs: Record<LegalId, LegalDoc>;
}

export const LEGAL: Record<Language, () => Promise<{ default: LegalTexts }>> = {
  pt: () => import('./pt'),
  en: () => import('./en'),
  es: () => import('./es'),
  fr: () => import('./fr'),
};

/** "Atualizado a 31 de dezembro de 2026" */
export function updatedOn(texts: LegalTexts, locale: string): string {
  const date = new Date(`${UPDATED}T00:00:00Z`)
    .toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return texts.updated.replace('{0}', date);
}

/**
 * Põe o nome e o contacto nos sítios. Um parágrafo com `{nome}` desaparece
 * enquanto não houver nome: é melhor faltar do que ficar com um buraco.
 */
export function withOwner(
  texts: LegalTexts, id: LegalId, helpUrl: string, owner: { name: string; email: string } = OWNER,
): LegalDoc {
  const contact = owner.email ? `[${owner.email}](mailto:${owner.email})` : `[${texts.help}](${helpUrl})`;
  const fill = (text: string): string => text.replaceAll('{nome}', owner.name).replaceAll('{contacto}', contact);
  const doc = texts.docs[id];
  return {
    ...doc,
    intro: fill(doc.intro),
    sections: doc.sections.map((section) => ({
      title: section.title,
      body: section.body
        .filter((block) => owner.name !== '' || typeof block !== 'string' || !block.includes('{nome}'))
        .map((block) => (typeof block === 'string' ? fill(block) : block.map(fill))),
    })),
  };
}

export type Piece = { text: string; bold?: boolean; href?: string };

const MARK = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Parte uma frase em bocados: texto, negrito e ligações. */
export function pieces(text: string): Piece[] {
  const found: Piece[] = [];
  let at = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > at) found.push({ text: text.slice(at, match.index) });
    found.push(match[1] ? { text: match[1], bold: true } : { text: match[2]!, href: match[3]! });
    at = match.index + match[0].length;
  }
  if (at < text.length) found.push({ text: text.slice(at) });
  return found;
}
