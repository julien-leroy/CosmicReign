// ===== Terrain procédural partagé (client et serveur) =====
// Tout découle de la graine de la planète : relief, mers, biomes, site de la colonie, croissance de la ville, filons.
// Aucune donnée de terrain n'est stockée ; seul le centre de chaque colonie est mémorisé (p.site) à sa fondation.
export const TERRAIN_VERSION = 2;

// ---------- bruit 3D (Perlin amélioré, graine) ----------
function srng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
export function makeNoise(seed) {
  const r = srng(seed), perm = new Uint8Array(512), p = Array.from({length: 256}, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const dot = (g, x, y, z) => g[0] * x + g[1] * y + g[2] * z;
  return (x, y, z) => {
    let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; X &= 255; Y &= 255; Z &= 255;
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(dot(G3[perm[AA] % 12], x, y, z), dot(G3[perm[BA] % 12], x - 1, y, z), u), l(dot(G3[perm[AB] % 12], x, y - 1, z), dot(G3[perm[BB] % 12], x - 1, y - 1, z), u), v),
      l(l(dot(G3[perm[AA + 1] % 12], x, y, z - 1), dot(G3[perm[BA + 1] % 12], x - 1, y, z - 1), u), l(dot(G3[perm[AB + 1] % 12], x, y - 1, z - 1), dot(G3[perm[BB + 1] % 12], x - 1, y - 1, z - 1), u), v), w);
  };
}

// ---------- paramètres par type de planète ----------
// sea : niveau de la « mer » (null = pas de mer) ; liq : nature du liquide ; mnt : force des montagnes
export const TER = {
  jar: {sea: -.02, liq: 'eau', mnt: .9, cont: 1},
  ter: {sea: .02, liq: 'eau', mnt: 1.1, cont: 1},
  oce: {sea: .2, liq: 'eau', mnt: .8, cont: 1.1},
  des: {sea: null, liq: null, mnt: 1, cont: 1, dunes: true},
  gla: {sea: .0, liq: 'glace', mnt: 1, cont: 1},
  ast: {sea: null, liq: null, mnt: .6, cont: .7, craters: true},
  vol: {sea: -.08, liq: 'lave', mnt: 1.4, cont: 1},
  tox: {sea: -.02, liq: 'acide', mnt: .9, cont: 1},
  gaz: {sea: null, liq: null, mnt: 0, cont: 0, gas: true}
};

// ---------- générateur d'une planète (mis en cache) ----------
const CACHE = new Map();
export function gen(p) {
  const key = `${p.id}:${p.seed}:${p.type}`;
  let g = CACHE.get(key); if (g) return g;
  if (CACHE.size > 40) CACHE.delete(CACHE.keys().next().value);
  const T = TER[p.type], n1 = makeNoise(p.seed), n2 = makeNoise(p.seed + 1013), n3 = makeNoise(p.seed + 7919);
  const fbm = (n, x, y, z, oct, f = 1) => { let a = .5, s = 0, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f, z * f); t += a; a *= .5; f *= 2.03; } return s / t; };
  const ridge = (x, y, z, oct, f) => { let a = .5, s = 0, t = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(n2(x * f, y * f, z * f)); s += a * v * v; t += a; a *= .5; f *= 2.1; } return s / t; };
  // altitude brute en [-1, 1] environ
  const height = (x, y, z) => {
    if (T.gas) return 0;
    let c = fbm(n1, x, y, z, 4, .95) * 1.9 * T.cont;
    const m = ridge(x + 3.1, y, z, 3, 1.5);
    c += Math.max(0, c + .15) * (m - .35) * .9 * T.mnt;
    if (T.craters) { const cr = fbm(n3, x, y, z, 2, 3.2); c -= Math.max(0, cr - .25) * 1.6; }
    if (T.dunes) c += fbm(n3, x, y, z, 2, 5) * .05;
    return c;
  };
  const sea = T.sea;
  const info = (x, y, z) => {
    const h = height(x, y, z), land = sea == null || h > sea, alt = sea == null ? h + .3 : h - sea;
    const lat = Math.asin(Math.max(-1, Math.min(1, y)));
    const moist = fbm(n3, x + 9, y, z, 2, 1.3) * .5 + .5;
    const temp = 1 - Math.abs(lat) / 1.5708 - Math.max(0, alt) * .9;
    return {h, land, alt, lat, moist, temp};
  };
  g = {T, sea, height, info, n1, n2, n3, fbm, key};
  CACHE.set(key, g); return g;
}

