// ===== Spectacle des batailles, commun à la carte galactique, à la vue planète et à la vue rapprochée =====
// La simulation ne calcule que des manches (qui tire, combien de touches, combien de pertes). Ici, on met en scène :
//  1. arrivée : les assaillants surgissent au loin, ralentissent, s'approchent doucement et se mettent en orbite ;
//     les défenseurs se déploient. Pendant cette approche (une manche), les premiers tirs à longue portée partent ;
//  2. charge puis combat : chaque manche est rejouée sur toute sa durée, entre-coupée de feu nourri (sans pertes) ;
//  3. fin : enchaînement d'explosions et ralenti, puis les survivants se regroupent en formation et repartent
//     vers chez eux (avec le butin s'il y en a).
// Tout tient en quelques appels de dessin : vaisseaux en InstancedMesh, tirs en un seul LineSegments,
// lueurs (explosions, projectiles lourds, impacts sur le bouclier, butin) en un seul nuage de points, épaves en InstancedMesh.
import {st, F, P, Z, zero} from './state.js';
import {BATTLE, ZT} from './data.js';

const MILK = ['chs', 'fre', 'cro', 'cui'];
const SIZE = {chs: .75, fre: 1, cro: 1.35, cui: 1.8};
const SHOTC = {chs: '#9fe7ff', fre: '#7fd0ff', cro: '#ffd36a', cui: '#ff7a3a', tur: '#ffe08a', def: '#ffb0ff'};
const HEAVY = {cui: 1, def: 1};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = {out3: k => 1 - Math.pow(1 - k, 3), io: k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, in2: k => k * k, smooth: k => k * k * (3 - 2 * k)};
const sstep = (a, b, x) => ease.smooth(clamp((x - a) / (b - a), 0, 1));
const END = {boom: 1800, regroup: 2600, depart: 3200}; // durées de l'épilogue (ms)
export const FX_LIFE = (END.boom + END.regroup + END.depart) / 1000;

