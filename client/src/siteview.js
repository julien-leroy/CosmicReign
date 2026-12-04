// ===== Vue rapprochée d'une station de supervision ou d'une zone PvE (l'équivalent de la vue planète) =====
// On y voit le lieu (station, champ de débris, repaire pirate, épave, faille, nid…) et, s'il y en a une, la bataille rejouée
// depuis les manches calculées par la simulation : approche, charge, feu nourri, explosions, fouille.
// Les modèles qu'on n'a pas encore sont remplacés par des formes procédurales (voir FAKE ci-dessous).
import {st, F, P, SY, Z, bus, clamp, zero} from './state.js';
import {ZT, BATTLE} from './data.js';
import {battleFor, battleVisible, battleShown} from './sim.js';
import {battleFX, stepFX, disposeFX, flatLayout, flashScreen} from './battlefx.js';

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
  const g = new THREE.Group(); R.site = g; R.scene.add(g); R.spin = []; R.core = 3; R.def = '#ff5a5f'; R.main = null;
  if (SV.kind === 's') {
    const s = SY(SV.id), sta = s.sta, col = sta && F(sta.o) ? F(sta.o).color : '#9aa3b5'; R.def = col;
    const o = fromModel('station', 10) || fakeStation(col); g.add(o); R.spin.push([o, .06]); R.main = o;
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

// ---------- la bataille rejouée (mise en scène commune : battlefx.js) ----------
const CAP = 44, shipGeo = (() => { const g = new THREE.ConeGeometry(.28, .9, 4); g.rotateX(Math.PI / 2); return g; })();
function battleNow() { const B = battleShown(SV.kind, SV.id); return B && battleVisible('me', B) ? B : null; }
// la station tombe : elle se disloque en une gerbe d'éclats
function destroyMain() {
  const o = R.main; if (!o || !R.bat) return; R.main = null;
  const s = {k: 'cui', dir: new THREE.Vector3(0, 0, 1)}; for (let i = 0; i < 6; i++) R.bat.wr.push(...[0, 1, 2].map(() => ({p: new THREE.Vector3((Math.random() - .5) * 3, (Math.random() - .5) * 2, (Math.random() - .5) * 3), v: new THREE.Vector3(Math.random() - .5, (Math.random() - .5) * .6, Math.random() - .5).multiplyScalar(4), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: new THREE.Vector2((Math.random() - .5) * 2, (Math.random() - .5) * 2), s: 2 + Math.random() * 3, t: 0})));
  const t0 = performance.now(), sc = o.scale.clone(); R.dying = {o, t0, sc};
}
function batStep(dt, t) {
  const B = battleNow();
  if (R.bat && (!B || R.bat.B.id !== B.id)) { disposeFX(R.bat); R.bat = null; }
  if (!B) return;
  if (!R.bat) {
    if (B.end && (st.G.t - B.end) / (st.G.speed || 1) > 3) return;
    const pos = B.kind === 'z' ? Z(B.zid) : SY(B.sid);
    R.bat = battleFX({B, L: flatLayout(R.core * .12, R.core, {departMs: 11000, departDist: R.core * 70}), parent: R.scene, geo: shipGeo, cap: CAP, lit: true, center: {x: pos.x, z: pos.z}, flash: flashScreen,
      onDestroy: () => { if (B.kind === 's') destroyMain(); }, onCharge: () => { R.push = {t0: performance.now(), from: R.cam.position.distanceTo(R.ctl.target)}; }});
  }
  R.bat.B = B; if (!R.bat.done) stepFX(R.bat, dt, t, SV.open);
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
  batStep(dt, t);
  if (R.push) { const k = Math.min(1, (performance.now() - R.push.t0) / 1600), d = R.push.from * (1 - .22 * (k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)), off = R.cam.position.clone().sub(R.ctl.target); off.setLength(Math.max(R.ctl.minDistance, d)); R.cam.position.copy(R.ctl.target).add(off); if (k >= 1) R.push = null; }
  if (R.dying) { const k = (performance.now() - R.dying.t0) / 900; R.dying.o.scale.copy(R.dying.sc).multiplyScalar(Math.max(0, 1 - k)); R.dying.o.rotation.z += dt * 2; if (k >= 1) { R.dying.o.visible = false; R.dying = null; } }
  R.ctl.update(); R.renderer.render(R.scene, R.cam);
}
if (typeof window !== 'undefined') window.__CR_SITE = openSite;
