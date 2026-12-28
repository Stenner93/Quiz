// Bygger kortene til Kort & godt: kort/kortgodt-kort.js (landområder som SVG-stier + stedernes placering).
// Kortdata: Natural Earth via world-atlas (public domain).
// Kræver:  npm i --no-save --no-package-lock d3-geo@3.1.1 topojson-client@3.1.0 world-atlas@2.0.2
// Kør:     node tools/byg-kortgodt.mjs      (efter nye steder i kort/kortgodt.js)
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import * as d3 from 'd3-geo';
import { feature } from 'topojson-client';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const atlas = n => JSON.parse(fs.readFileSync(path.join(root, 'node_modules/world-atlas/countries-' + n + '.json'), 'utf8'));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'kort/kortgodt.js'), 'utf8'), ctx);
const KG = ctx.window.KG;

// afstand i km mellem to [længde, bredde]
const hav = (a, b) => {
  const R = 6371, r = Math.PI / 180, dl = (b[1] - a[1]) * r, dn = (b[0] - a[0]) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const r1 = x => Math.round(x * 10) / 10;

function build(cfg) {
  const topo = atlas(cfg.res), fc = feature(topo, topo.objects.countries);
  const W = 1000, box = { type: 'Feature', geometry: { type: 'MultiPoint', coordinates: cfg.bounds } };
  const proj = cfg.proj().fitWidth(W - 40, box);
  const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds(box);
  const H = Math.round(y1 - y0 + 40);
  proj.translate([proj.translate()[0] - x0 + 20, proj.translate()[1] - y0 + 20]).clipExtent([[-600, -600], [W + 600, H + 600]]);
  const geo = d3.geoPath(proj).digits(1);
  // kun polygoner i nærheden af kortudsnittet (ellers kommer fx Fransk Guyana og Rusland på tværs med)
  const lon = [Math.min(...cfg.bounds.map(b => b[0])) - 15, Math.max(...cfg.bounds.map(b => b[0])) + 15];
  const lat = [Math.min(...cfg.bounds.map(b => b[1])) - 12, Math.max(...cfg.bounds.map(b => b[1])) + 12];
  const near = poly => { const gb = d3.geoBounds({ type: 'Polygon', coordinates: poly }); return gb[1][0] >= gb[0][0] && gb[1][0] > lon[0] && gb[0][0] < lon[1] && gb[1][1] > lat[0] && gb[0][1] < lat[1]; };
  const land = [], home = [];
  for (const f0 of fc.features) {
    const g = f0.geometry; if (!g) continue;
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).filter(near);
    if (!polys.length) continue;
    const d = geo({ ...f0, geometry: { type: 'MultiPolygon', coordinates: polys } });
    if (d) (cfg.home === '*' || cfg.home.includes(f0.properties.name) ? home : land).push(d);
  }
  // km pr. kortenhed ved et punkt (bruges til cirklens størrelse og afstanden)
  const kmu = (ll, p = proj) => { const a = p(ll), b = p([ll[0], ll[1] + 0.05]); return hav(ll, [ll[0], ll[1] + 0.05]) / Math.hypot(b[0] - a[0], b[1] - a[1]); };
  let inset = null, iproj = null;
  if (cfg.inset) {
    const ib = cfg.inset;
    iproj = cfg.proj().scale(proj.scale()).center(ib.center).translate(ib.at).clipExtent(ib.clip);
    inset = { clip: ib.clip, d: fc.features.filter(f => f.properties.name === 'Denmark').map(d3.geoPath(iproj).digits(1)).join(''), lon: ib.lon };
  }
  const pos = {};
  for (const p of cfg.places) {
    const ll = [p[3], p[4]], pr = inset && ll[0] > inset.lon ? iproj : proj, [x, y] = pr(ll);
    if (!(x >= 0 && x <= W && y >= 0 && y <= H)) throw new Error(`${p[1]} ligger uden for kortet (${ll})`);
    pos[p[0]] = [r1(x), r1(y), +kmu(ll, pr).toFixed(4)];
  }
  return { W, H, land: land.join(''), home: home.join(''), inset: inset && { clip: inset.clip, d: inset.d }, kmu: +kmu(cfg.mid).toFixed(4), pos };
}