// texture de lueur partagée
let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.75)'); g.addColorStop(.45, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (GLOW = new THREE.CanvasTexture(c));
}
// nuage de lueurs : taille et couleur par point, un seul appel de dessin
function glowCloud(cap) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
  geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(cap), 1));
  geo.setAttribute('col', new THREE.BufferAttribute(new Float32Array(cap * 4), 4)); geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({uniforms: {map: {value: glowTex()}, ppu: {value: 600}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec4 col; varying vec4 vC; uniform float ppu; void main(){ vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(size * ppu / -mv.z, 1., 256.); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; gl_FragColor = vec4(vC.rgb * a, a); }'});
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const v = new THREE.Vector2();
  pts.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(v); mat.uniforms.ppu.value = v.y / (2 * Math.tan(cam.fov * Math.PI / 360)) / (cam.view && cam.view.enabled ? 1 : 1); };
  let n = 0;
  return {pts, cap, begin() { n = 0; }, add(p, size, c, a) { if (n >= cap) return; geo.attributes.position.setXYZ(n, p.x, p.y, p.z); geo.attributes.size.setX(n, size); geo.attributes.col.setXYZW(n, c.r, c.g, c.b, a); n++; },
    end() { geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.size.needsUpdate = geo.attributes.col.needsUpdate = true; }};
}

// ---------- disposition : comment on place les choses autour de la cible ----------
// flat : cible au centre d'un plan (carte galactique, vue rapprochée) ; sphere : au-dessus d'un point de la planète.
// u : unité de longueur ; core : rayon de la cible ; shield : rayon du bouclier
export function flatLayout(u, core, o = {}) {
  return Object.assign({u, core, shield: core * 1.85,
    dR: [core * 2.05, core * .8], hD: [0, core * .9], aWait: [core * 7.5, core * 1.6], aFight: [core * 3.2, core * 3], hA: [0, core * 1.6], far: core * 26, rally: core * 9,
    map(rad, ang, h, out) { return out.set(Math.cos(ang) * rad, h, Math.sin(ang) * rad); },
    angleOf(dx, dz) { return Math.atan2(dz, dx); },
    frame(p, ang, F_, Rr, U) { F_.set(Math.cos(ang), 0, Math.sin(ang)); U.set(0, 1, 0); Rr.crossVectors(F_, U); },
    ground(out) { const a = Math.random() * 6.283, b = (Math.random() - .5) * 1.2; return out.set(Math.cos(a) * Math.cos(b) * core, Math.sin(b) * core, Math.sin(a) * Math.cos(b) * core); }}, o);
}
export function sphereLayout(RP, c, e, n, o = {}) {
  const t = new THREE.Vector3();
  return Object.assign({u: .1, core: .25, shield: RP * 1.14, sphere: true,
    dR: [.16, .26], hD: [.47, .25], aWait: [.95, .35], aFight: [.28, .38], hA: [1.25, .7], far: 4.2, rally: 1.2,
    map(rad, ang, h, out) { return out.copy(c).addScaledVector(e, Math.cos(ang) * rad).addScaledVector(n, Math.sin(ang) * rad).normalize().multiplyScalar(RP + h); },
    angleOf(dx, dz, dy = 0) { t.set(dx, dy, dz); return Math.atan2(t.dot(n), t.dot(e)); },
    frame(p, ang, F_, Rr, U) { U.copy(p).normalize(); F_.copy(e).multiplyScalar(Math.cos(ang)).addScaledVector(n, Math.sin(ang)); F_.addScaledVector(U, -F_.dot(U)).normalize(); Rr.crossVectors(F_, U); },
    ground(out) { const a = Math.random() * 6.283, r = .04 + Math.random() * .16; return out.copy(c).addScaledVector(e, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r).normalize().multiplyScalar(RP + .03); }}, o);
}

// ---------- la scène d'une bataille ----------
// opts : {B, L (disposition), parent (Group), geo (forme des vaisseaux), cap, lit (matériau éclairé), onDestroy, onCharge, flash, active()}
export function battleFX(opts) {
  const {B, L, parent} = opts, cap = opts.cap || 40, g = new THREE.Group(); parent.add(g);
  const colA = F(B.att) ? F(B.att).color : '#ff5a5f', colD = B.kind === 'z' ? ZT[Z(B.zid).tier - 1].col : F(B.def) ? F(B.def).color : '#ff5a5f';
  const mat = c => opts.lit ? new THREE.MeshLambertMaterial({color: c, emissive: new THREE.Color(c).multiplyScalar(.35)}) : new THREE.MeshBasicMaterial({color: c});
  const mk = c => { const m = new THREE.InstancedMesh(opts.geo, mat(c), cap); m.count = 0; m.frustumCulled = false; g.add(m); return m; };
  const V = {B, g, L, mA: mk(colA), mD: mk(colD), A: [], D: [], shots: [], booms: [], wr: [], r: B.round, chg: B.phase === 'approach' ? 0 : 1, ts: 1, endAt: 0, done: false, t0: performance.now(), cA: new THREE.Color(colA), cD: new THREE.Color(colD), opts};
  V.shield = new THREE.Mesh(new THREE.SphereGeometry(L.shield, 40, 28), new THREE.MeshBasicMaterial({color: '#7fd8ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide})); g.add(V.shield);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(700 * 6), 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(700 * 6), 3)); lg.setDrawRange(0, 0);
  V.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); V.lines.frustumCulled = false; g.add(V.lines);
  V.glow = glowCloud(500); g.add(V.glow.pts);
  // épaves : éclats sombres qui dérivent
  const wg = new THREE.TetrahedronGeometry(L.u * 2.2, 0); V.mW = new THREE.InstancedMesh(wg, new THREE.MeshBasicMaterial({color: '#4a4f5c'}), 120); V.mW.count = 0; V.mW.frustumCulled = false; g.add(V.mW);
  // d'où viennent les assaillants, où ils repartiront
  const c0 = opts.center || {x: 0, z: 0};
  V.a0 = B.hx != null ? L.angleOf(B.hx - c0.x, B.hz - c0.z) : Math.random() * 6.283;
  return V;
}
export function disposeFX(V) { V.g.parent && V.g.parent.remove(V.g); V.g.traverse(o => { if (o.geometry && o.geometry !== V.opts.geo) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }

function forces(B) {
  const G = st.G, A = zero(), D = zero(), ds = B.kind === 'z' ? Z(B.zid).guards : B.kind === 's' ? ((G.systems[B.sid].sta || {}).ships || zero()) : P(B.pid).ships;
  for (const fl of G.fleets) if (fl.bat === B.id) for (const k of MILK) A[k] += fl.ships[k] || 0;
  for (const k of MILK) D[k] += ds[k] || 0;
  return {A, D, nA: MILK.reduce((a, k) => a + A[k], 0), nD: MILK.reduce((a, k) => a + D[k], 0)};
}
const pickType = T => { let s = 0; for (const k of MILK) s += T[k]; let r = Math.random() * s; for (const k of MILK) { r -= T[k]; if (r <= 0) return k; } return 'chs'; };
function sync(V, side, n, T, now, prog) {
  const arr = side === 'A' ? V.A : V.D, want = Math.min(V.opts.cap || 40, n), alive = arr.filter(s => !s.dead).length;
  for (let i = alive; i < want; i++) {
    const s = {a: Math.random() * 6.283, rr: Math.random(), sp: .22 + Math.random() * .22, h: Math.random(), ph: Math.random() * 6.28, k: pickType(T), dead: 0, last: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0),
      // de la vie : sens de rotation propre (après la charge), orbite inclinée, écarts brusques de trajectoire
      sg: Math.random() < (side === 'A' ? .7 : .6) ? 1 : -1, inc: Math.random() * .55, node: Math.random() * 6.283, j: new THREE.Vector3(), jt: new THREE.Vector3(), jn: 0};
    s.ang = s.a;
    // les premiers assaillants suivent l'approche de la bataille ; les renforts arrivent chacun à leur tour
    if (side === 'A') { if (prog < 1 && V.B.phase === 'approach') s.useProg = 1; else if (V.started) s.inT = now; }
    arr.push(s);
  }
  V.started = true;
}
const alive = arr => arr.filter(s => !s.dead && !s.dying);

// position d'un vaisseau ; s.ang avance avec le temps (vitesse qui dépend de la phase)
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3();
function shipPos(V, s, side, t, out) {
  const L = V.L;
  if (s.form) return out.copy(s.form);
  let rad, h;
  if (side === 'A') {
    const fight = L.aFight[0] + Math.max(0, Math.sin(t * .7 + s.rr * 9)) * L.aFight[1] + Math.sin(t * 2.1 + s.rr * 5) * L.aFight[1] * .1;
    rad = L.aWait[0] + s.rr * L.aWait[1]; rad += (fight - rad) * V.chg;
    h = L.hA[0] + (s.h - .5) * L.hA[1] + Math.sin(t * .9 + s.ph) * L.hA[1] * .25;
  } else {
    rad = L.dR[0] + s.rr * L.dR[1] + Math.sin(t * 1.5 + s.ph) * L.dR[1] * .2;
    rad = L.core * 1.05 + (rad - L.core * 1.05) * V.deploy; // les défenseurs se déploient pendant l'approche
    h = L.hD[0] + (s.h - .5) * L.hD[1] * V.deploy + Math.sin(t * 1.3 + s.ph) * L.hD[1] * .2;
  }
  let ang = s.ang;
  // arrivée depuis le lointain : on part de loin, dans la direction d'où vient la flotte, et on freine jusqu'à l'orbite
  const e = s.useProg ? V.arr : s.inT ? clamp((performance.now() - s.inT) / 3500, 0, 1) : 1;
  if (e < 1) {
    const k = ease.out3(e), a0 = V.a0 + (s.rr - .5) * .7, d = ((ang - a0) % 6.283 + 9.42) % 6.283 - 3.14;
    rad = L.far + (rad - L.far) * k; ang = a0 + d * k; h = h * (.4 + .6 * k) + (side === 'A' && L.sphere ? (1 - k) * 1.2 : 0);
  }
  // orbite inclinée : chaque vaisseau tourne dans son propre plan
  h += Math.sin(ang - s.node) * s.inc * (L.sphere ? .3 : rad * .35);
  L.map(rad, ang, h, out);
  return e < 1 ? out : out.add(s.j);
}
// écarts de trajectoire : de temps en temps, un vaisseau change de cap (cible aléatoire vers laquelle il glisse)
function jink(V, s, side, dt, now) {
  const L = V.L, calm = side === 'A' && V.chg < .5 ? .25 : 1;
  if (now > s.jn) { s.jn = now + 1200 + Math.random() * 3200; const m = L.core * (L.sphere ? .5 : .9) * calm; s.jt.set((Math.random() - .5) * m, (Math.random() - .5) * m * .6, (Math.random() - .5) * m); if (Math.random() < .25) s.sg = -s.sg * (side === 'A' && V.chg < .5 ? 0 : 1) || s.sg; }
  s.j.lerp(s.jt, Math.min(1, dt * 1.6));
}

// une image ; t : temps réel en secondes ; active : la scène est à l'écran (pour l'éclair et la caméra)
export function stepFX(V, dt, t, active) {
  const B = V.B, G = st.G, now = performance.now(), L = V.L, tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), S = new THREE.Vector3(), Qt = new THREE.Quaternion();
  const roundMs = Math.max(4, BATTLE.round / (G.speed || 1)) * 1000;
  const prog = clamp((G.t - B.t0) / (BATTLE.round * BATTLE.approach), 0, 1.2);
  // arrivée (0 → 45 % de l'approche), mise en orbite, déploiement des défenseurs
  V.arr = B.phase === 'approach' ? clamp(prog / .45, 0, 1) : 1;
  V.deploy = B.phase === 'approach' ? sstep(0, .6, prog) : 1;
  const orbK = B.phase === 'approach' ? sstep(.3, .75, prog) : 1;
  // la charge : passage de l'orbite d'attente aux passes rapprochées
  if (B.phase !== 'approach' && !B.end) { if (V.chg < 1 && !V.charged) { V.charged = 1; if (active && V.opts.onCharge) V.opts.onCharge(); } V.chg = Math.min(1, V.chg + dt / 2.5); }
  // fin : ralenti et éclair, puis regroupement et départ
  if (B.end && !V.endAt) {
    V.endAt = now; const won = B.how === 'won';
    if (B.how !== 'retreat') { const losers = won ? V.D : V.A; let i = 0; for (const s of losers) if (!s.dead && !s.dying) s.dying = now + 150 + (i++) * 110 + Math.random() * 200; }
    if (won) { for (let i = 0; i < 6; i++) V.booms.push({core: 1, at: now + 200 + i * 180, k: 2.4}); V.booms.push({core: 1, at: now + 1100, k: 6, big: 1}); if (V.opts.onDestroy) setTimeout(() => V.opts.onDestroy(B), 1100); }
    if (active && V.opts.flash) setTimeout(() => V.opts.flash(won ? '#fff1d0' : '#ffb0b0'), won ? 1100 : 400);
    V.slow = active ? 1 : 0;
  }
  if (V.endAt) {
    const k = now - V.endAt; V.ts = V.slow ? (k < 1400 ? .35 + .65 * (1 - sstep(0, 400, k)) : .35 + .65 * sstep(1400, 2200, k)) : 1;
    if (k > END.boom) regroup(V, k - END.boom);
    if (k > END.boom + END.regroup + (L.departMs || END.depart)) V.done = true;
    if (k > END.boom + END.regroup) V.defGone = true; // les défenseurs survivants rendent la main aux vaisseaux de la vue
  }
  // effectifs à l'écran (au plus cap par camp ; chacun peut représenter une escadrille)
  const f = forces(B);
  if (!B.end) { sync(V, 'A', f.nA, f.A, now, prog); sync(V, 'D', f.nD, f.D, now, prog); }
  // une manche calculée : ses tirs et ses pertes sont étalés sur la durée de la manche
  const h = B.hist && B.hist[B.hist.length - 1];
  if (h && h.r > V.r && !B.end) {
    V.r = h.r; const aA = alive(V.A), aD = alive(V.D);
    for (const [side, k, tg, n, hit] of h.ev) {
      const vis = Math.min(n, k === 'tur' || k === 'def' ? 14 : 22), hv = Math.round(vis * hit / Math.max(1, n)), from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA;
      const pool = to.filter(s => s.k === tg); const tgt = pool.length ? pool : to;
      for (let i = 0; i < vis; i++) V.shots.push({at: now + Math.random() * roundMs * .9, side, k, tg, hit: i < hv, from: from.length ? from[Math.floor(Math.random() * from.length)] : null, to: tgt.length ? tgt[Math.floor(Math.random() * tgt.length)] : null, ground: k === 'tur' || k === 'def'});
    }
    for (const side of ['A', 'D']) for (const tg in h.K[side]) {
      if (tg === 'tur') { for (let i = 0; i < Math.min(4, h.K[side][tg]); i++) V.booms.push({core: 1, at: now + roundMs * (.3 + Math.random() * .6), k: 1.6}); continue; }
      const all = alive(side === 'A' ? V.A : V.D), pool = all.filter(s => s.k === tg).concat(all.filter(s => s.k !== tg));
      const tot = (side === 'A' ? f.nA : f.nD) + h.K[side][tg], nv = Math.min(pool.length, Math.max(1, Math.round(h.K[side][tg] * Math.min(1, (V.opts.cap || 40) / Math.max(1, tot)))));
      for (let i = 0; i < nv; i++) pool[i].dying = now + roundMs * (.25 + Math.random() * .7);
    }
  }
  // feu nourri entre les manches ; pendant la fin de l'approche, quelques tirs à longue portée ouvrent le bal
  const fight = (B.phase === 'fight' || B.phase === 'bomb') && !B.end, opening = B.phase === 'approach' && prog > .7;
  if (fight || opening) { const aA = alive(V.A), aD = alive(V.D), rate = opening ? 2.5 : clamp((aA.length + aD.length) * .5, 2, 30);
    for (let i = 0, n = Math.floor(rate * dt + Math.random()); i < n; i++) {
      const side = !aD.length || Math.random() < .55 ? 'A' : 'D', from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA; if (!from.length) continue;
      const sh = from[Math.floor(Math.random() * from.length)];
      V.shots.push({at: now, side, k: sh.k, tg: to.length ? 'x' : 'tur', hit: Math.random() < (opening ? .2 : .45), from: sh, to: to.length ? to[Math.floor(Math.random() * to.length)] : null, ground: side === 'D' && !aD.length});
    } }
  // vaisseaux : orbite (vitesse qui suit la phase et le ralenti), orientés selon leur trajectoire
  V.glow.begin();
  for (const [arr, m, side] of [[V.A, V.mA, 'A'], [V.D, V.mD, 'D']]) {
    let i = 0; const spin = (side === 'A' ? 1 : 1.3) * (side === 'A' ? orbK * (1 + (V.chg > 0 && V.chg < 1 ? 1.2 * (1 - V.chg) : 0)) : 1);
    for (const s of arr) {
      if (s.dead) continue;
      // avant la charge, les assaillants tournent ensemble ; ensuite chacun suit son sens, à vitesse changeante
      const dirS = side === 'A' ? (V.chg > .5 ? s.sg : 1) : -s.sg;
      s.ang += dt * s.sp * spin * dirS * (1 + .4 * Math.sin(t * .45 + s.ph)) * V.ts;
      if (!s.form) jink(V, s, side, dt * V.ts, now);
      shipPos(V, s, side, t, tmp);
      if (s.dying && now >= s.dying) { s.dead = 1; boom(V, tmp, SIZE[s.k] * 2.2, now); wreck(V, tmp, s); continue; }
      if (i >= (V.opts.cap || 40)) continue;
      const v = tmp2.copy(tmp).sub(s.last); if (v.lengthSq() > 1e-10) s.dir.lerp(v.normalize(), .25).normalize(); s.last.copy(tmp);
      if (L.sphere) _U.copy(tmp).normalize(); else _U.set(0, 1, 0);
      M4.lookAt(_q.copy(tmp).add(s.dir), tmp, _U); Qt.setFromRotationMatrix(M4);
      if (side === 'D' && V.endAt) s.fade = 1 - clamp((now - V.endAt - END.boom - END.regroup + 1500) / 1500, 0, 1);
      const sc = SIZE[s.k] * (s.fade != null ? s.fade : 1); M4.compose(tmp, Qt, S.set(sc, sc, sc)); m.setMatrixAt(i++, M4);
      // feu des réacteurs pendant l'arrivée et le départ
      if ((s.form || (s.useProg && V.arr < 1) || (s.inT && now - s.inT < 3500)) && s.fade !== 0) V.glow.add(_q.copy(tmp).addScaledVector(s.dir, -L.u * 4 * SIZE[s.k]), L.u * 9 * SIZE[s.k], side === 'A' ? V.cA : V.cD, .9 * (s.fade ?? 1));
    }
    m.count = i; m.instanceMatrix.needsUpdate = true;
  }
  // bouclier : il s'allume là où il encaisse
  const p = B.kind === 'p' || !B.kind ? P(B.pid) : {shield: 0}, shOn = (p.shield || 0) > 1 && !B.end;
  V.shield.visible = shOn || V.shield.material.opacity > .005; V.shield.material.opacity *= Math.pow(.2, dt); if (shOn) V.shield.material.opacity = Math.max(V.shield.material.opacity, .035);
  // tirs : traits brefs ; les tirs lourds (cuirassés, Défense orbitale) sont des projectiles lumineux qui laissent une traînée
  const lp = V.lines.geometry.attributes.position, lc = V.lines.geometry.attributes.color, cc = new THREE.Color(); let n = 0;
  V.shots = V.shots.filter(x => now < x.at + (HEAVY[x.k] ? 750 : 280));
  for (const sh of V.shots) {
    if (now < sh.at || n >= 690) continue; const life = HEAVY[sh.k] ? 750 : 280, age = (now - sh.at) / life;
    if (sh.ground) { if (!sh.gp) sh.gp = L.ground(new THREE.Vector3()); tmp.copy(sh.gp); } else if (sh.from && !sh.from.dead) shipPos(V, sh.from, sh.side, t, tmp); else continue;
    if (sh.tg === 'sh') tmp2.copy(tmp).setLength(L.shield);
    else if (sh.tg === 'tur') { if (!sh.tp) sh.tp = L.ground(new THREE.Vector3()); tmp2.copy(sh.tp); }
    else if (sh.to && !sh.to.dead) shipPos(V, sh.to, sh.side === 'A' ? 'D' : 'A', t, tmp2); else continue;
    if (!sh.hit) { if (!sh.miss) sh.miss = new THREE.Vector3((Math.random() - .5), (Math.random() - .5) * .7, (Math.random() - .5)).multiplyScalar(L.core * 2.2); tmp2.add(sh.miss); }
    cc.set(SHOTC[sh.k] || '#ffffff'); if (sh.side === 'A') cc.lerp(V.cA, .3);
    const hk = HEAVY[sh.k] ? ease.in2(Math.min(1, age * 1.15)) : Math.min(1, age * 1.6), tk = HEAVY[sh.k] ? Math.max(0, hk - .3) : Math.max(0, age * 1.6 - .35);
    const head = _p.copy(tmp).lerp(tmp2, hk), tail = _q.copy(tmp).lerp(tmp2, tk);
    lp.setXYZ(n * 2, tail.x, tail.y, tail.z); lp.setXYZ(n * 2 + 1, head.x, head.y, head.z); const fa = HEAVY[sh.k] ? .15 : .3; lc.setXYZ(n * 2, cc.r * fa, cc.g * fa, cc.b * fa); lc.setXYZ(n * 2 + 1, cc.r, cc.g, cc.b); n++;
    if (HEAVY[sh.k] && hk < 1) V.glow.add(head, L.u * 7, cc, 1);
    if (hk >= .98 && !sh.sp) { sh.sp = 1; if (sh.tg === 'sh') { V.shield.material.opacity = Math.min(.32, V.shield.material.opacity + .05); V.booms.push({p: tmp2.clone(), t: 0, k: 1.6, c: new THREE.Color('#9fe8ff'), d: .35}); } else if (sh.hit && (HEAVY[sh.k] || Math.random() < .3)) V.booms.push({p: tmp2.clone(), t: 0, k: HEAVY[sh.k] ? 1.6 : .7, c: new THREE.Color('#ffd38a'), d: .3}); }
  }
  V.lines.geometry.setDrawRange(0, n * 2); lp.needsUpdate = true; lc.needsUpdate = true;
  // bombardement final ; fouille d'une zone : éclats dorés qui scintillent autour de la cible
  if (B.phase === 'bomb' && !B.end && Math.random() < dt * 3) V.booms.push({p: L.ground(new THREE.Vector3()), t: 0, k: 2.2, c: new THREE.Color('#ffb347'), d: .7, ground: 1});
  if (B.phase === 'loot' && !B.end && Math.random() < dt * 4) V.booms.push({p: L.ground(new THREE.Vector3()).multiplyScalar(1.4), t: 0, k: 1, c: new THREE.Color('#ffd84a'), d: 1.2});
  // explosions (lueurs qui gonflent et s'éteignent)
  for (let i = V.booms.length - 1; i >= 0; i--) {
    const b = V.booms[i];
    if (b.core) { if (now >= b.at) { V.booms.splice(i, 1); V.booms.push({p: L.ground(new THREE.Vector3()).multiplyScalar(b.big ? .2 : 1), t: 0, k: b.k, c: new THREE.Color(b.big ? '#fff3d6' : '#ffb347'), d: b.big ? 1.4 : .8, ground: 1}); } continue; }
    b.t += dt * V.ts / b.d; if (b.t >= 1) { V.booms.splice(i, 1); continue; }
    const a = 1 - b.t * b.t; V.glow.add(b.p, L.u * 10 * b.k * (.35 + b.t), b.c, a);
    if (b.k > 1.5 && b.t < .4) V.glow.add(b.p, L.u * 5 * b.k, cc.set('#ffffff'), (1 - b.t / .4) * .9);
    if (b.ground && L.onGround && !b.sm) { b.sm = 1; L.onGround(b.p, b.k); }
  }
  // épaves : elles dérivent en tournant, rougeoient un instant puis s'effacent
  let w = 0;
  for (let i = V.wr.length - 1; i >= 0; i--) {
    const e = V.wr[i]; e.t += dt; if (e.t > 14) { V.wr.splice(i, 1); continue; }
    e.p.addScaledVector(e.v, dt * V.ts); e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; Qt.setFromEuler(e.r); const sc = e.s * (e.t > 11 ? (14 - e.t) / 3 : 1);
    M4.compose(e.p, Qt, S.set(sc, sc, sc)); V.mW.setMatrixAt(w++, M4);
    if (e.t < 2.2 && w % 2) V.glow.add(e.p, L.u * 3 * e.s, cc.set('#ff8a3a'), (1 - e.t / 2.2) * .8);
  }
  V.mW.count = w; V.mW.instanceMatrix.needsUpdate = true;
  // butin qui repart avec la flotte (fin d'une expédition gagnée)
  if (V.loot) for (const q of V.loot) { const s = q.s; if (s.dead) continue; shipPos(V, s, 'A', t, tmp); tmp.addScaledVector(s.dir, -L.u * 9).addScaledVector(_R, (q.o - .5) * L.u * 6); V.glow.add(tmp, L.u * 6, cc.set('#ffd84a'), .9 * (s.fade ?? 1)); }
  V.glow.end();
}
function boom(V, p, k, now) { V.booms.push({p: p.clone(), t: 0, k, c: new THREE.Color(k > 1.8 ? '#ffb347' : '#ffd38a'), d: .75}); V.booms.push({p: p.clone(), t: 0, k: k * .45, c: new THREE.Color('#ffffff'), d: .25}); }
function wreck(V, p, s) {
  const n = 2 + Math.floor(Math.random() * 2) + (s.k === 'cro' || s.k === 'cui' ? 2 : 0), L = V.L;
  for (let i = 0; i < n && V.wr.length < 120; i++) V.wr.push({p: p.clone(), v: new THREE.Vector3(Math.random() - .5, (Math.random() - .5) * .6, Math.random() - .5).multiplyScalar(L.u * 3.5).addScaledVector(s.dir, L.u * 2), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: new THREE.Vector2((Math.random() - .5) * 2, (Math.random() - .5) * 2), s: (.5 + Math.random() * .7) * SIZE[s.k], t: 0});
}
// épilogue : les survivants rejoignent une formation en V à l'écart, puis repartent ensemble
function regroup(V, k) {
  const L = V.L, B = V.B, surv = (B.how === 'lost' ? [] : V.A).filter(s => !s.dead && !s.dying);
  if (!V.rally) {
    V.rally = L.map(L.rally, V.a0, L.hA[0], new THREE.Vector3()); L.frame(V.rally, V.a0, _F, _R, _U);
    V.fF = _F.clone(); V.fR = _R.clone(); V.fU = _U.clone();
    surv.forEach((s, i) => { s.p0 = shipPos(V, s, 'A', performance.now() / 1000, new THREE.Vector3()); const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, sp = L.u * 7;
      s.slot = V.rally.clone().addScaledVector(V.fF, -row * sp * 1.1).addScaledVector(V.fR, sd * row * sp * .8).addScaledVector(V.fU, (Math.random() - .5) * sp * .4); s.form = new THREE.Vector3().copy(s.p0); });
    if (B.kind === 'z' && B.how === 'won' && surv.length) V.loot = surv.slice(0, Math.min(5, surv.length)).map(s => ({s, o: Math.random()}));
  }
  const kr = clamp(k / END.regroup, 0, 1), kd = clamp((k - END.regroup) / (L.departMs || END.depart), 0, 1), fast = B.how === 'retreat' ? 1.6 : 1;
  // sur la carte, la formation rejoint la vraie flotte (qui a déjà pris la route) puis lui passe la main ;
  // ailleurs, elle s'éloigne tranquillement, en accélérant peu à peu, avant de disparaître au loin
  const fol = kd > 0 && V.opts.follow ? V.opts.follow(B) : null;
  for (const s of surv) {
    if (!s.slot) continue;
    s.form.copy(s.p0).lerp(s.slot, ease.io(Math.min(1, kr * fast)));
    if (kd > 0 && fol) { const c = ease.io(kd); _q.copy(s.slot).sub(V.rally).multiplyScalar(1 - c).add(fol); s.form.lerp(_q, c); s.fade = kd > .8 ? Math.max(.15, 1 - (kd - .8) / .2) : 1; }
    else if (kd > 0) { s.form.addScaledVector(V.fF, ease.in2(kd) * (L.departDist || L.far * 1.5)); s.fade = kd > .85 ? Math.max(0, 1 - (kd - .85) / .15) : 1; }
  }
  _R.copy(V.fR);
}

// ---------- éclair blanc (victoire) ----------
export function flashScreen(color) {
  let el = document.getElementById('bflash'); if (!el) { el = document.createElement('div'); el.id = 'bflash'; document.body.appendChild(el); }
  el.style.background = `radial-gradient(circle at 50% 45%, ${color} 0%, rgba(255,255,255,0) 70%)`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
