/**
 * O texto de um Word, de um Excel ou de um PowerPoint, lido no telemóvel.
 *
 * O modelo não abre estes formatos. Por dentro são um ZIP com XML, e o browser
 * traz com que os descomprimir: daqui sai só o texto, e o ficheiro em si nunca
 * atravessa a rede. Segue como um ficheiro de texto qualquer.
 *
 * O que se guarda é o que interessa a quem lê: parágrafos, listas, as células de
 * uma tabela lado a lado, e nas folhas de cálculo as datas e as horas escritas
 * como datas e horas. No ficheiro, "09:00" é o número 0,375.
 */

export type OfficeKind = 'word' | 'excel' | 'powerpoint';

/** Um ficheiro que não se consegue ler: estragado, protegido ou de outro formato. */
export class OfficeError extends Error {}

/** Quanto pode ocupar cada peça descomprimida. Trava um ZIP feito para encher a memória. */
const MAX_PART_BYTES = 30 * 1024 * 1024;
/** Uma célula unida repete-se nas que cobre, até a este total por folha. */
const MAX_MERGED_CELLS = 2000;

const EXTENSIONS: ReadonlyArray<[RegExp, OfficeKind]> = [
  [/\.(docx|docm|dotx)$/i, 'word'],
  [/\.(xlsx|xlsm|xltx)$/i, 'excel'],
  [/\.(pptx|pptm|ppsx)$/i, 'powerpoint'],
];

const TYPES: ReadonlyArray<[string, OfficeKind]> = [
  ['wordprocessingml', 'word'],
  ['spreadsheetml', 'excel'],
  ['presentationml', 'powerpoint'],
];

export function officeKind(type: string, name: string): OfficeKind | null {
  return EXTENSIONS.find(([pattern]) => pattern.test(name))?.[1]
    ?? TYPES.find(([part]) => type.toLowerCase().includes(part))?.[1]
    ?? null;
}

export async function officeText(bytes: Uint8Array, kind: OfficeKind): Promise<string> {
  const read = openZip(bytes);
  if (kind === 'word') return wordText(await required(read, 'word/document.xml'));
  if (kind === 'excel') return workbookText(read);
  return slidesText(read);
}

/* --- ZIP -------------------------------------------------------------------------- */

interface Zip {
  names: string[];
  text(name: string): Promise<string | null>;
}

async function required(zip: Zip, name: string): Promise<string> {
  const text = await zip.text(name);
  if (text === null) throw new OfficeError('peça em falta');
  return text;
}

