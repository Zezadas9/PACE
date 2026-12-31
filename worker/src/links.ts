/**
 * Abrir os links que a pessoa manda.
 *
 * O modelo não vai à internet: quem vai é este ficheiro, e só aos endereços que
 * a pessoa mandou naquela mensagem. O site vê o servidor, e não quem perguntou.
 *
 * O que lá está foi escrito por outra pessoa, e pode trazer frases que parecem
 * ordens. Segue para o modelo marcado como dados, e nada do que ele proponha
 * entra na aplicação sem um toque.
 *
 * Uma página que não abre não estraga a pergunta: diz-se ao modelo, e à
 * aplicação, porquê.
 */

export const MAX_LINKS = 3;
export const MAX_LINK_CHARS = 2000;
/** O texto de cada página. Uma receita ou um plano cabem com folga. */
export const MAX_PAGE_CHARS = 30_000;

const TIMEOUT_MS = 12_000;
const MAX_HOPS = 5;
/** Uma página lê-se até aqui e o resto fica por ler; um PDF ou é inteiro ou não é. */
const MAX_TEXT_BYTES = 1_500_000;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** Com menos do que isto, o texto da parte principal não chega para dispensar o resto. */
const ENOUGH_CHARS = 400;

const USER_AGENT = 'Mozilla/5.0 (compatible; PACE/1.0; +https://github.com/Zezadas9/PACE)';

export type LinkFailure =
  /** Não é um endereço da internet que se possa abrir. */
  | 'invalid'
  /** Só abre com a sessão de alguém iniciada, ou não está partilhado. */
  | 'login'
  /** O site não deixa programas lá entrar. */
  | 'refused'
  | 'missing'
  | 'too_large'
  | 'unsupported'
  /** Abriu, mas o que se vê é montado depois, no browser. */
  | 'empty'
  | 'slow'
  | 'unreachable';

export type LinkContent =
  | { kind: 'text'; text: string; cut: boolean }
  | { kind: 'document'; data: string }
  | { kind: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string };

export type OpenedLink = { url: string } & (
  | { title: string | null; content: LinkContent; failure?: undefined }
  | { failure: LinkFailure }
);

class Refusal extends Error {
  constructor(readonly failure: LinkFailure) { super(failure); }
}

export function openLinks(urls: string[], fetcher: typeof fetch = fetch): Promise<OpenedLink[]> {
  return Promise.all(urls.slice(0, MAX_LINKS).map(async (url): Promise<OpenedLink> => {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
      return { url, ...await open(url, signal, fetcher) };
    } catch (error) {
      const card = videoCard(url);
      if (card) {
        try {
          return { url, ...await open(card, signal, fetcher) };
        } catch { /* Vale a primeira falha, que é a do link que se mandou. */ }
      }
      if (error instanceof Refusal) return { url, failure: error.failure };
      return { url, failure: signal.aborted ? 'slow' : 'unreachable' };
    }
  }));
}

/* --- Que endereços se abrem -------------------------------------------------------- */

/** Só endereços públicos, com nome. Um número de IP ou uma máquina interna, não. */
export function publicUrl(value: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.port !== '' || url.username !== '' || url.password !== '') return null;
  const host = url.hostname.replace(/\.$/, '');
  if (!/\.[a-z][a-z0-9-]*$/i.test(host)) return null;
  if (/\.(local|localhost|internal|lan|home|corp|test|invalid|onion)$/i.test(host)) return null;
  return url;
}

/**
 * Um documento partilhado abre-se num editor, que é uma página vazia para quem
 * não é um browser. O mesmo endereço, pedido de outra forma, dá o ficheiro.
 */
