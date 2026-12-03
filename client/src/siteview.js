// ===== Vue rapprochée d'une station de supervision ou d'une zone PvE (l'équivalent de la vue planète) =====
// On y voit le lieu (station, champ de débris, repaire pirate, épave, faille, nid…) et, s'il y en a une, la bataille rejouée
// depuis les manches calculées par la simulation : approche, charge, feu nourri, explosions, fouille.
// Les modèles qu'on n'a pas encore sont remplacés par des formes procédurales (voir FAKE ci-dessous).
import {st, F, P, SY, Z, bus, clamp, zero} from './state.js';
import {ZT, BATTLE} from './data.js';
import {battleFor, battleVisible} from './sim.js';

const THREE = window.THREE;
export const SV = {open: false, kind: null, id: null};
let R = null, GXM = {};
bus.on('gxmodels', m => { GXM = m || {}; if (SV.open) build(); });

// modèles manquants, remplacés en attendant par des formes procédurales
export const FAKE = {
  station: 'Station de supervision (si le modèle de la carte manque)',
  epave: 'Épave de vaisseau-monde (coque cylindrique brisée)',
  faille: 'Faille dimensionnelle (déchirure lumineuse)',
  leviathan: 'Léviathan (créature cosmique)',
  devoreur: 'Dévoreur d’étoiles',
  base: 'Base pirate creusée dans un astéroïde'
};

function init() {
  const cv = document.createElement('canvas'); cv.id = 'sv'; document.body.insertBefore(cv, document.getElementById('labels'));
  const renderer = new THREE.WebGLRenderer({canvas: cv, antialias: true}); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#03040b');
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 2000); cam.position.set(0, 9, 26);
  const ctl = new THREE.OrbitControls(cam, cv); Object.assign(ctl, {enableDamping: true, dampingFactor: .08, minDistance: 8, maxDistance: 70, enablePan: false, rotateSpeed: .6});
  scene.add(new THREE.AmbientLight('#8090b0', .55)); const dl = new THREE.DirectionalLight('#ffffff', 1.1); dl.position.set(20, 30, 15); scene.add(dl);
  // ciel : étoiles et un voile de nébuleuse
  { const n = 1600, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = 600, q = Math.sqrt(1 - u * u); pos.set([Math.cos(a) * q * r, u * r, Math.sin(a) * q * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({color: '#cfd8ff', size: 1.6, sizeAttenuation: false}))); }
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  R = {cv, renderer, scene, cam, ctl, glow, site: null, bat: null};
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; const side = innerWidth > 900 ? 430 : 0; if (side) cam.setViewOffset(innerWidth, innerHeight, side / 2, 0, innerWidth, innerHeight); else cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .14, innerWidth, innerHeight); cam.updateProjectionMatrix(); };
  addEventListener('resize', () => { if (SV.open) resize(); }); R.resize = resize;
}

