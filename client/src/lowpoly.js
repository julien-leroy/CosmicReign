// Planète « low poly » : icosphère à facettes, une couleur par face, relief doux.
// Tout découle de la graine (terrain.js) ; le cœur de la ville est légèrement aplani.
import {gen, cityPlan, siteOf} from './terrain.js';
import {LIQ, GAS, landColor} from './paint.js';

const DET = 44;                       // subdivisions de l'icosaèdre : 20·45² ≈ 40 000 faces
const CACHE = new Map();
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

// hauteur (au-dessus du rayon) dans une direction, avec le plateau de la ville
export function reliefFn(p) {
  const g = gen(p), DISP = p.type === 'ast' ? 1.4 : .9;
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

export function planetGeometry(THREE, p, RP) {
  const key = `${p.id}:${p.seed}:${p.type}:${(p.site || []).join()}:${!!p.owner}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const g = gen(p), T = g.T, rel = reliefFn(p);
  const geo = new THREE.IcosahedronGeometry(1, DET); // non indexée : 3 sommets par face
  const pos = geo.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), liq = new Float32Array(n), glow = new Float32Array(n);
  const hc = new Map(), H = (x, y, z) => { const k = Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5); let v = hc.get(k); if (v === undefined) { v = rel(x, y, z); hc.set(k, v); } return v; };
  for (let f = 0; f < n; f += 3) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { const i = f + k, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), l = Math.hypot(x, y, z); const r = RP + H(x / l, y / l, z / l); pos.setXYZ(i, x / l * r, y / l * r, z / l * r); cx += x / l; cy += y / l; cz += z / l; }
    const l = Math.hypot(cx, cy, cz); cx /= l; cy /= l; cz /= l;
    let c, lq = 0, gl = 0; const jit = .97 + hash(cx, cy, cz) * .06;
    if (T.gas) { const turb = g.fbm(g.n1, cx, cy, cz, 3, 2) * .35, band = .5 + .5 * Math.sin(cy * 8 + turb * 6); c = GAS(Math.max(0, Math.min(1, band))); }
    else {
      const i = g.info(cx, cy, cz);
      if (!i.land) { c = LIQ[T.liq](i.h - g.sea); lq = T.liq === 'glace' ? .4 : 1; gl = T.liq === 'lave' ? 1 : 0; }
      else {
        c = landColor(p.type, i, hash(cy, cz, cx), T.dunes ? g.n3(cx * 5, cy * 5, cz * 5) : 0);
        if (T.liq === 'lave' && Math.abs(g.n2(cx * 7, cy * 7, cz * 7)) < .03 && i.alt < .35) { c = [255, 110, 30]; gl = .8; }
      }
    }
    for (let k = 0; k < 3; k++) { const i = f + k; col[i * 3] = c[0] / 255 * jit; col[i * 3 + 1] = c[1] / 255 * jit; col[i * 3 + 2] = c[2] / 255 * jit; liq[i] = lq; glow[i] = gl; }
  }
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLiq', new THREE.BufferAttribute(liq, 1));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  // index spatial des faces (par direction) pour poser les objets exactement sur les facettes
  const GW = 96, GH = 48, grid = Array.from({length: GW * GH}, () => []);
  const cell = (x, y, z) => { const lat = Math.asin(Math.max(-1, Math.min(1, y))), lon = Math.atan2(z, x); return Math.min(GH - 1, Math.floor((lat / Math.PI + .5) * GH)) * GW + Math.min(GW - 1, Math.floor((lon / (2 * Math.PI) + .5) * GW)); };
  for (let f = 0; f < n; f += 3) {
    const seen = new Set();
    for (let k = 0; k < 3; k++) { const i = f + k, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), l = Math.hypot(x, y, z); seen.add(cell(x / l, y / l, z / l)); }
    const x = (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)), y = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)), z = (pos.getZ(f) + pos.getZ(f + 1) + pos.getZ(f + 2)), l = Math.hypot(x, y, z); seen.add(cell(x / l, y / l, z / l));
    for (const c of seen) grid[c].push(f);
  }
  const A = pos.array;
  // distance au centre de la surface dans la direction d (intersection rayon / facette)
  const surf = d => {
    const [dx, dy, dz] = d, lat = Math.asin(Math.max(-1, Math.min(1, dy))), lon = Math.atan2(dz, dx);
    const gy = Math.floor((lat / Math.PI + .5) * GH), gx = Math.floor((lon / (2 * Math.PI) + .5) * GW);
    for (let ring = 0; ring < 3; ring++) for (let oy = -ring; oy <= ring; oy++) for (let ox = -ring; ox <= ring; ox++) {
      const yy = gy + oy; if (yy < 0 || yy >= GH) continue; const list = grid[yy * GW + ((gx + ox) % GW + GW) % GW];
      for (const f of list) {
        const a = f * 3, b = a + 3, c = a + 6;
        const e1x = A[b] - A[a], e1y = A[b + 1] - A[a + 1], e1z = A[b + 2] - A[a + 2], e2x = A[c] - A[a], e2y = A[c + 1] - A[a + 1], e2z = A[c + 2] - A[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = -A[a], ty = -A[a + 1], tz = -A[a + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-6 || u > 1 + 1e-6) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 0) return t;
      }
    }
    return RP + rel(dx, dy, dz);
  };
  const out = {geo, surf};
  if (CACHE.size > 4) { const k = CACHE.keys().next().value; CACHE.get(k).geo.dispose(); CACHE.delete(k); }
  CACHE.set(key, out); return out;
}
