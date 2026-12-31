/**
 * Os links que seguem com uma mensagem.
 *
 * Quem os abre é o servidor: o browser não deixa uma página ler outra. Aqui só
 * se decide o que é um link, e como se mostra.
 */

/** Quantos se abrem de cada vez. O servidor tem o mesmo limite. */
export const MAX_LINKS = 3;
const MAX_LINK_CHARS = 2000;

const IN_TEXT = /(?:https?:\/\/|www\.)[^\s<>"“”«»]+/gi;

/** Um endereço completo, ou null. Aceita "receitas.pt/bolo", como se escreve à mão. */
export function asLink(text: string): string | null {
  const written = text.trim();
  if (written === '' || /\s/.test(written)) return null;
  const complete = /^[a-z][a-z0-9+.-]*:/i.test(written) && !/^[^/]*\.[^/]*:\d/.test(written)
    ? written : `https://${written}`;
  let url: URL;
  try {
    url = new URL(complete);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!/\.[a-z][a-z0-9-]*$/i.test(url.hostname) || url.href.length > MAX_LINK_CHARS) return null;
  return url.href;
}

/** Os links escritos no meio de uma mensagem, sem repetidos. */
export function linksIn(text: string): string[] {
  const found = [...text.matchAll(IN_TEXT)].map(([written]) => {
    // A pontuação da frase não é do endereço; um parêntesis só é se abriu lá dentro.
    let link = written.replace(/[.,;:!?'’*_]+$/, '');
    if (link.endsWith(')') && !link.includes('(')) link = link.replace(/\)+[.,;:!?]*$/, '');
    return asLink(link);
  });
  return [...new Set(found.filter((link): link is string => link !== null))];
}

/** "www.receitas.pt/bolo?x=1" aparece como "receitas.pt". */
export function hostOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}