/** O índice está no fim do ficheiro, e é ele que diz onde começa cada peça. */
function openZip(bytes: Uint8Array): Zip {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const oldest = Math.max(0, end - 0xffff);
  while (end >= oldest && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < oldest || end < 0) throw new OfficeError('não é um ZIP');

  const entries = new Map<string, { method: number; size: number; offset: number }>();
  const names = new TextDecoder();
  try {
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new OfficeError('índice estragado');
      const nameLength = view.getUint16(at + 28, true);
      entries.set(names.decode(bytes.subarray(at + 46, at + 46 + nameLength)), {
        method: view.getUint16(at + 10, true),
        size: view.getUint32(at + 20, true),
        offset: view.getUint32(at + 42, true),
      });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch (error) {
    throw error instanceof OfficeError ? error : new OfficeError('índice estragado');
  }

  return {
    names: [...entries.keys()],
    async text(name) {
      const entry = entries.get(name);
      if (!entry) return null;
      try {
        const start = entry.offset + 30
          + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
        const packed = bytes.subarray(start, start + entry.size);
        if (entry.method === 0) return new TextDecoder().decode(packed);
        if (entry.method !== 8) throw new OfficeError('compressão desconhecida');
        return new TextDecoder().decode(await inflate(packed));
      } catch (error) {
        throw error instanceof OfficeError ? error : new OfficeError('peça estragada');
      }
    },
  };
}

async function inflate(packed: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([packed as BlobPart]).stream()
    .pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PART_BYTES) {
      void reader.cancel().catch(() => {});
      throw new OfficeError('grande de mais');
    }
    chunks.push(value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}

/* --- XML -------------------------------------------------------------------------- */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
    if (name) return ENTITIES[String(name).toLowerCase()] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

function attribute(tag: string, name: string): string | null {
  const found = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
  return found === undefined ? null : decode(found);
}

/** Uma linha de cada vez, sem espaços a mais, sem células vazias no fim. */
function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').replace(/(?: ?\| ?)+$/, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* --- Word e PowerPoint ------------------------------------------------------------ */

/**
 * Parágrafos em linhas, e as células de uma tabela separadas por barras.
 *
 * O Word e o PowerPoint dizem o mesmo com as mesmas letras, e só muda o prefixo:
 * `w:t` num, `a:t` no outro.
 */
function runs(xml: string, prefix: 'w' | 'a'): string {
  const clean = xml
    // As marcas de tabulação da régua não são tabulações no texto.
    .replace(/<w:tabs>[\s\S]*?<\/w:tabs>/g, '')
    // A mesma caixa de texto vem duas vezes, a segunda para programas antigos.
    .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  const token = new RegExp(
    `<${prefix}:t(?:\\s[^>]*)?>([^<]*)</${prefix}:t>`
    + `|<${prefix}:(tab|br|cr)(?:\\s[^>]*)?/>`
    + `|<${prefix}:(numPr)>`
    + `|<(/?)${prefix}:(tc|tr|p)(?:\\s[^>]*)?>`,
    'g',
  );

  let out = '';
  let cells = 0;
  for (const [, text, space, list, closing, block] of clean.matchAll(token)) {
    if (text !== undefined) out += decode(text);
    else if (space) out += space === 'tab' || cells > 0 ? ' ' : '\n';
    else if (list) out += '- ';
    else if (block === 'tc') {
      cells = Math.max(0, cells + (closing ? -1 : 1));
      if (closing) out += ' | ';
    } else if (closing) out += block === 'p' && cells > 0 ? ' ' : '\n';
  }
  return tidy(out);
}

export function wordText(xml: string): string {
  return runs(xml, 'w');
}

async function slidesText(zip: Zip): Promise<string> {
  const slides = zip.names
    .map((name) => ({ name, number: Number(/^ppt\/slides\/slide(\d+)\.xml$/.exec(name)?.[1]) }))
    .filter(({ number }) => number > 0)
    .sort((a, b) => a.number - b.number);
  if (slides.length === 0) throw new OfficeError('sem diapositivos');

  const texts: string[] = [];
  for (const [index, { name }] of slides.entries()) {
    const text = runs(await required(zip, name), 'a');
    if (text) texts.push(`Diapositivo ${index + 1}\n${text}`);
  }
  return texts.join('\n\n');
}

/* --- Excel ------------------------------------------------------------------------ */

/** O que um formato de número quer dizer: uma data, uma hora, uma percentagem, ou nada. */
interface NumberFormat {
  date: boolean;
  time: boolean;
  /** Uma duração passa das 24 horas; uma hora do dia não. */
  duration: boolean;
  weekday: boolean;
  percent: boolean;
}

const PLAIN: NumberFormat = {
  date: false, time: false, duration: false, weekday: false, percent: false,
};

/** Os formatos que o Excel conhece por número, sem os escrever no ficheiro. */
const BUILT_IN: Record<number, string> = {
  9: '0%', 10: '0.00%', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy',
  18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm',
  45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0',
};

export function readFormat(code: string): NumberFormat {
  // O que está entre aspas é texto, e entre parênteses retos são cores e línguas.
  const letters = code.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, '').toLowerCase();
  const time = /[hs]/.test(letters);
  return {
    date: /[yd]/.test(letters) || (/m/.test(letters) && !time),
    time,
    duration: /\[[hms]+\]/.test(letters),
    weekday: /ddd/.test(letters),
    percent: letters.includes('%'),
  };
}

function formatsOf(styles: string | null): NumberFormat[] {
  if (!styles) return [];
  const codes = new Map(Object.entries(BUILT_IN).map(([id, code]) => [Number(id), code]));
  for (const [tag] of styles.matchAll(/<numFmt\s[^>]*>/g)) {
    codes.set(Number(attribute(tag, 'numFmtId')), attribute(tag, 'formatCode') ?? '');
  }
  const cells = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  return [...cells.matchAll(/<xf\s[^>]*>/g)]
    .map(([tag]) => readFormat(codes.get(Number(attribute(tag, 'numFmtId'))) ?? ''));
}

const two = (value: number): string => String(value).padStart(2, '0');

export function formatNumber(value: number, format: NumberFormat, from1904 = false): string {
  if (format.date || format.time) {
    const minutes = Math.round(value * 24 * 60);
    const ofDay = ((minutes % 1440) + 1440) % 1440;
    const shown = format.duration ? minutes : ofDay;
    const time = `${two(Math.floor(shown / 60))}:${two(shown % 60)}`;
    if (!format.date) return time;
    const start = from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    const day = new Date(start + Math.floor(minutes / 1440) * 86_400_000);
    if (Number.isNaN(day.getTime())) return String(value);
    const date = day.toISOString().slice(0, 10);
    const weekday = format.weekday
      ? `${day.toLocaleDateString('pt-PT', { weekday: 'long', timeZone: 'UTC' })} ` : '';
    return `${weekday}${date}${format.time ? ` ${time}` : ''}`;
  }
  if (format.percent) return `${Number((value * 100).toPrecision(12))}%`;
  return String(Number(value.toPrecision(12)));
}

