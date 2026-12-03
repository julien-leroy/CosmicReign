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
  const TIT = planetLook(p).feats.includes('titans') ? 1.8 : 1;
  const T = TER[p.type], n1 = makeNoise(p.seed), n2 = makeNoise(p.seed + 1013), n3 = makeNoise(p.seed + 7919);
  const fbm = (n, x, y, z, oct, f = 1) => { let a = .5, s = 0, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f, z * f); t += a; a *= .5; f *= 2.03; } return s / t; };
  const ridge = (x, y, z, oct, f) => { let a = .5, s = 0, t = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(n2(x * f, y * f, z * f)); s += a * v * v; t += a; a *= .5; f *= 2.1; } return s / t; };
  // altitude brute en [-1, 1] environ
  const height = (x, y, z) => {
    if (T.gas) return 0;
    let c = fbm(n1, x, y, z, 4, .95) * 1.9 * T.cont;
    const m = ridge(x + 3.1, y, z, 3, 1.5);
    c += Math.max(0, c + .15) * (m - .35) * .9 * T.mnt * TIT;
    if (TIT > 1) c += Math.pow(Math.max(0, m - .55), 2) * 2.2;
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
    if (g.sea != null) { let L = 0; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, r = k % 2 ? .25 : .45; if (g.height(...offset(d, Math.cos(a) * r, Math.sin(a) * r)) > g.sea) L++; } s += L / 12 * 3; }  // préférer les grandes terres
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
  const g = gen(p), step = .036, R = 20, cells = new Map(), out = [];
  const at = (i, j) => { const k = i + ',' + j; if (cells.has(k)) return cells.get(k); const d = offset(site, i * step, j * step), inf = g.info(...d); const c = {i, j, d, land: inf.land, alt: inf.alt, slope: 0, co: false}; if (c.land) { c.slope = slopeAt(g, d); c.co = coastal(g, d, .07); } cells.set(k, c); return c; };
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
  // la place centrale (feu de camp, puis monument) est réservée autour du site : les bâtiments l'entourent
  const ORDER = ['gov', 'hab', 'farm', 'rec', 'lab', 'cen', 'mine', 'raf', 'eco', 'pro', 'ars', 'def'], slots = {}, used = [{i: 0, j: 0}];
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
// richesse du sous-sol, tirée de la graine : certaines planètes sont pauvres, d'autres regorgent de filons
export function wealthOf(p) {
  if (p.type === 'gaz') return {k: 'gaz', n: 'Aucun sol à creuser', m: 0};
  const v = srng((p.seed * 69069 + 1234567) >>> 0)(); 
  return v < .3 ? {k: 'poor', n: 'Pauvre', m: .45} : v < .82 ? {k: 'normal', n: 'Ordinaire', m: 1} : {k: 'rich', n: 'Riche', m: 1.7};
}
export function depositSites(p, res0C) {
  if (p.type === 'gaz') return []; // une géante gazeuse n'a pas de sol : rien à miner en surface
  const site = siteOf(p), key = gen(p).key + ':' + site.map(v => v.toFixed(4)).join(',') + ':' + (res0C > 0);
  if (DEPS.has(key)) return DEPS.get(key);
  if (DEPS.size > 200) DEPS.delete(DEPS.keys().next().value);
  const g = gen(p), T = g.T, cand = [];
  // les filons restent à l'écart de la ville : ni sur une parcelle de bâtiment, ni dans son voisinage immédiat
  const slots = Object.values(cityPlan(p).slots).map(c => c.d), cityR = Math.max(.2, ...slots.map(d => angle(d, site))), clear = d => !slots.some(q => angle(q, d) < .16);
  for (const d of fib()) {
    const i = g.info(...d); if (!i.land) continue;
    const a = angle(d, site); if (a < Math.max(.5, cityR + .2) || !clear(d)) continue;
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
    const r0 = Math.max(.34, cityR + .14);
    for (let r = r0; r <= r0 + .25; r += .05) for (let a = 0; a < 24; a++) {
      const d = offset(site, Math.cos(a / 24 * 6.283) * r, Math.sin(a / 24 * 6.283) * r), i = g.info(...d); if (!i.land || !clear(d)) continue;
      const s = (k === 'M' ? Math.max(0, i.alt) + slopeAt(g, d) * .3 : -Math.abs(i.alt - .05)) - r * .5 + (k === 'C' ? .001 * a : 0);
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  };
  const ty = {jar: [1, .8], ter: [1.1, 1], oce: [.7, 1.1], des: [1.2, .8], gla: [.9, 1.4], ast: [2, 1.5], vol: [1.7, .7], tox: [1, 1.7], gaz: [.3, 1.2]}[p.type] || [1, 1];
  const W = wealthOf(p).m, nM = Math.max(1, Math.round((3 + ty[0] * 2) * W - (W < 1 ? 1 : 0))), nC = res0C > 0 ? Math.max(W < 1 ? 0 : 1, Math.round((2 + ty[1] * 1.5) * W - (W < 1 ? 1 : 0))) : 0;
  const out = [];
  const m0 = near('M'); if (m0) out.push({k: 'M', d: m0, rich: 1});
  if (nC) { const c0 = near('C'); if (c0) out.push({k: 'C', d: c0, rich: .8}); }
  for (const s of pickTop('metal', nM, .42)) out.push({k: 'M', ...s});
  if (nC) { let n = 0; for (const s of pickTop('crys', nC * 3, .42)) { if (n >= nC) break; if (out.some(o => angle(o.d, s.d) < .2)) continue; out.push({k: 'C', ...s}); n++; } }
  DEPS.set(key, out); return out;
}

// ---------- décor : flore et rochers, selon le biome (rien n'est stocké) ----------
const DECO = new Map(), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function decoSites(p, dens = 1) {
  const key = `${p.id}:${p.seed}:${p.type}:${dens}`; let r = DECO.get(key); if (r) return r;
  const g = gen(p), flora = [], rocks = [];
  if (!g.T.gas) {
    let s = (p.seed * 2654435761) >>> 0 || 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const site = siteOf(p), plan = cityPlan(p), deps = depositSites(p, p.res0 ? p.res0.C : 0);
    let cityR = .05; for (const c of plan.cells.slice(0, 260)) cityR = Math.max(cityR, Math.acos(Math.min(1, dot(c.d, site))));
    const BD = {forest: 1.7, autumn: 1.5, boreal: 1.6, tropical: 1.5, snow: .9, desert: .55, dead: .7, alien: 1.1, none: 0}[planetLook(p).biome] ?? 1;
    const CL = {forest: 9, autumn: 8, boreal: 9, tropical: 6, snow: 5, desert: 2, dead: 3, alien: 5}[planetLook(p).biome] ?? 3;
    const HS = (p.owner || p.site) ? [...settlementPlan(p).main.houses, ...settlementPlan(p).annexes.flatMap(a => a.houses)].map(h => h.d) : [];
    const lush = ({jar: 1, ter: .8, oce: .7, tox: .6, vol: .45, gla: .5, des: .5, ast: 0}[p.type] ?? .3) * BD;
    for (const d0 of fib()) {
      const d = offset(d0, (rnd() - .5) * .05, (rnd() - .5) * .05), inf = g.info(...d); if (rnd() > Math.min(.95, .5 * dens)) continue;
      if (!inf.land || Math.acos(Math.min(1, dot(d, site))) < cityR + .03) continue;
      if (deps.some(q => dot(q.d, d) > .996)) continue;
      const sl = slopeAt(g, d), x = rnd();
      // flore : terrains doux, humides, tempérés (ou adaptés au type)
      const fit = lush * (.45 + inf.moist * .9) * (p.type === 'gla' || p.type === 'vol' ? 1 : Math.max(0, .35 + inf.temp)) * (sl < 1.6 ? 1 : .2);
      if (x < fit * .6 * (dens > 1 ? 1.6 : 1)) { // bosquets : chaque graine de flore donne un petit groupe (forêts denses, oasis, touffes)
        const k = 1 + Math.floor(rnd() * CL * Math.min(2, dens));
        for (let j = 0; j < k; j++) {
          const sp = .05 * Math.min(2.2, dens), q = j ? offset(d, (rnd() + rnd() - 1) * sp, (rnd() + rnd() - 1) * sp) : d;
          if (j && (!g.info(...q).land || Math.acos(Math.min(1, dot(q, site))) < cityR + .03 || HS.some(h => dot(h, q) > .9995))) continue;
          flora.push({d: q, s: .7 + rnd() * .7, v: rnd(), r: rnd() * 6.283});
        }
      }
      // rochers : pentes, hauteurs, déserts et astéroïdes
      else if (x > 1 - (.01 + Math.min(.05, sl * .012 + Math.max(0, inf.alt) * .04) + (p.type === "des" || p.type === "ast" ? .03 : 0))) rocks.push({d, s: .6 + rnd() * .9, v: rnd(), r: rnd() * 6.283});
      if (flora.length > 1200 * dens && rocks.length > 120) break;
    }
  }
  const CAP = {forest: 750, autumn: 650, boreal: 700, tropical: 550, snow: 380, desert: 200, dead: 260, alien: 340}[planetLook(p).biome] ?? 150;
  r = {flora: flora.slice(0, CAP), rocks: rocks.slice(0, 60)};
  if (DECO.size > 20) DECO.delete(DECO.keys().next().value);
  DECO.set(key, r); return r;
}

// ---------- identité visuelle d'une planète (palette, particularités) — à la No Man's Sky ----------
// Chaque planète tire sa palette et ses curiosités de sa graine : peu de biomes sur une même planète,
// mais des planètes très différentes les unes des autres.
const LOOK = new Map();
const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360 / 360; const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
export const FEATS = {
  rings: {n: 'Anneaux', d: 'De vastes anneaux de glace et de poussière ceinturent la planète.'},
  aurora: {n: 'Aurores', d: 'Des aurores ondulent en permanence au-dessus des pôles.'},
  crystals: {n: 'Cristaux géants', d: 'Des flèches de cristal luminescent percent la surface.'},
  biolum: {n: 'Bioluminescence', d: 'La nuit, le sol s’illumine de lueurs vivantes.'},
  moon: {n: 'Lune géante', d: 'Une lune immense occupe une partie du ciel.'},
  floating: {n: 'Îles flottantes', d: 'Des rochers dérivent dans le ciel, défiant la gravité.'},
  titans: {n: 'Pics titanesques', d: 'Des montagnes démesurées, parmi les plus hautes de la galaxie.'},
  exotic: {n: 'Teintes exotiques', d: 'Une végétation et des mers aux couleurs étonnantes.'}
};
export function planetLook(p) {
  const key = p.id + ':' + p.seed + ':' + p.type; let L = LOOK.get(key); if (L) return L;
  let s = (p.seed * 9301 + 49297) >>> 0 || 3; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const t = p.type, ex = r() < .22, feats = [];
  if (ex) feats.push('exotic');
  let g1, g2, rock, peak, sand, liq, liqDeep, atmo, glow = null, flora;
  const H = (a, b) => a + r() * (b - a);
  switch (t) {
    case 'jar': case 'ter': case 'oce': {
      const gh = ex ? pickOf(r, [290, 320, 200, 30, 0]) + H(-12, 12) : H(70, 150) + (t === 'jar' ? 0 : H(-25, 10)), sat = H(.35, .6);
      g1 = hsl(gh, sat, H(.26, .36)); g2 = hsl(gh + H(-25, 25), sat * .9, H(.3, .42)); rock = hsl(H(15, 40), H(.08, .22), H(.32, .42)); peak = hsl(210, .15, .93); sand = hsl(H(35, 50), .35, H(.66, .76));
      const wh = ex ? pickOf(r, [280, 150, 330, 175]) : H(195, 225); liq = hsl(wh, H(.5, .7), H(.38, .46)); liqDeep = hsl(wh + 8, .7, .14); atmo = hsl(ex ? gh : H(200, 215), .65, .66); flora = hsl(gh, .5, .55); break;
    }
    case 'des': { const dh = ex ? pickOf(r, [0, 340, 200]) : H(18, 42); g1 = hsl(dh, H(.45, .65), H(.5, .6)); g2 = hsl(dh + H(-12, 12), .5, H(.4, .5)); rock = hsl(dh - 8, .45, .3); peak = hsl(dh, .25, .78); sand = hsl(dh + 5, .45, .72); atmo = hsl(dh + 10, .6, .68); flora = hsl(dh + 60, .4, .5); break; }
    case 'gla': { const ih = ex ? pickOf(r, [170, 300, 330]) : H(195, 215); g1 = hsl(ih, H(.15, .35), .88); g2 = hsl(ih + 10, .3, .78); rock = hsl(ih + 20, .12, .45); peak = [1, 1, 1]; sand = hsl(ih, .25, .82); liq = hsl(ih, .45, .7); liqDeep = hsl(ih + 10, .5, .45); atmo = hsl(ih, .55, .8); flora = hsl(ih, .6, .6); break; }
    case 'vol': { const blue = ex; g1 = hsl(H(0, 20), .15, H(.1, .15)); g2 = hsl(H(10, 25), .2, .18); rock = hsl(15, .12, .22); peak = hsl(20, .1, .35); sand = hsl(15, .2, .2); glow = blue ? hsl(195, .95, .55) : hsl(H(10, 28), 1, .55); liq = glow; liqDeep = blue ? hsl(220, .9, .35) : hsl(5, .95, .4); atmo = blue ? hsl(200, .7, .6) : hsl(H(10, 25), .8, .55); flora = glow; break; }
    case 'tox': { const th = ex ? pickOf(r, [280, 310]) : H(60, 95); g1 = hsl(th, .5, .35); g2 = hsl(th + 20, .45, .42); rock = hsl(th - 20, .3, .25); peak = hsl(th, .3, .55); sand = hsl(th + 10, .5, .55); liq = hsl(th + 40, .8, .45); liqDeep = hsl(th + 50, .8, .2); atmo = hsl(th, .7, .6); flora = hsl(th + 60, .6, .55); break; }
    case 'ast': { const ah = ex ? pickOf(r, [200, 280, 0]) : H(20, 40); g1 = hsl(ah, H(.05, .2), H(.33, .45)); g2 = hsl(ah, .1, .26); rock = hsl(ah, .08, .22); peak = hsl(ah, .1, .55); sand = g1; atmo = null; flora = g1; break; }
    default: { g1 = hsl(H(20, 40), .5, .65); g2 = hsl(H(10, 30), .5, .5); rock = g2; peak = g1; sand = g1; atmo = hsl(35, .6, .7); flora = g1; }
  }
  // curiosités : environ une planète sur deux en a au moins une
  const roll = (k, pr) => { if (r() < pr) feats.push(k); };
  roll('rings', t === 'gaz' ? .55 : .14); if (t !== 'gaz') { roll('titans', t === 'ast' ? .05 : .16); roll('moon', .16); roll('floating', .08); roll('crystals', t === 'gla' || t === 'des' ? .2 : .1); }
  if (atmo && t !== 'gaz') roll('aurora', t === 'gla' ? .45 : .14);
  if (['jar', 'ter', 'oce', 'tox'].includes(t)) roll('biolum', .14);
  const crystal = hsl(pickOf(r, [190, 280, 320, 150, 45]), .9, .62), aur = hsl(pickOf(r, [130, 160, 290, 320]), .9, .6);
  // biome dominant : décide de la flore (forêt, automne, taïga, tropiques, désert, neige, terres mortes, extraterrestre)
  const BI = {jar: [['forest', .6], ['autumn', .2], ['boreal', .2]], ter: [['forest', .35], ['autumn', .2], ['boreal', .2], ['desert', .12], ['dead', .13]], oce: [['tropical', 1]], des: [['desert', 1]], gla: [['snow', 1]], tox: [['alien', 1]], vol: [['dead', 1]], ast: [['none', 1]], gaz: [['none', 1]]}[t] || [['forest', 1]];
  let biome = BI[0][0]; { let x = r(); for (const [b, w] of BI) { if ((x -= w) <= 0) { biome = b; break; } } } if (ex && biome !== 'none') biome = 'alien';
  L = {biome, g1, g2, rock, peak, sand, liq, liqDeep, atmo, glow, flora, crystal, aur, feats, ringTilt: H(-.5, .5), ringHue: H(0, 360), moonA: H(0, 6.28), seed: Math.floor(r() * 1e9)};
  if (LOOK.size > 60) LOOK.delete(LOOK.keys().next().value);
  LOOK.set(key, L); return L;
}
function pickOf(r, arr) { return arr[Math.floor(r() * arr.length)]; }

// ---------- peuplement organique : village principal, hameaux annexes, rues et routes ----------
// Tout est déterministe (graine). La population décide combien de maisons / hameaux sont visibles.
const SETTLE = new Map();
export function settlementPlan(p) {
  const key = `${p.id}:${p.seed}:${p.type}:${(p.site || []).join()}`; let S = SETTLE.get(key); if (S) return S;
  const g = gen(p), plan = cityPlan(p), site = plan.site, deps = depositSites(p, p.res0 ? p.res0.C : 0);
  let s = (p.seed * 48271 + 11) >>> 0 || 5; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const slots = Object.values(plan.slots).map(c => c.d), placed = [];
  const okAt = (d, minH = .026) => {
    if (g.T.gas || angle(d, site) < .07) return false; const i = g.info(...d); if (!i.land || slopeAt(g, d) > 1.6) return false;
    if (slots.some(q => angle(q, d) < .075) || deps.some(q => angle(q.d, d) < .07) || plazas.some(q => angle(q.d, d) < q.r + .014)) return false;
    return !placed.some(q => angle(q, d) < minH);
  };
  // places publiques successives (débloquées par le Centre administratif) : emplacements réservés dès la fondation,
  // de plus en plus grandes, sur un terrain plat, reliées au feu de camp par une allée
  const PLAZA = [{r: .085, unlock: 1}, {r: .1, unlock: 4}, {r: .12, unlock: 7}], plazas = [], ph0 = rnd() * 6.283;
  for (const P of PLAZA) {
    let best = null, bestS = 1e9;
    for (const dist of [.16, .19, .23, .27, .32, .38, .45]) { for (let k = 0; k < 24; k++) {
      const th = ph0 + k * .2618 + dist * 7, d = offset(site, Math.cos(th) * dist, Math.sin(th) * dist), i = g.info(...d);
      if (!i.land || slots.some(q => angle(q, d) < P.r + .04) || deps.some(q => angle(q.d, d) < P.r + .04) || plazas.some(q => angle(q.d, d) < q.r + P.r + .03)) continue;
      // terrain le plus plat possible, entièrement émergé, et pas trop loin du feu de camp
      let wet = 0, sl = slopeAt(g, d); for (let j = 0; j < 6; j++) { const e = offset(d, Math.cos(j * 1.047) * P.r, Math.sin(j * 1.047) * P.r); if (!g.info(...e).land) wet++; else sl = Math.max(sl, slopeAt(g, e) * .6); }
      if (wet > 1) continue;
      let sea = 0; for (let j = 1; j < 8; j++) { const t = j / 8; if (!g.info(...norm([site[0] * (1 - t) + d[0] * t, site[1] * (1 - t) + d[1] * t, site[2] * (1 - t) + d[2] * t])).land) sea++; }
      if (sea > 1) continue; // l'allée ne traverse pas la mer
      const sc = sl + wet * 1.5 + dist * 2.5;
      if (sc < bestS) { bestS = sc; best = {d, r: P.r, unlock: P.unlock, dist}; }
    } if (best && bestS < 1.6 + best.dist * 2.5) break; }
    if (best) { const road = [], n = Math.ceil(best.dist / .02), d = best.d; for (let k2 = 0; k2 <= n; k2++) { const t = k2 / n; road.push(norm([site[0] * (1 - t) + d[0] * t, site[1] * (1 - t) + d[1] * t, site[2] * (1 - t) + d[2] * t])); } best.road = road; plazas.push(best); }
  }
  // un village : des rues qui serpentent depuis le centre, des maisons de part et d'autre
  const village = (center, nStreets, maxSteps, extra, r0 = 0) => {
    const houses = [], streets = []; const {E, N} = tangent(center);
    const grow = (start, dir, steps, depth) => {
      const line = [start]; let cur = start, th = dir;
      for (let k = 0; k < steps; k++) {
        th += (rnd() - .5) * .45;
        const st = .03; let nx = null;
        for (const turn of [0, .8, -.8, 1.6, -1.6]) { const q = offset(cur, Math.cos(th + turn) * st, Math.sin(th + turn) * st); if (g.info(...q).land && slopeAt(g, q) < 2.6) { nx = q; th += turn; break; } }
        if (!nx) break;
        // tangente de la rue dans le repère du monde (pour orienter les maisons)
        const t = norm([nx[0] - cur[0], nx[1] - cur[1], nx[2] - cur[2]]); cur = nx; line.push(cur);
        for (const side of [-1, 1]) {
          const {E: e2, N: n2} = tangent(cur), px = cross(cur, t), hd = norm([cur[0] + px[0] * side * .021 + (rnd() - .5) * .005, cur[1] + px[1] * side * .021 + (rnd() - .5) * .005, cur[2] + px[2] * side * .021 + (rnd() - .5) * .005]);
          if (rnd() < .9 && okAt(hd)) { placed.push(hd); houses.push({d: hd, t, o: angle(center, hd) + rnd() * .03, street: streets.length, step: k + 1}); }
        }
        if (depth < 2 && k > 2 && rnd() < .16) grow(cur, th + (rnd() < .5 ? 1 : -1) * (1 + rnd() * .5), Math.floor(steps * .6), depth + 1);
      }
      if (line.length > 1) streets.push(line);
    };
    const a0 = rnd() * 6.283;
    for (let k = 0; k < nStreets; k++) { const th = a0 + k / nStreets * 6.283 + (rnd() - .5) * .6; grow(r0 ? offset(center, Math.cos(th) * r0, Math.sin(th) * r0) : center, th, maxSteps, 0); }
    for (const c of extra || []) for (let k = 0; k < 2; k++) grow(c, rnd() * 6.283, Math.floor(maxSteps / 2), 1);
    houses.sort((a, b) => a.o - b.o);
    return {center, houses, streets};
  };
  const main = village(site, 6 + Math.floor(rnd() * 2), 14, slots, .065);
  // hameaux annexes : terrain plat, si possible côtier, reliés au village par une route praticable
  const annexes = [], cands = [];
  for (const d of fib()) {
    const a = angle(site, d); if (a < .32 || a > 1.05) continue; const i = g.info(...d); if (!i.land || slopeAt(g, d) > 1.1) continue;
    if (deps.some(q => angle(q.d, d) < .12)) continue;
    const road = []; let land = 0; const n = Math.ceil(a / .018);
    for (let k = 0; k <= n; k++) { const t = k / n, q = norm([site[0] * (1 - t) + d[0] * t, site[1] * (1 - t) + d[1] * t, site[2] * (1 - t) + d[2] * t]); road.push(q); if (g.info(...q).land) land++; }
    cands.push({d, road, land: land / road.length, score: (coastal(g, d, .06) ? 1 : 0) + (1 - slopeAt(g, d)) * .5 + rnd() * .4 - a * .6});
  }
  cands.sort((a, b) => b.score - a.score);
  // jusqu'à 7 hameaux qui deviennent des bourgs ; chacun est relié par une route au village ou au hameau le plus proche
  const roadTo = (a, b) => { const n = Math.ceil(angle(a, b) / .018), r = []; let land = 0; for (let k = 0; k <= n; k++) { const t = k / n, q = norm([a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t]); r.push(q); if (g.info(...q).land) land++; } return {r, ok: land / r.length}; };
  for (const c of cands) {
    if (annexes.length >= 7) break; if (annexes.some(o => angle(o.center, c.d) < .28)) continue;
    let from = site, best = c.land >= .85 ? c.road : null, bd = best ? angle(site, c.d) : 9;
    for (const o of annexes) { const dd = angle(o.center, c.d); if (dd < bd) { const t = roadTo(o.center, c.d); if (t.ok >= .85) { best = t.r; bd = dd; from = o.center; } } }
    if (!best) continue;
    const v = village(c.d, 2 + Math.floor(rnd() * 2) + (annexes.length >= 3 ? 1 : 0), 7 + annexes.length); if (v.houses.length < 6) continue;
    v.road = best; annexes.push(v);
  }
  annexes.forEach((v, i) => { v.unlock = 3 + i * 3.2; });
  S = {main, annexes, plazas};
  if (SETTLE.size > 10) SETTLE.delete(SETTLE.keys().next().value);
  SETTLE.set(key, S); return S;
}
// ce qui est visible pour une population donnée (en millions)
export function settlementView(p, pop) {
  const S = settlementPlan(p), out = {houses: [], streets: [], roads: []};
  const take = (v, n) => {
    const hs = v.houses.slice(0, Math.max(0, Math.min(v.houses.length, n))); out.houses.push(...hs);
    const reach = new Map(); for (const h of hs) reach.set(h.street, Math.max(reach.get(h.street) || 0, h.step));
    v.streets.forEach((line, i) => { const k = reach.get(i); if (k) out.streets.push(line.slice(0, k + 1)); });
  };
  take(S.main, Math.round(pop < 1 ? 2 + pop * 1.7 : 3.7 + (pop - 1) * 5.5)); // quelques foyers au départ, puis le village s'étend
  for (const a of S.annexes) if (pop >= a.unlock) { take(a, Math.round(4 + (pop - a.unlock) * 4)); out.roads.push(a.road); }
  for (const pl of S.plazas) if (((p.b && p.b.gov) || 0) >= pl.unlock) out.streets.push(pl.road);
  return out;
}

// ---------- espèce indigène : chaque planète a ses habitants (forme, démarche, appendices) ----------
// Purement descriptif et déterministe : planet.js en tire une géométrie de quelques dizaines de triangles.
const pickW = (r, opts) => { let t = r() * opts.reduce((a, o) => a + o[1], 0); for (const o of opts) if ((t -= o[1]) <= 0) return o[0]; return opts[0][0]; };
export function speciesOf(p) {
  const r = srng((p.seed * 2654435761 + 977) >>> 0); r(); r();
  const legs = pickW(r, [[2, 38], [0, 20], [4, 16], [6, 12], [3, 10]]);
  const gait = legs === 0 ? (r() < .6 ? 'hover' : 'slug') : legs === 2 ? (r() < .28 ? 'hop' : 'walk') : 'scuttle';
  const flat = legs >= 4 || gait === 'slug'; // corps horizontal
  const body = flat ? pickW(r, [['orb', 3], ['box', 2], ['drop', 2]]) : pickW(r, [['drop', 3], ['orb', 3], ['box', 2], ['cone', 2], ['tall', 2]]);
  const head = pickW(r, [['round', 4], ['big', 2], ['flat', 2], ['cone', 2], ['stalk', 1.5], ['none', flat ? 1 : 2]]);
  const eyes = pickW(r, [[2, 5], [1, 3], [3, 2]]);
  const arms = legs === 2 || (legs === 0 && gait === 'hover') ? pickW(r, [[0, 4], [2, 5], [4, 1]]) : 0;
  const extras = []; const pool = [['antennae', 4], ['horns', 3], ['crest', 2], ['ears', 2], ['tail', flat ? 3 : 1.5], ['orb', 1.2], [null, 3]];
  for (let i = 0, n = r() < .35 ? 2 : 1; i < n; i++) { const e = pickW(r, pool); if (e && !extras.includes(e)) extras.push(e); }
  const s = {legs, gait, flat, body, head, eyes, arms, extras,
    bodyH: .024 + r() * .02, bodyW: .75 + r() * .55, legLen: legs ? .016 + r() * .022 : 0, hue: (r() - .5) * .08, size: .85 + r() * .4};
  const L = {0: gait === 'hover' ? 'flottants' : 'rampants', 2: gait === 'hop' ? 'sauteurs' : 'bipèdes', 3: 'tripodes', 4: 'quadrupèdes', 6: 'hexapodes'}[legs];
  const E = {antennae: 'à antennes', horns: 'cornus', crest: 'à crête', ears: 'à grandes oreilles', tail: 'à queue', orb: 'à orbe flottant'};
  const adj = [L, head === 'big' ? 'macrocéphales' : null, eyes === 1 ? 'cyclopes' : null, extras.includes('horns') ? 'cornus' : null].filter(Boolean);
  const cmp = [head === 'stalk' ? 'à long cou' : null, eyes === 3 ? 'à trois yeux' : null, arms === 4 ? 'à quatre bras' : null, ...extras.filter(e => e !== 'horns').map(e => E[e])].filter(Boolean).slice(0, 3);
  const nm = adj.join(' ') + (cmp.length ? ' ' + (cmp.length > 1 ? cmp.slice(0, -1).join(', ') + ' et ' + cmp.at(-1) : cmp[0]) : '');
  s.name = nm[0].toUpperCase() + nm.slice(1);
  s.key = [legs, gait, body, head, eyes, arms, extras.join('+'), s.bodyH.toFixed(3), s.bodyW.toFixed(2), s.legLen.toFixed(3), s.size.toFixed(2)].join('|');
  return s;
}
