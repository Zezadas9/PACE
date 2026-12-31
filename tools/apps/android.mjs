/**
 * Experimenta a app num Android ligado pelo adb, simulado ou não.
 *
 *   node tools/apps/android.mjs <app.apk> <dados.json> <pasta das capturas> [<lojas.apk>]
 *
 * Apaga os dados da PACE que lá estiverem. Só mexe na app de teste: a das lojas não
 * deixa espreitar para dentro, e dessa vê-se só se abre por cima da outra.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { begin, connect, until, wait } from './page.mjs';

const [apk, demoFile, folder, storeApk] = process.argv.slice(2);
const APP = 'io.github.zezadas9.pace';
const PORT = 9222;
mkdirSync(folder, { recursive: true });

/** Num computador cheio de trabalho, o simulado desliga-se por uns segundos. */
function patiently(run) {
  for (let tries = 1; ; tries += 1) {
    try {
      return run();
    } catch (error) {
      if (tries === 4 || !/offline|not found|closed/.test(String(error.stderr))) throw error;
      execFileSync('adb', ['wait-for-device'], { timeout: 60_000 });
    }
  }
}
const adb = (...args) => patiently(() => execFileSync('adb', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 }));
const shell = (command) => adb('shell', command);
const shot = (name) => writeFileSync(
  `${folder}/${name}.png`,
  patiently(() => execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })),
);

let page;
let opening;
const problems = [];

