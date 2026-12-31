/**
 * Desenha os mapas das viagens da equipa e mede-as.
 *
 *   node tools/build-trips.mjs <paises.geojson> <cidades.json>
 *
 * Fontes, para quem as quiser voltar a descarregar:
 *  - países: Natural Earth, 1:10 m, domínio público
 *    (github.com/nvkelso/natural-earth-vector, geojson/ne_10m_admin_0_countries.geojson);
 *  - cidades: GeoNames, CC BY 4.0 (github.com/lutangar/cities.json).
 *
 * Escreve `src/domain/tripsData.ts`. A distância é a soma das linhas retas entre
 * paragens, e o ecrã di-lo: pela estrada é sempre mais.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Nome no mapa, país e nome nas cidades, e de que lado fica a etiqueta. */
const TRIPS = [
  { id: 'costa', name: 'De Lisboa a Peniche', stops: [
    ['Lisboa', 'PT', 'Lisbon', 'r'], ['Oeiras', 'PT', 'Oeiras', 'b'], ['Cascais', 'PT', 'Cascais', 'l'],
    ['Sintra', 'PT', 'Sintra', 'r'], ['Ericeira', 'PT', 'Ericeira', 'r'], ['Lourinhã', 'PT', 'Lourinhã', 'r'],
    ['Peniche', 'PT', 'Peniche', 'l']] },
  { id: 'algarve', name: 'Algarve de ponta a ponta', stops: [
    ['Sagres', 'PT', 'Sagres', 'b'], ['Lagos', 'PT', 'Lagos', 'b'], ['Portimão', 'PT', 'Portimão', 't'],
    ['Albufeira', 'PT', 'Albufeira', 'b'], ['Faro', 'PT', 'Faro', 'b'], ['Tavira', 'PT', 'Tavira', 'b'],
    ['V. R. Santo António', 'PT', 'Vila Real de Santo António', 'tl']] },
  { id: 'santiago', name: 'Caminho de Santiago', stops: [
    ['Porto', 'PT', 'Porto', 'r'], ['Barcelos', 'PT', 'Barcelos', 'r'], ['Ponte de Lima', 'PT', 'Ponte de Lima', 'r'],
    ['Tui', 'ES', 'Tui', 'r'], ['Pontevedra', 'ES', 'Pontevedra', 'r'], ['Padrón', 'ES', 'Padrón', 'r'],
    ['Santiago', 'ES', 'Santiago de Compostela', 'r']] },
  { id: 'lisboa-porto', name: 'De Lisboa ao Porto', stops: [
    ['Lisboa', 'PT', 'Lisbon', 'r'], ['Santarém', 'PT', 'Santarém', 'r'], ['Leiria', 'PT', 'Leiria', 'r'],
    ['Coimbra', 'PT', 'Coimbra', 'r'], ['Aveiro', 'PT', 'Aveiro', 'r'], ['Porto', 'PT', 'Porto', 'r']] },
  { id: 'paris', name: 'De Lisboa a Paris', stops: [
    ['Lisboa', 'PT', 'Lisbon', 'r'], ['Coimbra', 'PT', 'Coimbra', 'l'], ['Salamanca', 'ES', 'Salamanca', 'r'],
    ['Burgos', 'ES', 'Burgos', 'r'], ['San Sebastián', 'ES', 'Donostia / San Sebastián', 'r'],
    ['Bordéus', 'FR', 'Bordeaux', 'r'], ['Tours', 'FR', 'Tours', 'r'], ['Paris', 'FR', 'Paris', 'r']] },
];

const WIDTH = 360;
/** A altura fica entre estas duas: um mapa de cartão, e não uma tira. */
const MIN_HEIGHT = 230;
const MAX_HEIGHT = 420;
const PAD = 52;

const [countriesPath, citiesPath] = process.argv.slice(2);
const countries = JSON.parse(readFileSync(countriesPath, 'utf8')).features;
const cities = JSON.parse(readFileSync(citiesPath, 'utf8'));

const rad = (deg) => (deg * Math.PI) / 180;
function metres(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
}

function place([, country, name]) {
  // Há duas Salamancas: a que interessa não é o bairro de Madrid.
  const found = cities.filter((city) => city.country === country && city.name === name
    && !(name === 'Salamanca' && city.admin1 !== '55'));
  if (found.length !== 1) throw new Error(`${name}: ${found.length} cidades`);
  return { lat: Number(found[0].lat), lng: Number(found[0].lng) };
}

