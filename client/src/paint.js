// ===== Peinture d'une planète à partir du terrain (exécutée dans un worker) =====
// Produit : couleurs (RGBA), carte de relief (R = altitude, G = liquide, B = lueur de lave), nuages, et le relief du maillage.
import {gen} from './terrain.js';

const H2 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = stops => { const s = stops.map(([t, c]) => [t, H2(c)]); return x => { if (x <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (x <= s[i][0]) { const [t0, a] = s[i - 1], [t1, b] = s[i], k = (x - t0) / (t1 - t0); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; } return s[s.length - 1][1]; }; };
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const LIQ = {
  eau: ramp([[-.8, '#071d3f'], [-.3, '#0d3468'], [-.06, '#1d5c9e'], [0, '#3a86c2']]),
  glace: ramp([[-.8, '#9fbdd6'], [-.2, '#c4dbec'], [0, '#e2eef7']]),
  lave: ramp([[-.8, '#ff7a1a'], [-.1, '#ff4a12'], [0, '#ffb347']]),
  acide: ramp([[-.8, '#3d5212'], [-.2, '#6f8a1c'], [0, '#a6c23a']])
};
// couleur du sol selon le biome
export function landColor(type, i, fine, dune) {
  const a = i.alt, t = i.temp, m = i.moist;
  switch (type) {
    case 'jar': case 'ter': case 'oce': {
      const lush = type === 'jar' ? .15 : type === 'oce' ? .05 : 0;
      let c = a < .025 ? H2('#d8c99a') : m + lush > .58 ? mixc(H2('#2c6a34'), H2('#3f7f3a'), fine) : m + lush > .42 ? mixc(H2('#5f8f3f'), H2('#7a9a4a'), fine) : mixc(H2('#a39a62'), H2('#8a8456'), fine);
      if (t < .5 && a > .02) c = mixc(c, H2('#4f6650'), clamp((.5 - t) * 2, 0, 1) * .6);   // taïga
      if (a > .38) c = mixc(c, mixc(H2('#7d7468'), H2('#958a7c'), fine), clamp((a - .38) * 4, 0, 1));
      if (t < .12) c = mixc(c, H2('#eef3f7'), clamp((.12 - t) * 6, 0, 1));                // neige, calottes
      return c;
    }
    case 'des': {
      let c = mixc(H2('#d9a866'), H2('#c4884a'), clamp(dune * 1.4 + .5, 0, 1));
      if (a < -.05) c = mixc(c, H2('#e8dcc0'), clamp((-.05 - a) * 5, 0, 1));               // lacs de sel
      if (a > .3) c = mixc(c, H2('#8a5a30'), clamp((a - .3) * 3, 0, 1));
      return c;
    }
    case 'gla': {
      let c = mixc(H2('#e8f2fa'), H2('#cfe2f0'), fine);
      if (a > .35) c = mixc(c, H2('#7c8a9a'), clamp((a - .35) * 3, 0, .8));
      return c;
    }
    case 'vol': {
      let c = mixc(H2('#2a1c1a'), H2('#3e2a26'), fine);
      if (a > .3) c = mixc(c, H2('#4d3d38'), clamp((a - .3) * 3, 0, 1));
      return c;
    }
    case 'tox': {
      let c = mixc(H2('#7d8c26'), H2('#a7b83a'), fine);
      if (m < .45) c = mixc(c, H2('#c6c25a'), .5);
      if (a > .3) c = mixc(c, H2('#4a5418'), clamp((a - .3) * 3, 0, 1));
      return c;
    }
    case 'ast': return mixc(H2('#5d5d66'), H2('#7d7d86'), fine) .map((v, k) => v * (.75 + clamp(a + .5, 0, 1) * .35));
  }
  return [128, 128, 128];
}
export const GAS = ramp([[0, '#94603a'], [.3, '#c98f58'], [.5, '#e8bb84'], [.7, '#f6dcb2'], [1, '#b47a4a']]);

export function paint(p, W, H, segW, segH) {
  const g = gen(p), T = g.T, col = new Uint8ClampedArray(W * H * 4), hgt = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const lat = (.5 - (y + .5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const phi = (x + .5) / W * 6.283185, d0 = -Math.cos(phi) * cl, d1 = sl, d2 = Math.sin(phi) * cl, k = (y * W + x) * 4;
      let c, liquid = 0, glow = 0, hh = .5;
      if (T.gas) {
        const turb = g.fbm(g.n1, d0, d1, d2, 4, 3) * .35, band = .5 + .5 * Math.sin(d1 * 9 + turb * 6 + g.n3(d0 * 2, d1 * 6, d2 * 2) * 1.5);
        c = GAS(clamp(band, 0, 1)); const storm = g.n2(d0 * 2.5, d1 * 2.5, d2 * 2.5); if (storm > .45) c = mixc(c, [180, 90, 60], clamp((storm - .45) * 4, 0, .7));
      } else {
        const i = g.info(d0, d1, d2), fine = g.n3(d0 * 40, d1 * 40, d2 * 40) * .5 + .5;
        if (!i.land) { c = LIQ[T.liq](i.h - g.sea); liquid = 1; if (T.liq === 'lave') glow = 1; if (T.liq === 'glace') liquid = .4; }
        else {
          c = landColor(p.type, i, fine, T.dunes ? g.n3(d0 * 18, d1 * 18, d2 * 18) : 0);
          if (T.liq === 'lave') { const crack = Math.abs(g.n2(d0 * 22, d1 * 22, d2 * 22)); if (crack < .035 && i.alt < .35) { c = mixc(c, [255, 110, 30], .9); glow = .8; } }
          hh = clamp(.5 + i.alt * .9, 0, 1);
        }
        // rivage adouci : mélange terre / liquide sur une fine bande (évite l'effet d'escalier)
        if (g.sea != null) { const t = (i.h - g.sea) / .012 + .5; if (t > 0 && t < 1) {
          const lq = LIQ[T.liq](-.001), ld = landColor(p.type, {...i, land: true, alt: Math.max(i.alt, 0)}, fine, 0), lv = T.liq === 'glace' ? .4 : 1, w = t * t * (3 - 2 * t);
          c = mixc(lq, ld, w); liquid = lv * (1 - w); glow = T.liq === 'lave' ? 1 - w : glow; hh = .5 + Math.max(0, i.alt) * .9 * w; } }
        const sh = .9 + g.n1(d0 * 90, d1 * 90, d2 * 90) * .12;
        c = c.map(v => v * sh);
      }
      col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; col[k + 3] = 255;
      hgt[k] = hh * 255; hgt[k + 1] = liquid * 255; hgt[k + 2] = glow * 255; hgt[k + 3] = 255;
    }
  }
  // nuages (demi-résolution)
  const CW = W >> 1, CH = H >> 1, cld = new Uint8ClampedArray(CW * CH * 4), air = !T.gas && !['ast', 'vol'].includes(p.type);
  if (air) for (let y = 0; y < CH; y++) {
    const lat = (.5 - (y + .5) / CH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < CW; x++) {
      const phi = (x + .5) / CW * 6.283185, d0 = -Math.cos(phi) * cl, d1 = sl, d2 = Math.sin(phi) * cl, k = (y * CW + x) * 4;
      const w = g.n1(d0 * 1.3 + 7, d1 * 1.3, d2 * 1.3) * .6;
      const n = g.fbm(g.n2, d0 + w, d1 * 1.6, d2 - w, 5, 2.2) * .5 + .5;
      const a = clamp((n - .56) * 4.5, 0, 1) * (p.type === 'oce' ? 1 : p.type === 'des' ? .3 : .85);
      cld[k] = cld[k + 1] = cld[k + 2] = 255; cld[k + 3] = a * 230;
    }
  }
  // relief du maillage (même ordre de sommets que THREE.SphereGeometry)
  const rel = new Float32Array((segW + 1) * (segH + 1)), DISP = p.type === 'ast' ? 1.2 : p.type === 'gaz' ? 0 : .5;
  if (DISP) for (let iy = 0; iy <= segH; iy++) {
    const th = iy / segH * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let ix = 0; ix <= segW; ix++) {
      const ph = ix / segW * 6.283185, h = g.height(-Math.cos(ph) * st, ct, Math.sin(ph) * st);
      rel[iy * (segW + 1) + ix] = g.sea == null ? (h + .2) * DISP : Math.max(0, h - g.sea) * DISP;
    }
  }
  return {W, H, col, hgt, CW, CH, cld, rel, air};
}