async function open() {
  opening = Number(/TotalTime: (\d+)/.exec(shell(`am start -W -n ${APP}/.MainActivity`))?.[1]);
  const pid = await until('o processo da app', () => shell(`pidof ${APP}`).trim());
  await until('a porta da página', () => shell('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`));
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  page = await connect(PORT);
  await until('o primeiro ecrã', () => page.run("document.querySelector('.app, .ob, .problem') !== null || document.body.innerText.length > 40"));
  await wait(1200);
}

function stop() {
  problems.push(...page.problems.splice(0));
  page.close();
  shell(`am force-stop ${APP}`);
}

/** Uma prova presa não pode levar as outras com ela. */
const LIMIT = 180_000;
const late = (ms) => new Promise((_, reject) => { setTimeout(reject, ms, new Error(`passaram ${ms / 1000} s`)).unref(); });

/**
 * Sem placa gráfica, o desenho às vezes demora, e o Android pergunta se é para esperar.
 * Essa pergunta fica por cima de tudo e come os toques: responde-se que sim. A última
 * prova diz quantas vezes foi e porquê, e só perdoa o que for mesmo do desenho.
 */
async function answerWait() {
  if (!shell('dumpsys window windows').includes(`Application Not Responding: ${APP}`)) return false;
  shell('uiautomator dump /sdcard/janela.xml');
  const [, left, top, right, bottom] = /aerr_wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/
    .exec(shell('cat /sdcard/janela.xml')) ?? [];
  if (!left) return false;
  shell(`input tap ${(Number(left) + Number(right)) >> 1} ${(Number(top) + Number(bottom)) >> 1}`);
  await wait(1500);
  console.log('o Android perguntou se era para esperar pela app: sim');
  return true;
}

let failed = 0;
async function check(what, run) {
  try {
    if (page) await answerWait();
    const detail = await Promise.race([run(), late(LIMIT)]);
    console.log(`✓ ${what}${typeof detail === 'string' ? ` — ${detail}` : ''}`);
  } catch (error) {
    failed += 1;
    console.log(`✗ ${what} — ${error.message.split('\n')[0]}`);
    try { shot(`falhou-${failed}`); } catch { /* sem captura */ }
  }
}
const expect = (ok, detail) => { if (!ok) throw new Error(detail); return detail; };
const inApp = (command) => shell(`run-as ${APP} sh -c '${command}'`);
const dataFiles = () => inApp('find . -name "pace.snapshot*"').trim().split('\n').filter(Boolean).sort();

/* --------------------------------------------------------------------------- */

try { adb('uninstall', APP); } catch { /* não estava lá */ }
adb('install', '-r', apk);
// Acabado de ligar, o telemóvel ainda está a arrumar a casa, e tudo demora a responder.
for (let turn = 0; turn < 30 && Number(shell('cat /proc/loadavg').split(' ')[0]) > 3; turn += 1) await wait(4000);
console.log(`carga ao começar: ${shell('cat /proc/loadavg').trim()}`);

await check('abre pela primeira vez, na língua do telemóvel', async () => {
  await open();
  shot('01-primeira-abertura');
  return expect(await page.run("document.documentElement.dataset.native === 'true'"), 'a app não se vê como app')
    && page.run('navigator.language + " → " + document.documentElement.lang + " · " + navigator.userAgent.match(/Chrome.[0-9]+/)[0]')
      .then((text) => `${text} · ${opening} ms até à janela`);
});

await check('faz-se o início todo, em português', async () => {
  await page.run("localStorage.setItem('pace.idioma', 'pt'); setTimeout(() => location.reload(), 50)");
  await wait(3000);
  await begin(page);
  await page.says('Rita');
  await wait(1500);
  shot('02-hoje-vazio');
});

await check('fechada à força, volta com os dados', async () => {
  await wait(2500);
  stop();
  await open();
  expect((await page.route()).startsWith('#/hoje'), `abriu em ${await page.route()}`);
  await page.says('Rita');
  return dataFiles().join(' ');
});

await check('um ficheiro estragado não leva os dados', async () => {
  stop();
  const files = dataFiles();
  const numbers = files.map((file) => Number(/"n":(\d+)/.exec(inApp(`head -c 40 "${file}"`))?.[1] ?? 0));
  const newest = files[numbers.indexOf(Math.max(...numbers))];
  inApp(`echo -n "{" > "${newest}"`);
  await open();
  await page.says('Rita');
  return `${newest} de ${numbers.join('/')}`;
});

await check('mostra um dia com dados', async () => {
  stop();
  const { value } = JSON.parse(readFileSync(demoFile, 'utf8'));
  const place = dataFiles()[0].replace(/[ab]\.json$/, '');
  writeFileSync(`${folder}/dados.json`, JSON.stringify({ n: 1, v: value }));
  adb('push', `${folder}/dados.json`, '/data/local/tmp/pace.json');
  inApp(`cat /data/local/tmp/pace.json > "${place}a.json"; rm -f "${place}b.json"`);
  await open();
  await page.says('Treino');
  for (const tab of ['hoje', 'agenda', 'treino', 'atividade', 'alimentacao', 'ia', 'perfil']) {
    await page.go(`#/${tab}`);
    await wait(1500);
    shot(`03-${tab}`);
  }
});

await check('nada fica por baixo das barras do telemóvel', async () => {
  await page.go('#/hoje');
  return page.run(`(() => {
    const style = getComputedStyle(document.documentElement);
    const bar = document.querySelector('nav')?.getBoundingClientRect();
    return ['--safe-top', '--safe-bottom'].map((name) => name + ' ' + style.getPropertyValue(name)).join(', ')
      + ', ecrã ' + innerWidth + 'x' + innerHeight + ', separadores ' + Math.round(bar?.top) + '-' + Math.round(bar?.bottom);
  })()`);
});

await check('o botão de voltar anda para trás e, no fim, sai', async () => {
  const back = () => shell('input keyevent KEYCODE_BACK');
  const route = (wanted, what) => until(what, async () => (await page.route()) === wanted, 5000);
  shell('logcat -b main -c');
  let waited = 0;
  for (let turn = 1; turn <= 6; turn += 1) {
    try {
      await page.click('Perfil');
      await page.click('Escrever à PACE');
      await route('#/ajuda', 'abrir a ajuda');
      back();
      await route('#/perfil', 'voltar ao perfil');
      back();
      await route('#/hoje', 'voltar a hoje');
      back();
      await until('sair', () => !/ResumedActivity.*zezadas9/.test(shell('dumpsys activity activities')), 8000);
    } catch (error) {
      if (waited < 2 && await answerWait()) {
        waited += 1;
        turn -= 1;
        shell(`am start -W -n ${APP}/.MainActivity`);
        await page.go('#/hoje');
        continue;
      }
      const open = await page.run(`[...document.querySelectorAll('[aria-modal="true"]')].map((e) => e.className).join()`);
      console.log(`volta ${turn}, em ${await page.route()}, por cima: ${open || 'nada'}`);
      console.log(shell(`logcat -d -b main,events -v time | grep -iE 'backButton|minimizeApp|KEYCODE_BACK|OnBackInvoked|wm_(task_to_back|on_paused|on_resume|set_resumed)|viewroot_draw' | tail -60 || true`));
      throw new Error(`${error.message}, à ${turn}.ª volta`);
    }
    shell(`am start -W -n ${APP}/.MainActivity`);
    await wait(800);
  }
  return '6 voltas';
});

await check('os avisos ficam marcados e chegam', async () => {
  shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
  await page.go('#/perfil');
  await page.click('Lembretes locais');
  await until('os alarmes', () => shell('dumpsys alarm').includes(`${APP}/`), 15_000);
  shot('04-avisos');
  await page.click('Testar agora');
  await until('o aviso', () => /aviso|PACE/.test(shell(`dumpsys notification --noredact | grep -A40 "pkg=${APP}" || true`)), 15_000);
  shell('cmd statusbar expand-notifications');
  await wait(1500);
  shot('05-aviso');
  shell('cmd statusbar collapse');
  await wait(800);
  return `${shell(`dumpsys alarm | grep -c "tag=.*${APP}"`).trim()} alarmes`;
});

await check('uma corrida conta metros pelo GPS', async () => {
  shell(`pm grant ${APP} android.permission.ACCESS_COARSE_LOCATION`);
  shell(`pm grant ${APP} android.permission.ACCESS_FINE_LOCATION`);
  adb('emu', 'geo', 'fix', '-9.14000', '38.70000');
  await page.go('#/hoje');
  await page.go('#/atividade/preparar/run');
  await page.says('GPS pronto', 8000);
  await page.click('Começar');
  for (let step = 1; step <= 25; step += 1) {
    adb('emu', 'geo', 'fix', '-9.14000', (38.7 + step * 0.00003).toFixed(5));
    await wait(1000);
  }
  shot('06-corrida');
  const text = (await page.text()).replace(/\s+/g, ' ');
  const metres = /(\d+)[,.](\d+) ?km/i.exec(text);
  await page.click('Terminar');
  return expect(metres && Number(`${metres[1]}.${metres[2]}`) > 0, `ecrã: ${text.slice(0, 160)}`);
});

await check('partilhar abre o menu do telemóvel', async () => {
  const outcome = await page.run(`(async () => {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const { uri } = await Filesystem.writeFile({ path: 'partilha/prova.txt', data: 'cGFjZQ==', directory: 'CACHE', recursive: true });
    window.__share = Share.share({ files: [uri] }).then(() => 'shared', (error) => error.message);
    return uri;
  })()`);
  await until('o menu', () => /Chooser|Resolver/.test(shell('dumpsys activity activities | grep -i resumed')), 8000);
  await wait(1500);
  shot('07-partilhar');
  // Um toque enquanto o menu ainda está a abrir perde-se, e a partilha ficava à espera.
  // No 35, o botão de voltar nem sempre o fecha: toca-se fora dele, como faria uma pessoa.
  let turn = 0;
  const answer = await until('fechar o menu', async () => {
    await answerWait();
    shell((turn += 1) % 2 ? 'input keyevent KEYCODE_BACK' : 'input tap 540 300');
    return page.run("Promise.race([window.__share, new Promise((done) => { setTimeout(done, 2500, ''); })])");
  }, 60_000);
  return `${outcome} → ${answer}`;
});

await check('há vozes para guiar a sessão', () => page.run(`(async () => {
  const { languages } = await window.Capacitor.Plugins.TextToSpeech.getSupportedLanguages();
  return languages.filter((tag) => tag.startsWith('pt')).join(' ') || languages.length + ' vozes, nenhuma portuguesa';
})()`));

stop();
// O servidor só responde às apps depois de o publicarem com as origens delas. E o
// Capacitor escreve como erro cada ficheiro que se procura e ainda não existe.
const real = [...new Set(problems)].filter((text) => !/ERR_|Failed to (load|fetch)|CORS|OS-PLUG-FILE-0008|Share canceled/.test(text));
await check('sem erros na página', () => {
  if (real.length > 0) throw new Error(real.join(' | ').slice(0, 900));
});
await check('nunca deixou de responder', () => {
  const frozen = shell('logcat -d -b events -s am_anr').split('\n').filter((line) => line.includes(APP));
  if (frozen.length === 0) return;
  // O que estava a fazer a parte que responde ao toque, em cada vez.
  const reports = shell('dumpsys dropbox --print data_app_anr').split('========================================')
    .filter((text) => text.includes(`Process: ${APP}`));
  // Sem placa gráfica, é o processador que desenha, e a app fica à espera do desenho.
  // Num telemóvel a sério há placa: disso avisa-se, e só o resto é que é um erro.
  const drawing = reports.filter((text) => /^"main" [\s\S]{0,900}DrawFrameTask/m.test(text));
  if (reports.length > 0 && drawing.length === reports.length) {
    return `${reports.length} vez(es) à espera do desenho, que aqui não tem placa gráfica`;
  }
  for (const report of reports) {
    const load = /CPU usage from[\s\S]*?TOTAL[^\n]*/.exec(report)?.[0].split('\n').slice(0, 6) ?? [];
    const main = /^"main" [\s\S]*?\n\n/m.exec(report)?.[0].split('\n').slice(0, 60) ?? ['sem registo'];
    console.log([/Process-Runtime: \d+/.exec(report)?.[0], ...load, ...main].join('\n'));
  }
  throw new Error(frozen.map((line) => line.slice(0, 300)).join(' | '));
});

if (storeApk) {
  await check('a versão das lojas abre por cima desta, com os dados', async () => {
    adb('install', '-r', storeApk);
    shell(`am start -W -n ${APP}/.MainActivity`);
    await wait(12_000);
    shot('08-versao-das-lojas');
    expect(shell(`pidof ${APP} || true`).trim(), 'fechou-se sozinha');
  });
}

console.log(failed === 0 ? 'Tudo certo.' : `${failed} por resolver.`);
process.exit(failed === 0 ? 0 : 1);
