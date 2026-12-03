// ===== État du monde, formules, génération, sauvegarde =====
import {PT, STARS, BLD, PROJ, TECH, SHIP, SK, ZT, ARTS, AIS, SYL1, SYL2, ROMAN, LOAD, GSIZES, AI_LEVELS, AI_MAX, DOCS, PSEUDOS, MINE_UP} from './data.js';
import {depositSites, colonySite, wealthOf} from './terrain.js';
import {galaxyShape, sample} from './gshape.js';
const gaussR = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * v); };

export const st = {G: null};
export const SAVE_KEY = 'cosmicreign-v3';
export const ECO = 3;          // multiplicateur global d'économie (équilibrage)
export const H = 3600;

// ---------- utilitaires ----------
export const rnd = (a, b) => a + Math.random() * (b - a);
export const ri = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wpick = (obj, wk = 'w') => { const e = Object.entries(obj); let s = 0; for (const [, v] of e) s += v[wk]; let r = Math.random() * s; for (const [k, v] of e) { r -= v[wk]; if (r <= 0) return k; } return e[0][0]; };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const fmt = n => { n = Math.floor(n); if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k'; return String(n); };
export const dur = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h} h ${String(m).padStart(2, '0')}` : m ? `${m} min ${String(x).padStart(2, '0')}` : `${x} s`; };
export const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// bus d'événements entre modules
const L = {};
export const bus = {on: (e, f) => (L[e] = L[e] || []).push(f), emit: (e, ...a) => (L[e] || []).forEach(f => f(...a))};

// ---------- accès ----------
export const F = id => st.G.factions[id];
export const P = id => st.G.planets[id];
export const SY = id => st.G.systems[id];
export const Z = id => st.G.zones[id];
export const majors = () => Object.values(st.G.factions).filter(f => !f.npc);
export const zero = () => Object.fromEntries(SK.map(k => [k, 0]));
export const shipCount = sh => SK.reduce((a, k) => a + (sh[k] || 0), 0);
export const milPow = sh => (sh.chs || 0) * 6 + (sh.fre || 0) * 22 + (sh.cro || 0) * 67 + (sh.cui || 0) * 205;
export const addShips = (a, b) => { for (const k of SK) a[k] = (a[k] || 0) + (b[k] || 0); return a; };

let ownCache = {v: -1, g: null, m: {}};
export function owned(fid) {
  const G = st.G;
  if (ownCache.v !== G.ov || ownCache.g !== G) { ownCache = {v: G.ov, g: G, m: {}}; for (const p of G.planets) if (p.owner) (ownCache.m[p.owner] = ownCache.m[p.owner] || []).push(p); }
  return ownCache.m[fid] || [];
}
export function touchOwnership() { st.G.ov++; st.G.dirty = true; }
export function setOwner(p, fid) {
  p.owner = fid; touchOwnership();
  if (fid && !p.site) p.site = colonySite(p).map(v => Math.round(v * 1e5) / 1e5);
  const s = SY(p.sys), cnt = {};
  for (const id of s.planets) { const o = P(id).owner; if (o) cnt[o] = (cnt[o] || 0) + 1; }
  let best = null, bn = 0; for (const k in cnt) if (cnt[k] > bn) { bn = cnt[k]; best = k; }
  s.owner = best;
}

// ---------- bonus ----------
export function art(f, k) { let v = 0; for (const a of f.arts) if (ARTS[a].k === k) v += ARTS[a].v; return v; }
// projets d'alliance : clé de la paire, projets achevés et actifs (l'alliance doit tenir)
export const allyKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
export const allyProj = (a, b) => ((st.G.apj || {})[allyKey(a, b)]) || {};
export const allyActive = (a, b, k) => { const A = st.G.factions[a]; return !!A && A.rel && A.rel[b] === 'alliance' && !!(allyProj(a, b)[k] || {}).done; };
export function tradeBonus(f) { if (!f || !f.rel || !st.G.apj) return 0; let n = 0; for (const o in f.rel) if (allyActive(f.id, o, 'route')) n++; return Math.min(.18, .06 * n); }
export function resMult(f, r) {
  let m = 1;
  if (r === 'S') { m *= 1 + art(f, 'S'); if (f.doc === 'sci') m *= 1.2; }
  else { m *= 1 + .08 * f.tech.ind + art(f, r); if (f.doc === 'ind') m *= 1.15; }
  if (f.ai && f.lvl) m *= AI_LEVELS[f.lvl].eco; // difficulté de l'IA
  if (r !== 'S') m *= 1 + tradeBonus(f);
  return m;
}
export const atkM = f => (1 + .1 * f.tech.arm + art(f, 'atk')) * (f.doc === 'mil' ? 1.1 : 1) * (st.G && f.rebelUntil > st.G.t ? 2 : 1); // rage de reconquête
export const hpM = f => (1 + .1 * f.tech.bli + art(f, 'hp')) * (st.G && f.rebelUntil > st.G.t ? 2 : 1); // rage de reconquête
export const spdM = f => (1 + .15 * f.tech.pro + art(f, 'spd')) * (f.doc === 'exp' ? 1.2 : 1);
export const range = (f, p) => f.tech.pro < 1 ? 0 : (50 + 35 * f.tech.pro) * (1 + art(f, 'rng')) * (f.doc === 'exp' ? 1.2 : 1) * (p && p.proj && p.proj.gate ? 1.5 : 1);
export const colonyCap = f => { const c = f.capital != null ? P(f.capital) : null; return 3 + f.tech.adm + (c && c.owner === f.id ? (c.b.gov || 0) : 0) + art(f, 'cap'); };

// ---------- planètes ----------
export const habOf = p => PT[p.type].hab + (p.proj.terra ? .15 : 0);
export function popMax(p) {
  const f = p.owner ? F(p.owner) : null; const bio = f ? f.tech.bio : 0;
  // au départ : quelques abris autour du feu ; ce sont les Habitations qui font la place
  return ((.5 + .22 * p.size) * (.5 + habOf(p)) + 1.3 * (.6 + .5 * habOf(p)) * (p.b.hab || 0) + (p.proj.arc ? 3 : 0) + (p.proj.ark ? 4 : 0)) * (1 + .1 * bio) * (1 + (f ? art(f, 'pop') : 0));
}
// vivres : ce que la planète nourrit (en M d'habitants). La biosphère sauvage en fournit l'essentiel tant qu'elle est saine ;
// les Habitations (jardins hydroponiques) et la Station écologique en ajoutent.
export function foodOf(p) {
  const f = p.owner ? F(p.owner) : null, bio = f ? f.tech.bio : 0, v = clamp((p.vit ?? 100) / 100, 0, 1);
  const wild = (.42 + p.size * .13) * habOf(p) * (.15 + .85 * v); // cueillette et chasse : de quoi nourrir les premières familles
  return (wild + 1.25 * (.55 + .6 * habOf(p)) * (p.b.farm || 0) + 1.6 * (p.b.eco || 0)) * (1 + .1 * bio) * (p.proj.bios ? 1.2 : 1) * (p.proj.arc ? 1.15 : 1) * (p.proj.ark ? 1.25 : 1);
}
export function workers(p) { let w = 0; for (const k in p.b) w += (BLD[k].wk || 0) * p.b[k]; return w; }
// ---------- écologie et gisements ----------
export function ecoCap(p) { return ((3 + p.size * 2.2) * habOf(p) + 3 * (p.b.eco || 0)) * (p.proj.bios ? 1.3 : 1); }
export function ecoLoad(p) {
  let ind = 0; for (const k in p.b) ind += (LOAD[k] || 0) * p.b[k];
  if (p.proj.recy) ind *= .75;
  const scar = p.res0 && p.rsv.M < p.res0.M * .1 ? 3 : 0; // un sous-sol éventré pèse sur la biosphère
  return {pop: p.pop * .5, ind, scar, tot: p.pop * .5 + ind + scar};
}
export const depF = (p, k) => p.res0 ? clamp(p.rsv[k] / (p.res0[k] * .3), .05, 1) : 1;
export const vitProd = p => p.vit >= 40 ? 1 : p.vit >= 10 ? .5 + .5 * (p.vit - 10) / 30 : .5;
export const vitGrow = p => p.vit >= 50 ? 1 : Math.max(0, p.vit / 50);
// gisements visibles à la surface : placés selon la géologie (voir terrain.js)
export function depSites(p) { return depositSites(p, p.res0 ? p.res0.C : 0); }
const MU = (f, k) => (f && f.mu && f.mu[k]) || 0;
export const stamMs = f => MINE_UP.cd.v(MU(f, 'cd')) * 1000;              // un coup de pioche récupéré toutes les 5 s au départ
export const mineYieldK = f => MINE_UP.yld.v(MU(f, 'yld'));
export function stamMax(p) { const f = p.owner ? F(p.owner) : null; return MINE_UP.cap.v(MU(f, 'cap')) + Math.min(10, Math.floor(p.pop / 2)); }
// l'endurance se compte en temps d'univers (partagé par le serveur et le navigateur) : plus d'écart d'horloge entre les deux
export function stamTick(o, m, f) {
  const g = st.G, now = g.t; if (o.stam == null || !(o.stamAt <= now + 1) || o.stamAt > 1e11) { o.stam = m; o.stamAt = now; }
  return Math.max(0, Math.min(m, o.stam + (now - o.stamAt) / (g.speed || 1) / (stamMs(f) / 1000)));
}
export function stamNow(p) { return stamTick(p, stamMax(p), p.owner ? F(p.owner) : null); }
export const STAM_MS = 5000;

export function planetRates(p) {
  const f = F(p.owner), Lv = k => p.b[k] || 0, ty = PT[p.type], star = STARS[SY(p.sys).star];
  const wk = workers(p), eff = (wk > 0 ? clamp(p.pop / wk, 0, 1) : 1) * (p.strike ? .5 : 1) * clamp(p.fed ?? 1, .4, 1); // grève : la moitié des ouvriers débrayent ; des habitants mal nourris travaillent moins
  const g = L => L * Math.pow(1.1, L), vp = vitProd(p);
  const mineM = 60 * g(Lv('mine')) * ty.rich.M * eff * (p.proj.deep ? 1.25 : 1) * depF(p, 'M');
  const rafC = 25 * g(Lv('raf')) * ty.rich.C * eff * (p.proj.lens ? 1.25 : 1) * depF(p, 'C');
  const r = {
    // sans Camp de récolteurs, les habitants ne rapportent presque rien : il faut miner soi-même
    M: (2 * p.pop + mineM + 22 * g(Lv('rec')) * ty.rich.M * eff) * vp,
    E: (5 * p.pop + 36 * g(Lv('cen')) * ty.rich.E * star.e * eff * (p.proj.grid ? 1.25 : 1) + 14 * g(Lv('rec')) * eff) * vp,
    C: (rafC + 3 * g(Lv('rec')) * ty.rich.C * eff) * vp,
    S: (3 * p.pop + (30 * g(Lv('lab')) + 8 * Lv('pro') + 8 * Lv('ars')) * eff) * (p.proj.univ ? 1.3 : 1) * vp
  };
  const m = ECO * resMult(f, 'M'), c = ECO * resMult(f, 'C');
  for (const k in r) r[k] *= ECO * resMult(f, k) * (p.proj.nexus && k !== 'S' ? 1.35 : 1);
  const draw = (p.proj.recy ? .7 : 1);
  return {r, wk, eff, draw: {M: mineM * vp * m * draw, C: rafC * vp * c * draw}};
}
export const qSlots = p => p.proj.plan ? 2 : 1;                       // chantiers simultanés
export const waitCap = f => (f && f.tech.log) || 0;                    // places de file d'attente (recherche Logistique)
export function bCost(p, k, lvl) { // coût du niveau lvl (≥1)
  const b = BLD[k], o = {}; for (const r in b.base) o[r] = Math.round(b.base[r] * Math.pow(b.g, lvl - 1)); return o;
}
export const bTime = (k, lvl) => BLD[k].t * Math.pow(BLD[k].tg, lvl - 1);
export function bReq(p, k) { // renvoie un texte si bloqué
  const b = BLD[k];
  if (b.cap && F(p.owner).capital !== p.id) return 'Capitale uniquement';
  if (b.req) for (const r in b.req) if ((p.b[r] || 0) < b.req[r]) return `Requiert ${BLD[r].n} ${b.req[r]}`;
  return null;
}
export function projReq(p, k) {
  const q = PROJ[k].req, f = F(p.owner);
  if (q.b) for (const r in q.b) if ((p.b[r] || 0) < q.b[r]) return `Requiert ${BLD[r].n} ${q.b[r]}`;
  if (q.t) for (const r in q.t) if (f.tech[r] < q.t[r]) return `Requiert ${TECH[r].n} ${q.t[r]}`;
  return null;
}
export function techCap(f, k) { let m = 0; for (const p of owned(f.id)) m = Math.max(m, p.b[TECH[k].bld] || 0); return m; }
export function techCost(k, lvl) { const t = TECH[k], o = {}; for (const r in t.base) o[r] = Math.round(t.base[r] * Math.pow(t.g, lvl - 1)); return o; }
export const techTime = (k, lvl) => TECH[k].t * Math.pow(1.6, lvl - 1);
export function shipCost(f, p, k) {
  const m = (f.doc === 'mil' && SHIP[k].atk ? .9 : 1) * (p && p.proj.elev ? .8 : 1), o = {};
  for (const r in SHIP[k].cost) o[r] = Math.round(SHIP[k].cost[r] * m); return o;
}
export function shipReq(f, p, k) {
  const s = SHIP[k];
  if ((p.b.cha || 0) < s.cha) return `Chantier ${s.cha} requis`;
  for (const r in s.req) if (f.tech[r] < s.req[r]) return `${TECH[r].n} ${s.req[r]} requis`;
  return null;
}
export const canPay = (f, c) => Object.keys(c).every(r => (f.res[r] || 0) >= c[r]);
export const pay = (f, c) => { for (const r in c) f.res[r] -= c[r]; };
export const bioOk = (f, p) => PT[p.type].bio <= f.tech.bio;

// ---------- noms ----------
function genName(used) {
  for (let i = 0; i < 400; i++) {
    const n = pick(SYL1) + (Math.random() < .35 ? pick(SYL1).toLowerCase() : '') + pick(SYL2);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Sys-' + used.size;
}

export const embOf = f => f && f.emb ? f.emb : 1 + [...String(f && f.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 16;
export function newFaction(id, name, color, ai, doc) {
  return {id, name, color, ai, doc, npc: false, joined: !ai, st: 0, res: {M: 500, E: 350, C: 120, S: 0, X: 0}, mu: {cd: 0, yld: 0, cap: 0},
    tech: {pro: 0, ind: 0, bio: 0, adm: 0, arm: 0, bli: 0, log: 0}, rq: null, goals: {}, stats: {pve: 0, conq: 0, repel: 0, raids: 0, titan: 0, hits: 0}, capMoveT: -1e9, arts: [], rel: {}, att: {}, warT: {}, peaceT: {},
    vassalOf: null, trib: .15, capital: null, human: !ai, log: [], offers: [], joinT: 0, rate: {M: 0, E: 0, C: 0, S: 0}, up: 0, short: false,
    aiT: rnd(0, 20), dipT: rnd(60, 300), tgt: null, lastOffer: 0, intel: {}, emb: 1 + Math.floor(Math.random() * 16)};
}

// ---------- génération de l'univers ----------
// liste d'empires IA demandée à la création d'un univers : nettoyée et bornée (partagé client / serveur)
export function sanitizeAis(list, size = 'large') {
  if (!Array.isArray(list)) return null;
  const max = AI_MAX[size] || AI_MAX.large, used = new Set();
  return list.slice(0, max).map((a, i) => {
    const d = AIS[i % AIS.length], o = a && typeof a === 'object' ? a : {};
    let name = String(o.name || '').replace(/[<>]/g, '').trim().slice(0, 28) || d.name; while (used.has(name)) name += ' II'; used.add(name);
    return {name, color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : d.color, doc: DOCS[o.doc] ? o.doc : null, lvl: AI_LEVELS[o.lvl] ? o.lvl : 'normal'};
  });
}
export function generate(speed, size = 'large', ais = null) {
  const GS = GSIZES[size] || GSIZES.large, K = GS.R / 430, N = GS.sys, sys = [], used = new Set();
  // la forme de la galaxie (bras irréguliers, amas, barre, embranchements) est propre à chaque univers
  const gseed = ri(1, 1e9), SH = galaxyShape(gseed);
  let tries = 0;
  while (sys.length < N && tries < 60000) {
    tries++;
    const q = sample(SH, Math.random, gaussR), rr = Math.hypot(q.x, q.z); if (rr < 28 || rr > 485) continue;
    const x = q.x * K, z = q.z * K, minD = q.kind === 'clump' ? rnd(13, 19) : rnd(17, 34); // espacements inégaux : paires serrées et étoiles isolées
    if (sys.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < minD * minD)) continue;
    sys.push({id: sys.length, name: genName(used), x, y: rnd(-1, 1) * (rr < 140 ? 34 : 24) * K * (1 - rr / 560), z, r: rr, star: +wpick(Object.fromEntries(STARS.map((s, i) => [i, s]))), planets: [], owner: null});
  }
  const planets = [];
  for (const s of sys) {
    const n = +wpick({1: {w: 10}, 2: {w: 20}, 3: {w: 28}, 4: {w: 22}, 5: {w: 12}, 6: {w: 8}});
    for (let i = 0; i < n; i++) {
      let type = wpick(PT);
      if (i >= 3 && Math.random() < .4) type = Math.random() < .6 ? 'gaz' : 'ast';
      planets.push({id: planets.length, sys: s.id, name: `${s.name} ${ROMAN[i]}`, orb: i, ang: rnd(0, 6.283), type, size: type === 'gaz' ? ri(4, 5) : type === 'ast' ? 2 : ri(1, 5),
        owner: null, pop: 0, b: {}, q: [], proj: {}, pq: null, yard: [], ships: zero(), shield: 0, seed: ri(1, 1e9), born: 0, vit: 100});
      const P_ = planets[planets.length - 1], sz = P_.size, rc = PT[type].rich;
      const W = type === 'gaz' ? 1 : wealthOf(P_).m; // sous-sol pauvre, ordinaire ou riche
      P_.res0 = {M: Math.round(90000 * sz * rc.M * W), C: Math.round(27000 * sz * rc.C * W)}; P_.rsv = {...P_.res0};
      s.planets.push(planets.length - 1);
    }
  }
  // zones PvE : plus on va vers le cœur, plus elles sont dangereuses
  const zones = [];
  tries = 0;
  while (zones.length < GS.zones && tries < 20000) {
    tries++;
    // points d'intérêt : surtout dans les amas et les nébuleuses, parfois entre les bras, jamais en grille
    const u = Math.random(), q = sample(SH, Math.random, gaussR, u < .45 ? 'clump' : u < .72 ? 'field' : 'arm');
    const r = Math.hypot(q.x, q.z); if (r < 20 || r > 490) continue;
    const x = q.x * K, z = q.z * K, sep = rnd(22, 62) * K;
    if (sys.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 20 * 20) || zones.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < sep * sep)) continue;
    const rn = r + rnd(-35, 35); // les paliers de danger suivent la distance au cœur, avec des exceptions
    let tier = rn > 320 ? (Math.random() < .75 ? 1 : 2) : rn > 220 ? (Math.random() < .6 ? 2 : 3) : rn > 120 ? (Math.random() < .55 ? 3 : 4) : (Math.random() < .5 ? 4 : 5);
    const zt = ZT[tier - 1];
    zones.push({id: zones.length, tier, name: zt.n, x, y: rnd(-6, 6), z, r, guards: {...zero(), ...zt.g}, cd: 0, sc: {}});
  }
  const G = {v: 3, metV: 1, gseed, speed, size: GSIZES[size] ? size : 'large', R: GS.R, t: 0, savedAt: Date.now(), systems: sys, planets, zones, fleets: [], factions: {}, log: [], nid: 1, ov: 0, dirty: true, joinT: 0, tut: 0, started: false};
  st.G = G;
  // IA : capitales éloignées les unes des autres
  const cand = sys.filter(s => s.r > 170 && s.r < 410), AIL = (sanitizeAis(ais, size) || AIS.slice(0, GS.ais).map(a => ({...a, lvl: 'normal'}))).map((a, i) => ({...a, id: 'a' + (i + 1)}));
  const caps = AIL.length ? [pick(cand)] : [];
  while (caps.length < AIL.length) {
    let best = null, bd = -1;
    for (const c of cand) { if (caps.includes(c)) continue; const d = Math.min(...caps.map(k => Math.hypot(k.x - c.x, k.z - c.z))); if (d > bd) { bd = d; best = c; } }
    if (!best) break; caps.push(best);
  }
  const docs = ['ind', 'sci', 'mil', 'exp', 'ind', 'mil', 'sci', 'exp'].sort(() => Math.random() - .5);
  AIL.forEach((a, i) => {
    const f = newFaction(a.id, a.name, a.color, true, a.doc || docs[i % docs.length]); f.lvl = a.lvl || 'normal'; f.pseudo = aiPseudo(G);
    f.st = Math.round(rnd(0, 4) * H); f.home = caps[i] ? P(caps[i].planets[0]).id : null;
    G.factions[a.id] = f;
  });
  G.factions.P = Object.assign(newFaction('P', 'Pirates', '#9aa3b5', false, 'none'), {npc: true, human: false});
  spawnMenaces(G, Math.max(1, Math.round(GS.zones / 10)));
  G.raids = [];
  G.preT = 4 * H; // l'univers existe depuis 4 h quand le joueur arrive
  return G;
}

// pseudo de joueur pour une IA (unique dans l'univers)
export function aiPseudo(G = st.G) {
  const used = new Set(Object.values(G.factions || {}).map(f => f.pseudo));
  const free = PSEUDOS.filter(p => !used.has(p)); return free.length ? pick(free) : pick(PSEUDOS) + ri(2, 99);
}
// menaces communes : quelques entités colossales, placées dans les régions habitées
export function spawnMenaces(G, n) {
  const K = (G.R || 430) / 430, zt = ZT[5];
  for (let k = 0, tries = 0; k < n && tries < 4000; tries++) {
    const s = pick(G.systems), a = rnd(0, 6.283), d = rnd(28, 45) * K, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
    if (G.systems.some(o => Math.hypot(o.x - x, o.z - z) < 18 * K) || G.zones.some(o => Math.hypot(o.x - x, o.z - z) < 40 * K)) continue;
    G.zones.push({id: G.zones.length, tier: 6, name: zt.n, x, y: rnd(-6, 6), z, r: Math.hypot(x, z), guards: {...zero(), ...zt.g}, cd: 0, sc: {}, hitT: 0}); k++;
  }
}
export function startEmpire(f, pid) {
  const p = P(pid), G = st.G;
  setOwner(p, f.id); f.capital = pid; f.joined = true;
  p.pop = .6; p.born = G.t; p.vit = Math.max(p.vit, 100); // humains et IA partent à égalité : quelques familles, aucun bâtiment
  p.b = {}; p.tur = 0; p.turL = 0;
  for (const o of majors()) if (o !== f) {
    f.rel[o.id] = o.rel[f.id] = 'paix';
    f.att[o.id] = rnd(-15, 20); o.att[f.id] = o.att[f.id] ?? rnd(-15, 20);
  }
}

// pourquoi une planète ne peut pas servir de monde natal (null si elle le peut) : il suffit d'un monde viable et vierge
export function startWhy(pid) {
  const p = P(pid); if (!p) return 'Planète inconnue.';
  if (p.owner) return 'Ce monde est déjà habité.';
  if (p.type === 'gaz') return 'Une géante gazeuse n’a pas de sol où bâtir.';
  if (p.type === 'ast') return 'Pas d’atmosphère : impossible d’y fonder une civilisation.';
  if (p.size < 3) return 'Trop petite pour accueillir une capitale (taille 3 minimum).';
  if ((p.vit ?? 100) < 30) return 'Monde dévasté par la guerre : il se régénère lentement.';
  return null;
}
// les risques d'un départ (affichés, sans l'interdire) : se lancer près d'un empire est un défi
export function startRisk(pid) {
  const G = st.G, p = P(pid), s = SY(p.sys), out = [];
  if (s.owner) out.push('système déjà occupé par un empire');
  const md = 75 * Math.max(.3, (G.R || 430) / 430);
  if (!G.systems.every(o => !o.owner || o === s || Math.hypot(o.x - s.x, o.z - s.z) > md)) out.push('un empire voisin tout proche');
  if (s.r <= 190) out.push('près du cœur, là où rôdent les menaces les plus dures');
  return out;
}
export const startOk = pid => !startWhy(pid);
// le monde accepte de nouvelles civilisations tant qu'une planète viable est encore vierge
export const worldOpen = () => st.G.planets.some(p => !startWhy(p.id));
export const freeWorlds = () => st.G.planets.filter(p => !startWhy(p.id)).length;
export function startCandidates() {
  const G = st.G, taken = G.systems.filter(s => s.owner);
  const ok = G.planets.filter(p => !p.owner && ['jar', 'ter', 'oce'].includes(p.type) && p.size >= 3 && !SY(p.sys).owner && !SY(p.sys).sta && SY(p.sys).r > 190
    && taken.every(s => Math.hypot(s.x - SY(p.sys).x, s.z - SY(p.sys).z) > 75 * Math.max(.3, (G.R || 430) / 430)));
  // plus de monde sûr : on suggère les mondes viables les moins risqués (le joueur tente sa chance)
  const pool = ok.length ? ok : G.planets.filter(p => !startWhy(p.id)).sort((a, b) => startRisk(a.id).length - startRisk(b.id).length || habOf(b) * b.size - habOf(a) * a.size).slice(0, 12);
  const out = []; if (!pool.length) return out;
  out.push(ok.length ? pick(pool) : pool[0]);
  while (out.length < 6) {
    let best = null, bd = -1;
    for (const c of pool) { if (out.includes(c)) continue; const d = Math.min(...out.map(k => d3(SY(k.sys), SY(c.sys)))); if (d > bd) { bd = d; best = c; } }
    if (!best || (ok.length && bd < 30)) break; out.push(best);
  }
  return out.map(p => p.id);
}

// journal : sans destinataire = nouvelles de la galaxie (tout le monde) ; avec fid = journal personnel d'un joueur
export function log(m, c = 'info', fid) {
  const G = st.G, e = {t: G.t, m, c, id: G.nid++};
  if (fid) { const f = G.factions[fid]; if (!f) return; (f.log = f.log || []).unshift(e); if (f.log.length > 80) f.log.length = 80; }
  else { G.log.unshift(e); if (G.log.length > 80) G.log.length = 80; }
  bus.emit('log');
}

export const LABF = {on: false}; // page labo : rien n'est sauvegardé
export function save() { const G = st.G; if (!G || !G.started || LABF.on) return; G.savedAt = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) {} }
export function loadSave() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
export function wipeSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
