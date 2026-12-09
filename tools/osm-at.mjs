// Baut die Platzliste für Österreich aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL).
// Läuft als GitHub Action (Internet nötig) und schreibt data/at/courses.json und data/at/c/<id>.json.
import { writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';

const Q = `[out:json][timeout:600];
area(id:3600016239)->.a;
nwr["leisure"="golf_course"](area.a);
out tags bb;
way["golf"~"^(hole|green)$"](area.a);
out tags geom;`;
const EPS = ['https://overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

async function load() {
  if (process.env.OSM_FILE) return JSON.parse(readFileSync(process.env.OSM_FILE, 'utf8')).elements;
  for (let round = 0; round < 4; round++) for (const ep of EPS) {
    try {
      const r = await fetch(ep, { method: 'POST', body: new URLSearchParams({ data: Q }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'BirdieBook-CourseBuilder/1.0 (+https://github.com/noahsembacher/golf-app)', 'Accept': 'application/json' } });
      const t = await r.text();
      if (r.ok && t.trim().startsWith('{')) { const j = JSON.parse(t); if (j.elements && j.elements.length) return j.elements; console.log(ep, 'leer', j.remark || ''); }
      else console.log(ep, r.status, t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
    } catch (e) { console.log(ep, String(e), e.cause ? String(e.cause) : ''); }
    await new Promise(s => setTimeout(s, 20000 + round * 20000));
  }
  throw new Error('Overpass nicht erreichbar');
}

const R = 6371000, rad = x => x * Math.PI / 180;
const dist = (a, b) => { const dl = rad(b[0] - a[0]), dn = rad(b[1] - a[1]); const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const xy = (o, p) => [rad(p[1] - o[1]) * R * Math.cos(rad(o[0])), rad(p[0] - o[0]) * R];
const ll = (o, v) => [o[0] + v[1] / R * 180 / Math.PI, o[1] + v[0] / (R * Math.cos(rad(o[0]))) * 180 / Math.PI];
const r6 = p => [+p[0].toFixed(6), +p[1].toFixed(6)];
const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) c = !c; } return c; };
const int = v => { const x = parseInt(String(v || '').trim(), 10); return Number.isFinite(x) ? x : null; };

// Bundesland je Platz (eigene Abfrage; schlägt sie fehl, bleibt bl leer)
const QS = `[out:json][timeout:300];
area["ISO3166-2"~"^AT-[1-9]$"]["admin_level"="4"]->.s;
foreach.s->.a(
  .a out tags;
  nwr["leisure"="golf_course"](area.a);
  out ids;
);`;
async function loadStates() {
  for (const ep of EPS) {
    try {
      const r = await fetch(ep, { method: 'POST', body: new URLSearchParams({ data: QS }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'BirdieBook-CourseBuilder/1.0 (+https://github.com/noahsembacher/golf-app)', 'Accept': 'application/json' } });
      const t = await r.text();
      if (r.ok && t.trim().startsWith('{')) {
        const m = {}; let cur = '';
        for (const e of JSON.parse(t).elements || []) {
          if (e.type === 'area') cur = (e.tags && (e.tags['name:de'] || e.tags.name)) || '';
          else if (cur && !m[e.type[0] + e.id]) m[e.type[0] + e.id] = cur;
        }
        if (Object.keys(m).length) return m;
      } else console.log('Bundesländer', ep, r.status);
    } catch (e) { console.log('Bundesländer', ep, String(e)); }
    await new Promise(s => setTimeout(s, 15000));
  }
  return {};
}
const BL = process.env.OSM_FILE ? {} : await loadStates();
console.log('Bundesländer zugeordnet', Object.keys(BL).length);

const els = await load();
const courses = [], holes = [], greens = [];
for (const e of els) {
  const t = e.tags || {};
  if (t.leisure === 'golf_course') {
    const c = e.center || (e.lat != null ? { lat: e.lat, lon: e.lon } : e.bounds ? { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 } : null); if (!c) continue;
    if (/indoor|simulator|minigolf|abenteuer|adventure|soccer|fußball|fussball|disc ?golf|frisbee/i.test(t.name || '') || t.golf === 'miniature' || t.sport === 'disc_golf') continue;
    if (e.type === 'node' && !/golf ?(club|platz|park|anlage|resort|course)|golfclub|\bgc\b|\bgcc\b/i.test(t.name || '')) continue;
    const b = e.bounds || { minlat: c.lat, minlon: c.lon, maxlat: c.lat, maxlon: c.lon };
    courses.push({ id: e.type[0] + e.id, n: t.name || t['name:de'] || '', lat: c.lat, lon: c.lon, b: [b.minlat, b.minlon, b.maxlat, b.maxlon], city: t['addr:city'] || t['addr:place'] || '', web: t.website || t['contact:website'] || '', tg: t, holes: [] });
  } else if (e.geometry) {
    let g = e.geometry.map(p => [p.lat, p.lon]);
    if (t.golf === 'green' && g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]) g = g.slice(0, -1);
    if (t.golf === 'hole') holes.push({ t, g });
    else if (t.golf === 'green' && g.length > 2) greens.push({ t, g, c: [g.reduce((a, p) => a + p[0], 0) / g.length, g.reduce((a, p) => a + p[1], 0) / g.length] });
  }
}
const area = c => (c.b[2] - c.b[0]) * (c.b[3] - c.b[1]);
const pad = 0.002;
for (const h of holes) {
  const end = h.g[h.g.length - 1];
  const fit = courses.filter(c => end[0] >= c.b[0] - pad && end[0] <= c.b[2] + pad && end[1] >= c.b[1] - pad && end[1] <= c.b[3] + pad).sort((a, b) => area(a) - area(b));
  if (fit.length) fit[0].holes.push(h);
}
mkdirSync('data/at', { recursive: true }); rmSync('data/at/c', { recursive: true, force: true }); mkdirSync('data/at/c', { recursive: true });
const list = [];
for (const c of courses) {
  // Löcher nach Nummer; doppelte Nummern (27-Loch-Anlagen) nach golf:course trennen
  const groups = {};
  for (const h of c.holes) { const n = int(h.t.ref); if (!n || n < 1 || n > 27) continue; const k = h.t['golf:course'] || h.t['golf:course:name'] || ''; (groups[k] = groups[k] || []).push({ ...h, n }); }
  const layouts = [];
  for (const [k, hs] of Object.entries(groups)) {
    const by = {}; for (const h of hs) if (!by[h.n]) by[h.n] = h;
    const out = Object.values(by).sort((a, b) => a.n - b.n).map(h => {
      const tee = h.g[0], end = h.g[h.g.length - 1], prev = h.g[h.g.length - 2] || tee;
      let len = int(h.t.dist); if (!len || len < 40 || len > 700) { len = 0; for (let i = 1; i < h.g.length; i++) len += dist(h.g[i - 1], h.g[i]); len = Math.round(len); }
      let gr = greens.find(x => inPoly(end, x.g)); if (!gr) { const near = greens.map(x => [x, dist(end, x.c)]).sort((a, b) => a[1] - b[1])[0]; if (near && near[1] < 45) gr = near[0]; }
      const o = { n: h.n, par: int(h.t.par), si: int(h.t.handicap), len, tee: r6(tee), line: h.g.map(r6) };
      if (gr) {
        const m = gr.c, d = xy(prev, end), L = Math.hypot(d[0], d[1]) || 1, u = [d[0] / L, d[1] / L];
        let lo = 0, hi = 0; for (const p of gr.g) { const v = xy(m, p), s = v[0] * u[0] + v[1] * u[1]; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        o.gr = { f: r6(ll(m, [u[0] * lo, u[1] * lo])), m: r6(m), b: r6(ll(m, [u[0] * hi, u[1] * hi])), p: gr.g.map(r6) };
      } else o.gr = { m: r6(end) };
      return o;
    });
    if (out.length) layouts.push({ k, holes: out });
  }
  const named = c.n || layouts.length; if (!named) continue;
  if (!layouts.length && /driving ?range|übungsanlage|pitch ?& ?putt|golfrange/i.test(c.n)) continue;
  const nh = layouts.reduce((a, l) => Math.max(a, l.holes.length), 0);
  const entry = { id: c.id, n: c.n || 'Golfplatz ohne Namen', lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), city: c.city, h: nh, par: layouts[0] ? layouts[0].holes.filter(h => h.par).length : 0 };
  if (c.web) entry.web = c.web;
  if (BL[c.id]) entry.bl = BL[c.id];
  list.push(entry);
  if (layouts.length) writeFileSync(`data/at/c/${c.id}.json`, JSON.stringify({ id: c.id, n: entry.n, lat: entry.lat, lon: entry.lon, b: c.b.map(x => +x.toFixed(5)), layouts }));
}
// Plätze, die OSM nicht als eigenen Platz kennt (z. B. Zweitplatz eines Clubs)
try { for (const e of JSON.parse(readFileSync('data/at/extra.json', 'utf8'))) if (!list.some(x => x.id === e.id)) list.push(e); } catch (e) {}
list.sort((a, b) => a.n.localeCompare(b.n, 'de'));
writeFileSync('data/at/courses.json', JSON.stringify({ src: 'OpenStreetMap-Mitwirkende, ODbL', at: new Date().toISOString().slice(0, 10), list }));
console.log('Plätze', list.length, 'mit Löchern', list.filter(x => x.h).length, 'Löcher', holes.length, 'Grüns', greens.length);