export function readableUrl(url: URL): URL {
  const [, kind, id] = /^\/(document|spreadsheets|presentation)\/d\/([\w-]{20,})/.exec(url.pathname) ?? [];
  if (url.hostname === 'docs.google.com' && kind && id) {
    const base = `https://docs.google.com/${kind}/d/${id}/export`;
    if (kind === 'document') return new URL(`${base}?format=txt`);
    if (kind === 'presentation') return new URL(`${base}/txt`);
    const sheet = /gid=(\d+)/.exec(url.hash)?.[1] ?? url.searchParams.get('gid');
    return new URL(`${base}?format=csv${sheet && /^\d+$/.test(sheet) ? `&gid=${sheet}` : ''}`);
  }
  const file = /^\/file\/d\/([\w-]{20,})/.exec(url.pathname)?.[1];
  if (url.hostname === 'drive.google.com' && file) {
    return new URL(`https://drive.google.com/uc?export=download&id=${file}`);
  }
  if (/(^|\.)dropbox\.com$/.test(url.hostname)) {
    const direct = new URL(url);
    direct.searchParams.set('dl', '1');
    return direct;
  }
  return url;
}

/**
 * Um vídeo responde muitas vezes a um servidor com um pedido de consentimento.
 * O cartão que o próprio site dá para o incorporar não: traz o título e o autor.
 */