const dk = build({
  res: '10m', proj: d3.geoMercator, bounds: [[8.0, 54.55], [12.95, 57.76]], mid: [10.5, 56], home: ['Denmark'],
  inset: { center: [14.98, 55.2], at: [882, 92], clip: [[790, 20], [975, 165]], lon: 14 },   // Bornholm og Ertholmene i en boks
  places: KG.dk,
});
const eu = build({
  res: '50m', proj: () => d3.geoConicConformal().rotate([-6, 0]).parallels([40, 56]),
  bounds: [[-10.5, 36], [20.5, 36], [-10.5, 62.6], [20.5, 62.6]], mid: [6, 48], home: '*',
  places: KG.eu,
});
// London & Storbritannien: London i Mercator til venstre (Themsen, bydele, parker fra OpenStreetMap)
// og et indsat kort over hele Storbritannien til højre. Steder uden for London-udsnittet placeres i det indsatte kort.
function buildUK() {
  const osm = JSON.parse(fs.readFileSync(path.join(root, 'tools/geo-uk/london.json'), 'utf8'));
  const topo = atlas('10m'), fc = feature(topo, topo.objects.countries);
  const W = 1000, LB = [[-0.52, 51.28], [0.34, 51.70]], LW = 660;
  const pt = c => ({ type: 'Feature', geometry: { type: 'MultiPoint', coordinates: c } });
  const proj = d3.geoMercator().fitWidth(LW, pt(LB));
  const [[x0, y0], [, y1]] = d3.geoPath(proj).bounds(pt(LB));
  const H = Math.round(y1 - y0 + 40);
  proj.translate([proj.translate()[0] - x0 + 20, proj.translate()[1] - y0 + 20]).clipExtent([[0, 0], [LW + 30, H]]);
  // OSM-polygoner følger GeoJSON-standarden (mod uret); d3 vil have dem med uret – ellers fylder de hele kloden
  const rewind = g => { if (!/Polygon/.test(g.type)) return g;
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(p => d3.geoArea({ type: 'Polygon', coordinates: p }) > 2 * Math.PI ? p.map(r => r.slice().reverse()) : p);
    return { type: 'MultiPolygon', coordinates: polys }; };
  const geo = d3.geoPath(proj).digits(1), F = g => geo({ type: 'Feature', geometry: rewind(g) }) || '';
  const near = (poly, b) => { const gb = d3.geoBounds({ type: 'Polygon', coordinates: poly }); return gb[1][0] > b[0][0] && gb[0][0] < b[1][0] && gb[1][1] > b[0][1] && gb[0][1] < b[1][1]; };
  const ctry = (b, pr) => { const land = [], home = [], gp = d3.geoPath(pr).digits(1);
    for (const f0 of fc.features) { const g = f0.geometry; if (!g) continue;
      const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).filter(p => near(p, b)); if (!polys.length) continue;
      const d = gp({ ...f0, geometry: { type: 'MultiPolygon', coordinates: polys } }); if (d) (f0.properties.name === 'United Kingdom' ? home : land).push(d); }
    return { land: land.join(''), home: home.join('') }; };
  // London: land rundt om, Greater London fremhævet, bydelsgrænser, parker og Themsen
  const LBx = [[-1.2, 50.9], [1.2, 52.1]], around = ctry(LBx, proj);
  const layers = `<path class="kgboro" d="${osm.boroughs.map(b => F(b.g)).join('')}"/>`
    + `<path class="kgpark" d="${osm.parks.map(F).join('')}"/><path class="kgriver" d="${F(osm.thames)}"/>`;
  // indsat kort over Storbritannien
  const IB = [[-8.2, 49.9], [1.8, 58.8]], clip = [[LW + 50, 20], [W - 15, H - 20]];
  const iproj = d3.geoMercator().fitExtent([[clip[0][0] + 6, clip[0][1] + 6], [clip[1][0] - 6, clip[1][1] - 6]], pt(IB)).clipExtent(clip);
  const ins = ctry([[-12, 48], [4, 61]], iproj), lb = LB.map(c => iproj(c));
  const kmu = (ll, p) => { const a = p(ll), b = p([ll[0], ll[1] + 0.05]); return hav(ll, [ll[0], ll[1] + 0.05]) / Math.hypot(b[0] - a[0], b[1] - a[1]); };
  const inset = { clip, land: ins.land, d: ins.home, kmu: +kmu([-2, 53.5], iproj).toFixed(4), box: [r1(lb[0][0]), r1(lb[1][1]), r1(lb[1][0] - lb[0][0]), r1(lb[0][1] - lb[1][1])] };
  const inL = ll => ll[0] >= LB[0][0] && ll[0] <= LB[1][0] && ll[1] >= LB[0][1] && ll[1] <= LB[1][1];
  const pos = {};
  for (const p of KG.uk) {
    const ll = [p[3], p[4]], pr = inL(ll) ? proj : iproj, [x, y] = pr(ll);
    if (!(x >= 0 && x <= W && y >= 0 && y <= H)) throw new Error(`${p[1]} ligger uden for kortet (${ll})`);
    pos[p[0]] = [r1(x), r1(y), +kmu(ll, pr).toFixed(4)];
  }
  return { W, H, land: around.land + around.home, home: "", london: F(osm.london), layers,
    inset, kmu: +kmu([-0.12, 51.5], proj).toFixed(4), pos };
}
const uk = buildUK();

const out = `// Kort til Kort & godt. GENERERET af tools/byg-kortgodt.mjs – ret ikke i hånden.
// Landområder: Natural Earth (public domain). London (Themsen, bydele, parker): © OpenStreetMap-bidragydere, ODbL 1.0. pos: id -> [x, y, km pr. enhed]
window.KG_MAPS = ${JSON.stringify({ dk, eu, uk })};
`;
fs.writeFileSync(path.join(root, 'kort/kortgodt-kort.js'), out);
console.log(`kort/kortgodt-kort.js: ${(out.length / 1024).toFixed(0)} KB · Danmark ${dk.W}×${dk.H} (${KG.dk.length} steder) · Vesteuropa ${eu.W}×${eu.H} (${KG.eu.length} steder) · London & Storbritannien ${uk.W}×${uk.H} (${KG.uk.length} steder)`);
