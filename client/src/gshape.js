// ===== Morphologie de la galaxie : partagée par la génération (state.js) et l'affichage (galaxy.js) =====
// Chaque univers a sa propre galaxie, tirée de G.gseed : nombre de bras, angles irréguliers, bras plus ou moins longs,
// barre centrale, embranchements, amas de formation d'étoiles et ondulations. Tout est exprimé pour un rayon de 430
// (l'appelant multiplie par K = R / 430).

function srng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pickW = (r, opts) => { let t = r() * opts.reduce((a, o) => a + o[1], 0); for (const o of opts) if ((t -= o[1]) <= 0) return o[0]; return opts[0][0]; };

const CACHE = new Map();
export function galaxyShape(seed) {
  if (seed == null) return legacyShape();
  if (CACHE.has(seed)) return CACHE.get(seed);
  const r = srng(seed * 2654435761 + 17), R = (a, b) => a + (b - a) * r();
  const n = pickW(r, [[2, 3], [3, 3], [4, 3], [5, 1]]), base = R(0, 6.283), pitch = R(.0085, .0128);
  // bras : angles de départ irréguliers, longueur, largeur et densité propres
  const arms = Array.from({length: n}, (_, i) => ({
    ph: base + i * 6.283 / n + R(-.38, .38), pitch: pitch * R(.86, 1.16), w: R(.1, .22), rmax: R(300, 470), k: R(.55, 1.25), r0: R(18, 60)
  }));
  // ondulations lentes le long des bras : la galaxie n'est jamais parfaitement régulière
  const warp = Array.from({length: 3}, () => ({a: R(.05, .16), f: R(.006, .02), ph: R(0, 6.283), s: R(.6, 2.2)}));
  const bar = r() < .4 ? {len: R(55, 105), ang: R(0, 3.14), w: R(10, 18)} : null;
  // embranchements : une branche part d'un bras et s'enroule plus vite
  const spurs = [];
  arms.forEach((a, i) => { const ns = pickW(r, [[0, 3], [1, 3], [2, 1]]); for (let j = 0; j < ns; j++) spurs.push({arm: i, r0: R(110, a.rmax - 80), len: R(50, 130), dir: r() < .5 ? -1 : 1, w: R(.06, .12)}); });
  const S = {seed, arms, warp, bar, spurs};
  // amas de formation d'étoiles : disséminés le long des bras, de taille et d'éclat variés
  S.clumps = Array.from({length: Math.round(R(10, 22))}, () => {
    const i = Math.floor(r() * n), a = arms[i], rr = R(70, a.rmax - 10), ang = armAngle(S, i, rr) + R(-.12, .12) * (1 - rr / 700);
    return {x: Math.cos(ang) * rr, z: Math.sin(ang) * rr, r: rr, rad: R(10, 38), k: R(.4, 1.4), hue: r()};
  });
  CACHE.set(seed, S); return S;
}
// ancienne galaxie (univers créés avant la morphologie) : 4 bras réguliers
function legacyShape() {
  if (CACHE.has('legacy')) return CACHE.get('legacy');
  const S = {seed: 0, arms: [0, 1, 2, 3].map(i => ({ph: i * Math.PI / 2, pitch: .0105, w: .16, rmax: 470, k: 1, r0: 30})), warp: [], bar: null, spurs: [], clumps: []};
  CACHE.set('legacy', S); return S;
}
export function armAngle(S, i, r) {
  const a = S.arms[i]; let w = 0; for (const q of S.warp) w += q.a * Math.sin(r * q.f + q.ph + i * q.s);
  return a.ph + r * a.pitch + w;
}
// tirage d'une position selon la densité de la galaxie ; rnd() dans [0,1[, gauss() normale centrée réduite
// kind : 'star' (étoiles et systèmes), 'arm' (le long d'un bras), 'clump' (amas), 'field' (entre les bras)
export function sample(S, rnd, gauss, kind = 'star') {
  if (kind === 'star') {
    const u = rnd();
    kind = u < .66 ? 'arm' : u < .8 && S.clumps.length ? 'clump' : u < .88 && S.spurs.length ? 'spur' : u < .92 && S.bar ? 'bar' : 'field';
  }
  if (kind === 'clump' && S.clumps.length) {
    const tot = S.clumps.reduce((a, c) => a + c.k, 0); let t = rnd() * tot, c = S.clumps[0]; for (const q of S.clumps) if ((t -= q.k) <= 0) { c = q; break; }
    return {x: c.x + gauss() * c.rad * .55, z: c.z + gauss() * c.rad * .55, kind};
  }
  if (kind === 'spur' && S.spurs.length) {
    const sp = S.spurs[Math.floor(rnd() * S.spurs.length)], a = S.arms[sp.arm], t = rnd(), r = sp.r0 + t * sp.len;
    const ang = armAngle(S, sp.arm, sp.r0) + (r - sp.r0) * a.pitch * (sp.dir > 0 ? 2.1 : .2) + sp.dir * t * .35 + gauss() * sp.w;
    return {x: Math.cos(ang) * r + gauss() * 5, z: Math.sin(ang) * r + gauss() * 5, kind};
  }
  if (kind === 'bar' && S.bar) {
    const t = (rnd() * 2 - 1) * S.bar.len, w = gauss() * S.bar.w;
    return {x: Math.cos(S.bar.ang) * t - Math.sin(S.bar.ang) * w, z: Math.sin(S.bar.ang) * t + Math.cos(S.bar.ang) * w, kind};
  }
  if (kind === 'field') { const r = Math.sqrt(rnd()) * 500 + 15, a = rnd() * 6.283; return {x: Math.cos(a) * r, z: Math.sin(a) * r, kind}; }
  // bras, choisi selon sa densité
  const tot = S.arms.reduce((a, b) => a + b.k, 0); let t = rnd() * tot, i = 0; for (; i < S.arms.length - 1; i++) if ((t -= S.arms[i].k) <= 0) break;
  const a = S.arms[i], r = Math.pow(rnd(), .85) * (a.rmax - a.r0) + a.r0, fade = 1.25 - r / 600;
  const ang = armAngle(S, i, r) + gauss() * a.w * fade;
  return {x: Math.cos(ang) * r + gauss() * 7, z: Math.sin(ang) * r + gauss() * 7, kind: 'arm', arm: i};
}
