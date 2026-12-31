/**
 * As imagens da App Store e da Google Play, nas quatro línguas.
 *
 *   NODE_PATH=$(npm root -g) node tools/lojas/imagens.cjs <pasta> [pt en es fr]
 *
 * Faz a PACE, enche-a de dados inventados, fotografa os ecrãs verdadeiros e
 * junta-lhes o título. Precisa do Playwright. Demora cerca de um minuto.
 *
 * Apple: 1320 × 2868. Google: 1080 × 1920, e nunca mais do dobro da largura, mais
 * o ícone de 512 × 512 e a imagem de destaque de 1024 × 500.
 */

const { chromium } = require('playwright');
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { offset, shift } = require('./relogio.cjs');
const SCENES = require('./titulos.cjs');

const root = path.join(__dirname, '../..');
const [out, ...wanted] = process.argv.slice(2);
if (!out) throw new Error('Falta a pasta para onde vão as imagens.');
const languages = wanted.length ? wanted : ['pt', 'en', 'es', 'fr'];
const LOCALES = { pt: 'pt-PT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR' };
const ZONES = { pt: 'Europe/Lisbon', en: 'Europe/London', es: 'Europe/Madrid', fr: 'Europe/Paris' };
const SITE = 'http://localhost:4173';
const SERVER = 'http://localhost:8797';
const work = path.join(out, '.trabalho');
fs.mkdirSync(work, { recursive: true });

const bin = (name) => path.join(root, 'node_modules/.bin', name);
const read = (file) => fs.readFileSync(path.join(root, file));
const svg = read('resources/simbolo.svg').toString();
const symbol = (size, extra = '') => svg.replace(/width="\d+" height="\d+"/, `height="${size}" ${extra}`);
const font = `@font-face{font-family:D;font-weight:800;font-style:italic;src:url(data:font/woff2;base64,${
  ['latin', 'latin-ext'].map((set) => read(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-${set}-800-italic.woff2`).toString('base64'))[0]})}`;

/* --- Os ecrãs verdadeiros ----------------------------------------------------- */

const STATUS = 54;
const PHONE = { width: 440, height: 956 };

async function phone(browser, lang, demo, change = () => {}, sharpness = 3) {
  const context = await browser.newContext({
    viewport: PHONE, deviceScaleFactor: sharpness, hasTouch: true, isMobile: true, colorScheme: 'dark',
    locale: LOCALES[lang], timezoneId: ZONES[lang], serviceWorkers: 'block', reducedMotion: 'reduce',
  });
  const value = structuredClone(demo.value);
  change(value);
  await context.addInitScript(`(${shift})(${offset})`);
  await context.addInitScript(([key, text, id]) => {
    localStorage.setItem('pace.idioma', id);
    if (!localStorage.getItem(key)) localStorage.setItem(key, text);
  }, [demo.key, JSON.stringify(value), lang]);
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on('pageerror', (error) => { console.error(lang, error.message); process.exitCode = 1; });
  // O espaço da barra de cima e da de baixo, como num telemóvel sem botões.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: STATUS, topMax: STATUS, bottom: 28, bottomMax: 28 } });
  page.open = async (route) => { await page.goto(`${SITE}/#${route}`); await page.locator('.screen, .session').first().waitFor(); };
  page.take = async (id) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(work, `${lang}-${id}.png`) });
  };
  page.scrollTo = (locator, gap = 0) => locator.evaluate((element, space) => {
    const screen = element.closest('.screen');
    screen.scrollTop += element.getBoundingClientRect().top - space;
  }, STATUS + gap);
  return page;
}

