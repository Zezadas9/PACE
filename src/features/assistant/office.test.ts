// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { OfficeError, formatNumber, officeKind, officeText, readFormat, wordText } from './office';

/** Um ZIP a sério, com as peças comprimidas como o Word as comprime. */
async function zip(files: Record<string, string>): Promise<Uint8Array> {
  const text = new TextEncoder();
  const locals: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const plain = text.encode(content);
    const packed = new Uint8Array(await new Response(
      new Blob([plain]).stream().pipeThrough(new CompressionStream('deflate-raw')),
    ).arrayBuffer());
    const label = text.encode(name);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, 8, true);
    local.setUint16(26, label.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(10, 8, true);
    entry.setUint32(20, packed.length, true);
    entry.setUint32(24, plain.length, true);
    entry.setUint16(28, label.length, true);
    entry.setUint32(42, offset, true);
    locals.push(new Uint8Array(local.buffer), label, packed);
    index.push(new Uint8Array(entry.buffer), label);
    offset += 30 + label.length + packed.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...locals, ...index, end] as BlobPart[]).arrayBuffer());
}

const workbook = (sheets: string, extra = ''): Record<string, string> => ({
  'xl/workbook.xml': `<workbook>${extra}<sheets>${sheets}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<Relationships>'
    + '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/>'
    + '<Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
});

describe('que ficheiros do Office se leem', () => {
  it('pelo nome, ou pelo tipo quando o nome não diz', () => {
    expect(officeKind('', 'Plano.DOCX')).toBe('word');
    expect(officeKind('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'x')).toBe('excel');
    expect(officeKind('', 'aula.pptx')).toBe('powerpoint');
    expect(officeKind('application/msword', 'antigo.doc')).toBeNull();
  });
});

describe('Word', () => {
  it('parágrafos, listas, acentos e tabelas', () => {
    expect(wordText(
      '<w:document><w:body>'
      + '<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>Plano de </w:t></w:r><w:r><w:t xml:space="preserve">força &amp; costas</w:t></w:r></w:p>'
      + '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Remada</w:t><w:tab/><w:t>3 x 10</w:t></w:r></w:p>'
      + '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Segunda</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Peito</w:t></w:r></w:p><w:p><w:r><w:t>Tríceps</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
      + '<w:p><w:r><w:delText>apagado</w:delText><w:t>Fim</w:t></w:r></w:p>'
      + '</w:body></w:document>',
    )).toBe('Plano de força & costas\n- Remada 3 x 10\nSegunda | Peito Tríceps\nFim');
  });

  it('lê-se de um ficheiro comprimido', async () => {
    const bytes = await zip({ 'word/document.xml': '<w:p><w:r><w:t>Olá</w:t></w:r></w:p>' });
    expect(await officeText(bytes, 'word')).toBe('Olá');
  });
});

describe('Excel', () => {
  it('as horas e as datas saem escritas, e não em números', async () => {
    const text = await officeText(await zip({
      ...workbook('<sheet name="Horário" r:id="rId1"/><sheet name="Escondida" state="hidden" r:id="rId2"/>'),
      'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="[$-816]dddd"/></numFmts>'
        + '<cellXfs><xf numFmtId="0"/><xf numFmtId="20"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="9"/></cellXfs></styleSheet>',
      'xl/sharedStrings.xml': '<sst><si><t>Hora</t></si><si><r><t>Matemá</t></r><r><t>tica</t></r></si></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet><cols><col min="1"/></cols><sheetData>'
        + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" s="2"><v>46280</v></c></row>'
        + '<row r="2"><c r="A2" s="1"><v>0.375</v></c><c r="B2" s="1"/><c r="C2" t="s"><v>1</v></c></row>'
        + '<row r="3"><c r="A3" s="1"><v>0.41666666666666669</v></c></row>'
        + '<row r="4"><c r="A4" s="3"><v>46280</v></c><c r="B4" s="4"><v>0.15</v></c><c r="C4"><v>0.30000000000000004</v></c></row>'
        + '</sheetData><mergeCells><mergeCell ref="C2:C3"/></mergeCells></worksheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>',
    }), 'excel');
    expect(text).toBe([
      'Folha "Horário"',
      'Hora | | 2026-09-15',
      '09:00 | | Matemática',
      '10:00 | | Matemática',
      'terça-feira 2026-09-15 | 15% | 0.3',
    ].join('\n'));
  });

  it('uma duração passa das 24 horas, e os minutos não são meses', () => {
    expect(formatNumber(1.5, readFormat('[h]:mm'))).toBe('36:00');
    expect(formatNumber(1.5, readFormat('h:mm'))).toBe('12:00');
    expect(readFormat('mm:ss').date).toBe(false);
    expect(readFormat('0.00 "dias"').date).toBe(false);
    expect(readFormat('General')).toEqual(readFormat('0'));
  });
});

describe('PowerPoint', () => {
  it('os diapositivos saem pela ordem, e não pelo nome', async () => {
    const slide = (text: string): string => `<p:sld><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    expect(await officeText(await zip({
      'ppt/slides/slide10.xml': slide('Fim'),
      'ppt/slides/slide2.xml': slide('Início'),
    }), 'powerpoint')).toBe('Diapositivo 1\nInício\n\nDiapositivo 2\nFim');
  });
});

describe('um ficheiro que não se lê', () => {
  it('diz que não se lê, em vez de rebentar', async () => {
    const wrong = new TextEncoder().encode('isto não é um ficheiro do Office, nem de longe nem de perto');
    await expect(officeText(wrong, 'word')).rejects.toBeInstanceOf(OfficeError);
    await expect(officeText(new Uint8Array(3), 'excel')).rejects.toBeInstanceOf(OfficeError);
    await expect(officeText(await zip({ 'outra.xml': '<a/>' }), 'word')).rejects.toBeInstanceOf(OfficeError);
    const cut = (await zip({ 'word/document.xml': '<w:p/>'.repeat(500) }));
    cut.fill(0, 40, 60);
    await expect(officeText(cut, 'word')).rejects.toBeInstanceOf(OfficeError);
  });
});