/** Corta um polígono por uma margem do mapa (Sutherland–Hodgman). */
function clip(ring, box) {
  const edges = [
    [(p) => p[0] >= box.x0, (a, b) => cross(a, b, 0, box.x0)], [(p) => p[0] <= box.x1, (a, b) => cross(a, b, 0, box.x1)],
    [(p) => p[1] >= box.y0, (a, b) => cross(a, b, 1, box.y0)], [(p) => p[1] <= box.y1, (a, b) => cross(a, b, 1, box.y1)],
  ];
  let points = ring;
  for (const [inside, meet] of edges) {
    const next = [];
    points.forEach((point, index) => {
      const before = points[(index + points.length - 1) % points.length];
      if (inside(point)) {
        if (!inside(before)) next.push(meet(before, point));
        next.push(point);
      } else if (inside(before)) next.push(meet(before, point));
    });
    points = next;
    if (points.length === 0) return points;
  }
  return points;
}
function cross(a, b, axis, value) {
  const t = (value - a[axis]) / (b[axis] - a[axis]);
  return axis === 0 ? [value, a[1] + t * (b[1] - a[1])] : [a[0] + t * (b[0] - a[0]), value];
}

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

const area = (ring) => Math.abs(ring.reduce((sum, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;

const one = (value) => String(Math.round(value * 10) / 10);

function draw(trip) {
  const stops = trip.stops.map((stop) => ({ name: stop[0], side: stop[3], ...place(stop) }));
  const middle = stops.reduce((sum, stop) => sum + stop.lat, 0) / stops.length;
  const flat = Math.cos(rad(middle));
  const raw = stops.map((stop) => [stop.lng * flat, -stop.lat]);
  const [xs, ys] = [raw.map((p) => p[0]), raw.map((p) => p[1])];
  const span = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const height = Math.round(Math.min(MAX_HEIGHT, Math.max(
    MIN_HEIGHT, (span[1] * (WIDTH - 2 * PAD)) / span[0] + 2 * PAD)));
  const scale = Math.min((WIDTH - 2 * PAD) / span[0], (height - 2 * PAD) / span[1]);
  const centre = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
  const project = ([lng, lat]) => [
    (lng * flat - centre[0]) * scale + WIDTH / 2, (-lat - centre[1]) * scale + height / 2];

  const box = { x0: -8, y0: -8, x1: WIDTH + 8, y1: height + 8 };
  const land = [];
  for (const country of countries) {
    const { type, coordinates } = country.geometry;
    const polygons = type === 'Polygon' ? [coordinates] : coordinates;
    const rings = polygons.map(([outer]) => clip(outer.map(project), box))
      .filter((ring) => ring.length > 2 && area(ring) > 3)
      .map((ring) => simplify([...ring, ring[0]], 0.7).slice(0, -1))
      .filter((ring) => ring.length > 2);
    if (rings.length > 0) land.push(rings.map((ring) => `M${ring.map((p) => p.map(one).join(' ')).join('L')}Z`).join(''));
  }

  let at = 0;
  const placed = stops.map((stop, index) => {
    if (index > 0) at += metres(stops[index - 1], stop);
    const [x, y] = project([stop.lng, stop.lat]);
    return { name: stop.name, at: Math.round(at), x: Number(one(x)), y: Number(one(y)), side: stop.side };
  });
  return { id: trip.id, name: trip.name, metres: Math.round(at), width: WIDTH, height, land, stops: placed };
}

const trips = TRIPS.map(draw);
const target = fileURLToPath(new URL('../src/domain/tripsData.ts', import.meta.url));
writeFileSync(target, `/**
 * GERADO por tools/build-trips.mjs. Não editar à mão.
 *
 * Contornos: Natural Earth, domínio público. Cidades: GeoNames, CC BY 4.0.
 */

export const TRIP_DATA = [
${trips.map((trip) => `  {
    id: '${trip.id}', name: '${trip.name}', metres: ${trip.metres}, width: ${trip.width}, height: ${trip.height},
    land: [
${trip.land.map((path) => `      '${path}',`).join('\n')}
    ],
    stops: [
${trip.stops.map((stop) => `      { name: '${stop.name}', at: ${stop.at}, x: ${stop.x}, y: ${stop.y}, side: '${stop.side}' },`).join('\n')}
    ],
  },`).join('\n')}
] as const;
`);
for (const trip of trips) {
  console.log(trip.id, (trip.metres / 1000).toFixed(1), 'km', `${trip.width}x${trip.height}`,
    `${trip.land.join('').length} letras`, trip.stops.map((stop) => `${stop.name} ${Math.round(stop.at / 1000)}`).join(', '));
}