async function screens(browser, lang, demo) {
  const words = lang === 'pt' ? {} : JSON.parse(read(`src/i18n/${lang}.json`));
  const say = (text) => words[text] ?? text;

  // A equipa: quatro pessoas inventadas, e duas publicações feitas na própria app.
  const seal = (text) => crypto.createHash('sha256').update(text).digest('hex');
  const now = Date.now() + offset;
  const day = (back) => new Date(now - back * 86_400_000).toISOString().slice(0, 10);
  const code = `PACE${{ pt: 'PPPP', en: 'EEEE', es: 'SSSS', fr: 'FFFF' }[lang]}`;
  const people = ['Alex', 'Sam', 'Noa', 'Kim'].map((nick, index) => ({ nick, id: String.fromCharCode(97 + index).repeat(16), token: String.fromCharCode(97 + index).repeat(64), index }));
  await fetch(`${SERVER}/__dados`, { method: 'POST', body: JSON.stringify({
    [`equipa:${code}`]: { name: demo.words.team, createdOn: day(24), members: people.map(({ id }) => id), gone: 0, mark: null },
    ...Object.fromEntries(people.map(({ nick, id, token, index }) => [`membro:${code}:${id}`, {
      nick, seal: seal(token), since: day(24), base: 0, push: null, seen: day(0),
      days: Object.fromEntries(Array.from({ length: 24 }, (_, back) => back).filter((back) => (back + index) % 3 !== 1 || back < 6)
        .map((back) => [day(back), 2200 + ((back * 37 + index * 53) % 9) * 620])),
    }])),
  }) });
  const join = ({ id, token, nick }) => (value) => {
    value.settings.team = { code, member: id, token, nick, at: new Date(now - 20 * 86_400_000).toISOString(), invite: null, hidden: true, seen: 'PT.0' };
  };
  const publish = async (who, route, note) => {
    const page = await phone(browser, lang, demo, join(who), 1);
    await page.open(route);
    await page.locator('.post-preview img').waitFor();
    if (note) await page.locator('.screen input[type=text], .screen textarea').last().fill(note);
    await page.getByRole('button', { name: say('Publicar na equipa') }).click();
    await page.waitForURL(/equipa/, { timeout: 30_000 });
    await page.context().close();
  };

  const shots = {
    hoje: async (page) => page.open('/hoje'),
    semana: async (page) => { await page.open('/treino'); await page.scrollTo(page.locator('section', { has: page.locator('.train-week') }).first(), 12); },
    sessao: async (page) => { await page.open('/treino'); await page.locator('.screen button', { hasText: say('Começar') }).first().click(); await page.waitForURL(/sessao/); await page.getByRole('button', { name: say('Começar já') }).click(); await page.waitForTimeout(1200); },
    corrida: async (page) => { await page.open(`/atividade/detalhe/${demo.run}`); await page.scrollTo(page.locator('.route-map'), 12); },
    publicar: async (page) => { await page.open(`/publicar/treino/${demo.session}`); await page.locator('.post-preview img').waitFor(); },
    comida: async (page) => page.open('/alimentacao'),
    conquistas: async (page) => page.open('/conquistas'),
    equipa: async (page) => {
      await page.open('/equipa');
      await page.locator('.post-card').nth(1).waitFor();
      await page.locator('.post-card img').first().waitFor();
      await page.waitForTimeout(800);
      await page.scrollTo(page.locator('section', { has: page.locator('.post-card') }).first(), 12);
    },
  };
  // Antes das fotografias, com a máquina livre.
  await publish(people[2], `/publicar/atividade/${demo.run}`);
  await publish(people[1], `/publicar/treino/${demo.session}`, demo.words.note);
  await Promise.all(Object.entries(shots).map(async ([id, act]) => {
    const page = await phone(browser, lang, demo, id === 'equipa' ? join(people[0]) : undefined);
    try { await act(page); await page.take(id); } catch (error) { throw new Error(`${lang} ${id}: ${error.message}`); }
    await page.context().close();
  }));
}

/* --- As imagens ---------------------------------------------------------------- */

const SIZES = {
  apple: { width: 1320, height: 2868, top: 150, title: 214, phone: 1000, gap: 92 },
  google: { width: 1080, height: 1920, top: 84, title: 150, phone: 668, gap: 56 },
};