const M = (c, e = '#000') => new THREE.MeshLambertMaterial({color: c, emissive: e, flatShading: true});
function rock(r) { const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (.75 + Math.random() * .5), p.getY(i) * (.7 + Math.random() * .5), p.getZ(i) * (.75 + Math.random() * .5)); g.computeVertexNormals(); return new THREE.Mesh(g, M('#6b6258')); }
function fromModel(k, size) { const m = GXM[k]; if (!m) return null; const o = m.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); o.scale.multiplyScalar(size / Math.max(s.x, s.y, s.z, 1e-3)); return o; }
// le lieu : station ou illustration de la zone
function build() {
  if (!R) return; if (R.site) { R.scene.remove(R.site); R.site = null; }
  const g = new THREE.Group(); R.site = g; R.scene.add(g); R.spin = []; R.core = 3; R.def = '#ff5a5f';
  if (SV.kind === 's') {
    const s = SY(SV.id), sta = s.sta, col = sta && F(sta.o) ? F(sta.o).color : '#9aa3b5'; R.def = col;
    const o = fromModel('station', 10) || fakeStation(col); g.add(o); R.spin.push([o, .06]);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, .09, 6, 96), new THREE.MeshBasicMaterial({color: col})); ring.rotation.x = Math.PI / 2 - .3; g.add(ring); R.spin.push([ring, -.1, 'z']);
    const star = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: '#ffe2b0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); star.scale.setScalar(90); star.position.set(-160, 40, -260); g.add(star);
    R.core = 3.2; return;
  }
  const z = Z(SV.id), tier = z.tier, col = ZT[tier - 1].col; R.def = col;
  const neb = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: col, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending})); neb.scale.setScalar(70); neb.position.set(0, -4, -30); g.add(neb);
  if (tier === 1) { // champ de débris : rochers et plaques de coque à la dérive
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, r = 4 + Math.random() * 10, o = (fromModel('asteroid', .6 + Math.random() * 1.4)) || rock(.3 + Math.random() * .8); o.position.set(Math.cos(a) * r, (Math.random() - .5) * 5, Math.sin(a) * r); o.rotation.set(Math.random() * 3, Math.random() * 3, 0); g.add(o); R.spin.push([o, (Math.random() - .5) * .4]); }
    for (let i = 0; i < 10; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(1.4 + Math.random() * 2, .12, .8 + Math.random()), M('#8a8f9c')); o.position.set((Math.random() - .5) * 18, (Math.random() - .5) * 5, (Math.random() - .5) * 18); o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); g.add(o); R.spin.push([o, (Math.random() - .5) * .3]); }
    R.core = 2;
  } else if (tier === 2) { // repaire pirate : base creusée dans un gros astéroïde
    const base = fakeBase(); g.add(base); R.spin.push([base, .03]); R.core = 3.4;
  } else if (tier === 3) { // épave de vaisseau-monde : coque cylindrique brisée en deux
    const w = fakeWreck(); g.add(w); R.spin.push([w, .015]); R.core = 3.6;
  } else if (tier === 4) { // faille : déchirure lumineuse
    const f = fakeRift(col); g.add(f); R.spin.push([f, .25, 'z']); R.core = 2.8;
  } else if (tier === 5) { const l = fakeLeviathan(col); g.add(l); R.lev = l; R.core = 3.5; }
  else { const d = fakeDevourer(col); g.add(d); R.spin.push([d, .05]); R.core = 4.5; }
}
function fakeStation(col) {
  const g = new THREE.Group(), m = M('#b7bfcc'), d = M('#3a4152'), a = new THREE.MeshBasicMaterial({color: col});
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 3.4, 12), m));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3, .35, 8, 40), d); ring.rotation.x = Math.PI / 2; g.add(ring);
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, 3), m); s.rotation.y = i * Math.PI / 2; s.position.set(Math.sin(i * Math.PI / 2) * 1.5, 0, Math.cos(i * Math.PI / 2) * 1.5); g.add(s); }
  for (const y of [-2, 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(5, .06, 1.4), M('#2b4a8a', '#0a1430')); p.position.y = y; g.add(p); }
  const l = new THREE.Mesh(new THREE.SphereGeometry(.25, 8, 6), a); l.position.y = 2.2; g.add(l); return g;
}
function fakeBase() {
  const g = new THREE.Group(), r = rock(3.2); g.add(r);
  for (let i = 0; i < 6; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(.6, .4, .1), new THREE.MeshBasicMaterial({color: '#ffcf6a'})); const a = i * 1.05; w.position.set(Math.cos(a) * 2.6, (i % 3 - 1) * .8, Math.sin(a) * 2.6); w.lookAt(0, w.position.y, 0); g.add(w); }
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, 4, 6), M('#555b66')); dock.rotation.z = Math.PI / 2; dock.position.set(3.6, .4, 0); g.add(dock);
  for (let i = 0; i < 3; i++) { const p = fromModel('pirate', 1.6); if (p) { p.position.set(5 + i * 1.6, (i - 1) * .9, 1 + i); g.add(p); } }
  return g;
}
function fakeWreck() {
  const g = new THREE.Group(), m = M('#4d525c'), d = M('#2a2d33');
  const h1 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 9, 14, 1, true), m); h1.rotation.z = Math.PI / 2 - .15; h1.position.set(-5.6, .6, 0); g.add(h1);
  const h2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.6, 7, 14, 1, true), m); h2.rotation.z = Math.PI / 2 + .25; h2.position.set(5, -.8, .6); g.add(h2);
  for (const x of [-1.2, 1.3]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, .25, 6, 18), d); rim.rotation.y = Math.PI / 2; rim.position.set(x, 0, 0); g.add(rim); }
  for (let i = 0; i < 14; i++) { const o = rock(.2 + Math.random() * .4); o.material = d; o.position.set((Math.random() - .5) * 4, (Math.random() - .5) * 4, (Math.random() - .5) * 4); g.add(o); }
  for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.08, 6, 4), new THREE.MeshBasicMaterial({color: i % 2 ? '#ff6a3a' : '#7fd8ff'})); l.position.set((Math.random() - .5) * 16, (Math.random() - .5) * 3, (Math.random() - .5) * 3); g.add(l); }
  return g;
}
function fakeRift(col) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * .7, .08 + i * .04, 8, 80), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .8 - i * .2, blending: THREE.AdditiveBlending})); t.scale.y = 1.8; g.add(t); }
  const core = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); core.scale.set(5, 9, 1); g.add(core);
  return g;
}
function fakeLeviathan(col) {
  const g = new THREE.Group(); g.userData.seg = [];
  for (let i = 0; i < 22; i++) { const r = 1.3 * (1 - i / 26), s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), M('#3a2c56', new THREE.Color(col).multiplyScalar(.22))); g.add(s); g.userData.seg.push(s);
    if (i % 3 === 1) { const fin = new THREE.Mesh(new THREE.ConeGeometry(r * .5, r * 1.8, 4), M('#4a3a6a')); fin.position.y = r; s.add(fin); } }
  const eye = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: '#ffef7a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); eye.scale.setScalar(1.4); g.userData.seg[0].add(eye); eye.position.set(.8, .4, 0);
  return g;
}
function fakeDevourer(col) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(4, 24, 18), M('#120c18', '#1a0a20')));
  const maw = new THREE.Mesh(new THREE.TorusGeometry(2.2, .35, 8, 40), new THREE.MeshBasicMaterial({color: col})); maw.position.z = 3.6; g.add(maw);
  const disk = new THREE.Mesh(new THREE.RingGeometry(5, 9, 64), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending})); disk.rotation.x = Math.PI / 2 - .3; g.add(disk);
  return g;
}