// ---------- outils géométriques ----------
export function dirFromUV(u, lat) { const phi = u * 6.283185; return [-Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)]; }
export function uvOf(d) { const lat = Math.asin(Math.max(-1, Math.min(1, d[1]))); let u = Math.atan2(d[2], -d[0]) / 6.283185; if (u < 0) u += 1; return {u, v: .5 - lat / Math.PI}; }
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
export function tangent(d) { const up = Math.abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0]; const E = norm(cross(up, d)), N = norm(cross(d, E)); return {E, N}; }
export function offset(d, e, n) { const {E, N} = tangent(d); return norm([d[0] + E[0] * e + N[0] * n, d[1] + E[1] * e + N[1] * n, d[2] + E[2] * e + N[2] * n]); }
let FIB = null;
export function fib() { // points répartis uniformément sur la sphère
  if (FIB) return FIB; const N = 2400, out = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), t = i * ga; out.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
  return (FIB = out);
}
function slopeAt(g, d) { const {E, N} = tangent(d), e = .012; const h0 = g.height(...d); const h1 = g.height(...norm([d[0] + E[0] * e, d[1] + E[1] * e, d[2] + E[2] * e])), h2 = g.height(...norm([d[0] + N[0] * e, d[1] + N[1] * e, d[2] + N[2] * e])); return Math.hypot(h1 - h0, h2 - h0) / e; }
function coastal(g, d, rad = .07) { if (g.sea == null) return false; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, q = offset(d, Math.cos(a) * rad, Math.sin(a) * rad); if (g.height(...q) <= g.sea) return true; } return false; }

// ---------- site de la colonie : terre ferme, plat, littoral, tempéré ----------
export function colonySite(p) {
  const g = gen(p);
  if (g.T.gas) return dirFromUV(.25, .17);
  let best = null, bs = -1e9;
  for (const d of fib()) {
    const i = g.info(...d); if (!i.land || Math.abs(i.lat) > 1.05) continue;
    const sl = slopeAt(g, d), co = coastal(g, d);
    let s = -sl * 1.6 - Math.abs(i.lat) * 1.2 - Math.max(0, i.alt) * 1.4;
    if (g.sea != null && g.T.liq !== 'lave') s += co ? 2.5 : -1;
    if (g.T.liq === 'lave') s += co ? -1.5 : 0;   // on évite le bord de la lave
    s += i.moist * .4;
    if (g.sea != null) { let L = 0; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, r = k % 2 ? .14 : .26; if (g.height(...offset(d, Math.cos(a) * r, Math.sin(a) * r)) > g.sea) L++; } s += L / 12 * 3; }  // préférer les grandes terres
    if (s > bs) { bs = s; best = d; }
  }
  return best || dirFromUV(.25, .3);
}
export function siteOf(p) { return p.site || colonySite(p); }