/** Um percurso que passa por trás dos telemóveis todos, da primeira imagem à última. */
function route(width, height) {
  const points = [];
  const total = width * SCENES.length;
  for (let step = 0; step <= 900; step += 1) {
    const x = (step / 900) * (total - width * 0.16) + width * 0.08;
    const a = (x / width) * Math.PI * 2;
    const y = height * (0.56 + 0.17 * Math.sin(a * 0.71 + 0.6) + 0.07 * Math.sin(a * 1.9) + 0.014 * Math.sin(a * 5.3) + 0.005 * Math.sin(a * 9.1));
    points.push([x, y]);
  }
  const d = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  // Muda de cor atrás de cada telemóvel, onde não se vê: a passagem dava cinzento.
  const at = (index) => Math.min(1, Math.max(0, index / SCENES.length));
  const stops = SCENES.map(({ colour }, index) => [index + 0.5, index + 1.5]
    .map((edge) => `<stop offset="${index === 0 && edge < 1 ? 0 : at(edge)}" stop-color="${colour}"/>`).join('')).join('');
  const dot = ([x, y]) => `<circle cx="${x}" cy="${y}" r="${width * 0.019}" fill="#fff"/>`;
  return `<svg width="${total}" height="${height}" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" x2="${total}">${stops}</linearGradient></defs>
    <path d="${d}" stroke="url(#g)" stroke-width="${width * 0.05}" opacity=".16"/>
    <path d="${d}" stroke="url(#g)" stroke-width="${width * 0.017}"/>${dot(points[0])}${dot(points.at(-1))}</svg>`;
}

const STATUS_BAR = `<div class="bar"><b>18:20</b><svg viewBox="0 0 27 13" height="13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#fff" opacity=".45"/>
  <rect x="2" y="2" width="17" height="9" rx="2" fill="#fff"/><rect x="24" y="4" width="2" height="5" rx="1" fill="#fff" opacity=".45"/></svg></div>`;

function frame(lang, scene, index, size, titleSize) {
  const picture = fs.readFileSync(path.join(work, `${lang}-${scene.id}.png`)).toString('base64');
  const scale = size.phone / PHONE.width;
  return `<style>${font}
    body{margin:0;width:${size.width}px;height:${size.height}px;overflow:hidden;position:relative;background:#050506;
      background-image:radial-gradient(90% 42% at 100% 0,${scene.colour}59,transparent 70%),radial-gradient(80% 36% at 0 100%,${scene.colour}33,transparent 70%)}
    .route{position:absolute;top:0;left:${-index * size.width}px}
    h1{position:absolute;left:0;right:0;top:${size.top}px;margin:0;text-align:center;color:#fff;font:italic 800 ${titleSize}px/.95 D;text-transform:uppercase;letter-spacing:-.005em}
    h1 span{display:block} h1 span+span{color:${scene.colour}}
    .phone{position:absolute;left:50%;top:${size.top + size.title * 1.9 + size.gap}px;width:${PHONE.width}px;height:${PHONE.height}px;
      transform-origin:0 0;transform:scale(${scale}) translateX(-50%);border-radius:54px;overflow:hidden;
      box-shadow:0 0 0 2px #45474d,0 0 0 9px #101114,0 0 0 10px #2c2d32,0 30px 80px 10px #000c}
    .phone img{width:100%;display:block}
    .bar{position:absolute;inset:0 0 auto;height:${STATUS}px;display:flex;align-items:center;justify-content:space-between;padding:4px 34px 0;color:#fff;font:600 17px/1 Inter,system-ui,sans-serif;box-sizing:border-box}
  </style><div class="route">${route(size.width, size.height)}</div>
  <h1>${scene[lang].map((line) => `<span>${line}</span>`).join('')}</h1>
  <div class="phone"><img src="data:image/png;base64,${picture}">${STATUS_BAR}</div>`;
}

/** O maior tamanho com que todos os títulos da língua cabem, para serem todos iguais. */
async function fit(page, lang, size) {
  await page.setContent(`<style>${font} span{font:italic 800 100px D;text-transform:uppercase;white-space:nowrap}</style>${
    SCENES.flatMap((scene) => scene[lang]).map((line) => `<div><span>${line}</span></div>`).join('')}`);
  await page.evaluate(() => document.fonts.load('italic 800 100px D'));
  const widest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('span')].map((line) => line.getBoundingClientRect().width)));
  return Math.floor(Math.min(size.title, (size.width * 0.88 * 100) / widest));
}

async function compose(browser, lang) {
  await Promise.all(Object.entries(SIZES).map(async ([store, size]) => {
    const folder = path.join(out, store, lang);
    fs.mkdirSync(folder, { recursive: true });
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
    const titleSize = await fit(page, lang, size);
    for (const [index, scene] of SCENES.entries()) {
      await page.setContent(frame(lang, scene, index, size, titleSize));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(folder, `${index + 1}-${scene.id}.jpg`), type: 'jpeg', quality: 92 });
    }
    await page.close();
  }));
}