/** "C7" é a coluna 2 e a linha 6, a contar do zero. */
function position(ref: string): { column: number; row: number } | null {
  const [, letters, digits] = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(ref) ?? [];
  if (!letters || !digits) return null;
  let column = 0;
  for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
  return { column: column - 1, row: Number(digits) - 1 };
}

const joinText = (xml: string): string => [...xml
  .replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  .matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)]
  .map(([, text]) => decode(text ?? ''))
  .join('');

export function sheetText(
  xml: string, strings: string[], formats: NumberFormat[], from1904 = false,
): string {
  const rows = new Map<number, string[]>();
  const put = (row: number, column: number, value: string): void => {
    const cells = rows.get(row) ?? [];
    cells[column] = value;
    rows.set(row, cells);
  };

  let row = -1;
  let column = -1;
  for (const [, rowTag, cellTag, content = ''] of xml.matchAll(
    /<row\b([^>]*)>|<c\b((?:[^>/]|\/(?!>))*)(?:\/>|>([\s\S]*?)<\/c>)/g,
  )) {
    if (rowTag !== undefined) {
      row = Number(attribute(rowTag, 'r') ?? row + 2) - 1;
      column = -1;
      continue;
    }
    // Sem referência, a célula é a seguinte.
    const at = position(attribute(cellTag ?? '', 'r') ?? '') ?? { row, column: column + 1 };
    column = at.column;
    const type = attribute(cellTag ?? '', 't');
    const raw = decode(/<v>([^<]*)<\/v>/.exec(content)?.[1] ?? '');
    let value = raw;
    if (type === 's') value = strings[Number(raw)] ?? '';
    else if (type === 'inlineStr') value = joinText(content);
    else if (type === 'b') value = raw === '1' ? 'sim' : 'não';
    else if (type === null || type === 'n') {
      const format = formats[Number(attribute(cellTag ?? '', 's') ?? 0)] ?? PLAIN;
      value = raw === '' || !Number.isFinite(Number(raw)) ? raw : formatNumber(Number(raw), format, from1904);
    }
    if (value.trim() !== '') put(at.row, at.column, value.replace(/\s+/g, ' ').trim());
  }

  // Num horário, uma aula de duas horas é uma célula unida: sem a repetir,
  // parecia acabar na primeira linha.
  let merged = 0;
  for (const [, from, to] of xml.matchAll(/<mergeCell\s[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"/g)) {
    const start = position(from ?? '');
    const end = position(to ?? '');
    const value = start ? rows.get(start.row)?.[start.column] : undefined;
    if (!start || !end || !value) continue;
    merged += (end.row - start.row + 1) * (end.column - start.column + 1);
    if (merged > MAX_MERGED_CELLS) break;
    for (let r = start.row; r <= end.row; r += 1) {
      for (let c = start.column; c <= end.column; c += 1) put(r, c, value);
    }
  }

  return tidy([...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, cells]) => Array.from(cells, (value) => value ?? '').join(' | '))
    .join('\n'));
}

async function workbookText(zip: Zip): Promise<string> {
  // Há programas que escrevem as mesmas marcas com o prefixo "x:".
  const xml = async (name: string): Promise<string | null> => (
    (await zip.text(name))?.replace(/<(\/?)x:/g, '<$1') ?? null
  );
  const workbook = await xml('xl/workbook.xml');
  if (workbook === null) throw new OfficeError('peça em falta');

  const targets = new Map<string, string>();
  for (const [tag] of (await xml('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\s[^>]*>/g)) {
    const target = attribute(tag, 'Target') ?? '';
    targets.set(attribute(tag, 'Id') ?? '', target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const strings = [...(await xml('xl/sharedStrings.xml') ?? '')
    .matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(([, item]) => joinText(item ?? ''));
  const formats = formatsOf(await xml('xl/styles.xml'));
  const from1904 = /<workbookPr\b[^>]*date1904="(?:1|true)"/.test(workbook);

  const texts: string[] = [];
  for (const [tag] of workbook.matchAll(/<sheet\s[^>]*>/g)) {
    // Uma folha escondida não está à vista de quem manda o ficheiro.
    if ((attribute(tag, 'state') ?? 'visible') !== 'visible') continue;
    const sheet = await xml(targets.get(attribute(tag, 'r:id') ?? '') ?? '');
    const text = sheet ? sheetText(sheet, strings, formats, from1904) : '';
    if (text) texts.push(`Folha "${attribute(tag, 'name') ?? ''}"\n${text}`);
  }
  return texts.join('\n\n');
}
