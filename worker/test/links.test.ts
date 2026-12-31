import { describe, expect, it, vi } from 'vitest';
import { MAX_PAGE_CHARS, htmlToText, openLinks, publicUrl, readPage, readableUrl } from '../src/links';

type Page = { status?: number; type?: string; body?: BodyInit; to?: string };

function site(pages: Record<string, Page>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const page = pages[String(input)];
    if (!page) throw new TypeError('sem rede');
    return new Response(page.body ?? '', {
      status: page.to ? 302 : page.status ?? 200,
      headers: { 'content-type': page.type ?? 'text/html; charset=utf-8', ...(page.to ? { location: page.to } : {}) },
    });
  });
}

describe('que endereços se abrem', () => {
  it('só os públicos, com nome e sem portas nem senhas', () => {
    expect(publicUrl('https://receitas.pt/sopa')?.hostname).toBe('receitas.pt');
    for (const wrong of [
      'http://localhost/x', 'http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://2130706433/',
      'http://router.local/', 'http://base.internal/', 'https://site.pt:8080/', 'https://eu:senha@site.pt/',
      'file:///etc/passwd', 'ftp://site.pt/x', 'nada',
    ]) expect(publicUrl(wrong), wrong).toBeNull();
  });

  it('um documento partilhado pede-se como ficheiro', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWx';
    expect(readableUrl(new URL(`https://docs.google.com/document/d/${id}/edit?usp=sharing`)).href)
      .toBe(`https://docs.google.com/document/d/${id}/export?format=txt`);
    expect(readableUrl(new URL(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=42`)).href)
      .toBe(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=42`);
    expect(readableUrl(new URL(`https://drive.google.com/file/d/${id}/view`)).href)
      .toBe(`https://drive.google.com/uc?export=download&id=${id}`);
    expect(readableUrl(new URL('https://receitas.pt/a')).href).toBe('https://receitas.pt/a');
  });
});

describe('abrir', () => {
  it('uma página dá o título e o texto', async () => {
    const [link] = await openLinks(['https://receitas.pt/sopa'], site({
      'https://receitas.pt/sopa': { body: '<html><head><title>Sopa &agrave; antiga</title></head><body><p>Duas cenouras.</p></body></html>' },
    }));
    expect(link).toEqual({
      url: 'https://receitas.pt/sopa', title: 'Sopa à antiga',
      content: { kind: 'text', text: 'Duas cenouras.', cut: false },
    });
  });

  it('segue os saltos, mas nunca para dentro de uma rede', async () => {
    const fetcher = site({
      'https://a.pt/1': { to: '/2' }, 'https://a.pt/2': { to: 'https://b.pt/3' }, 'https://b.pt/3': { body: '<p>Chegou</p>' },
      'https://a.pt/mau': { to: 'http://169.254.169.254/latest' },
      'https://a.pt/volta': { to: 'https://a.pt/volta' },
      'https://docs.pt/x': { to: 'https://accounts.google.com/ServiceLogin?x=1' },
    });
    const opened = await openLinks(['https://a.pt/1', 'https://a.pt/mau', 'https://a.pt/volta'], fetcher);
    expect(opened.map((link) => link.failure ?? link.content)).toEqual([
      { kind: 'text', text: 'Chegou', cut: false }, 'invalid', 'unreachable',
    ]);
    expect(fetcher.mock.calls.some(([input]) => String(input).includes('169.254'))).toBe(false);
    expect((await openLinks(['https://docs.pt/x'], fetcher))[0]!.failure).toBe('login');
  });

  it('de um vídeo que pede consentimento fica o cartão que o site dá', async () => {
    const video = 'https://www.youtube.com/watch?v=abc';
    const [link] = await openLinks([video], site({
      [video]: { to: 'https://consent.youtube.com/m?continue=x' },
      [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(video)}`]: {
        type: 'application/json', body: '{"title":"Treino em casa"}',
      },
    }));
    expect(link!.failure === undefined && link!.content).toEqual({
      kind: 'text', text: '{"title":"Treino em casa"}', cut: false,
    });
  });

  it('um PDF e uma imagem seguem inteiros, mesmo com o tipo mal dito', async () => {
    const opened = await openLinks(['https://a.pt/p', 'https://a.pt/i'], site({
      'https://a.pt/p': { type: 'application/octet-stream', body: '%PDF-1.7 x' },
      'https://a.pt/i': { type: 'image/png', body: 'abc' },
    }));
    expect(opened.map((link) => link.failure ?? link.content)).toEqual([
      { kind: 'document', data: btoa('%PDF-1.7 x') }, { kind: 'image', mediaType: 'image/png', data: btoa('abc') },
    ]);
  });

  it('cada falha diz qual foi, e uma não estraga as outras', async () => {
    const pages = site({
      'https://a.pt/401': { status: 401 }, 'https://a.pt/403': { status: 403 }, 'https://a.pt/404': { status: 404 },
      'https://a.pt/500': { status: 500 }, 'https://a.pt/zip': { type: 'application/zip', body: 'PK' },
      'https://a.pt/js': { body: '<html><head><title>App</title></head><body><div id="root"></div><noscript>Liga o JavaScript</noscript><script>x()</script></body></html>' },
      'https://a.pt/pdf': { type: 'application/pdf', body: new Uint8Array(4 * 1024 * 1024 + 1) },
    });
    const failure = async (url: string): Promise<unknown> => (await openLinks([url], pages))[0]!.failure;
    expect(await failure('https://a.pt/401')).toBe('login');
    expect(await failure('https://a.pt/403')).toBe('refused');
    expect(await failure('https://a.pt/404')).toBe('missing');
    expect(await failure('https://a.pt/500')).toBe('unreachable');
    expect(await failure('https://a.pt/zip')).toBe('unsupported');
    expect(await failure('https://a.pt/js')).toBe('empty');
    expect(await failure('https://a.pt/pdf')).toBe('too_large');
    expect(await failure('https://a.pt/nada')).toBe('unreachable');
    expect(await failure('http://10.0.0.1/')).toBe('invalid');
  });

  it('uma página enorme corta-se, e diz-se que foi cortada', async () => {
    const [link] = await openLinks(['https://a.pt/g'], site({
      'https://a.pt/g': { body: Array.from({ length: 200_000 }, (_, n) => `<p>linha ${n}</p>`).join('') },
    }));
    const content = link!.failure === undefined ? link!.content : null;
    expect(content?.kind === 'text' && content.cut && content.text.length).toBe(MAX_PAGE_CHARS);
  });

  it('uma página antiga, que não é UTF-8, chega com os acentos certos', async () => {
    const [link] = await openLinks(['https://a.pt/l'], site({
      'https://a.pt/l': { type: 'text/html', body: new Uint8Array([...'<meta charset="iso-8859-1"><p>p', String.fromCharCode(0xe3), 'o</p>'].join('').split('').map((c) => c.charCodeAt(0))) },
    }));
    expect(link!.failure === undefined && link!.content).toEqual({ kind: 'text', text: 'pão', cut: false });
  });
});

describe('o texto de uma página', () => {
  it('sem programas, menus nem espaços a mais', () => {
    expect(htmlToText(
      '<nav><a>Início</a></nav><h1>Plano&nbsp;A</h1><script>if (a<b) { "</p>" }</script>'
      + '<ul><li>3 x <b>10</b></li><li>Remada</li></ul><!-- <p>nada</p> -->'
      + '<table><tr><th>Dia</th><th>O qu&ecirc;</th></tr><tr><td>Seg</td><td>Pernas</td></tr></table>',
    )).toBe('Plano A\n- 3 x 10\n- Remada\nDia | O quê\nSeg | Pernas');
  });

  it('uma página estragada não a prende', () => {
    const started = Date.now();
    htmlToText('<script '.repeat(100_000) + '<!--'.repeat(100_000) + '<nav>'.repeat(100_000));
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('a receita arrumada para os motores de busca vem primeiro', () => {
    const { text } = readPage(
      `<html><body><script type="application/ld+json">${JSON.stringify({
        '@graph': [{ '@type': ['Recipe'], name: 'Sopa', recipeYield: '4 doses', recipeIngredient: ['2 cenouras', '1 l de &aacute;gua'],
          recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: 'Coze.' }] }, { text: 'Tritura.' }],
          nutrition: { '@type': 'NutritionInformation', calories: '120 kcal' } }],
      })}</script><p>A minha avó fazia sopa.</p></body></html>`,
    );
    expect(text).toBe('Receita: Sopa\nRende: 4 doses\nIngredientes:\n- 2 cenouras\n- 1 l de água\n'
      + 'Preparação:\n1. Coze.\n2. Tritura.\nValores que a página dá: calories: 120 kcal\n\nA minha avó fazia sopa.');
  });

  it('de um vídeo ficam o título e a descrição', () => {
    expect(readPage('<html><head><meta property="og:title" content="Treino em casa"><meta content="20 minutos, sem material" name="description"></head><body><script>x</script></body></html>'))
      .toEqual({ title: 'Treino em casa', text: 'Descrição: 20 minutos, sem material' });
  });
});