// ---------- la bataille rejouée ----------
const CAP = 44, shipGeo = (() => { const g = new THREE.ConeGeometry(.28, .9, 4); g.rotateX(Math.PI / 2); return g; })();
const SHOTC = {chs: '#9fe7ff', fre: '#7fd0ff', cro: '#ffd36a', cui: '#ff7a3a', tur: '#ffe08a', def: '#ffb0ff'};
const MILK = ['chs', 'fre', 'cro', 'cui'];
function battleNow() { const B = battleFor(SV.kind, SV.id); return B && battleVisible('me', B) ? B : null; }
function forces(B) {
  let a = 0, d = 0; for (const fl of st.G.fleets) if (fl.bat === B.id) for (const k of MILK) a += fl.ships[k] || 0;
  const ds = B.kind === 'z' ? Z(B.zid).guards : ((SY(B.sid).sta || {}).ships || zero()); for (const k of MILK) d += ds[k] || 0;
  if (B.kind === 's') d += Math.round((SY(B.sid).sta || {}).n || 0) ? 0 : 0;
  return {a, d};
}
function batInit(B) {
  if (R.bat) { R.scene.remove(R.bat.g); R.bat = null; }
  const g = new THREE.Group(); R.scene.add(g);
  const mk = c => { const m = new THREE.InstancedMesh(shipGeo, new THREE.MeshLambertMaterial({color: c, emissive: new THREE.Color(c).multiplyScalar(.35)}), CAP); m.count = 0; m.frustumCulled = false; g.add(m); return m; };
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(900 * 6), 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(900 * 6), 3)); lg.setDrawRange(0, 0);
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); lines.frustumCulled = false; g.add(lines);
  R.bat = {id: B.id, g, mA: mk(F(B.att) ? F(B.att).color : '#3ad1ff'), mD: mk(R.def), A: [], D: [], shots: [], booms: [], r: B.round, lines}; return R.bat;
}
const live = arr => arr.filter(s => !s.dead && !s.dying);
function sync(arr, n, side) { const want = Math.min(CAP, n), al = arr.filter(s => !s.dead).length; for (let i = al; i < want; i++) arr.push({a: Math.random() * 6.283, rr: Math.random(), sp: .18 + Math.random() * .2, h: (Math.random() - .5) * 5, ph: Math.random() * 6.28, inT: side === 'A' ? performance.now() : 0}); }
function spos(B, s, side, t, out) {
  const fight = B.phase !== 'approach', c = R.core;
  let rad = side === 'A' ? (fight ? c + 3 + Math.max(0, Math.sin(t * .6 + s.ph)) * 8 + Math.sin(t * 2 + s.rr * 5) * .6 : c + 16 + s.rr * 4) : c + 1.5 + s.rr * 3 + Math.sin(t * 1.5 + s.ph) * .8;
  if (s.inT) rad += Math.max(0, 1 - (performance.now() - s.inT) / 3000) * 30;
  const a = s.a + t * s.sp * (side === 'A' ? 1 : -1.25);
  return out.set(Math.cos(a) * rad, s.h + Math.sin(t * .9 + s.ph) * 1.4, Math.sin(a) * rad);
}
function boom(V, p, k) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: k > 1 ? '#ffb347' : '#ffe0a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); sp.position.copy(p); V.g.add(sp); V.booms.push({sp, t: 0, k}); }
function batStep(dt, t) {
  const B = battleNow();
  if (!B) { if (R.bat && R.bat.endAt === undefined) R.bat.endAt = performance.now(); if (R.bat && performance.now() - R.bat.endAt > 4000) { R.scene.remove(R.bat.g); R.bat = null; } if (!R.bat) return; }
  const V = (B && R.bat && R.bat.id === B.id) ? R.bat : B ? batInit(B) : R.bat; if (!V) return;
  const now = performance.now(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  if (B) {
    const f = forces(B); sync(V.A, B.end ? 0 : f.a, 'A'); sync(V.D, f.d, 'D');
    const h = B.hist && B.hist[B.hist.length - 1];
    if (h && h.r > V.r) { V.r = h.r; const dur = Math.max(4, BATTLE.round / (st.G.speed || 1)) * 1000, aA = live(V.A), aD = live(V.D);
      for (const [side, k, tg, n, hit] of h.ev) { const vis = Math.min(n, 26), hv = Math.round(vis * hit / Math.max(1, n)), from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA;
        for (let i = 0; i < vis; i++) V.shots.push({at: now + Math.random() * dur * .95, side, k, tg, hit: i < hv, from: from[Math.floor(Math.random() * from.length)] || null, to: to[Math.floor(Math.random() * to.length)] || null, ground: k === 'tur' || k === 'def'}); }
      for (const side of ['A', 'D']) for (const tg in h.K[side]) { if (tg === 'tur') { for (let i = 0; i < Math.min(4, h.K[side][tg]); i++) V.booms.push({core: 1, at: now + dur * (.2 + Math.random() * .7)}); continue; }
        const pool = live(side === 'A' ? V.A : V.D); for (let i = 0; i < Math.min(pool.length, Math.max(1, Math.round(h.K[side][tg] * Math.min(1, CAP / Math.max(1, pool.length + h.K[side][tg]))))); i++) pool[i].dying = now + dur * (.2 + Math.random() * .75); } }
    if ((B.phase === 'fight' || B.phase === 'bomb') && !B.end) { const aA = live(V.A), aD = live(V.D), rate = clamp((aA.length + aD.length) * .6, 3, 34);
      for (let i = 0, n = Math.floor(rate * dt + Math.random()); i < n; i++) { const side = !aD.length || Math.random() < .55 ? 'A' : 'D', from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA; if (!from.length) continue;
        V.shots.push({at: now, side, k: MILK[Math.floor(Math.random() * 3)], tg: to.length ? 'x' : 'tur', hit: Math.random() < .45, from: from[Math.floor(Math.random() * from.length)], to: to.length ? to[Math.floor(Math.random() * to.length)] : null, ground: side === 'D' && Math.random() < .25}); } }
    if (B.phase === 'loot' && Math.random() < dt * 1.5) boom(V, tmp.set((Math.random() - .5) * 8, (Math.random() - .5) * 4, (Math.random() - .5) * 8), .6);
  }
  for (const [arr, m, side] of [[V.A, V.mA, 'A'], [V.D, V.mD, 'D']]) { let i = 0;
    for (const s of arr) { if (s.dead) continue; spos(V.B || B, s, side, t, tmp); if (s.dying && now >= s.dying) { s.dead = 1; boom(V, tmp, 2.6); continue; }
      if (i >= CAP) continue; const a = s.a + t * s.sp * (side === 'A' ? 1 : -1.25); Q.setFromAxisAngle(up, -a + (side === 'A' ? 0 : Math.PI)); M4.compose(tmp, Q, S1); m.setMatrixAt(i++, M4); }
    m.count = i; m.instanceMatrix.needsUpdate = true; }
  V.B = B || V.B;
  const lp = V.lines.geometry.attributes.position, lc = V.lines.geometry.attributes.color, cc = new THREE.Color(); let n = 0;
  V.shots = V.shots.filter(x => now < x.at + 320);
  for (const sh of V.shots) {
    if (now < sh.at || n >= 900) continue; const age = (now - sh.at) / 320;
    if (sh.ground) { const a = Math.random() * 6.28; tmp.set(Math.cos(a) * R.core, Math.random() * R.core * .6, Math.sin(a) * R.core); } else if (sh.from && !sh.from.dead) spos(V.B, sh.from, sh.side, t, tmp); else continue;
    if (sh.tg === 'tur' || sh.tg === 'sh') tmp2.copy(tmp).setLength(R.core); else if (sh.to && !sh.to.dead) spos(V.B, sh.to, sh.side === 'A' ? 'D' : 'A', t, tmp2); else continue;
    if (!sh.hit) tmp2.add(new THREE.Vector3((Math.random() - .5) * 4, (Math.random() - .5) * 3, (Math.random() - .5) * 4));
    const head = tmp.clone().lerp(tmp2, Math.min(1, age * 1.5)), tail = tmp.clone().lerp(tmp2, Math.max(0, age * 1.5 - .35));
    cc.set(SHOTC[sh.k] || '#fff'); lp.setXYZ(n * 2, tail.x, tail.y, tail.z); lp.setXYZ(n * 2 + 1, head.x, head.y, head.z); lc.setXYZ(n * 2, cc.r * .3, cc.g * .3, cc.b * .3); lc.setXYZ(n * 2 + 1, cc.r, cc.g, cc.b); n++;
    if (sh.hit && age > .6 && !sh.sp && Math.random() < .3) { sh.sp = 1; boom(V, tmp2.clone(), .7); }
  }
  V.lines.geometry.setDrawRange(0, n * 2); lp.needsUpdate = true; lc.needsUpdate = true;
  for (let i = V.booms.length - 1; i >= 0; i--) { const b = V.booms[i];
    if (b.core) { if (now >= b.at) { const a = Math.random() * 6.28; boom(V, tmp.set(Math.cos(a) * R.core, (Math.random() - .5) * R.core, Math.sin(a) * R.core), 3); V.booms.splice(i, 1); } continue; }
    b.t += dt / .75; b.sp.scale.setScalar(b.k * (.3 + b.t)); b.sp.material.opacity = Math.max(0, 1 - b.t * b.t); if (b.t >= 1) { V.g.remove(b.sp); b.sp.material.dispose(); V.booms.splice(i, 1); } }
}

export function openSite(kind, id) {
  if (!R) init(); SV.open = true; SV.kind = kind; SV.id = id; R.cv.style.display = 'block'; document.body.classList.add('site-open');
  if (R.bat) { R.scene.remove(R.bat.g); R.bat = null; } build(); R.resize(); R.cam.position.set(0, 9, 26); R.ctl.target.set(0, 0, 0); R.ctl.update();
  bus.emit('siteview', true);
}
export function closeSite() { if (!SV.open) return; SV.open = false; if (R) R.cv.style.display = 'none'; document.body.classList.remove('site-open'); bus.emit('siteview', false); }
export function renderSite(dt) {
  if (!SV.open || !R) return; const t = performance.now() / 1000;
  if (SV.kind === 's' && !SY(SV.id).sta && !battleNow()) { /* la station n'existe plus */ }
  for (const [o, sp, ax] of R.spin || []) { if (ax === 'z') o.rotation.z += sp * dt; else o.rotation.y += sp * dt; }
  if (R.lev) R.lev.userData.seg.forEach((s, i) => { const a = t * .5 - i * .28; s.position.set(Math.cos(a) * (6 + i * .1), Math.sin(t * .8 - i * .35) * 1.6, Math.sin(a) * (6 + i * .1)); });
  batStep(dt, t); R.ctl.update(); R.renderer.render(R.scene, R.cam);
}
if (typeof window !== 'undefined') window.__CR_SITE = openSite;