/** O que só a Google pede: o ícone e a imagem de destaque. */
async function extras(browser) {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent(`<body style="margin:0;background:#000;display:grid;place-items:center;height:512px">${symbol(268, 'style="display:block"')}</body>`);
  await page.screenshot({ path: path.join(out, 'google', 'icone-512.png') });
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.setContent(`<style>${font} body{margin:0;width:1024px;height:500px;overflow:hidden;position:relative;background:#050506;
      background-image:radial-gradient(60% 110% at 100% 0,#FF6B5E59,transparent 70%),radial-gradient(50% 100% at 0 100%,#9A8CFF40,transparent 70%)}
    .route{position:absolute;left:0;top:-14px;transform-origin:0 0;transform:scale(.1455,.26)} .brand{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:34px}
    b{color:#fff;font:italic 800 210px/1 D;letter-spacing:-.01em;padding-right:12px}</style>
    <svg class="line" width="1024" height="500" style="position:absolute;inset:0" fill="none" stroke-linecap="round"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="60" x2="964">
      ${SCENES.map(({ colour }, index) => `<stop offset="${index / (SCENES.length - 1)}" stop-color="${colour}"/>`).join('')}</linearGradient></defs>
      ${(() => { const d = Array.from({ length: 300 }, (_, i) => { const x = 60 + (i / 299) * 904; const a = x / 90; return `${i ? 'L' : 'M'}${x.toFixed(1)} ${(400 - 34 * Math.sin(a * 0.9) - 12 * Math.sin(a * 2.3) - 3 * Math.sin(a * 9)).toFixed(1)}`; }).join('');
      return `<path d="${d}" stroke="url(#g)" stroke-width="22" opacity=".16"/><path d="${d}" stroke="url(#g)" stroke-width="8"/>`; })()}</svg>
    <div class="brand" style="bottom:90px">${symbol(168)}<b>PACE</b></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, 'google', 'destaque-1024x500.png') });
  await page.close();
}

/* --- Tudo junto ------------------------------------------------------------------ */

const running = [];
const start = (command, args, options) => running.push(spawn(command, args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], ...options }));
const answers = async (url) => {
  for (let tries = 0; tries < 60; tries += 1) {
    try { await fetch(url); return; } catch { await new Promise((done) => { setTimeout(done, 250); }); }
  }
  throw new Error(`${url} não respondeu.`);
};

(async () => {
  const bundle = (file) => {
    const target = path.join(work, `${file}.mjs`);
    execFileSync(bin('esbuild'), [`tools/lojas/${file}.ts`, '--bundle', '--platform=node', '--format=esm', `--outfile=${target}`, '--log-level=error'], { cwd: root });
    return target;
  };
  execFileSync(bin('vite'), ['build', '--outDir', path.resolve(work, 'site'), '--emptyOutDir', '--logLevel', 'error'], { cwd: root, env: { ...process.env, VITE_PACE_API_URL: SERVER }, stdio: 'inherit' });
  const demo = bundle('demo');
  start(bin('vite'), ['preview', '--outDir', path.resolve(work, 'site'), '--port', '4173', '--strictPort']);
  start(process.execPath, [bundle('servidor')], { env: { ...process.env, PORT: new URL(SERVER).port, ORIGIN: SITE } });
  await Promise.all([answers(SITE), answers(SERVER)]);

  const browser = await chromium.launch();
  fs.mkdirSync(path.join(out, 'google'), { recursive: true });
  // Duas línguas de cada vez: as quatro juntas são telemóveis a mais.
  const queue = [...languages];
  await Promise.all([0, 1].map(async () => {
    for (let lang = queue.shift(); lang; lang = queue.shift()) {
      const demoData = execFileSync(process.execPath, [demo, lang], { env: { ...process.env, TZ: ZONES[lang] }, maxBuffer: 1e8 });
      await screens(browser, lang, JSON.parse(demoData));
      await compose(browser, lang);
      console.log(lang, 'feito');
    }
  }));
  await extras(browser);
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => { running.forEach((child) => child.kill()); setTimeout(() => process.exit(), 300); });