function videoCard(link: string): string | null {
  const host = publicUrl(link)?.hostname.replace(/^(www|m|vm)\./, '');
  if (host === 'youtube.com' || host === 'youtu.be') {
    return `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`;
  }
  return host === 'tiktok.com' ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(link)}` : null;
}

/* --- Abrir ------------------------------------------------------------------------- */

async function open(
  written: string, signal: AbortSignal, fetcher: typeof fetch,
): Promise<{ title: string | null; content: LinkContent }> {
  const first = publicUrl(written);
  if (!first) throw new Refusal('invalid');
  let url = readableUrl(first);

  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    // Um salto de cada vez: cada um pode levar para onde não se quer ir.
    const response = await fetcher(url.href, {
      signal,
      redirect: 'manual',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,application/pdf,text/*;q=0.9,image/*;q=0.8,*/*;q=0.5',
        'accept-language': 'pt-PT,pt;q=0.9,en;q=0.7',
      },
    });
    const next = response.status >= 300 && response.status < 400
      ? response.headers.get('location') : null;
    if (!next) return read(response);
    void response.body?.cancel().catch(() => {});
    const target = publicUrl(next, url.href);
    if (!target) throw new Refusal('invalid');
    if (/^(accounts|login|auth|signin|sso|consent)\./i.test(target.hostname)
      || /\/(log-?in|sign-?in|entrar)(\/|$)/i.test(target.pathname)) throw new Refusal('login');
    url = target;
  }
  throw new Refusal('unreachable');
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

async function read(response: Response): Promise<{ title: string | null; content: LinkContent }> {
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    if (response.status === 401) throw new Refusal('login');
    if (response.status === 404 || response.status === 410) throw new Refusal('missing');
    if (response.status >= 400 && response.status < 500) throw new Refusal('refused');
    throw new Refusal('unreachable');
  }

  const type = (response.headers.get('content-type') ?? '').toLowerCase();
  const media = type.split(';')[0]!.trim();
  const { bytes, whole } = await readBytes(
    response, media.startsWith('image/') || media === 'application/pdf' || media === 'application/octet-stream'
      ? MAX_FILE_BYTES : MAX_TEXT_BYTES,
  );

  // O que o ficheiro é vê-se nos primeiros bytes: muitos sites servem um PDF
  // como "octet-stream".
  if (media === 'application/pdf' || startsWith(bytes, '%PDF-')) {
    if (!whole) throw new Refusal('too_large');
    return { title: null, content: { kind: 'document', data: toBase64(bytes) } };
  }
  const image = IMAGE_TYPES.find((known) => known === media);
  if (image) {
    if (!whole) throw new Refusal('too_large');
    return { title: null, content: { kind: 'image', mediaType: image, data: toBase64(bytes) } };
  }

  const isHtml = media === 'text/html' || media === 'application/xhtml+xml';
  const isText = media === '' || media.startsWith('text/')
    || /^application\/([\w.-]+\+)?(json|xml)$/.test(media);
  if (!isHtml && !isText) throw new Refusal('unsupported');

  const text = decode(bytes, type);
  const page = isHtml || /^\s*<(!doctype html|html)\b/i.test(text)
    ? readPage(text) : { title: null, text: text.trim() };
  if (page.text.trim() === '') throw new Refusal('empty');
  return {
    title: page.title,
    content: {
      kind: 'text',
      text: page.text.slice(0, MAX_PAGE_CHARS),
      cut: !whole || page.text.length > MAX_PAGE_CHARS,
    },
  };
}

async function readBytes(
  response: Response, limit: number,
): Promise<{ bytes: Uint8Array; whole: boolean }> {
  const reader = response.body?.getReader();
  if (!reader) return { bytes: new Uint8Array(), whole: true };
  const chunks: Uint8Array[] = [];
  let size = 0;
  let whole = true;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const kept = value.subarray(0, limit - size);
    chunks.push(kept);
    size += kept.length;
    if (kept.length < value.length) {
      whole = false;
      void reader.cancel().catch(() => {});
      break;
    }
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return { bytes, whole };
}

function startsWith(bytes: Uint8Array, text: string): boolean {
  return [...text].every((char, index) => bytes[index] === char.charCodeAt(0));
}

function toBase64(bytes: Uint8Array): string {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (native) return native.call(bytes);
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/** Há páginas portuguesas que ainda não são UTF-8, e dizem-no no cabeçalho ou lá dentro. */
function decode(bytes: Uint8Array, type: string): string {
  const declared = /charset=["']?([\w-]+)/.exec(type)?.[1]
    ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/* --- O texto de uma página --------------------------------------------------------- */

/** O que nunca é texto para ler. Um `form` fica: há sites que metem a página inteira num. */
const SKIPPED = new Set([
  'script', 'style', 'noscript', 'svg', 'template', 'iframe', 'head', 'title', 'nav', 'footer', 'aside',
  'button', 'select', 'textarea', 'video', 'audio', 'object',
]);
/** Marcas que ficam no meio de uma palavra ou de uma frase. */
const INLINE = new Set([
  'a', 'b', 'i', 'em', 'strong', 'u', 'sub', 'sup', 'mark', 'small', 'abbr', 'font', 'wbr', 'ins',
]);
const SPACED = new Set(['span', 'label', 'time', 'code', 'cite', 'q', 'data', 'img']);

/** Uma passagem só, do princípio ao fim: uma página estranha não a faz andar para trás. */
export function htmlToText(html: string): string {
  const tag = /<!--|<(\/?)([a-z][a-z0-9-]*)\b[^<>]*>/gi;
  const unclosed = new Set<string>();
  let out = '';
  let at = 0;
  for (let match = tag.exec(html); match; match = tag.exec(html)) {
    out += html.slice(at, match.index);
    at = tag.lastIndex;
    const name = (match[2] ?? '!--').toLowerCase();
    if (!match[1] && (name === '!--' || SKIPPED.has(name)) && !unclosed.has(name)) {
      const closer = name === '!--' ? /-->/g : new RegExp(`</${name}\\b[^<>]*>`, 'gi');
      closer.lastIndex = at;
      if (closer.exec(html)) at = closer.lastIndex;
      else unclosed.add(name);
      tag.lastIndex = at;
      continue;
    }
    if (name === 'li' && !match[1]) out += '\n- ';
    else if (name === 'td' || name === 'th') out += match[1] ? ' | ' : '';
    else if (SPACED.has(name)) out += ' ';
    else if (!INLINE.has(name) && name !== '!--') out += '\n';
  }
  out += html.slice(at);

  const lines: string[] = [];
  for (const raw of entities(out).split('\n')) {
    const line = raw.replace(/\s+/g, ' ').replace(/(?: ?\| ?)+$/, '').trim();
    if (line === '' || line === '-' || line === lines[lines.length - 1]) continue;
    lines.push(line);
  }
  return lines.join('\n');
}

/** O que está dentro da primeira marca com este nome, até à última que a fecha. */
function inside(html: string, name: string): string | null {
  const start = html.search(new RegExp(`<${name}[\\s>]`, 'i'));
  if (start < 0) return null;
  const end = html.toLowerCase().lastIndexOf(`</${name}`);
  return end > start ? html.slice(start, end) : null;
}

function metaOf(html: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\s[^<>]*>/gi)) {
    const name = /(?:property|name)=["']([\w:.-]+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /content="([^"]*)"|content='([^']*)'/i.exec(tag);
    if (name && content) found[name] ??= entities(content[1] ?? content[2] ?? '').trim();
  }
  return found;
}

export function readPage(html: string): { title: string | null; text: string } {
  const meta = metaOf(html.slice(0, 300_000));
  const titleTag = /<title[^<>]*>([^<]*)/i.exec(html)?.[1];
  const title = (meta['og:title'] || entities(titleTag ?? '')).replace(/\s+/g, ' ').trim().slice(0, 200);
  const description = (meta['og:description'] || meta.description || '').replace(/\s+/g, ' ').trim();

  let body = '';
  for (const part of ['article', 'main']) {
    const text = htmlToText(inside(html, part) ?? '');
    if (text.length >= ENOUGH_CHARS) { body = text; break; }
  }
  if (!body) body = htmlToText(inside(html, 'body') ?? html);

  return {
    title: title || null,
    text: [recipeOf(html), description ? `Descrição: ${description.slice(0, 1500)}` : '', body]
      .filter((part) => part !== '').join('\n\n'),
  };
}

/* --- Receitas ---------------------------------------------------------------------- */

const texts = (value: unknown): string[] => {
  if (typeof value === 'string') return [htmlToText(value)].filter((text) => text !== '');
  if (Array.isArray(value)) return value.flatMap(texts);
  if (value && typeof value === 'object') {
    const { text, itemListElement, name } = value as Record<string, unknown>;
    return texts(itemListElement ?? text ?? name);
  }
  return [];
};

function findRecipe(value: unknown, depth = 0): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || depth > 6) return null;
  if (!Array.isArray(value)) {
    const type = (value as Record<string, unknown>)['@type'];
    if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) {
      return value as Record<string, unknown>;
    }
  }
  for (const child of Object.values(value)) {
    const found = findRecipe(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/**
 * Os sites de receitas trazem-na arrumada, para os motores de busca. Vem primeiro:
 * no texto da página, os ingredientes perdem-se entre histórias e publicidade.
 */
function recipeOf(html: string): string {
  const scripts = /<script[^<>]*type=["']?application\/ld\+json["']?[^<>]*>([^]*?)<\/script/gi;
  for (const [, json] of [...html.matchAll(scripts)].slice(0, 20)) {
    let recipe: Record<string, unknown> | null = null;
    try {
      recipe = findRecipe(JSON.parse(json ?? ''));
    } catch {
      continue;
    }
    if (!recipe) continue;
    const servings = texts(recipe.recipeYield)[0];
    const nutrition = Object.entries((recipe.nutrition ?? {}) as Record<string, unknown>)
      .filter(([key, value]) => !key.startsWith('@') && typeof value === 'string')
      .map(([key, value]) => `${key}: ${String(value)}`);
    const parts = [
      `Receita: ${texts(recipe.name)[0] ?? ''}`,
      servings ? `Rende: ${servings}` : '',
      ...texts(recipe.recipeIngredient).map((item, index) => `${index === 0 ? 'Ingredientes:\n' : ''}- ${item}`),
      ...texts(recipe.recipeInstructions).map((item, index) => `${index === 0 ? 'Preparação:\n' : ''}${index + 1}. ${item}`),
      nutrition.length > 0 ? `Valores que a página dá: ${nutrition.join('; ')}` : '',
    ].filter((part) => part !== '');
    if (parts.length > 1) return parts.join('\n').slice(0, 8000);
  }
  return '';
}

/* --- Entidades --------------------------------------------------------------------- */

/** De &nbsp; (160) a &yuml; (255), pela ordem em que estão no Latin-1. */
const LATIN1 = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr '
  + 'deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest '
  + 'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml '
  + 'ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig '
  + 'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml '
  + 'eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml')
  .split(' ');

const NAMED = new Map<string, string>([
  ...LATIN1.map((name, index): [string, string] => [name, String.fromCharCode(160 + index)]),
  ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
  ['ndash', '–'], ['mdash', '—'], ['hellip', '…'], ['bull', '•'], ['euro', '€'],
  ['lsquo', '‘'], ['rsquo', '’'], ['ldquo', '“'], ['rdquo', '”'],
]);

function entities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z][a-z0-9]{1,7}));/gi, (whole, hex, decimal, name) => {
    if (name) return NAMED.get(name) ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '';
  });
}