// ---------- croissance de la ville : du centre vers les meilleures cellules (littoral, plat) ----------
const CITY = new Map();
export function cityPlan(p) {
  const site = siteOf(p), key = gen(p).key + ':' + site.map(v => v.toFixed(4)).join(',');
  if (CITY.has(key)) return CITY.get(key);
  if (CITY.size > 20) CITY.delete(CITY.keys().next().value);
  const g = gen(p), step = .018, R = 26, cells = new Map(), out = [];
  const at = (i, j) => { const k = i + ',' + j; if (cells.has(k)) return cells.get(k); const d = offset(site, i * step, j * step), inf = g.info(...d); const c = {i, j, d, land: inf.land, alt: inf.alt, slope: 0, co: false}; if (c.land) { c.slope = slopeAt(g, d); c.co = coastal(g, d, .035); } cells.set(k, c); return c; };
  // Dijkstra simple : coût = distance + pente + éloignement de la côte
  const open = [{c: at(0, 0), cost: 0}], seen = new Set(['0,0']);
  while (open.length && out.length < 700) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].cost < open[bi].cost) bi = k;
    const {c, cost} = open.splice(bi, 1)[0]; out.push(c);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = c.i + di, j = c.j + dj, k = i + ',' + j; if (seen.has(k) || Math.abs(i) > R || Math.abs(j) > R) continue; seen.add(k);
      const n = at(i, j); if (!n.land) continue;
      open.push({c: n, cost: cost + 1 + n.slope * 2.5 + (g.sea != null && !n.co ? .9 : 0) + Math.max(0, n.alt) * 3});
    }
  }
  // parcelles des bâtiments : cellules plates, espacées
  const ORDER = ['gov', 'hab', 'lab', 'cen', 'mine', 'raf', 'eco', 'pro', 'ars', 'def'], slots = {}, used = [];
  for (const [sep, maxSl] of [[7, 1.2], [6, 2.5], [5, 99]]) for (const c of out) {
    if (Object.keys(slots).length >= ORDER.length) break;
    if (c.slope > maxSl || used.some(u => Math.abs(u.i - c.i) + Math.abs(u.j - c.j) < sep)) continue;
    slots[ORDER[Object.keys(slots).length]] = c; used.push(c);
  }
  // terre trop petite : le reste est bâti sur des plateformes au large
  for (let r = 3; Object.keys(slots).length < ORDER.length && r < 30; r += 2) for (let a = 0; a < 10 && Object.keys(slots).length < ORDER.length; a++) {
    const i = Math.round(Math.cos(a / 10 * 6.283) * r), j = Math.round(Math.sin(a / 10 * 6.283) * r);
    if (used.some(u => Math.abs(u.i - i) + Math.abs(u.j - j) < 6)) continue;
    const c = at(i, j); if (c.land) continue; c.platform = true; slots[ORDER[Object.keys(slots).length]] = c; used.push(c);
  }
  const houses = out.filter(c => (c.i + c.j) % 2 === 0 && !used.some(u => Math.abs(u.i - c.i) + Math.abs(u.j - c.j) < 3));
  const plan = {site, cells: out, slots, houses};
  CITY.set(key, plan); return plan;
}

