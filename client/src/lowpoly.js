// Planète : sphère géodésique lissée, couleurs par sommet tirées de la palette de la planète (terrain.js → planetLook).
// Relief marqué mais doux ; peu de biomes par planète, des planètes très différentes entre elles.
import {gen, cityPlan, planetLook} from './terrain.js';

const DET = 60;                       // 20·61² ≈ 74 000 faces, sommets partagés (ombrage lisse)
const CACHE = new Map();
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const DISP_OF = p => p.type === 'ast' ? 1.9 : p.type === 'gaz' ? 0 : 1.5;

// hauteur (au-dessus du rayon) dans une direction, avec le plateau de la ville
export function reliefFn(p) {
  const g = gen(p), DISP = DISP_OF(p);
  const base = (x, y, z) => { if (g.T.gas) return 0; const h = g.height(x, y, z); return g.sea == null ? (h + .2) * DISP : Math.max(0, h - g.sea) * DISP; };
  if (!p.owner && !p.site) return base;
  const plan = cityPlan(p), s = plan.site; let core = .04;
  for (const k in plan.slots) { const d = plan.slots[k].d; core = Math.max(core, Math.acos(Math.min(1, d[0] * s[0] + d[1] * s[1] + d[2] * s[2]))); }
  core += .05; const H0 = Math.max(.03, base(...s));
  return (x, y, z) => {
    const b = base(x, y, z), a = Math.acos(Math.min(1, x * s[0] + y * s[1] + z * s[2]));
    if (a > core || (g.sea != null && b <= 0)) return b;
    return b + (H0 - b) * sstep(core, core * .55, a);
  };
}

// couleur d'un point de la surface : [r, g, b] (0-1), liquide (0-1), lueur (0-1)
function surfaceColor(p, g, L, x, y, z) {
  const T = g.T, jit = .96 + hash(x, y, z) * .08;
  if (T.gas) {
    const turb = g.fbm(g.n1, x, y, z, 3, 1.6) * .5, band = .5 + .5 * Math.sin(y * 7 + turb * 5);
    let c = mix(L.g1, L.g2, sstep(.2, .8, band)); c = mix(c, L.peak, sstep(.75, .95, .5 + .5 * Math.sin(y * 17 + turb * 9)) * .5);
    return [c.map(v => v * jit), 0, 0];
  }
  const i = g.info(x, y, z), lat = Math.abs(i.lat);
  if (!i.land) {
    const k = sstep(-.45, 0, i.h - g.sea), c = mix(L.liqDeep, L.liq, k);
    return [c, T.liq === 'glace' ? .4 : 1, T.liq === 'lave' ? .6 + k * .4 : 0];
  }
  const a = i.alt, variety = g.fbm(g.n3, x * .8 + 4, y * .8, z * .8, 2, 1) * .5 + .5;
  let c = mix(L.g1, L.g2, sstep(.38, .62, variety)), glow = 0;
  if (g.sea != null) c = mix(L.sand, c, sstep(.004, .07, a));                         // rivages
  const ridge = g.n2(x * 3, y * 3, z * 3) * .08;
  c = mix(c, L.rock, sstep(.28, .5, a + ridge));                                      // roche
  c = mix(c, L.peak, sstep(.62, .82, a + ridge * .5));                                  // sommets, neige
  if (['jar', 'ter', 'oce', 'des', 'tox'].includes(p.type)) c = mix(c, L.peak, sstep(1.3, 1.45, lat + variety * .1) * .9); // calottes
  if (T.liq === 'lave') { const cr = Math.abs(g.n2(x * 6, y * 6, z * 6)); if (a < .35) { const k = 1 - sstep(.012, .035, cr); c = mix(c, L.glow, k); glow = k * .8; } }
  return [c.map(v => v * jit), 0, glow];
}

export function planetGeometry(THREE, p, RP) {
  const key = `${p.id}:${p.seed}:${p.type}:${(p.site || []).join()}:${!!p.owner}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const g = gen(p), L = planetLook(p), rel = reliefFn(p);
  // icosphère indexée (fusion des sommets en double)
  const src = new THREE.IcosahedronGeometry(1, DET).attributes.position, map = new Map(), dirs = [], idx = new Uint32Array(src.count);
  for (let i = 0; i < src.count; i++) {
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i), k = Math.round(x * 4e4) * 1e10 + Math.round(y * 4e4) * 1e5 + Math.round(z * 4e4);
    let j = map.get(k); if (j === undefined) { j = dirs.length / 3; const l = Math.hypot(x, y, z); dirs.push(x / l, y / l, z / l); map.set(k, j); } idx[i] = j;
  }
  const n = dirs.length / 3, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), liq = new Float32Array(n), glow = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const x = dirs[v * 3], y = dirs[v * 3 + 1], z = dirs[v * 3 + 2], r = RP + rel(x, y, z);
    pos[v * 3] = x * r; pos[v * 3 + 1] = y * r; pos[v * 3 + 2] = z * r;
    const [c, lq, gl] = surfaceColor(p, g, L, x, y, z);
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2]; liq[v] = lq; glow[v] = gl;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aLiq', new THREE.BufferAttribute(liq, 1)); geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  // index spatial des triangles (par direction) pour poser les objets exactement sur la surface
  const GW = 128, GH = 64, grid = Array.from({length: GW * GH}, () => []), nt = idx.length / 3;
  const cell = (x, y, z) => { const lat = Math.asin(Math.max(-1, Math.min(1, y))), lon = Math.atan2(z, x); return Math.min(GH - 1, Math.floor((lat / Math.PI + .5) * GH)) * GW + Math.min(GW - 1, Math.floor((lon / (2 * Math.PI) + .5) * GW)); };
  for (let t = 0; t < nt; t++) { const seen = new Set(); for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; seen.add(cell(dirs[v * 3], dirs[v * 3 + 1], dirs[v * 3 + 2])); } for (const c of seen) grid[c].push(t); }
  const surf = d => {
    const [dx, dy, dz] = d, lat = Math.asin(Math.max(-1, Math.min(1, dy))), lon = Math.atan2(dz, dx);
    const gy = Math.floor((lat / Math.PI + .5) * GH), gx = Math.floor((lon / (2 * Math.PI) + .5) * GW);
    for (let ring = 0; ring < 3; ring++) for (let oy = -ring; oy <= ring; oy++) for (let ox = -ring; ox <= ring; ox++) {
      const yy = gy + oy; if (yy < 0 || yy >= GH) continue;
      for (const t of grid[yy * GW + ((gx + ox) % GW + GW) % GW]) {
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
        const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2], e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = -pos[a], ty = -pos[a + 1], tz = -pos[a + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-6 || u > 1 + 1e-6) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > 0) return tt;
      }
    }
    return RP + rel(dx, dy, dz);
  };
  const out = {geo, surf, look: L};
  if (CACHE.size > 4) { const k = CACHE.keys().next().value; CACHE.get(k).geo.dispose(); CACHE.delete(k); }
  CACHE.set(key, out); return out;
}
