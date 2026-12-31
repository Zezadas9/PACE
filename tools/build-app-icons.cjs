/**
 * O ícone e o ecrã de abertura das aplicações de telemóvel, a partir de
 * `resources/simbolo.svg` — o símbolo do logótipo, desenhado em vetor.
 *
 *   NODE_PATH=$(npm root -g) node tools/build-app-icons.cjs
 *
 * No Android fica tudo em vetor: a partir do Android 8 o sistema recorta ele
 * próprio o ícone, e um vetor serve para todos os tamanhos. O iPhone pede PNG.
 */

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'resources/simbolo.svg'), 'utf8');
const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map(([, d]) => d);

/** Os limites do desenho dentro do SVG. */
const box = { left: 36, top: 34, right: 435, bottom: 461 };
const BLACK = '#000000';

const write = (file, content) => {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  console.log(file);
};

/** Um vetor do Android: `size` de lado, com o símbolo ao centro e com `height` de altura. */
function vector(size, height) {
  const scale = height / (box.bottom - box.top);
  const x = size / 2 - scale * (box.left + box.right) / 2;
  const y = size / 2 - scale * (box.top + box.bottom) / 2;
  const n = (value) => String(Number(value.toFixed(4)));
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Feito por tools/build-app-icons.cjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp" android:height="${size}dp"
    android:viewportWidth="${size}" android:viewportHeight="${size}">
    <group android:scaleX="${n(scale)}" android:scaleY="${n(scale)}"
        android:translateX="${n(x)}" android:translateY="${n(y)}">
${paths.map((d) => `        <path android:fillColor="#FFFFFFFF" android:pathData="${d}" />`).join('\n')}
    </group>
</vector>
`;
}

async function png(page, size, height) {
  const scale = height / (box.bottom - box.top);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:${BLACK}"><svg width="${size}" height="${size}"
    fill="#fff" style="display:block"><g transform="translate(${size / 2} ${size / 2}) scale(${scale})
    translate(${-(box.left + box.right) / 2} ${-(box.top + box.bottom) / 2})">
    ${paths.map((d) => `<path d="${d}"/>`).join('')}</g></svg></body>`);
  return page.screenshot({ type: 'png' });
}

(async () => {
  const res = 'android/app/src/main/res';
  write(`${res}/drawable/ic_launcher_foreground.xml`, vector(108, 46));
  write(`${res}/drawable/ic_stat_pace.xml`, vector(24, 20));
  // O sistema mostra só o círculo do meio, dois terços do desenho.
  write(`${res}/drawable/ic_abertura.xml`, vector(288, 112));

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const assets = 'ios/App/App/Assets.xcassets';
  write(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`, await png(page, 1024, 520));
  write(`${assets}/Splash.imageset/splash.png`, await png(page, 2732, 340));
  await browser.close();
})();
