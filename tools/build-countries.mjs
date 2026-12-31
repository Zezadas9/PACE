/**
 * Desenha cada país e mede-o de ponta a ponta.
 *
 *   node tools/build-countries.mjs <paises.geojson>
 *
 * Fonte: Natural Earth, 1:10 m, domínio público, com as fronteiras que Portugal
 * reconhece (github.com/nvkelso/natural-earth-vector,
 * geojson/ne_10m_admin_0_countries_prt.geojson).
 *
 * O comprimento é a linha reta entre os dois pontos mais afastados do país. As
 * ilhas longe e os territórios do outro lado do mundo ficam de fora: Portugal é
 * o continente, e a França não vai até à Guiana.
 *
 * Escreve `src/domain/countries/lengths.ts` e `src/domain/countries/shapes.json`.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WIDTH = 360;
const HEIGHT = 320;
const PAD = 26;
/** Uma ilha conta quando tem pelo menos esta parte do tamanho da maior. */
const SHARE = 0.15;
/** Aqui só conta a parte maior: o resto fica noutro continente ou no Ártico. */
const MAIN_ONLY = new Set(['US', 'FR', 'NO', 'NL', 'EC', 'GQ', 'AZ', 'OM', 'AO', 'RU', 'CA']);

/** Sítios onde não vive ninguém que lhes chame o seu país. */
const EMPTY = new Set(['AQ', 'UM', 'HM', 'TF', 'IO', 'GS', 'PN']);