// ---------- filons : placés selon la géologie ----------
const DEPS = new Map();
export function depositSites(p, res0C) {
  const site = siteOf(p), key = gen(p).key + ':' + site.map(v => v.toFixed(4)).join(',') + ':' + (res0C > 0);
  if (DEPS.has(key)) return DEPS.get(key);
  if (DEPS.size > 200) DEPS.delete(DEPS.keys().next().value);
  const g = gen(p), T = g.T, cand = [];
  for (const d of fib()) {
    const i = g.info(...d); if (!i.land) continue;
    const a = angle(d, site); if (a < .3) continue;
    const sl = slopeAt(g, d), ri = g.n2(d[0] * 5, d[1] * 5, d[2] * 5);
    const metal = Math.max(0, i.alt) * 1.4 + sl * .5 + ri * .6;                 // reliefs, crêtes
    let crys;
    if (T.liq === 'glace' || p.type === 'gla') crys = Math.abs(i.lat) * 1.2 - i.alt * .3 + ri * .5;     // glaces des hautes latitudes
    else if (T.liq === 'lave') crys = (i.alt < .12 ? 1 : 0) + ri * .6;                                  // bords des coulées de lave
    else if (p.type === 'tox' || p.type === 'des') crys = (.25 - Math.abs(i.alt - .1)) * 3 + ri * .5;   // bassins et cuvettes
    else crys = sl * .9 + (1 - i.moist) * .5 + ri * .5;                                                  // canyons secs
    cand.push({d, metal, crys});
  }
  const pickTop = (k, n, minSep) => {
    const s = cand.slice().sort((a, b) => b[k] - a[k]), outp = [];
    for (const c of s) { if (outp.length >= n) break; if (outp.some(o => angle(o.d, c.d) < minSep)) continue; outp.push(c); }
    const mx = outp.length ? outp[0][k] : 1, mn = outp.length ? outp[outp.length - 1][k] : 0;
    return outp.map(o => ({d: o.d, rich: Math.round((.7 + 1.5 * (o[k] - mn) / Math.max(1e-6, mx - mn)) * 10) / 10}));
  };
  // filons de départ près de la ville (pauvres mais accessibles)
  const near = k => {
    let best = null, bs = -1e9;
    for (let r = .1; r <= .3; r += .05) for (let a = 0; a < 24; a++) {
      const d = offset(site, Math.cos(a / 24 * 6.283) * r, Math.sin(a / 24 * 6.283) * r), i = g.info(...d); if (!i.land) continue;
      const s = (k === 'M' ? Math.max(0, i.alt) + slopeAt(g, d) * .3 : -Math.abs(i.alt - .05)) - r * .5 + (k === 'C' ? .001 * a : 0);
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  };
  const ty = {jar: [1, .8], ter: [1.1, 1], oce: [.7, 1.1], des: [1.2, .8], gla: [.9, 1.4], ast: [2, 1.5], vol: [1.7, .7], tox: [1, 1.7], gaz: [.3, 1.2]}[p.type] || [1, 1];
  const nM = 3 + Math.round(ty[0] * 2), nC = res0C > 0 ? 2 + Math.round(ty[1] * 1.5) : 0;
  const out = [];
  const m0 = near('M'); if (m0) out.push({k: 'M', d: m0, rich: 1});
  if (nC) { const c0 = near('C'); if (c0) out.push({k: 'C', d: c0, rich: .8}); }
  for (const s of pickTop('metal', nM, .42)) out.push({k: 'M', ...s});
  if (nC) { let n = 0; for (const s of pickTop('crys', nC * 3, .42)) { if (n >= nC) break; if (out.some(o => angle(o.d, s.d) < .2)) continue; out.push({k: 'C', ...s}); n++; } }
  DEPS.set(key, out); return out;
}

// ---------- décor : flore et rochers, selon le biome (rien n'est stocké) ----------
const DECO = new Map(), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function decoSites(p) {
  const key = `${p.id}:${p.seed}:${p.type}`; let r = DECO.get(key); if (r) return r;
  const g = gen(p), flora = [], rocks = [];
  if (!g.T.gas) {
    let s = (p.seed * 2654435761) >>> 0 || 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const site = siteOf(p), plan = cityPlan(p), deps = depositSites(p, p.res0 ? p.res0.C : 0);
    let cityR = .05; for (const c of plan.cells) cityR = Math.max(cityR, Math.acos(Math.min(1, dot(c.d, site))));
    const lush = {jar: 1, ter: .8, oce: .7, tox: .6, vol: .45, gla: .35, des: .12, ast: 0}[p.type] ?? .3;
    for (const d0 of fib()) {
      const d = offset(d0, (rnd() - .5) * .05, (rnd() - .5) * .05), inf = g.info(...d);
      if (!inf.land || Math.acos(Math.min(1, dot(d, site))) < cityR + .03) continue;
      if (deps.some(q => dot(q.d, d) > .996)) continue;
      const sl = slopeAt(g, d), x = rnd();
      // flore : terrains doux, humides, tempérés (ou adaptés au type)
      const fit = lush * (.45 + inf.moist * .9) * (p.type === 'gla' || p.type === 'vol' ? 1 : Math.max(0, .35 + inf.temp)) * (sl < 1.6 ? 1 : .2);
      if (x < fit * .6) flora.push({d, s: .7 + rnd() * .7, v: rnd(), r: rnd() * 6.283});
      // rochers : pentes, hauteurs, déserts et astéroïdes
      else if (x > 1 - (.01 + Math.min(.05, sl * .012 + Math.max(0, inf.alt) * .04) + (p.type === "des" || p.type === "ast" ? .03 : 0))) rocks.push({d, s: .6 + rnd() * .9, v: rnd(), r: rnd() * 6.283});
      if (flora.length > 260 && rocks.length > 120) break;
    }
  }
  r = {flora: flora.slice(0, 260), rocks: rocks.slice(0, 120)};
  if (DECO.size > 20) DECO.delete(DECO.keys().next().value);
  DECO.set(key, r); return r;
}
