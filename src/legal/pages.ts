/**
 * As mesmas páginas, soltas: HTML simples, sem JavaScript.
 *
 * As lojas pedem um endereço público para a privacidade e para apagar a conta,
 * que se abra sem instalar nada. Escrevem-se em cada build (ver `vite.config.ts`):
 * `legal/pt/privacidade.html`, `legal/en/privacy.html`, e assim por diante.
 */

import type { Language } from '../i18n';
import en from './en';
import es from './es';
import fr from './fr';
import {
  LEGAL_IDS, pieces, updatedOn, withOwner, type Block, type LegalId, type LegalTexts,
} from './index';
import { OWNER } from './owner';
import pt from './pt';

const TEXTS: Record<Language, { texts: LegalTexts; name: string; locale: string; files: Record<LegalId, string> }> = {
  pt: { texts: pt, name: 'Português', locale: 'pt-PT', files: { privacidade: 'privacidade', termos: 'termos', apagar: 'apagar-conta' } },
  en: { texts: en, name: 'English', locale: 'en-GB', files: { privacidade: 'privacy', termos: 'terms', apagar: 'delete-account' } },
  es: { texts: es, name: 'Español', locale: 'es-ES', files: { privacidade: 'privacidad', termos: 'terminos', apagar: 'borrar-cuenta' } },
  fr: { texts: fr, name: 'Français', locale: 'fr-FR', files: { privacidade: 'confidentialite', termos: 'conditions', apagar: 'supprimer-compte' } },
};
const LANGS = Object.keys(TEXTS) as Language[];

const escape = (text: string): string => text
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inline = (text: string): string => pieces(text).map((piece) => {
  if (piece.href) return `<a href="${escape(piece.href)}">${escape(piece.text)}</a>`;
  return piece.bold ? `<strong>${escape(piece.text)}</strong>` : escape(piece.text);
}).join('');

const block = (content: Block): string => (typeof content === 'string'
  ? `<p>${inline(content)}</p>`
  : `<ul>${content.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`);

const STYLE = `
:root{color-scheme:light dark;--bg:#f7f6f3;--ink:#16171b;--soft:#5b5e68;--line:#dcd9d2}
@media (prefers-color-scheme:dark){:root{--bg:#0d0e11;--ink:#f2f2f4;--soft:#a5a8b3;--line:#2a2c34}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}
h1{font-size:2rem;line-height:1.15;margin:1.5rem 0 .5rem}h2{font-size:1.2rem;margin:2.2rem 0 .4rem}
p,ul{margin:.6rem 0}ul{padding-left:1.2rem}li{margin:.5rem 0}a{color:inherit}
nav{display:flex;flex-wrap:wrap;gap:.4rem 1.1rem;font-size:.95rem}nav b{font-weight:600}.soft{color:var(--soft)}
nav+nav{margin-top:.6rem;padding-top:.6rem;border-top:1px solid var(--line)}`;

function page(language: Language, id: LegalId): string {
  const { texts, locale, files } = TEXTS[language];
  const doc = withOwner(texts, id, '../../#/ajuda', OWNER);
  const docs = LEGAL_IDS.map((other) => (other === id
    ? `<b>${escape(texts.docs[other].title)}</b>`
    : `<a href="./${files[other]}.html">${escape(texts.docs[other].title)}</a>`)).join('');
  const languages = LANGS.map((other) => (other === language
    ? `<b>${TEXTS[other].name}</b>`
    : `<a href="../${other}/${TEXTS[other].files[id]}.html" lang="${other}">${TEXTS[other].name}</a>`)).join('');
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PACE: ${escape(doc.title)}</title>
<link rel="icon" href="../../icon.svg" type="image/svg+xml">
<style>${STYLE}</style>
</head>
<body><main>
<nav><a href="../../">PACE</a>${docs}</nav>
<nav>${languages}</nav>
<h1>${escape(doc.title)}</h1>
<p class="soft">${escape(updatedOn(texts, locale))}</p>
<p>${inline(doc.intro)}</p>
${doc.sections.map((section) => `<h2>${escape(section.title)}</h2>\n${section.body.map(block).join('\n')}`).join('\n')}
</main></body>
</html>
`;
}

export function legalPages(): Array<{ fileName: string; source: string }> {
  return LANGS.flatMap((language) => LEGAL_IDS.map((id) => ({
    fileName: `legal/${language}/${TEXTS[language].files[id]}.html`,
    source: page(language, id),
  })));
}