const EARTH = 6_371_008.8;
const rad = (deg) => (deg * Math.PI) / 180;
function metres([aLng, aLat], [bLng, bLat]) {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2
    + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

const area = (ring) => Math.abs(ring.reduce((sum, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;
/** A área no chão, e não em graus: a mesma ilha parece maior perto do polo. */
const landArea = (ring) => area(ring.map(([lng, lat]) => [lng * Math.cos(rad(lat)), lat]));

/** Douglas–Peucker: tira os pontos que não se veem. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const d = length === 0 ? Math.hypot(p[0] - a[0], p[1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
    if (d > far) { far = d; at = i; }
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

/** Os dois pontos mais afastados. Basta uma amostra, afinada à volta dos melhores. */
function farthest(points) {
  const step = Math.max(1, Math.ceil(points.length / 700));
  let best = { d: 0, a: 0, b: 0 };
  const search = (from, to) => {
    for (const i of from) for (const j of to) {
      const d = metres(points[i], points[j]);
      if (d > best.d) best = { d, a: i, b: j };
    }
  };
  const sample = points.map((_, i) => i).filter((i) => i % step === 0);
  search(sample, sample);
  const near = (at) => Array.from({ length: 4 * step + 1 }, (_, i) => at - 2 * step + i)
    .filter((i) => i >= 0 && i < points.length);
  if (step > 1) search(near(best.a), near(best.b));
  return best;
}

/** Azimutal equidistante: um país comprido ou perto do polo não fica esticado. */
function projection([lng0, lat0]) {
  const [sin0, cos0] = [Math.sin(rad(lat0)), Math.cos(rad(lat0))];
  return ([lng, lat]) => {
    const d = rad(lng - lng0);
    const [sin, cos] = [Math.sin(rad(lat)), Math.cos(rad(lat))];
    const c = Math.acos(Math.min(1, Math.max(-1, sin0 * sin + cos0 * cos * Math.cos(d))));
    const k = c === 0 ? 1 : c / Math.sin(c);
    return [k * cos * Math.sin(d), -k * (cos0 * sin - sin0 * cos * Math.cos(d))];
  };
}

/** O meio, no globo. Assim a Rússia, que passa os 180 graus, não fica partida. */
function middleOf(points) {
  const sum = points.reduce((acc, [lng, lat]) => [
    acc[0] + Math.cos(rad(lat)) * Math.cos(rad(lng)),
    acc[1] + Math.cos(rad(lat)) * Math.sin(rad(lng)),
    acc[2] + Math.sin(rad(lat))], [0, 0, 0]);
  return [Math.atan2(sum[1], sum[0]) * 180 / Math.PI, Math.atan2(sum[2], Math.hypot(sum[0], sum[1])) * 180 / Math.PI];
}

/** Um atol no meio do mar não se via: fica um ponto no sítio dele. */
function dot(ring) {
  const [x, y] = [0, 1].map((axis) => ring.reduce((sum, p) => sum + p[axis], 0) / ring.length);
  return [[-3, -1], [-1, -3], [1, -3], [3, -1], [3, 1], [1, 3], [-1, 3], [-3, 1]].map(([dx, dy]) => [x + dx, y + dy]);
}

function path(rings) {
  return rings.map((ring) => {
    const points = ring.map((p) => p.map(Math.round))
      .filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    let [x, y] = points[0];
    let out = `M${x} ${y}l`;
    out += points.slice(1).map(([nx, ny]) => {
      const [dx, dy] = [nx - x, ny - y];
      [x, y] = [nx, ny];
      return `${dx}${dy < 0 ? '' : ' '}${dy}`;
    }).join(' ').replace(/ -/g, '-');
    return `${out}z`;
  }).join('');
}

const lengths = {};
const shapes = {};
for (const { properties, geometry } of JSON.parse(readFileSync(process.argv[2], 'utf8')).features) {
  const code = /^[A-Z]{2}$/.test(properties.ISO_A2_EH) ? properties.ISO_A2_EH : null;
  if (!code || EMPTY.has(code) || lengths[code]) continue;
  const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
    .map(([outer]) => outer).sort((a, b) => landArea(b) - landArea(a));
  const biggest = landArea(rings[0]);
  const kept = rings.filter((ring, index) => index === 0
    || (!MAIN_ONLY.has(code) && landArea(ring) >= SHARE * biggest));
  const points = kept.flat();
  const { d, a, b } = farthest(points);
  if (d < 1000) continue;

  const project = projection(middleOf(points));
  // As ilhas pequenas ao pé desenham-se; as que ficam longe encolhiam o mapa.
  const flat = kept.map((ring) => ring.map(project));
  const all = flat.flat();
  const box = [0, 1].map((axis) => all.reduce(([lo, hi], p) => [Math.min(lo, p[axis]), Math.max(hi, p[axis])], [Infinity, -Infinity]));
  const scale = Math.min((WIDTH - 2 * PAD) / (box[0][1] - box[0][0]), (HEIGHT - 2 * PAD) / (box[1][1] - box[1][0]));
  const place = (p) => [(p[0] - (box[0][0] + box[0][1]) / 2) * scale + WIDTH / 2, (p[1] - (box[1][0] + box[1][1]) / 2) * scale + HEIGHT / 2];
  const near = rings.filter((ring) => !kept.includes(ring)).map((ring) => ring.map((p) => place(project(p))))
    .filter((ring) => area(ring) > 12 && ring.every(([x, y]) => x > 4 && x < WIDTH - 4 && y > 4 && y < HEIGHT - 4));

  const drawn = [
    ...flat.map((ring) => ring.map(place)).map((ring) => {
      const seen = simplify(ring, 1.4);
      return seen.length > 3 && area(seen) > 12 ? seen : dot(ring);
    }),
    ...near.map((ring) => simplify(ring, 1.4)).filter((ring) => ring.length > 3),
  ];
  const ends = [points[a], points[b]].map((p) => place(project(p)).map(Math.round))
    // Parte-se da ponta de baixo.
    .sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  lengths[code] = Math.round(d / 1000);
  shapes[code] = [path(drawn), ...ends.flat()];
  if (kept.length > 1 || process.argv[3]) console.log(code, kept.length, `${lengths[code]} km`);
}

const folder = fileURLToPath(new URL('../src/domain/countries/', import.meta.url));
mkdirSync(folder, { recursive: true });
const codes = Object.keys(lengths).sort();
writeFileSync(`${folder}lengths.ts`, `/**
 * GERADO por tools/build-countries.mjs. Não editar à mão.
 *
 * Quantos quilómetros tem cada país de ponta a ponta, em linha reta.
 * Contornos: Natural Earth, domínio público.
 */

export const COUNTRY_KM: Readonly<Record<string, number>> = {
${codes.map((code) => `${code}:_${lengths[code]},`).join(' ').replace(/(.{1,96})( |$)/g, '  $1\n').replace(/_/g, ' ')}};
`);
writeFileSync(`${folder}shapes.json`, `{\n${codes.map((code) => `"${code}":${JSON.stringify(shapes[code])}`).join(',\n')}\n}\n`);
console.log(`${codes.length} países`);
