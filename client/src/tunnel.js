// ===== Effet tunnel : passage éclair entre la carte galactique et la vue d'une planète =====
// Un tunnel d'hyperespace : traînées lumineuses qui filent vers le bord, parois sombres qui se referment
// jusqu'à masquer le changement de scène (avec un éclair au cœur), puis qui se rouvrent sur l'autre vue.
// 'in' = on plonge vers une planète (les traînées fuient vers l'extérieur), 'out' = on en ressort (elles convergent).
// La richesse suit la qualité choisie : nombre de traînées, nervures du tunnel, aberration chromatique, bord irrégulier.
import {Q} from './settings.js';

const SWAP = 200, END = 680; // ms : changement de scène, fin de l'effet
let cv, cx, T = null;

function canvas() {
  if (cv) return cv;
  const w = document.getElementById('warp'); if (!w) return null;
  w.innerHTML = ''; cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  w.appendChild(cv); cx = cv.getContext('2d'); return cv;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a(), b() : centre du tunnel (px écran) avant et après le changement de scène
export function tunnel(dir, a, b) {
  const c = canvas(); if (!c) return;
  const q = Q(), fx = q.fx ?? 1, phone = Math.min(innerWidth, innerHeight) < 600;
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const res = Math.min(devicePixelRatio || 1, 1.5) * (fx >= 1 ? 1 : fx > 0 ? .75 : .5);
  c.width = Math.round(innerWidth * res); c.height = Math.round(innerHeight * res);
  const n = reduce ? 0 : Math.round((fx >= 1 ? 340 : fx > 0 ? 180 : 80) * (phone ? .7 : 1));
  const streaks = [];
  for (let i = 0; i < n; i++) streaks.push({a: Math.random() * Math.PI * 2, z: .15 + Math.random() * 1.6, w: .6 + Math.random() * 1.6, h: Math.random() < .7 ? 205 + Math.random() * 30 : Math.random() < .5 ? 280 + Math.random() * 30 : 180 + Math.random() * 15, l: 60 + Math.random() * 30});
  if (T) cancelAnimationFrame(T.raf);
  T = {dir, a, b, t0: performance.now(), last: performance.now(), streaks, fx, res, reduce, seed: Math.random() * 10};
  document.getElementById('warp').style.visibility = 'visible';
  T.raf = requestAnimationFrame(frame);
}

function frame(now) {
  const S = T; if (!S) return;
  const t = window.__CRTUNPIN ?? Math.max(0, now - S.t0), dt = Math.max(0, Math.min(40, now - S.last)) / 1000; S.last = now;
  const W = cv.width, H = cv.height, r = S.res, g = cx;
  if (t >= END) { g.clearRect(0, 0, W, H); document.getElementById('warp').style.visibility = 'hidden'; T = null; return; }
  // intensité : montée franche jusqu'au changement de scène, puis retombée douce
  const I = t < SWAP ? Math.pow(t / SWAP, 1.6) : 1 - sm(SWAP, END, t);
  const ok = p => p && isFinite(p.x) && isFinite(p.y) ? p : null, pa = ok(S.a()) || S.pa || {x: innerWidth / 2, y: innerHeight / 2}, pb = ok(S.b()) || pa; S.pa = pa; const m = sm(SWAP - 20, SWAP + 140, t);
  const X = (pa.x + (pb.x - pa.x) * m) * r, Y = (pa.y + (pb.y - pa.y) * m) * r;
  const R = Math.hypot(Math.max(X, W - X), Math.max(Y, H - Y)), u = Math.min(W, H);
  g.clearRect(0, 0, W, H);
  if (S.reduce) { g.fillStyle = `rgba(3,4,10,${I * .95})`; g.fillRect(0, 0, W, H); S.raf = requestAnimationFrame(frame); return; }

  // traînées : chaque point file en profondeur ; sa distance écran est 1/z
  const speed = (.4 + 3.2 * I) * (S.dir === 'in' ? -1 : 1);
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const chroma = S.fx >= 1 ? 1 : 0;
  for (const s of S.streaks) {
    s.z += speed * dt * s.z * 1.6;
    if (S.dir === 'in' && s.z < .06) s.z += 1.6; if (S.dir !== 'in' && s.z > 1.8) s.z -= 1.65;
    const r0 = u * .09 / s.z, r1 = r0 * (1 + (.08 + .9 * I) * (.6 + s.w * .3)); if (r0 > R * 1.1) continue;
    const ca = Math.cos(s.a), sa = Math.sin(s.a), al = Math.min(1, I * 1.3) * Math.min(1, r0 / (u * .12)) * .85;
    if (al < .02) continue;
    g.lineWidth = s.w * r * (1 + I * 1.4) * (u / (800 * r)) ** .5;
    if (chroma) { // aberration chromatique : rouge un peu en dehors, bleu un peu en dedans
      g.strokeStyle = `hsla(350,100%,60%,${al * .45})`; g.beginPath(); g.moveTo(X + ca * r0 * 1.03, Y + sa * r0 * 1.03); g.lineTo(X + ca * r1 * 1.03, Y + sa * r1 * 1.03); g.stroke();
      g.strokeStyle = `hsla(215,100%,62%,${al * .45})`; g.beginPath(); g.moveTo(X + ca * r0 * .97, Y + sa * r0 * .97); g.lineTo(X + ca * r1 * .97, Y + sa * r1 * .97); g.stroke();
    }
    g.strokeStyle = `hsla(${s.h},90%,${s.l}%,${al})`; g.beginPath(); g.moveTo(X + ca * r0, Y + sa * r0); g.lineTo(X + ca * r1, Y + sa * r1); g.stroke();
  }
  // nervures du tunnel : anneaux qui défilent (qualités moyenne et haute)
  if (S.fx > 0) {
    const k = S.fx >= 1 ? 7 : 4, ph = (t / 1000 * (2.2 + 5 * I) * (S.dir === 'in' ? 1 : -1)) % 1;
    for (let i = 0; i < k; i++) { const z = ((i + (ph + 1) % 1) / k), rr = u * .07 / Math.max(.04, 1 - z); if (rr > R) continue;
      g.strokeStyle = `rgba(140,190,255,${I * .16 * z})`; g.lineWidth = (1 + 5 * z) * r; g.beginPath(); g.arc(X, Y, rr, 0, Math.PI * 2); g.stroke(); }
  }
  g.globalCompositeOperation = 'source-over';
  // parois : l'obscurité gagne depuis le bord jusqu'à ne laisser qu'un petit œil au centre
  const open = R * (1.15 - 1.0 * I), soft = R * (.25 + .2 * (1 - I));
  const grd = g.createRadialGradient(X, Y, Math.max(1, open - soft), X, Y, open + soft * .4);
  grd.addColorStop(0, 'rgba(3,4,10,0)'); grd.addColorStop(.55, `rgba(3,4,10,${.75 * Math.min(1, I * 1.5)})`); grd.addColorStop(1, `rgba(3,4,10,${Math.min(1, I * 1.6)})`);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // bord irrégulier et lueur de la paroi (haute qualité)
  if (S.fx >= 1 && I > .05) {
    g.globalCompositeOperation = 'lighter'; g.lineWidth = 2.5 * r; g.strokeStyle = `rgba(120,170,255,${I * .22})`; g.beginPath();
    for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, j = 1 + .05 * Math.sin(a * 7 + t * .012 + S.seed) + .03 * Math.sin(a * 13 - t * .02); const rr = (open - soft * .3) * j; i ? g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr) : g.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); }
    g.stroke(); g.globalCompositeOperation = 'source-over';
  }
  // cœur : l'éclair qui couvre le changement de scène
  const fl = Math.exp(-Math.pow((t - SWAP) / 70, 2)), core = u * (.05 + .22 * fl);
  if (fl > .01 || I > .3) {
    const cg = g.createRadialGradient(X, Y, 0, X, Y, core * 2.2); g.globalCompositeOperation = 'lighter';
    cg.addColorStop(0, `rgba(235,245,255,${.9 * fl + .25 * I})`); cg.addColorStop(.35, `rgba(150,200,255,${.45 * fl + .1 * I})`); cg.addColorStop(1, 'rgba(80,120,255,0)');
    g.fillStyle = cg; g.fillRect(X - core * 2.2, Y - core * 2.2, core * 4.4, core * 4.4); g.globalCompositeOperation = 'source-over';
  }
  S.raf = requestAnimationFrame(frame);
}

if (typeof window !== 'undefined') window.__CRTUN = tunnel; // pour les tests
