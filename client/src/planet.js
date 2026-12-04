// ===== Vue planète en 3D : le globe, sa colonie, ses filons =====
// Le globe ne tourne pas sur lui-même : c'est l'étoile qui tourne autour (cycle jour/nuit de 4 min),
// pour que la colonie reste face à la caméra. On fait pivoter la vue à la souris.
import {battleFX, stepFX, disposeFX, sphereLayout, flashScreen} from './battlefx.js';
import {applyFix} from './modelfix.js';
import {PT, STARS, SK} from './data.js';
import {st, F, P, SY, bus, clamp, depSites} from './state.js';
import {gen, cityPlan, siteOf, uvOf, offset, tangent, decoSites, planetLook, fib, settlementView, settlementPlan, speciesOf} from './terrain.js';
import {paint} from './paint.js';
import {planetGeometry, reliefFn} from './lowpoly.js';
import {maxShield, metF, battleAt, battleVisible, battleShown, battleFor} from './sim.js';
import {BATTLE} from './data.js';
import {Q} from './settings.js';

const THREE = window.THREE;
export const PV = {pid: null, hover: null, open: false, t0: 0, emerge: false, mouse: {x: 0, y: 0}};
const RP = 5;                       // rayon de la planète
// bruit simplex 3D (Ashima / Stefan Gustavson, domaine public) pour les nuages animés
const SNOISE = `vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);} vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){ const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0); vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
 vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=mod289(i); vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
 float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_); vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
 vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw); vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
 vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w); vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
 vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m; return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }`;
const BS = .72;                      // échelle des bâtiments
let R = null;
const texCache = new Map();

// ---------- terrain, textures (peintes dans un worker), lumières des villes ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const ATMO = {jar: '#7fc4ff', ter: '#8ab8f0', oce: '#6fb8ff', des: '#f0b878', gla: '#cfe8ff', vol: '#ff7a40', tox: '#d6e070', gaz: '#f2c890', ast: null};
const SEG_W = 256, SEG_H = 128;
const PAINT = new Map();          // planète -> {lo, hi} résultats de peinture
let worker = null, jobId = 0; const jobs = new Map();
function getWorker() {
  if (worker !== null) return worker;
  try { worker = new Worker(new URL('./texworker.js', import.meta.url), {type: 'module'}); worker.onmessage = e => { const cb = jobs.get(e.data.id); jobs.delete(e.data.id); if (cb) cb(e.data); }; worker.onerror = () => { worker = false; }; }
  catch (e) { worker = false; }
  return worker;
}
function requestPaint(p, W, H, cb) {
  const w = getWorker(), plain = {id: p.id, seed: p.seed, type: p.type, size: p.size};
  if (w) { const id = ++jobId; jobs.set(id, cb); w.postMessage({id, p: plain, W, H, segW: SEG_W, segH: SEG_H}); }
  else setTimeout(() => cb(paint(plain, Math.min(W, 768), Math.min(H, 384), SEG_W, SEG_H)), 0);
}
function texFrom(arr, W, H) { const t = new THREE.DataTexture(arr, W, H, THREE.RGBAFormat); t.flipY = true; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
function applyPaint(p, r) { // le worker ne sert plus qu'aux nuages
  if (!R || PV.pid !== p.id) return;
  const old = R.cloudTexMat.uniforms.map.value;
  R.clouds.visible = r.air; if (r.air) { const t = texFrom(r.cld, r.CW, r.CH); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; R.cloudTexMat.uniforms.map.value = t; }
  if (old) old.dispose();
}
// hauteur de la surface dans une direction (pour poser bâtiments et filons)
function surfR(p, d) {
  if (R && R.terr && R.terrFor === p.id) return R.terr.surf(d);
  return RP + reliefFn(p)(d[0], d[1], d[2]);
}
// lumières de la nuit : là où vit la population, donc le long des côtes
// lumières de la ville : un champ de densité doux (taches floues), seuillé en aplats dans le shader
function lightsCanvas(p, cnv) {
  const W = 1024, H = 512, c = cnv; c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (!p.owner) return c;
  const plan = cityPlan(p), SV = settlementView(p, p.pop);
  const blob = (d, rad, a) => {
    const {u, v} = uvOf(d), y = v * H, sx = 1 / Math.max(.2, Math.cos((.5 - v) * Math.PI));
    for (const ox of [0, -W, W]) { const x = u * W + ox; g.save(); g.translate(x, y); g.scale(sx, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rad, 0, 6.283); g.fill(); g.restore(); }
  };
  g.globalCompositeOperation = 'lighter';
  const r = rng(p.seed + 5);
  for (const h of SV.houses) blob(offset(h.d, (r() - .5) * .01, (r() - .5) * .01), 2.6 + r() * 1.2, .7);
  for (const l of SV.roads) for (let k = 2; k < l.length - 2; k += 4) blob(l[k], 1.4, .45);
  for (const k in plan.slots) if (p.b[k]) blob(plan.slots[k].d, 4.5, .9);
  g.globalCompositeOperation = 'source-over';
  return c;
}
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.2, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

// ---------- placement sur la surface ----------
const V3 = d => new THREE.Vector3(d[0], d[1], d[2]);
// occupation du sol : chaque objet posé réserve un disque (rayon en unités de scène) ; les suivants l'évitent
function makeOcc() {
  const m = new Map(), C = .6, K = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`;
  const at = d => { const v = V3(d).normalize().multiplyScalar(RP); return v; };
  return {
    add(d, r) { const v = at(d), k = K(v.x, v.y, v.z); if (!m.has(k)) m.set(k, []); m.get(k).push({v, r}); },
    hit(d, r) {
      const v = at(d), cx = Math.floor(v.x / C), cy = Math.floor(v.y / C), cz = Math.floor(v.z / C);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
        const L = m.get(`${cx + i},${cy + j},${cz + k}`); if (!L) continue;
        for (const o of L) if (o.v.distanceTo(v) < o.r + r) return true;
      }
      return false;
    }
  };
}
// rayon d'emprise au sol d'un modèle (moitié de sa plus grande largeur horizontale), mis en cache
function footR(o) { if (o.userData.foot == null) { const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()); o.userData.foot = Math.max(sz.x, sz.z) / 2; } return o.userData.foot; }
function placeAt(obj, p, d, lift = 0) {
  const up = V3(d).normalize(); obj.position.copy(up).multiplyScalar(surfR(p, d) + lift);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); return up;
}
// matériaux partagés
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const L = (c, o = {}) => new THREE.MeshLambertMaterial({color: c, ...o});
  MAT = {wall: L('#aeb8d2'), wall2: L('#8b97b6'), dark: L('#4e5874'), metal: L('#d6dcec'), rock: L('#6f6a64'), ore: L('#5a5550', {emissive: '#3a2a08'}),
    win: new THREE.MeshBasicMaterial({color: '#ffd890'}), crys: L('#8ff0fa', {emissive: '#1a8a9a', transparent: true, opacity: .92}),
    glass: L('#bff5d0', {transparent: true, opacity: .45}), green: L('#3f9a52'), red: new THREE.MeshBasicMaterial({color: '#ff4d4d'}),
    core: new THREE.MeshBasicMaterial({color: '#ffe48a'}), scaf: new THREE.MeshBasicMaterial({color: '#ffd36a', wireframe: true}), pit: new THREE.MeshBasicMaterial({color: '#1a1410', transparent: true, opacity: .75})};
  return MAT;
}
const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.y = h / 2; return o; };
const cyl = (rt, rb, h, m, seg = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.y = h / 2; return o; };
function buildingMesh(k, L, accent) {
  const ext = model(k, accent, L); if (ext) { ext.userData.anim = []; return ext; }
  const M = mats(), g = new THREE.Group(), acc = new THREE.MeshBasicMaterial({color: accent}), anim = [];
  const add = (o, x = 0, y = 0, z = 0) => { o.position.x += x; o.position.y += y; o.position.z += z; g.add(o); return o; };
  switch (k) {
    case 'hab': {
      const n = Math.min(7, 2 + Math.floor(L / 2));
      for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = i ? .38 : 0, h = .55 + ((i * 37) % 9) / 12 + L * .03, x = Math.cos(a) * r, z = Math.sin(a) * r; add(box(.2, h, .2, i % 2 ? M.wall : M.wall2), x, 0, z); for (let y = .12; y < h - .08; y += .14) add(box(.208, .035, .208, M.win), x, y, z).userData.win = true; }
      if (L >= 10) add(new THREE.Mesh(new THREE.SphereGeometry(.75, 20, 10, 0, 6.283, 0, Math.PI / 2), M.glass));
      break;
    }
    case 'farm': { // grange rouge à toit en bâtière, silo dès le niveau 3, second silo au niveau 8
      const red = new THREE.MeshLambertMaterial({color: '#d9573c', emissive: '#3a120a'}), white = new THREE.MeshLambertMaterial({color: '#fff6e6', emissive: '#2a2620'}), roof = new THREE.MeshLambertMaterial({color: '#7a5a4a', emissive: '#1c120c'}), grey = new THREE.MeshLambertMaterial({color: '#dfe3ea', emissive: '#22252a'});
      add(box(.78, .46, .56, red)); add(box(.8, .05, .58, white), 0, .44, 0);
      const tri = new THREE.Shape([new THREE.Vector2(-.33, 0), new THREE.Vector2(.33, 0), new THREE.Vector2(0, .28)]), rg = new THREE.ExtrudeGeometry(tri, {depth: .86, bevelEnabled: false}); rg.translate(0, 0, -.43); rg.rotateY(Math.PI / 2); add(new THREE.Mesh(rg, roof), 0, .46, 0);
      add(box(.22, .3, .02, white), 0, 0, .285); add(box(.17, .25, .022, red), 0, 0, .286); add(box(.1, .1, .02, white), 0, .52, .2);
      if (L >= 3) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .9, 14), grey); s.position.y = .45; add(s, .55, 0, -.1); const dm = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 7, 0, 6.283, 0, Math.PI / 2), roof); add(dm, .55, .9, -.1); }
      if (L >= 8) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .75, 14), grey); s.position.y = .375; add(s, .55, 0, .2); const dm = new THREE.Mesh(new THREE.SphereGeometry(.11, 14, 7, 0, 6.283, 0, Math.PI / 2), roof); add(dm, .55, .75, .2); }
      break;
    }
    case 'mine': {
      add(cyl(.04, .3, 1.1, M.metal, 4)); add(new THREE.Mesh(new THREE.TorusGeometry(.17, .03, 6, 16), M.metal), 0, 1.15, 0); anim.push(['spinZ', g.children[1], 2]);
      add(cyl(0, .35, .3, M.rock, 7), .55, 0, .1); add(box(.4, .14, .14, M.dark), .3, .05, -.2);
      add(new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({color: '#ffb347'})), 0, 1.3, 0);
      break;
    }
    case 'cen': {
      add(new THREE.Mesh(new THREE.SphereGeometry(.45, 20, 10, 0, 6.283, 0, Math.PI / 2), M.wall));
      add(new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), M.core), 0, .35, 0);
      for (const x of [-.7, .7]) add(cyl(.15, .24, .7, M.wall2, 14), x, 0, 0);
      break;
    }
    case 'raf': {
      add(box(.9, .1, .6, M.dark));
      const n = Math.min(6, 2 + Math.floor(L / 2)); for (let i = 0; i < n; i++) add(cyl(0, .09, .35 + (i % 3) * .2 + L * .02, M.crys, 6), (i - (n - 1) / 2) * .16, .1, ((i * 13) % 5 - 2) * .06);
      break;
    }
    case 'eco': {
      const n = Math.min(4, 1 + Math.floor(L / 3)); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .5; add(new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 8, 0, 6.283, 0, Math.PI / 2), M.glass), x); add(new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 6, 0, 6.283, 0, Math.PI / 2), M.green), x); }
      for (const x of [-.75, .75]) { add(cyl(.015, .02, .8, M.metal, 5), x, 0, .3); const rot = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.02, .28, .01), M.metal); b.position.y = .14; const p = new THREE.Group(); p.add(b); p.rotation.z = i * 2.094; rot.add(p); } rot.position.set(x, .8, .32); g.add(rot); anim.push(['spinZ', rot, 2.5]); }
      break;
    }
    case 'lab': {
      add(box(.8, .35, .45, M.wall)); for (const y of [.1, .22]) add(box(.81, .04, .46, M.win), 0, y, 0).userData.win = true;
      add(cyl(.02, .02, .4, M.metal, 5), .2, .35, 0);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 6, 0, 6.283, 0, 1.1), M.metal); dish.rotation.x = -1.1; const dg = new THREE.Group(); dg.add(dish); dg.position.set(.2, .8, 0); g.add(dg); anim.push(['spinY', dg, .4]);
      break;
    }
    case 'pro': {
      add(box(.1, 1.3, .1, M.dark), -.25, 0, 0); add(cyl(.09, .09, .75, M.metal, 12), 0, .1, 0); add(cyl(0, .09, .25, M.metal, 12), 0, .85, 0);
      add(cyl(.095, .095, .08, acc, 12), 0, .5, 0); add(box(.5, .1, .5, M.wall2));
      break;
    }
    case 'ars': {
      add(cyl(.38, .55, .35, M.dark, 4)).rotation.y = Math.PI / 4;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .9, 8), M.metal); bar.rotation.z = -1; bar.position.set(.32, .58, 0); g.add(bar);
      add(new THREE.Mesh(new THREE.SphereGeometry(.04, 6, 4), M.red), -.2, .38, .25);
      break;
    }
    case 'def': {
      for (const x of [-.35, .35]) { add(cyl(.1, .14, .3, M.dark, 8), x); add(new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 6, 0, 6.283, 0, Math.PI / 2), M.metal), x, .3, 0); const b = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .45, 6), M.metal); b.rotation.z = -.6 * Math.sign(x); b.position.set(x + .12 * Math.sign(x), .52, 0); g.add(b); }
      break;
    }
    case 'gov': {
      add(box(1, .28, .55, M.wall)); add(box(1.01, .05, .56, M.win), 0, .12, 0).userData.win = true;
      add(box(.45, .25, .35, M.wall2), 0, .28, 0); add(cyl(0, .12, .9 + L * .04, M.metal, 8), 0, .53, 0);
      add(new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), acc), 0, 1.5 + L * .04, 0);
      for (const x of [-.45, .45]) { add(cyl(.01, .01, .4, M.dark, 4), x, .28, .2); add(box(.18, .1, .01, acc), x + .09, .58, .2); }
      break;
    }
  }
  g.userData.anim = anim; return g;
}
function stationMesh(L, accent) {
  const ext = model('station', accent); if (ext) { ext.scale.multiplyScalar(1 + L * .1); return ext; }
  const M = mats(), g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.1 + L * .12, .09, 8, 40), M.metal));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.1 + L * .12, .035, 6, 40), new THREE.MeshBasicMaterial({color: accent})));
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(2.2 + L * .24, .05, .05), M.metal); s.rotation.z = i * Math.PI / 4; g.add(s); }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 8), M.wall));
  return g;
}
// ---------- modèles 3D externes (glTF / GLB) ----------
// Déposez des fichiers dans client/public/models/ et déclarez-les dans models/manifest.json :
//   "hab": "habitations.glb"                                   un modèle
//   "hab": [{"file": "a.glb", "minL": 1}, {"file": "b.glb", "minL": 5}]   un modèle par palier de niveau
//   "pro": {"parts": [{"file": "pad.glb"}, {"file": "fusee.glb", "on": "top", "scale": .5}]}   assemblage
//   options : size (taille), rotY (degrés). "deco": {flora: {type: [...]}, rocks: [...], rovers: [...]}
// Tout modèle absent garde sa forme procédurale.
const MODELS = {}, DECOM = {flora: {}, rocks: [], rovers: [], houses: {big: [], small: [], extra: []}, site: {}, camp: {}, biomes: {}, crops: {}, farm: {}};
const MODEL_SIZE = {station: 2.6, depM: 1.1, depC: 1.1, son: .35, col: .75, chs: .4, fre: .55, cro: .75, cui: 1};
const SHIPK = new Set(['son', 'col', 'chs', 'fre', 'cro', 'cui']);
function normalize(o, size) {
  const b = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); b.getSize(sz);
  o.scale.multiplyScalar(size / Math.max(sz.x, sz.y, sz.z, 1e-6));
  const b2 = new THREE.Box3().setFromObject(o), c = new THREE.Vector3(); b2.getCenter(c);
  o.position.x -= c.x; o.position.z -= c.z; o.position.y -= b2.min.y;
  const w = new THREE.Group(); w.add(o); return w;
}
let loader = null; const FILES = new Map();
let DECO_MAN = null, MANY = null; const BIO_LOADING = new Set();
// charge à la demande les modèles de végétation et de cultures du biome affiché ; renvoie true quand ils sont prêts
function ensureBiome(bio) {
  if (!DECO_MAN || !bio || Q().flora <= 0) return true;
  const crop = CROPS_OF[bio] || 'temperate', B = DECO_MAN.biomes || {}, C = DECO_MAN.crops || {};
  const nb = DECOM.biomes[bio] === undefined && B[bio], nc = DECOM.crops[crop] === undefined && C[crop];
  if (!nb && !nc) return true;
  if (BIO_LOADING.has(bio)) return false; BIO_LOADING.add(bio);
  Promise.all([nb ? MANY(B[bio], .5).then(l => { DECOM.biomes[bio] = l; }) : 0, nc ? MANY(C[crop], .1).then(l => { DECOM.crops[crop] = l; }) : 0])
    .then(() => { BIO_LOADING.delete(bio); if (R) { R.decoFor = null; R.sig = null; } });
  return false;
}
addEventListener('cr-quality', () => { if (R) { R.decoFor = null; R.sig = null; R.terrFor = null; if (PV.pid != null) buildMotes(P(PV.pid)); } });
// matériaux glTF (PBR) → Lambert, comme le reste de la scène : couleurs fidèles sans carte d'environnement
function toLambert(m) {
  if (Array.isArray(m)) return m.map(toLambert);
  const map = m.map || null; if (map) { map.encoding = THREE.LinearEncoding; map.anisotropy = 4; map.needsUpdate = true; }
  const col = (m.color || new THREE.Color(1, 1, 1)).clone().convertLinearToSRGB();
  const em = m.emissive ? m.emissive.clone().convertLinearToSRGB() : new THREE.Color(0, 0, 0);
  const n = new THREE.MeshLambertMaterial({name: m.name, color: col, map, emissive: em, emissiveMap: m.emissiveMap || null, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest});
  if (n.emissiveMap) n.emissiveMap.encoding = THREE.LinearEncoding;
  return n;
}
function loadFile(f) {
  if (!FILES.has(f)) FILES.set(f, new Promise(res => loader.load('models/' + f, g => { const skinned = []; g.scene.traverse(c => { if (c.isMesh && c.material) c.material = toLambert(c.material); if (c.isMesh && !c.geometry.attributes.normal) { c.geometry = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry; c.geometry.computeVertexNormals(); } if (c.isSkinnedMesh) skinned.push(c); });
    // les modèles animés (squelette) sont figés dans leur pose de repos : plus léger et clonable
    for (const c of skinned) { const m = new THREE.Mesh(c.geometry, c.material); m.name = c.name; m.position.copy(c.position); m.quaternion.copy(c.quaternion); m.scale.copy(c.scale); c.parent.add(m); c.parent.remove(c); }
    res(g.scene); }, undefined, e => { console.warn('Modèle introuvable :', f, e); res(null); })));
  return FILES.get(f).then(o => o && o.clone(true));
}
// orientation réglée dans le manifeste (ou dans l'atelier du labo) : degrés autour de X, Y, Z
const turn = (o, d) => { if (d.rotX || d.rotY || d.rotZ) o.rotation.set((d.rotX || 0) * Math.PI / 180, (d.rotY || 0) * Math.PI / 180, (d.rotZ || 0) * Math.PI / 180); };
async function loadDef(k, m) {
  const def = typeof m === 'string' ? {file: m} : m;
  let o;
  if (def.parts) { // assemblage : chaque pièce peut être posée sur la précédente
    o = new THREE.Group(); let top = 0;
    for (const pt of def.parts) { const q = await loadFile(pt.file); if (!q) continue; turn(q, pt); const w = normalize(q, pt.size || 1); if (pt.scale) w.scale.multiplyScalar(pt.scale); if (pt.on === 'top') w.position.y = top; if (pt.at) { w.position.x = pt.at[0]; w.position.z = pt.at[1]; } /* pièces posées côte à côte (ferme et champs) */ o.add(w); top = new THREE.Box3().setFromObject(o).max.y; }
  } else { o = await loadFile(def.file); if (!o) return null; }
  turn(o, def); const w = normalize(o, def.size || MODEL_SIZE[k] || .8); if (def.scale && !def.parts) w.scale.multiplyScalar(def.scale);
  return {minL: def.minL || 1, obj: w};
}
export async function loadModels() {
  if (!THREE.GLTFLoader) return 0;
  let man; try { const r = await fetch('models/manifest.json'); if (!r.ok) return 0; man = applyFix(await r.json()); } catch (e) { return 0; }
  loader = new THREE.GLTFLoader(); if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder); // modèles compressés
  const {deco, gx, ...keys} = man;
  // décors de la carte galactique (station, pirates, astéroïdes, comètes) : chargés à part et transmis à la galaxie
  if (gx) Promise.all(Object.entries(gx).map(async ([k, d]) => [k, await loadDef(k, d)])).then(l => bus.emit('gxmodels', Object.fromEntries(l.filter(x => x[1]).map(([k, v]) => [k, v.obj]))));
  await Promise.all(Object.entries(keys).map(async ([k, m]) => { const list = (await Promise.all((Array.isArray(m) ? m : [m]).map(d => loadDef(k, d)))).filter(Boolean); if (list.length) MODELS[k] = list.sort((a, b) => a.minL - b.minL); }));
  if (deco) {
    const many = (arr, size) => Promise.all((arr || []).map(f => { const e = typeof f === 'string' ? {file: f, size} : f; return loadFile(e.file).then(o => { if (!o) return null; turn(o, e); const w = normalize(o, e.size || size); if (e.scale) w.scale.multiplyScalar(e.scale); return w; }); })).then(l => l.filter(Boolean));
    for (const t in deco.flora || {}) DECOM.flora[t] = await many(deco.flora[t], .42);
    DECOM.rocks = await many(deco.rocks, .28); DECOM.rovers = await many(deco.rovers, .3);
    // végétation et cultures : chargées à la demande, seulement pour le biome affiché (et pas du tout en qualité Économie)
    DECO_MAN = deco; MANY = many;
    if (deco.camp) for (const k in deco.camp) { const l = await many([deco.camp[k]], deco.camp[k].size); if (l[0]) DECOM.camp[k] = l[0]; }
    if (deco.lamp) { const l = await many([deco.lamp], deco.lamp.size); if (l[0]) DECOM.lamp = l[0]; }
    if (deco.farm) for (const k in deco.farm) { const l = await many([deco.farm[k]], deco.farm[k].size); if (l[0]) DECOM.farm[k] = l[0]; }
    if (deco.site) for (const k in deco.site) { const l = await many([deco.site[k]], deco.site[k].size); if (l[0]) DECOM.site[k] = l[0]; }
    if (deco.houses) for (const k of ['big', 'small', 'extra']) DECOM.houses[k] = await many(deco.houses[k], k === 'small' ? .16 : .22);
  }
  if (R) { R.sig = null; R.decoFor = null; } // reconstruit la colonie et le décor
  return Object.keys(MODELS).length;
}
// liseré à la couleur de l'empire pour les modèles sans matériau « accent »
function trim(o, k, accent) {
  const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
  const mat = new THREE.MeshBasicMaterial({color: accent, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending});
  if (SHIPK.has(k)) { // feu moteur à l'arrière (le nez pointe vers +Z)
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    sp.scale.setScalar(Math.max(sz.x, sz.y) * 1.1); sp.position.set(0, (b.min.y + b.max.y) / 2, b.min.z); o.add(sp);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(sz.x, sz.z) * .55, Math.max(sz.x, sz.z) * .018, 6, 32), mat); ring.rotation.x = Math.PI / 2; ring.position.y = (b.min.y + b.max.y) / 2; o.add(ring);
  } else { // anneau lumineux au pied du bâtiment
    const r = Math.max(sz.x, sz.z) * .5, ring = new THREE.Mesh(new THREE.RingGeometry(r, r * 1.06, 40), mat); mat.opacity = .55; ring.rotation.x = -Math.PI / 2; ring.position.y = .02; o.add(ring);
  }
}
function model(k, accent, L = 1) {
  const list = MODELS[k]; if (!list) return null;
  let src = list[0].obj; for (const e of list) if (L >= e.minL) src = e.obj;
  const o = src.clone(true); let tinted = false;
  // les matériaux nommés « accent » ou « faction » prennent la couleur de l'empire
  o.traverse(c => { if (c.isMesh && c.material && /accent|faction/i.test(c.material.name || '')) { c.material = c.material.clone(); c.material.color.set(accent); tinted = true; } });
  if (!tinted && !k.startsWith('dep')) trim(o, k, accent);
  return o;
}
// décor : flore et rochers semés selon le biome ; la flore dépérit avec l'écosystème
// une InstancedMesh par pièce de modèle : quelques appels de dessin pour des centaines d'objets
// items : [{d, s, r, m?}] — m choisit le modèle (sinon réparti en rotation)
function yawAlong(o, t) { const X = new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion), tv = V3(t); return Math.atan2(-tv.dot(Z), tv.dot(X)); }
// rues et routes : rubans plats posés sur le relief (un seul maillage, un seul appel de dessin)
// place centrale : le feu de camp des fondateurs reste toujours ; chaque palier du Centre administratif
// ajoute une nouvelle place, plus grande, sur un emplacement réservé par la graine (settlementPlan().plazas)
const unlit = o => { o.traverse(c => { if (c.isMesh) { const m = c.material; c.material = new THREE.MeshBasicMaterial({color: m.color, map: m.map || null, transparent: m.transparent, opacity: m.opacity}); } }); return o; };
function buildPlaza(p, plan, group, accent) {
  const C = DECOM.camp, site = plan.site, L = p.b.gov || 0; R.fire = null; R.plazaRing = null; R.fireGlow = null;
  const at = (o, lift = 0, d = site) => { placeAt(o, p, d, lift); group.add(o); return o; };
  const flat = (geo, mat, lift, d = site) => { geo.rotateX(-Math.PI / 2); return at(new THREE.Mesh(geo, mat), lift, d); };
  const L0 = R.look, dirt = L0 ? new THREE.Color(...L0.sand).lerp(new THREE.Color(...L0.rock), .45) : new THREE.Color('#9a8366');
  const face = (o, d) => { const tv = V3(site).sub(V3(d)); o.rotateY(yawAlong(o, [tv.x, tv.y, tv.z]) + Math.PI / 2); }; // tourné vers le feu de camp
  // le feu de camp
  flat(new THREE.CircleGeometry(.16, 40), new THREE.MeshLambertMaterial({color: dirt, polygonOffset: true, polygonOffsetFactor: -3}), .014);
  R.fireGlow = flat(new THREE.CircleGeometry(.1, 32), new THREE.MeshBasicMaterial({color: '#ff9a3c', transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending}), .02);
  if (C.fire) at(C.fire.clone(true));
  if (C.flame) { const fl = unlit(C.flame.clone(true)), g = new THREE.Group(); fl.position.y = .01; g.add(fl); at(g); R.fire = fl; fl.userData.s0 = fl.scale.clone(); }
  // les places successives
  const stone = new THREE.MeshLambertMaterial({color: '#e2dccd'}), pave = new THREE.MeshLambertMaterial({color: '#d3cbb9', polygonOffset: true, polygonOffsetFactor: -3}), edgeM = new THREE.MeshLambertMaterial({color: '#9c937f', polygonOffset: true, polygonOffsetFactor: -3});
  const lampAt = d => { const lg = new THREE.Group(), post = new THREE.CylinderGeometry(.006, .008, .12, 5); post.translate(0, .06, 0); lg.add(new THREE.Mesh(post, new THREE.MeshLambertMaterial({color: '#3a3f4c'}))); const lamp = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), new THREE.MeshBasicMaterial({color: '#ffe3a6'})); lamp.position.y = .125; lg.add(lamp); at(lg, 0, d); };
  R.plazaDs = settlementPlan(p).plazas.map(x => x.d); R.occ.add(site, .2);
  settlementPlan(p).plazas.forEach((pl, i) => {
    if (L < pl.unlock) return; const tier = i + 1, d = pl.d, rad = pl.r * RP * .9, around = (a, k) => offset(d, Math.cos(a) * rad * k / RP, Math.sin(a) * rad * k / RP); R.occ.add(d, rad + .03);
    flat(new THREE.CircleGeometry(rad, 48), pave, .014, d); flat(new THREE.RingGeometry(rad, rad + .03, 48), edgeM, .015, d);
    const PM = C['plaza' + tier];
    if (PM) { const m = PM.clone(true); placeAt(m, p, d, 0); face(m, d); group.add(m); }
    else { // monument procédural si le modèle manque
      const ph = .06 + tier * .02, ped = new THREE.CylinderGeometry(.07, .095, ph, 8); ped.translate(0, ph / 2, 0); at(new THREE.Mesh(ped, stone), 0, d);
      if (tier >= 2) { const oh = .25 + tier * .06, ob = new THREE.CylinderGeometry(.012, .038, oh, 4); ob.translate(0, ph + oh / 2, 0); at(new THREE.Mesh(ob, stone), 0, d); }
    }
    if (tier === 2 && C.statue) for (const a of [.6, .6 + Math.PI]) { const sd = around(a, .78), stt = C.statue.clone(true); placeAt(stt, p, sd, 0); const tv = V3(d).sub(V3(sd)); stt.rotateY(yawAlong(stt, [tv.x, tv.y, tv.z]) + Math.PI / 2); group.add(stt); }
    if (tier === 3) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .012, 6, 48), new THREE.MeshBasicMaterial({color: accent})), g = new THREE.Group(); ring.position.y = .62; ring.rotation.x = Math.PI / 2; g.add(ring); at(g, 0, d); R.plazaRing = ring; }
    const nl = [4, 6, 8][i]; for (let k = 0; k < nl; k++) lampAt(around(k / nl * 6.283 + .3, .97));
  });
}
// champs cultivés en lisière des villages : leur nombre suit la population, les cultures suivent le biome
const CROPS_OF = {forest: 'temperate', autumn: 'temperate', boreal: 'temperate', tropical: 'tropical', desert: 'desert', snow: 'snow', dead: 'alien', alien: 'alien'};
function buildFields(p, SV, group) {
  const L = R.look; if (Q().flora <= 0 || !ensureBiome(L && L.biome)) return;
  const crops = DECOM.crops[CROPS_OF[L && L.biome] || 'temperate'] || []; if (!crops.length || p.pop < 2) return;
  const S = settlementPlan(p), g = gen(p), plan = cityPlan(p), r = rng(p.seed + 313), nMax = Math.min(16, Math.floor(p.pop * .9));
  const villages = [S.main, ...S.annexes.filter(a => p.pop >= a.unlock)], fields = [], soil = L ? new THREE.Color(...L.rock).multiplyScalar(.75).lerp(new THREE.Color('#6b4f33'), .5) : new THREE.Color('#6b4f33');
  const far = (d, list, lim) => list.every(q => V3(q).angleTo(V3(d)) > lim);
  for (let pass = 0; pass < 3 && fields.length < nMax; pass++) for (const v of villages) {
    const hs = v.houses.filter(h => SV.houses.includes(h)); if (!hs.length) continue;
    for (let tries = 0; tries < 6 && fields.length < nMax; tries++) {
      const h = hs[Math.floor(r() * hs.length)], c = V3(v.center), dir = V3(h.d).sub(c.clone().multiplyScalar(V3(h.d).dot(c))).normalize(), d0 = V3(h.d).addScaledVector(dir, .05 + r() * .03).normalize(), d = [d0.x, d0.y, d0.z];
      if (!g.info(...d).land || slopeOk(g, d) === false) continue;
      if (!far(d, SV.houses.map(x => x.d), .03) || !far(d, Object.values(plan.slots).map(x => x.d), .085) || !far(d, fields.map(f => f.d), .05) || V3(d).angleTo(V3(plan.site)) < .1) continue;
      if (R.occ && R.occ.hit(d, .13)) continue; if (R.occ) R.occ.add(d, .13);
      fields.push({d, yaw: r() * 3.14, crop: Math.floor(r() * crops.length)});
    }
  }
  const byCrop = crops.map(() => []), patch = new THREE.PlaneGeometry(.2, .15); patch.rotateX(-Math.PI / 2);
  const pm = new THREE.MeshLambertMaterial({color: soil, polygonOffset: true, polygonOffsetFactor: -2});
  for (const f of fields) {
    const o = new THREE.Mesh(patch, pm); placeAt(o, p, f.d, .006); o.rotateY(f.yaw); group.add(o);
    const {E, N} = tangent(f.d), ca = Math.cos(f.yaw), sa = Math.sin(f.yaw);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = (i - 1.5) * .045, y = (j - 1) * .045, u = (x * ca + y * sa) / RP, w = (-x * sa + y * ca) / RP; byCrop[f.crop].push({d: offset(f.d, u, w), r: f.yaw, s: .85 + r() * .3}); }
  }
  byCrop.forEach((items, k) => { if (items.length) instScatter(group, p, [crops[k]], items, 0); });
}
const slopeOk = () => true;
// ---------- bourgs : à mesure que la population grandit et que les bâtiments montent de niveau, les hameaux reçoivent
// leurs propres bâtiments (copies visuelles, sans effet sur le jeu) : grange et champs, habitations, centrale, laboratoire…
function buildTowns(p, plan, group, SV, accent) {
  R.townB = []; const S = settlementPlan(p), g = gen(p), built = Object.keys(plan.slots).filter(k => (p.b[k] || 0) > 0 && !['gov', 'def', 'pro'].includes(k)).sort((a, b) => p.b[b] - p.b[a]);
  if (!built.length) return;
  S.annexes.forEach((a, i) => {
    if (p.pop < a.unlock) return;
    const n = clamp(1 + Math.floor((p.pop - a.unlock) / 3.5), 1, 4), avoid = [...a.houses.map(h => h.d), ...a.streets.flat(), ...(a.road || [])].map(V3), picks = [];
    for (let j = 0; j < built.length && picks.length < n; j++) { const k = built[(i + j) % built.length]; if (p.b[k] >= 2 + Math.floor(i / 2) && !picks.includes(k)) picks.push(k); }
    for (const k of picks) {
      let d = null; for (const rr of [.07, .09, .11, .13, .16]) { for (let t = 0; t < 14 && !d; t++) { const th = t / 14 * 6.283 + i, q = offset(a.center, Math.cos(th) * rr, Math.sin(th) * rr); if (g.info(...q).land && !R.occ.hit(q, .17) && !avoid.some(h => h.angleTo(V3(q)) < .04)) d = q; } if (d) break; }
      if (!d) continue;
      const L = Math.max(1, Math.round(p.b[k] * .6)), m = buildingMesh(k, L, accent); let s = BS * .85 * (1 + Math.min(L, 20) * .03); m.scale.setScalar(s);
      { const fr = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()), rad = Math.max(fr.x, fr.z) / 2; if (rad > .28) { s *= .28 / rad; m.scale.setScalar(s); } R.occ.add(d, Math.min(rad, .28) + .02); }
      placeAt(m, p, d); m.rotateY(i * 1.3 + k.length); m.userData.hit = {k: 'b', id: k}; group.add(m); R.hits.push(m); R.anim.push(...(m.userData.anim || [])); R.townB.push(d);
      if (k === 'farm') buildFarm(p, plan, group, SV, {d, L, i: i + 1, want: Math.min(14, 1 + 2 * Math.floor(p.b.farm / 2)), avoid});
    }
  });
}
// ---------- lampadaires : le long des rues les plus anciennes quand la civilisation s'élève (administration ou science) ;
// ils s'allument à la nuit tombée
function buildLamps(p, SV, group) {
  R.lampGlow = null; const lvl = Math.max((p.b.gov || 0) - 1, (p.b.lab || 0) - 1, 0); if (!lvl || !DECOM.lamp) return;
  const lines = SV.streets.slice(0, 2 + lvl * 2).concat(lvl >= 3 ? SV.roads.slice(0, lvl - 2) : []), items = [], glow = [], g = gen(p);
  for (const line of lines) for (let i = 1; i < line.length - 1; i += 3) {
    const d = line[i], a = line[i - 1], b = line[i + 1], t = V3(b).sub(V3(a)).normalize(), side = (i / 3) % 2 ? 1 : -1, px = new THREE.Vector3().crossVectors(V3(d), t).normalize();
    const q = V3(d).addScaledVector(px, side * .0125).normalize(), qd = [q.x, q.y, q.z]; if (!g.info(...qd).land) continue;
    items.push({d: qd, t: [t.x, t.y, t.z], r: side > 0 ? Math.PI / 2 : -Math.PI / 2, s: 1});
    const h = q.clone().multiplyScalar(surfR(p, qd) + .1).addScaledVector(px, -side * .028); glow.push(h.x, h.y, h.z);
  }
  if (!items.length) return; instScatter(group, p, [DECOM.lamp], items, 0);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
  const m = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {sunDir: {value: new THREE.Vector3(1, 0, 0)}, scale: {value: innerHeight}},
    vertexShader: 'uniform vec3 sunDir; uniform float scale; varying float vN; void main(){ vN=smoothstep(.05,-.15,dot(normalize(position),sunDir)); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=vN>.01?clamp(scale*.16/-mv.z,0.0,90.0):0.0; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying float vN; void main(){ float r=length(gl_PointCoord-.5)*2.0; float a=smoothstep(1.0,.0,r); a=a*a*.7+smoothstep(.25,.0,r)*.8; gl_FragColor=vec4(vec3(1.0,.8,.45)*a*vN*1.5,1.0); }'});
  const pts = new THREE.Points(gg, m); pts.frustumCulled = false; group.add(pts); R.lampGlow = m;
}
// ---------- la ferme : des parcelles cultivées qui gagnent du terrain à chaque niveau ----------
// niveau 1 : un petit potager près de la grange ; ensuite blé et maïs s'étendent en damier (2 parcelles par niveau, jusqu'à 40)
let FURROW = null;
function furrowTex() {
  if (FURROW) return FURROW; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#8a6a48'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#6e5236' : '#7b5c3e'; g.fillRect(0, i * 8, 64, 5); }
  g.strokeStyle = 'rgba(40,28,16,.5)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62); FURROW = new THREE.CanvasTexture(c); return FURROW;
}
function buildFarm(p, plan, group, SV, at) {
  const main = !at; if (main) { R.plots = []; R.tractor = null; }
  const L = at ? at.L : p.b.farm || 0, slot = at ? {d: at.d} : plan.slots.farm; if (!L || !slot) return;
  const g = gen(p), c = slot.d, r = rng(p.seed + 4242 + (at ? at.i * 97 : 0)), yaw = r() * 3.14, ca = Math.cos(yaw), sa = Math.sin(yaw), step = .225 / RP, want = at ? at.want : Math.min(40, 2 * L - 1), plots = [];
  const houses = SV.houses.map(h => V3(h.d)), lanes = [...SV.streets.flat(), ...SV.roads.flat()].map(V3), site = V3(plan.site), cands = [];
  for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
    const rr = Math.hypot(i, j); if (rr < 1.4) continue; // la grange
    const x = i * step, y = j * step, d = offset(c, x * ca - y * sa, x * sa + y * ca), v = V3(d);
    cands.push({d, i, j, s: rr - v.angleTo(site) * 6 + r() * .3}); // au plus près de la grange, en s'écartant du centre du village
  }
  cands.sort((a, b) => a.s - b.s);
  for (const k of cands) {
    if (plots.length >= want) break;
    if (!g.info(...k.d).land || R.occ.hit(k.d, .1) || houses.some(h => h.angleTo(V3(k.d)) < .032) || V3(k.d).angleTo(site) < .09 || lanes.some(h => h.angleTo(V3(k.d)) < .026) || (at && at.avoid.some(h => h.angleTo(V3(k.d)) < .032))) continue;
    R.occ.add(k.d, .1); plots.push({d: k.d, yaw, crop: plots.length < 2 ? 'potager' : (Math.abs(k.i) + Math.abs(k.j)) % 3 === 0 ? 'mais' : r() < .12 ? 'jachere' : (k.i + k.j) % 2 ? 'ble' : 'mais'});
  }
  R.plots.push(...plots); if (!plots.length) return;
  // sol labouré (une seule InstancedMesh), puis cultures
  const pg = new THREE.PlaneGeometry(.205, .205); pg.rotateX(-Math.PI / 2);
  const soil = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({map: furrowTex(), polygonOffset: true, polygonOffsetFactor: -2}), plots.length), dm = new THREE.Object3D();
  plots.forEach((pl, i) => { placeAt(dm, p, pl.d, .004); dm.rotateY(yaw); dm.updateMatrix(); soil.setMatrixAt(i, dm.matrix); }); group.add(soil);
  const F_ = DECOM.farm;
  for (const k of ['potager', 'ble', 'mais']) { const items = plots.filter(pl => pl.crop === k).map(pl => ({d: pl.d, r: yaw, s: .96 + r() * .08})); if (items.length && F_[k]) instScatter(group, p, [F_[k]], items, 0); }
  // le tracteur parcourt les champs le jour, rentre à la grange la nuit
  if (main && L >= 2 && F_.tractor && plots.length >= 3) {
    const o = F_.tractor.clone(true); group.add(o);
    const {E, N} = tangent(c), ang = d => { const v = V3(d).sub(V3(c)); return Math.atan2(v.dot(V3(N)), v.dot(V3(E))); };
    const path = plots.filter(pl => pl.crop !== 'potager').slice(0, 14).sort((a, b) => ang(a.d) - ang(b.d)).map(pl => pl.d);
    R.tractor = {o, path: path.length >= 2 ? path : plots.map(pl => pl.d), home: offset(c, -.16 / RP * sa, .16 / RP * ca), t: r() * 10};
  }
}
// poussière de pioche sur les filons où travaillent les mineurs, le jour
function mineDust(p, sunDir) {
  if (!R.mineSpots || !R.mineSpots.length || !Q().fx || !R.peopleMesh) return;
  for (const d of R.mineSpots) if (V3(d).dot(sunDir) > .12 && Math.random() < .035) { const a = Math.random() * 6.283, v = V3(offset(d, Math.cos(a) * .014, Math.sin(a) * .014)); smoke(v.multiplyScalar(surfR(p, [v.x, v.y, v.z]) + .01), .22); }
}
function moveTractor(p, t, sunDir) {
  const T = R.tractor; if (!T || !T.o.parent) return;
  const day = V3(T.home).dot(sunDir) > .05, n = T.path.length;
  let a, b, k;
  if (day) { const u = (t * .12 + T.t) % n; const i = Math.floor(u); k = u - i; a = T.path[i]; b = T.path[(i + 1) % n]; k = k < .25 ? 0 : (k - .25) / .75; } // une pause sur chaque parcelle, puis il roule à la suivante
  else { a = b = T.home; k = 0; }
  const v = V3(a).lerp(V3(b), k).normalize(), d = [v.x, v.y, v.z]; placeAt(T.o, p, d, .002);
  if (a !== b) { const tv = V3(b).sub(V3(a)); T.o.rotateY(yawAlong(T.o, [tv.x, tv.y, tv.z]) + Math.PI / 2); }
}
function buildRoads(p, SV, group) {
  const pos = [], idx = [], L = R.look, col = L ? new THREE.Color(...L.rock).lerp(new THREE.Color(...L.sand), .5) : new THREE.Color('#8a7a62');
  const strip = (line, w) => {
    if (line.length < 2) return; const base = pos.length / 3;
    for (let i = 0; i < line.length; i++) {
      const d = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], up = V3(d), t = V3(b).sub(V3(a)).normalize(), side = new THREE.Vector3().crossVectors(t, up).normalize().multiplyScalar(w / 2), c = up.clone().multiplyScalar(surfR(p, d) + .012);
      pos.push(c.x + side.x, c.y + side.y, c.z + side.z, c.x - side.x, c.y - side.y, c.z - side.z);
      if (i) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
  };
  for (const l of SV.streets) strip(l, .05); for (const l of SV.roads) strip(l, .07);
  if (R.occ) for (const l of [...SV.streets, ...SV.roads]) for (let i = 0; i < l.length; i++) R.occ.add(l[i], .045);
  if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({color: col, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2})); group.add(m);
}
// habitants : une espèce par planète (speciesOf), quelques dizaines de triangles, animée entièrement par le GPU (un appel de dessin)
// parties : 0 corps, 1/2 jambes (deux phases), 3 tête, 4 antennes, 5 yeux, 6/7 bras, 8 lueur, 9 queue, 10 cornes, 11 orbe
const SPECIES = new Map();
function speciesGeo(S) {
  if (SPECIES.has(S.key)) return SPECIES.get(S.key);
  const parts = [], sc = S.size;
  const add = (g, part, {t = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]} = {}) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g.scale(...s); g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(...t); g.scale(sc, sc, sc);
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); parts.push(g);
  };
  const prism = (r0, r1, h) => { const g = new THREE.CylinderGeometry(r1, r0, h, 3, 1, true); g.translate(0, h / 2, 0); return g; }; // base en y=0
  const hover = S.gait === 'hover', slug = S.gait === 'slug';
  const hip = hover ? .02 : S.legLen, w = .026 * S.bodyW;
  // corps
  const big = S.head === 'none' ? 1.45 : 1; // sans tête, le corps porte les yeux : il est plus massif
  const hh = (S.flat ? .011 + S.bodyH * .15 : S.bodyH * (S.body === 'tall' ? .65 : .5)) * big, hd = (S.flat ? S.bodyH * .85 : w * .4) * big, hw = w / 2 * big;
  const cy = (slug ? hh * .8 : hip + hh);
  const BODY = {drop: () => new THREE.OctahedronGeometry(1, 0), orb: () => new THREE.IcosahedronGeometry(1, 0), box: () => new THREE.BoxGeometry(2, 2, 2),
    cone: () => new THREE.CylinderGeometry(.5, 1, 2, 5, 1), tall: () => new THREE.CylinderGeometry(.8, .8, 2, 5, 1)};
  add(BODY[S.body](), 0, {t: [0, cy, 0], s: [hw, hh, hd]});
  const top = cy + hh;
  // tête
  let hr = .016 * (S.head === 'big' ? 1.45 : S.head === 'stalk' ? .75 : 1), hc;
  if (S.head === 'none') { hc = [0, cy + hh * .35, 0]; hr = Math.max(hd, hw) * .95; }
  else {
    hc = S.flat ? [0, cy + hh * .9, hd + hr * .55] : [0, top + hr * .75, 0];
    if (S.head === 'stalk') { const nl = .022; add(prism(.0025, .002, nl), 0, {t: S.flat ? [0, cy + hh * .5, hd * .8] : [0, top - .002, 0], r: [S.flat ? .6 : 0, 0, 0]}); hc = S.flat ? [0, cy + hh * .5 + nl * .85, hd * .8 + nl * .55] : [0, top + nl + hr * .5, 0]; }
    const HEAD = {round: () => new THREE.IcosahedronGeometry(hr, 0), big: () => new THREE.IcosahedronGeometry(hr, 0), flat: () => new THREE.BoxGeometry(hr * 2.4, hr * 1.1, hr * 1.8),
      cone: () => new THREE.ConeGeometry(hr, hr * 2.4, 4), stalk: () => new THREE.OctahedronGeometry(hr, 0)};
    add(HEAD[S.head](), 3, {t: hc});
  }
  const front = S.head === 'none' ? hd * .98 + .001 : S.head === 'flat' ? hr * .92 : S.head === 'cone' ? hr * .62 : hr * .9;
  const ey = hc[1] + (S.head === 'cone' ? -hr * .5 : S.head === 'none' ? 0 : hr * .1), ez = hc[2] + front, er = Math.min(hr, .016);
  // yeux : de simples facettes sombres
  const eye = (x, y, sz) => add(new THREE.PlaneGeometry(sz, sz * .75), 5, {t: [x, y, ez]});
  if (S.eyes === 1) eye(0, ey, er * .95); else if (S.eyes === 2) { eye(-er * .4, ey, er * .52); eye(er * .4, ey, er * .52); } else { eye(-er * .48, ey - er * .1, er * .42); eye(er * .48, ey - er * .1, er * .42); eye(0, ey + er * .3, er * .42); }
  // jambes / tentacules
  const lx = hw * .6, leg = (x, z, part, splay = 0) => add(prism(.0034, .0026, S.legLen), part, {t: [x, 0, z], r: [0, 0, splay]});
  if (S.legs === 2) { leg(-lx, 0, 1); leg(lx, 0, 2); }
  else if (S.legs === 3) { leg(-lx, hd * .3, 1); leg(lx, hd * .3, 2); leg(0, -hd * .5, 1, 0); }
  else if (S.legs === 4) { const z = hd * .6; leg(-lx, z, 1); leg(lx, -z, 1); leg(lx, z, 2); leg(-lx, -z, 2); }
  else if (S.legs === 6) { [[.6, 1], [0, 2], [-.6, 1]].forEach(([k, pa]) => { leg(-hw * .9, hd * k, pa, -.3); leg(hw * .9, hd * k, 3 - pa, .3); }); }
  else if (hover) for (let i = 0; i < 3; i++) { const a = i * 2.094; add(new THREE.ConeGeometry(.0042, .018, 3), 1 + i % 2, {t: [Math.cos(a) * hw * .4, hip - .009, Math.sin(a) * hd * .4], r: [Math.PI, 0, 0]}); }
  // bras
  const sh = top - hh * .3, armL = Math.min(Math.max(.014, hh * 1.2), sh * .75);
  for (let k = 0; k < S.arms / 2; k++) for (const sg of [-1, 1]) add(prism(.0028, .0022, armL), sg < 0 ? 6 : 7, {t: [sg * (hw + .002), sh - k * .009, 0], r: [Math.PI, 0, sg * -.28]});
  // appendices
  const htop = hc[1] + hr * .8;
  for (const e of S.extras) {
    if (e === 'antennae') for (const sg of [-1, 1]) { const ax = sg * hr * .45, L = .02, tl = sg * .3; add(prism(.0016, .0012, L), 4, {t: [ax, htop - .002, hc[2]], r: [0, 0, -tl]}); add(new THREE.OctahedronGeometry(.0035, 0), 8, {t: [ax - Math.sin(tl) * L, htop + Math.cos(tl) * L, hc[2]]}); }
    if (e === 'horns') for (const sg of [-1, 1]) add(new THREE.ConeGeometry(.0042, .017, 4), 10, {t: [sg * hr * .65, htop + .004, hc[2]], r: [0, 0, -sg * .55]});
    if (e === 'crest') for (let i = 0; i < 3; i++) { const z = S.flat ? hd * (.45 - i * .45) : hc[2] - hr * (i * .45 - .2), y = S.flat ? top + .002 : htop - i * hr * .25; add(new THREE.TetrahedronGeometry(.0065, 0), 8, {t: [0, y, z], s: [.5, 1.3, 1]}); }
    if (e === 'ears') for (const sg of [-1, 1]) add(new THREE.TetrahedronGeometry(.01, 0), 3, {t: [sg * (hr + .004), hc[1] + hr * .3, hc[2]], s: [1, 1.4, .3], r: [0, 0, sg * -.5]});
    if (e === 'tail') add(new THREE.ConeGeometry(.0048, .032, 4), 9, {t: [0, cy + hh * (S.flat ? .3 : -.3), -hd - .014], r: [-Math.PI / 2 - .35, 0, 0]});
    if (e === 'orb') add(new THREE.OctahedronGeometry(.0048, 0), 11, {t: [0, htop + .02, hc[2]]});
  }
  // canne à pêche et sa ligne (partie 12) : n'apparaît que pendant la pêche
  { const hx = hw + .004, hy = sh - armL * .7, L = .03; add(prism(.0009, .0005, L), 12, {t: [hx, hy, .002], r: [1.05, 0, 0]}); add(prism(.0003, .0003, .02), 12, {t: [hx, hy + Math.cos(1.05) * L, .002 + Math.sin(1.05) * L], r: [Math.PI + .25, 0, 0]}); }
  const n = parts.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), part = new Float32Array(n); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); part.set(g.attributes.part.array, o); o += g.attributes.position.count; }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('part', new THREE.BufferAttribute(part, 1)); G.computeVertexNormals();
  const out = {geo: G, piv: new THREE.Vector4(hip * sc, sh * sc, (htop - .002) * sc, -hd * sc), tris: n / 3, H: (htop + .01) * sc};
  SPECIES.set(S.key, out); return out;
}
const GAIT = {walk: 0, hop: 1, hover: 2, scuttle: 3, slug: 4}, GAIT_SPEED = {walk: 1, hop: 1.1, hover: .8, scuttle: 1.25, slug: .45};
// habitants : de vraies routines. Chacun part de chez lui, va travailler (et entre dans le bâtiment), pêche au bord de l'eau,
// part explorer au-delà de la ville, discute sur la place (bulles en langage alien), puis rentre ; la nuit, la plupart dorment.
// rôles : 0 flâneur (place), 1 travailleur (entre dans un bâtiment), 2 pêcheur, 3 explorateur, 4-5 bavards (une paire)
// routine des habitants, réglée sur l'heure locale (le soleil fait le tour de la planète en 4 minutes) :
// la nuit à la maison ; le matin on part au travail (champs, filons, bâtiments, pêche, exploration) ; le soir on rentre,
// les bavards se retrouvent sur la place en fin de journée. aP.y = durée du trajet (fraction de journée)
// rôles (aQ.z) : 0 flâneur · 1 ouvrier d'un bâtiment · 2 pêcheur · 3 explorateur · 4/5 bavards · 6 fermier · 7 mineur
const ROUTE_GLSL = `attribute vec3 aA; attribute vec3 aB; attribute vec4 aP; attribute vec3 aF; attribute vec3 aQ; uniform float time; uniform vec3 sunDir;
  vec3 rotAx(vec3 v, vec3 k, float a){ return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a)); }
  void route(out vec3 pos, out vec3 fw, out float mv, out float vis, out float act){
    float R=aQ.z; float th=atan(sunDir.x,sunDir.z), az=atan(aA.x,aA.z);
    float tau=fract((th-az)/6.28318+.5+(aP.x-.5)*.07);                     // heure locale : 0 minuit, .5 midi
    float dw=aP.y, w0=.27, w1=.71;
    if(R>2.5&&R<3.5){ w0=.23; w1=.74; }                                     // les explorateurs partent tôt
    else if(R>3.5&&R<5.5){ w0=.42; w1=.83; }                               // les bavards : l'après-midi et la soirée sur la place
    else if(R<.5){ w0=.33; w1=.79; }
    else if(R>7.5&&R<8.5){ w0=.44+aP.x*.1; w1=w0+.16; }                    // pause en milieu de journée
    else if(R>8.5){ w0=.3; w1=.66; }
    else if(R>1.5&&R<2.5){ w0=.25; w1=.68; }
    float t, dir=1.0; act=0.0;
    if(tau<w0) t=0.0; else if(tau<w0+dw) t=(tau-w0)/dw; else if(tau<w1){ t=1.0; act=1.0; } else if(tau<w1+dw){ t=1.0-(tau-w1)/dw; dir=-1.0; } else t=0.0;
    t=t*t*(3.0-2.0*t)*.25+t*.75; mv=step(.002,t)*step(t,.998)*(1.0-act);
    pos=mix(aA,aB,t); vec3 up=normalize(pos);
    vec3 f=(aB-aA)*dir; if(act>.5) f=aF-aB;
    if(act>.5&&R>5.5&&R<6.5){ float s=sin(time*.16+aP.x*30.0); pos=mix(aB,aF,.5+.5*s); f=(aF-aB)*sign(cos(time*.16+aP.x*30.0)+1e-4); mv=.45; up=normalize(pos); } // le fermier remonte ses rangs
    if(act>.5&&R>2.5&&R<3.5) f=rotAx(f,up,sin(time*.6+aP.x*30.0)*1.4); // l'explorateur scrute l'horizon
    f=f-up*dot(f,up); fw=length(f)>1e-8?normalize(f):normalize(cross(up,vec3(.3,1.0,.1)));
    float door=.006;
    float inHome=aQ.x*(1.0-smoothstep(w0-door,w0,tau)*(1.0-smoothstep(w1+dw,w1+dw+door,tau)));
    float inB=(R>.5&&R<1.5)?smoothstep(w0+dw,w0+dw+door,tau)*(1.0-smoothstep(w1-door,w1,tau)):0.0;
    float night=smoothstep(-.02,-.24,dot(normalize(aA),sunDir))*aQ.y*(1.0-act);
    vis=(1.0-inHome)*(1.0-inB)*(1.0-night);
  }`;
let BUBBLES = null;
function bubbleAtlas(seed) { // 8 bulles de dialogue, écrites dans une langue alien propre à l'espèce
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = rng(seed + 777);
  const glyphs = Array.from({length: 14}, () => { const n = 2 + Math.floor(r() * 3), segs = []; for (let i = 0; i < n; i++) segs.push(r() < .3 ? ['o', r(), r(), .12 + r() * .18] : ['l', r(), r(), r(), r()]); return segs; });
  for (let i = 0; i < 8; i++) {
    const x0 = (i % 4) * 128, y0 = Math.floor(i / 4) * 128;
    g.fillStyle = 'rgba(255,255,255,.96)'; g.strokeStyle = 'rgba(20,24,40,.25)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect ? g.roundRect(x0 + 8, y0 + 14, 112, 72, 26) : g.rect(x0 + 8, y0 + 14, 112, 72); g.moveTo(x0 + 52, y0 + 84); g.lineTo(x0 + 64, y0 + 110); g.lineTo(x0 + 74, y0 + 84); g.fill();
    g.strokeStyle = '#1b2033'; g.lineWidth = 4.5; g.lineCap = 'round';
    const n = 3 + Math.floor(r() * 2), w = 88 / n;
    for (let k = 0; k < n; k++) { const gl = glyphs[Math.floor(r() * glyphs.length)], gx = x0 + 20 + k * w, gy = y0 + 32, s = Math.min(w - 6, 36);
      g.beginPath(); for (const e of gl) { if (e[0] === 'o') { g.moveTo(gx + e[1] * s + e[3] * s, gy + e[2] * s); g.arc(gx + e[1] * s, gy + e[2] * s, e[3] * s, 0, 6.283); } else { g.moveTo(gx + e[1] * s, gy + e[2] * s); g.lineTo(gx + e[3] * s, gy + e[4] * s); } } g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function buildPeople(p, SV, plan, group) {
  R.peopleMesh = null; R.bubbles = null;
  const g = gen(p), site = plan.site, ring = Array.from({length: 8}, (_, i) => offset(site, Math.cos(i * .785) * .045, Math.sin(i * .785) * .045)); // autour du feu / de la place
  const houses = SV.houses.map(h => h.d), blds = Object.keys(plan.slots).filter(k => p.b[k]).map(k => plan.slots[k].d).concat(R.townB || []), plazas = (R.plazaDs || []).filter((d, i) => i === 0 || (p.pop >= 3 * i));
  const homes = houses.length ? houses : ring; if (homes.length + blds.length < 2) return;
  const S = speciesOf(window.__CR_SP ? {seed: window.__CR_SP} : p), SG = speciesGeo(S), r = rng(p.seed + 99), N = Math.min(Q().people, Math.round(8 + p.pop * 12)), base = new THREE.Color(F(p.owner).color), hsl = {}; base.getHSL(hsl);
  const land = d => g.info(...d).land, clearPath = (a, b) => { for (const k of [.25, .5, .75]) { const v = V3(a).lerp(V3(b), k).normalize(); if (!land([v.x, v.y, v.z])) return false; } return true; };
  // bords de mer proches (pêche) et points lointains (exploration)
  const shore = [], far = [];
  for (let i = 0; i < 160 && shore.length < 14; i++) { const a = r() * 6.283, rr = .06 + r() * .26, d = offset(site, Math.cos(a) * rr, Math.sin(a) * rr); if (!land(d) || (R.occ && R.occ.hit(d, .06))) continue; for (const da of [0, 1.57, 3.14, 4.71]) { const w = offset(d, Math.cos(a + da) * .02, Math.sin(a + da) * .02); if (!land(w)) { shore.push({d, w}); break; } } }
  for (let i = 0; i < 80 && far.length < 10; i++) { const a = r() * 6.283, rr = .3 + r() * .22, d = offset(site, Math.cos(a) * rr, Math.sin(a) * rr); if (land(d) && clearPath(site, d) && !(R.occ && R.occ.hit(d, .06))) far.push({d, w: offset(site, Math.cos(a) * (rr + .2), Math.sin(a) * (rr + .2))}); }
  const geo = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'part']) geo.setAttribute(k, SG.geo.attributes[k]); geo.instanceCount = N;
  const A = new Float32Array(N * 3), B = new Float32Array(N * 3), PP = new Float32Array(N * 4), C = new Float32Array(N * 3), FF = new Float32Array(N * 3), QQ = new Float32Array(N * 3), spd = GAIT_SPEED[S.gait];
  const sv = d => { const v = V3(d).multiplyScalar(surfR(p, d)); return [v.x, v.y, v.z]; }, jit = (d, k = .012) => offset(d, (r() - .5) * k, (r() - .5) * k);
  const talk = [], plots = R.plots || [], dur = (a, b, k = 1) => clamp(V3(a).angleTo(V3(b)) * 1.7 / spd * k, .012, .14);
  // filons proches de la ville (le premier de métal, le premier de cristaux) : les mineurs vont y taper la roche
  const mines = (p.type === 'gaz' ? [] : depSites(p)).slice(0, 4).filter(s => V3(s.d).angleTo(V3(site)) < .75);
  R.mineSpots = mines.map(s => s.d);
  // vergers : les arbres proches des villages, cueillis à la belle saison (biomes où poussent de vrais arbres)
  const SP = settlementPlan(p), centers = [site, ...SP.annexes.filter(a => p.pop >= a.unlock).map(a => a.center)];
  const fruit = Q().flora > 0 && ['forest', 'autumn', 'tropical', 'boreal'].includes(R.look && R.look.biome) ? decoSites(p, Math.max(1, Q().flora)).flora.filter(f => centers.some(c => V3(c).angleTo(V3(f.d)) < .22 && V3(c).angleTo(V3(f.d)) > .05) && !(R.occ && R.occ.hit(f.d, .03))).slice(0, 24) : [];
  for (let i = 0; i < N; i++) {
    const home = homes[Math.floor(r() * homes.length)], x = r();
    let role = 0, b, face, len, cu = 0;
    if (shore.length && x < (cu += .1)) { const s0 = shore[Math.floor(r() * shore.length)]; role = 2; b = s0.d; face = s0.w; }
    else if (far.length && p.b.rec && x < (cu += Math.min(.22, .06 + .03 * p.b.rec))) { /* les récolteurs partent explorer la planète */ const f0 = far[Math.floor(r() * far.length)]; role = 3; b = jit(f0.d, .03); face = f0.w; }
    else if (plots.length && x < (cu += Math.min(.34, .06 + .025 * plots.length))) { // aux champs : chacun remonte un rang de sa parcelle
      const pl = plots[Math.floor(r() * plots.length)], cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw), o = (r() - .5) * .03, h = .016;
      role = 6; b = offset(pl.d, -cy * h - sy * o, -sy * h + cy * o); face = offset(pl.d, cy * h - sy * o, sy * h + cy * o);
    }
    else if (mines.length && x < (cu += .13)) { const m0 = mines[Math.floor(r() * mines.length)], a = r() * 6.283, rr = .016 + r() * .01; role = 7; b = offset(m0.d, Math.cos(a) * rr, Math.sin(a) * rr); face = m0.d; }
    else if (fruit.length && x < (cu += .1)) { const t0 = fruit[Math.floor(r() * fruit.length)], a = r() * 6.283; role = 9; b = offset(t0.d, Math.cos(a) * .012, Math.sin(a) * .012); face = t0.d; }
    else if (x < (cu += .26) && i + 1 < N) { // une paire de bavards : même rendez-vous, face à face, même horaire
      const c0 = jit((plazas.length ? plazas : ring)[Math.floor(r() * (plazas.length || ring.length))], .03), a = r() * 6.283, o = .0045;
      talk.push(i, i + 1); const h2 = homes[Math.floor(r() * homes.length)], ph = r();
      for (const [k, sg, hm] of [[i, 1, home], [i + 1, -1, h2]]) {
        const bb = offset(c0, Math.cos(a) * o * sg, Math.sin(a) * o * sg), col = new THREE.Color().setHSL(hsl.h + S.hue + (r() - .5) * .08, clamp(hsl.s + (r() - .5) * .25, .2, 1), clamp(hsl.l + (r() - .5) * .32, .22, .82));
        A.set(sv(jit(hm)), k * 3); B.set(sv(bb), k * 3); FF.set(sv(c0), k * 3); PP.set([ph, dur(hm, bb), 3.2 + r() * 4.5, .82 + r() * .36], k * 4); C.set([col.r, col.g, col.b], k * 3);
        QQ.set([houses.length ? 1 : 0, r() < .85 ? 1 : 0, sg > 0 ? 4 : 5], k * 3);
      }
      i++; continue;
    }
    else if (blds.length && x < (cu += .18)) { role = 1; b = blds[Math.floor(r() * blds.length)]; face = site; }
    else if (r() < .45) { role = 8; const hm = homes[Math.floor(r() * homes.length)]; b = plazas.length && r() < .5 ? jit(plazas[Math.floor(r() * plazas.length)], .06) : jit(hm, .02); face = r() < .5 ? site : home; } // pause : assis devant chez soi ou sur la place
    else { b = (plazas.length && r() < .6 ? jit(plazas[Math.floor(r() * plazas.length)], .05) : ring[Math.floor(r() * ring.length)]); face = site; }
    len = V3(home).angleTo(V3(b));
    const c = new THREE.Color().setHSL(hsl.h + S.hue + (r() - .5) * .08, clamp(hsl.s + (r() - .5) * .25, .2, 1), clamp(hsl.l + (r() - .5) * .32, .22, .82));
    // fréquence du cycle : la marche se fait à vitesse à peu près constante, quelle que soit la distance
    const fq = dur(home, b, role === 3 ? .8 : 1);
    A.set(sv(jit(home)), i * 3); B.set(sv(role === 1 ? b : jit(b, .01)), i * 3); FF.set(sv(face), i * 3);
    PP.set([r(), fq, 3.2 + r() * 4.5, .82 + r() * .36], i * 4); C.set([c.r, c.g, c.b], i * 3);
    QQ.set([houses.length ? 1 : 0, r() < .85 ? 1 : 0, role], i * 3);
  }
  for (const [k, a] of [['aA', A], ['aB', B], ['aP', PP], ['aCol', C], ['aF', FF], ['aQ', QQ]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, a === PP ? 4 : 3));
  const mat = R.peopleMat || (R.peopleMat = new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {time: {value: 0}, birth: {value: -1}, gait: {value: 0}, piv: {value: new THREE.Vector4()}, sunDir: {value: new THREE.Vector3(1, 0, 0)}},
    vertexShader: ROUTE_GLSL + `attribute vec3 aCol; attribute float part; uniform float birth; uniform float gait; uniform vec4 piv; varying vec3 vC; varying float vL;
      vec2 rot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(v.x*c-v.y*s, v.x*s+v.y*c); }
      void main(){ vec3 pos, fw; float mv, vis, act; route(pos, fw, mv, vis, act); vec3 up=normalize(pos); vec3 rt=normalize(cross(up,fw));
        float R=aQ.z; float fish=(R>1.5&&R<2.5)?act:0.0; float farmA=(R>5.5&&R<6.5)?act:0.0; float mineA=(R>6.5&&R<7.5)?act:0.0; float restA=(R>7.5&&R<8.5)?act:0.0; float pickA=R>8.5?act:0.0; float talkOn=(R>3.5&&R<5.5)?act*step(0.0,sin(time*1.1+aP.x*9.0)*(R>4.5?-1.0:1.0)):0.0;
        float bk=birth<0.0?1.0:clamp((time-birth-aP.z)/.45,0.0,1.0); float bx=bk-1.0; float sp=(bk>=1.0?1.0:(bk<=0.0?0.0:1.0+3.4*bx*bx*bx+2.4*bx*bx))*aP.w*vis; int g=int(gait+.5); int ip=int(part+.5);
        float ph=time*(g==3?22.0:13.0)+aP.x*40.0; float sw=abs(sin(ph)); float bob=0.0; vec3 q=position;
        if(ip==12&&fish<.5) q=vec3(0.0,piv.y*.6,0.0);
        if(ip==12) q.y+=sin(time*1.6+aP.x*20.0)*.0015*(q.z);
        if(restA>.5) bob=-.009*aP.w; else if(pickA>.5) bob=fract(time*.35+aP.x*5.0)<.75?.003:-.006; else if(mineA>.5) bob=-abs(sin(time*3.77+aP.x*7.0*6.283))*.003; else if(farmA>.5) bob=-.004; else if(g==0) bob=sw*.005*mv; else if(g==1){ float h=abs(sin(ph*.5)); bob=h*.022*mv; q.y*=1.0-.14*(1.0-h)*mv; } else if(g==2) bob=.003+sin(time*2.0+aP.x*11.0)*.003; else if(g==3) bob=sw*.0015*mv;
        else { float k=sin(ph*.5)*mv; q.z*=1.0+.14*k; q.y*=1.0-.09*k; }
        if(ip==1||ip==2){ float sg=ip==1?1.0:-1.0; float a=g==0?sin(ph)*.75*mv*sg:g==3?sin(ph)*.5*mv*sg:g==2?sin(time*2.4+aP.x*9.0+sg)*.35:0.0; vec2 yz=rot(vec2(q.y-piv.x,q.z),a); q.y=yz.x+piv.x; q.z=yz.y; }
        if(ip==6||ip==7){ float sg=ip==6?1.0:-1.0; float a=(g==0||g==3)?-sin(ph)*.55*mv*sg:sin(time*1.7+aP.x*5.0+sg)*.2;
          if(fish>.5&&ip==7) a=-.9+sin(time*1.6+aP.x*20.0)*.08;                       // tient la canne
          if(talkOn>.5) a=-.5-.45*abs(sin(time*5.0+aP.x*17.0+sg*1.3));                // gesticule en parlant
          if(farmA>.5) a=-.75-.35*abs(sin(time*3.4+aP.x*20.0));                          // bine la terre
          if(pickA>.5){ float u=fract(time*.35+aP.x*5.0); a=u<.75?-2.6+.3*sin(time*3.0+sg*1.6+aP.x*9.0):-.4; } // cueille dans l'arbre, puis dépose au panier
          if(restA>.5) a=.15;                                                             // bras ballants
          if(mineA>.5){ float u=fract(time*1.2+aP.x*7.0); a=u<.72?mix(-.3,-2.5,u/.72):mix(-2.5,-.3,(u-.72)/.28); } // lève la pioche et frappe la roche
          vec2 yz=rot(vec2(q.y-piv.y,q.z),a); q.y=yz.x+piv.y; q.z=yz.y; }
        if(ip==4) q.x+=sin(time*3.0+aP.x*20.0)*.08*(q.y-piv.z);
        if(ip==9) q.x+=sin(time*4.0+aP.x*13.0)*.45*(piv.w-q.z);
        if(ip==11) q.y+=sin(time*2.5+aP.x*7.0)*.004;
        vec3 w=pos+up*bob*aP.w+(rt*q.x+up*q.y+fw*q.z)*sp; vec3 nw=normalize(rt*normal.x+up*normal.y+fw*normal.z);
        vec3 c=aCol; float lit=1.0;
        if(ip==3) c=mix(c,vec3(1.0),.22); else if(ip==1||ip==2) c*=.62; else if(ip==6||ip==7) c*=.8; else if(ip==4) c=mix(c,vec3(1.0),.4); else if(ip==5) c=vec3(.06,.07,.1);
        else if(ip==8||ip==11){ c=mix(c,vec3(1.0),.65); lit=0.0; } else if(ip==9) c*=.85; else if(ip==10) c=mix(c,vec3(1.0,.95,.85),.55); else if(ip==12) c=vec3(.35,.24,.14);
        vC=c; vL=mix(1.15,clamp(abs(dot(nw,sunDir))*.5+dot(up,sunDir)*.45+.4,.25,1.15),lit); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
    fragmentShader: 'varying vec3 vC; varying float vL; void main(){ gl_FragColor=vec4(vC*vL,1.0); }'}));
  mat.uniforms.gait.value = GAIT[S.gait]; mat.uniforms.piv.value.copy(SG.piv);
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; group.add(m); R.peopleMesh = m;
  R.ppuff = PV.emerge ? Array.from({length: Math.min(N, 36)}, (_, i) => ({z: PP[i * 4 + 2], p: new THREE.Vector3(A[i * 3], A[i * 3 + 1], A[i * 3 + 2])})) : null;
  // bulles de dialogue au-dessus des bavards (une langue alien par espèce)
  if (talk.length && Q().fx > 0) {
    const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); bg.instanceCount = talk.length;
    const pick_ = (src, n) => { const o = new Float32Array(talk.length * n); talk.forEach((k, i) => o.set(src.subarray(k * n, k * n + n), i * n)); return o; };
    for (const [k, a, n] of [['aA', A, 3], ['aB', B, 3], ['aP', PP, 4], ['aF', FF, 3], ['aQ', QQ, 3]]) bg.setAttribute(k, new THREE.InstancedBufferAttribute(pick_(a, n), n));
    const bm = new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {time: mat.uniforms.time, sunDir: mat.uniforms.sunDir, map: {value: bubbleAtlas(S.key.length * 131 + p.seed)}, H: {value: SG.H}, scale: {value: innerHeight}},
      vertexShader: ROUTE_GLSL + `uniform float H; uniform float scale; varying float vI; varying float vV;
        void main(){ vec3 pos, fw; float mv, vis, act; route(pos, fw, mv, vis, act); float R=aQ.z;
          float on=act*vis*step(0.0,sin(time*1.1+aP.x*9.0)*(R>4.5?-1.0:1.0)); vV=on;
          vI=floor(fract(floor(time*1.1/3.14159+aP.x*5.0)*.618+aP.x)*8.0);
          vec4 mv4=viewMatrix*vec4(pos+normalize(pos)*H*aP.w*1.9,1.0); gl_PointSize=on>.5?clamp(scale*.075/-mv4.z,0.0,110.0):0.0; gl_Position=projectionMatrix*mv4; }`,
      fragmentShader: `uniform sampler2D map; varying float vI; varying float vV; void main(){ if(vV<.5) discard; vec2 uv=vec2((mod(vI,4.0)+gl_PointCoord.x)/4.0,1.0-(floor(vI/4.0)+gl_PointCoord.y)/2.0); vec4 t=texture2D(map,uv); if(t.a<.05) discard; gl_FragColor=t; }`});
    const pts = new THREE.Points(bg, bm); pts.frustumCulled = false; pts.renderOrder = 6; group.add(pts); R.bubbles = pts;
  }
}
function instScatter(group, p, models, items, sink) {
  const by = models.map(() => []), dummy = new THREE.Object3D();
  items.forEach((f, i) => by[(f.m ?? i) % models.length].push(f));
  by.forEach((list, mi) => {
    if (!list.length) return; const tpl = models[mi]; tpl.updateMatrixWorld(true);
    tpl.traverse(c => {
      if (!c.isMesh) return; const local = c.matrixWorld.clone(), im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
      list.forEach((f, k) => { dummy.position.set(0, 0, 0); dummy.quaternion.identity(); dummy.scale.set(1, 1, 1); placeAt(dummy, p, f.d, sink); dummy.rotateY(f.t ? yawAlong(dummy, f.t) + (f.r || 0) : f.r); dummy.scale.setScalar(f.s); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix.clone().multiply(local)); });
      im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; group.add(im);
    });
  });
}
function buildDeco(p) {
  const {deco} = R; while (deco.children.length) { const c = deco.children[0]; deco.remove(c); if (c.isInstancedMesh) c.dispose && c.dispose(); }
  R.decoFor = p.id + ':' + Math.round((p.owner ? p.vit : 100) / 10);
  if (Q().flora <= 0) return; // qualité Économie : pas de végétation
  if (!ensureBiome(R.look && R.look.biome)) { R.decoFor = null; return; } // modèles en cours de chargement
  const bio = R.look && R.look.biome, bl = DECOM.biomes[bio], fl = bl && bl.length ? bl : DECOM.flora[p.type] || [], rk = bl && bl.length ? [] : DECOM.rocks; if (!fl.length && !rk.length) return;
  const dens = Q().flora, ds = decoSites(p, Math.max(1, dens)), keep = p.owner ? clamp(p.vit / 100, .05, 1) : 1, dummy = new THREE.Object3D();
  const scatter = (models, list, sink, filter) => instScatter(deco, p, models, list.filter(filter), sink);
  const tint = (R.look && R.look.flora && (!bl || bio === 'alien')) ? new THREE.Color(...R.look.flora) : null;
  const flT = !tint ? fl : fl.map(m => { const c = m.clone(true); c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.lerp(tint, .55); } }); return c; });
  // contraste avec le sol vu du ciel : la végétation est légèrement assombrie
  const flD = flT.map(m => { const c = m.clone(true); c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(.78); } }); return c; });
  // chaque plante et chaque rocher réserve sa place : plus rien ne se chevauche (bâtiments, maisons, routes, champs, filons, autres arbres)
  ds.flora.forEach((f, i) => { if (f.m == null) f.m = i; }); ds.rocks.forEach((f, i) => { if (f.m == null) f.m = i; });
  const occ = R.occ || makeOcc(), roomy = (models, f, i, k) => { const rad = footR(models[(f.m ?? i) % models.length]) * f.s * k; if (occ.hit(f.d, rad)) return false; occ.add(f.d, rad); return true; };
  if (rk.length) scatter(rk, ds.rocks, -.06, (f, i) => roomy(rk, f, i, .8));
  if (fl.length) scatter(flD, ds.flora, -.03, (f, i) => f.v <= keep && (dens >= 1 || ((i * .6180339) % 1) < dens) && roomy(flD, f, i, .62));
}
// rovers qui circulent entre les bâtiments
function buildRovers(p, plan, group) {
  R.rovers = []; if (!DECOM.rovers.length || !p.owner || p.pop < 1) return;
  const ks = Object.keys(plan.slots).filter(k => p.b[k]), n = Math.min(DECOM.rovers.length + 2, Math.floor(1 + p.pop / 4), ks.length - 1);
  for (let i = 0; i < n; i++) {
    const a = plan.slots[ks[0]].d, b = plan.slots[ks[1 + i % (ks.length - 1)]].d, m = DECOM.rovers[i % DECOM.rovers.length].clone(true);
    group.add(m); R.rovers.push({m, a: V3(a), b: V3(b), ph: i * 1.7, sp: .05 + i * .01});
  }
}
function moveRovers(p, t) {
  for (const rv of R.rovers || []) {
    const u = (Math.sin(t * rv.sp + rv.ph) + 1) / 2, d = rv.a.clone().lerp(rv.b, u).normalize(), d2 = rv.a.clone().lerp(rv.b, Math.min(1, u + .01)).normalize();
    const dir = Math.cos(t * rv.sp + rv.ph) >= 0 ? 1 : -1;
    placeAt(rv.m, p, [d.x, d.y, d.z], .005);
    const fwd = d2.sub(d).multiplyScalar(dir); const up = d.clone(); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    if (fwd.lengthSq() > 0) { const q = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, up); rv.m.quaternion.setFromRotationMatrix(q); rv.m.rotateY(Math.PI); }
  }
}

const shipGeo = (() => { const g = new THREE.ConeGeometry(.12, .45, 4); g.rotateX(Math.PI / 2); return g; })();

// ---------- scène ----------
// caméra libre autour du globe (« trackball ») : aucune butée aux pôles, inertie douce
class FreeOrbit {
  constructor(cam, el) {
    Object.assign(this, {cam, el, target: new THREE.Vector3(), minDistance: 1, maxDistance: 100, rotateSpeed: .5, zoomSpeed: .9, vx: 0, vy: 0, drag: null, zoomTo: null, tilt: 0, orient: null});
    // deux doigts : pincer pour zoomer, tourner les doigts pour pivoter la vue, glisser verticalement pour incliner (comme une carte)
    this.pts = new Map();
    const pinch = () => { const [a, b] = [...this.pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const two = () => { const [a, b] = [...this.pts.values()]; return {ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2}; };
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => { this.pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (this.pts.size === 2) { this.drag = null; this.pd = pinch(); this.g2 = two(); this.lock = null; this.p0 = this.pd; this.g0 = this.g2; return; } if (e.pointerType === 'mouse' && e.button === 2) { this.orient = {x: e.clientX, y: e.clientY, id: e.pointerId}; return; } if (e.button !== 0 && e.pointerType === 'mouse') return; this.drag = {x: e.clientX, y: e.clientY, id: e.pointerId}; this.vx = this.vy = 0; });
    // le geste se verrouille sur ce qu'il fait d'abord : pincer (zoom seul), tourner les doigts (pivoter seul) ou glisser à deux doigts (incliner seul), jusqu'au lâcher
    const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    addEventListener('pointermove', e => { if (!this.pts.has(e.pointerId)) return; this.pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (this.pts.size !== 2 || !this.pd) return;
      const d = pinch(), g = two();
      if (!this.lock) { const dz = Math.abs(d - this.p0), dr = Math.abs(wrap(g.ang - this.g0.ang)) * d / 2, dt = Math.abs(g.my - this.g0.my);
        if (Math.max(dz, dr, dt) < 14) return; this.lock = dz >= dr && dz >= dt ? 'zoom' : dr >= dt ? 'roll' : 'tilt'; this.pd = d; this.g2 = g; this.zoomTo = null; return; }
      if (this.lock === 'zoom') { const len = this.cam.position.distanceTo(this.target); this.zoomTo = clamp((this.zoomTo || len) * this.pd / Math.max(1, d), this.minDistance, this.maxDistance); }
      else if (this.lock === 'roll') this.roll(wrap(g.ang - this.g2.ang));
      else this.tiltBy((g.my - this.g2.my) * -2.4 / Math.max(300, el.clientHeight));
      this.pd = d; this.g2 = g; });
    // clic droit glissé (PC) : horizontal pour pivoter la vue, vertical pour incliner
    addEventListener('pointermove', e => { const o = this.orient; if (!o || o.id !== e.pointerId) return; this.roll((e.clientX - o.x) * 3.2 / Math.max(300, el.clientWidth)); this.tiltBy((e.clientY - o.y) * -2.4 / Math.max(300, el.clientHeight)); o.x = e.clientX; o.y = e.clientY; });
    addEventListener('pointerup', e => { if (this.orient && this.orient.id === e.pointerId) this.orient = null; });
    const up = e => { this.pts.delete(e.pointerId); if (this.pts.size < 2) { this.pd = this.g2 = null; this.lock = null; } };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('pointermove', e => { const d = this.drag; if (!d || d.id !== e.pointerId) return; const k = 2.6 / Math.max(300, el.clientHeight) * this.rotateSpeed / .5; this.vx = -(e.clientX - d.x) * k; this.vy = -(e.clientY - d.y) * k; this.apply(this.vx, this.vy); d.x = e.clientX; d.y = e.clientY; });
    addEventListener('pointerup', e => { if (this.drag && this.drag.id === e.pointerId) this.drag = null; });
    // au dézoom maximal, insister encore fait remonter vers la carte galactique (molette ou pincement)
    const out = amt => { const now = performance.now(); if (!this.push || now - this.push.t > 700) this.push = {v: 0, t: now}; this.push.v += amt; this.push.t = now; if (this.push.v > 1) { this.push = null; bus.emit('planetOut'); } };
    el.addEventListener('wheel', e => { if (e.deltaY > 0 && !(R && R.intro) && this.cam.position.distanceTo(this.target) >= this.maxDistance - .08 && (this.zoomTo == null || this.zoomTo >= this.maxDistance - .08)) out(Math.min(.6, Math.abs(e.deltaY) / 260)); }, {passive: true});
    addEventListener('pointermove', e => { if (this.pts.size !== 2 || !this.pts.has(e.pointerId)) { this.lp = null; return; } const [a, b] = [...this.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.lp && this.lock === 'zoom' && d < this.lp && this.cam.position.distanceTo(this.target) >= this.maxDistance - .08 && !(R && R.intro)) out((this.lp - d) / 120); this.lp = d; });
    el.addEventListener('wheel', e => { e.preventDefault(); const len = this.cam.position.distanceTo(this.target); this.zoomTo = clamp((this.zoomTo || len) * Math.exp(Math.sign(e.deltaY) * Math.min(.3, Math.abs(e.deltaY) * .0012 * this.zoomSpeed)), this.minDistance, this.maxDistance); }, {passive: false});
  }
  roll(a) { const d = this.cam.position.clone().sub(this.target).normalize(); this.cam.up.applyAxisAngle(d, a); this.cam.lookAt(this.target); }
  tiltBy(v) { this.tilt = clamp(this.tilt + v, -.8, .75); }
  apply(ax, ay) {
    const c = this.cam; c.updateMatrixWorld(); const up = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1).normalize(), right = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(up, ax).multiply(new THREE.Quaternion().setFromAxisAngle(right, ay));
    c.position.sub(this.target).applyQuaternion(q).add(this.target); c.up.copy(up).applyQuaternion(q); c.lookAt(this.target);
  }
  update() {
    if (!this.drag && (Math.abs(this.vx) > 1e-5 || Math.abs(this.vy) > 1e-5)) { this.apply(this.vx, this.vy); this.vx *= .9; this.vy *= .9; }
    const off = this.cam.position.clone().sub(this.target); let len = off.length();
    // zoom amorti en échelle logarithmique, indépendant de la cadence d'image : glisse doucement vers la distance visée
    const now = performance.now(), dt = Math.min(.1, (now - (this.lt || now)) / 1000); this.lt = now;
    if (this.zoomTo != null) { len = Math.exp(Math.log(len) + (Math.log(this.zoomTo) - Math.log(len)) * (1 - Math.exp(-dt * 6.5))); if (Math.abs(this.zoomTo - len) < .002) this.zoomTo = null; }
    off.setLength(clamp(len, this.minDistance, this.maxDistance)); this.cam.position.copy(this.target).add(off); this.cam.lookAt(this.target);
  }
}
export function initPlanet(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: Q().aa});
  renderer.setPixelRatio((window.CR_QUAL || {}).dpr || Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020309);
  const cam = new THREE.PerspectiveCamera(42, 1, .1, 4000);
  const ctl = new FreeOrbit(cam, canvas);
  Object.assign(ctl, { minDistance: RP + 1.75, maxDistance: 34, rotateSpeed: .5, zoomSpeed: .9});
  const glow = glowTex();
  // ciel étoilé
  { const n = 3500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 6.283, s = Math.sqrt(1 - u * u); p.set([Math.cos(t) * s * 1500, u * 1500, Math.sin(t) * s * 1500], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({size: 1.4, color: 0xc8d2ff, sizeAttenuation: false, transparent: true, opacity: .8}))); }
  const sun = new THREE.DirectionalLight(0xffffff, 1.15); scene.add(sun);
  const amb = new THREE.AmbientLight(0x8090b8, .22); scene.add(amb);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); sunSprite.scale.set(160, 160, 1); scene.add(sunSprite);
  // planète : couleur + relief (texture peinte), détail procédural de près, mers brillantes, lumières de nuit
  // planète low poly : une couleur par facette, éclairage plat, mers brillantes, lumières de nuit
  // planète « flat design » : les champs (altitude, taches de biome, crêtes) sont seuillés en aplats nets, antialiasés
  const C3 = () => ({value: new THREE.Color()});
  const planetMat = new THREE.ShaderMaterial({
    extensions: {derivatives: true},
    uniforms: {g1: C3(), g2: C3(), rock: C3(), peak: C3(), sand: C3(), liq: C3(), liqDeep: C3(), hasSea: {value: 1}, lavaSea: {value: 0}, caps: {value: 1}, gas: {value: 0},
      bioCol: {value: new THREE.Color('#4fffd0')}, bioK: {value: 0}, lights: {value: null}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, camPos: {value: new THREE.Vector3()}, vit: {value: 1}, amb: {value: .1}, lightK: {value: 1.4}, time: {value: 0}, glowCol: {value: new THREE.Color('#ff6a20')}, waves: {value: 0}},
    vertexShader: `attribute vec4 aFld; attribute float aLiq; varying vec4 vF; varying float vLiq; varying vec3 vN; varying vec3 vPos; varying vec3 vDir;
      void main(){ vF=aFld; vLiq=aLiq; vN=normalize(mat3(modelMatrix)*normal); vDir=normalize(position); vPos=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.0); }`,
    fragmentShader: `uniform vec3 g1; uniform vec3 g2; uniform vec3 rock; uniform vec3 peak; uniform vec3 sand; uniform vec3 liq; uniform vec3 liqDeep; uniform float hasSea; uniform float lavaSea; uniform float caps; uniform float gas;
      uniform vec3 bioCol; uniform float bioK; uniform sampler2D lights; uniform vec3 sunDir; uniform vec3 camPos; uniform float vit; uniform float amb; uniform float lightK; uniform float time; uniform vec3 glowCol; uniform float waves;
      varying vec4 vF; varying float vLiq; varying vec3 vN; varying vec3 vPos; varying vec3 vDir;
      float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vnoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float edge(float x, float t){ float e=fwidth(x)*.8+1e-5; return smoothstep(t-e,t+e,x); }
      void main(){
        float alt=vF.x, va=vF.y, rid=vF.z, cr=vF.w; float land=1.0-edge(vLiq,.5); vec3 c;
        if(gas>.5){ c=mix(g1,g2,edge(va,.5)); c=mix(c,peak,edge(rid,.82)*.6); c=mix(c,rock,edge(va,.9)*.5); land=1.0; }
        else {
          c=mix(g1,g2,edge(va,.52));
          c=mix(sand,c,hasSea>.5?edge(alt+(va-.5)*.05,.115):1.0); // plages larges, au contour irrégulier
          c=mix(c,rock,edge(alt+rid,.34));
          c=mix(c,peak,edge(alt+rid*.5,.66));
          float lat=abs(asin(clamp(vDir.y,-1.0,1.0))); c=mix(c,peak,edge(lat+va*.12,1.33)*caps);
          vec3 w=mix(liqDeep,liq,edge(alt,-.2)); w=mix(w,mix(liq,vec3(1.0),.18),edge(alt,-.05));
          // vagues (Équilibrée et Splendeur) : lignes d'écume qui avancent vers les plages, crêtes qui moutonnent au large
          if(waves>.5&&hasSea>.5){
            float wm=1.0-land, sh=clamp(1.0+alt/.09,0.0,1.0);
            float ph=alt*90.0-time*1.4+vnoise(vDir*24.0)*4.0;
            float foam=edge(sin(ph)*.5+.5,.9)*sh*sh*(.55+.45*vnoise(vDir*60.0+time*.2));
            float shore=edge(alt,-.012)*(.6+.4*sin(time*2.0+vnoise(vDir*40.0)*6.0));
            float s1=sin(dot(vDir,vec3(.8,.1,.6))*80.0+time*.9+vnoise(vDir*6.0)*6.0), s2=sin(dot(vDir,vec3(-.3,.55,.78))*63.0-time*.7+vnoise(vDir*5.0+3.0)*6.0);
            w=mix(w*.97,w*1.04,s1*s2*.5+.5);                                               // houle : ondulation douce de la surface
            float crest=edge(s1*.5+.5,.975)*edge(s2*.5+.5,.72)*(1.0-sh)*.45;                 // petites crêtes blanches au large
            w=mix(w,vec3(1.0),clamp(foam*.8+crest*.45+shore*.7,0.0,1.0));
          }
          c=mix(w,c,land);
          float lava=edge(cr,.5); c=mix(c,glowCol,lava);
          cr=lava;
        }
        float gr=dot(c,vec3(.3,.59,.11)); c=mix(c,mix(vec3(gr),vec3(.46,.38,.29),.6),(1.0-vit)*.75*land);
        vec3 N=normalize(vN);
        if(waves>.5&&hasSea>.5&&land<.5){ vec3 q2=vDir*55.0+vec3(time*.3,0.0,-time*.22); N=normalize(N+(vec3(vnoise(q2),vnoise(q2+19.0),vnoise(q2+41.0))-.5)*.32); } // reflets mouvants
        float d=dot(N,sunDir); float lit=clamp(d*.9+.18,0.0,1.0); vec3 col=c*(amb+lit*.95);
        vec3 V=normalize(camPos-vPos); vec3 H=normalize(sunDir+V); col+=pow(max(dot(N,H),0.0),60.0)*.3*lit*(1.0-land)*vec3(1.0,.95,.85);
        float night=smoothstep(.12,-.22,dot(vDir,sunDir));
        vec2 uv=vec2(atan(vDir.z,-vDir.x)/6.2831853, .5+asin(clamp(vDir.y,-1.0,1.0))/3.1415927); if(uv.x<0.0) uv.x+=1.0;
        float ld=texture2D(lights,uv).r; vec3 lc=vec3(1.0,.7,.36)*edge(ld,.32)*.3+vec3(1.0,.88,.62)*edge(ld,.66)*.3;
        col+=lc*night*lightK*land;
        if(bioK>0.0){ float bn=vnoise(vDir*11.0)*.65+vnoise(vDir*23.0)*.35; float b=edge(bn,.62)*.55+edge(bn,.72)*.45; col+=bioCol*b*land*night*bioK*(.75+.25*sin(time*.8)); }
        col+=glowCol*cr*.8*(.5+.5*night); col+=c*(1.0-land)*lavaSea*(.55+.25*sin(time*1.5+vPos.x*2.0));
        gl_FragColor=vec4(col,1.0); }`
  });
  const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(RP, 4), planetMat); scene.add(planet);
  // nuages en aplats : le canal alpha est seuillé (bords nets mais lisses)
  const cloudMat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, extensions: {derivatives: true},
    uniforms: {map: {value: null}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, color: {value: new THREE.Color('#ffffff')}, camPos: {value: new THREE.Vector3()}, fade: {value: 0}},
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 sunDir; uniform vec3 color; uniform vec3 camPos; uniform float fade; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main(){ float a=texture2D(map,vUv).a; float e=fwidth(a)*.8+1e-4; float m=smoothstep(.42-e,.42+e,a)*.88; float m2=smoothstep(.62-e,.62+e,a);
        float l=clamp(dot(normalize(vN),sunDir)*1.1+.15,0.0,1.0); vec3 c=color*mix(.82,1.0,m2)*(.12+l*.95); // dégagés au centre de la vue (surtout de près) : on voit la surface, les nuages restent visibles vers les bords
        float rim=1.0-clamp(dot(normalize(vN),normalize(camPos-vW)),0.0,1.0); float keep=mix(1.0-fade,1.0,smoothstep(.25,.72,rim));
        gl_FragColor=vec4(c,m*keep*(.25+.75*smoothstep(-.3,.2,dot(normalize(vN),sunDir)))); }`});
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.25, 96, 64), cloudMat); scene.add(clouds);
  // nuages animés calculés par la carte graphique (qualités Équilibrée et Splendeur) : formes nettes en aplats, dérive lente,
  // éclairs dans les masses épaisses côté nuit ; une seconde couche de cirrus plus haute en Splendeur
  const cloudFrag = kind => SNOISE + `
    uniform vec3 sunDir; uniform vec3 color; uniform vec3 camPos; uniform float fade; uniform float t; uniform float cov; uniform float seed; uniform float oct; uniform float storm; uniform vec3 tint;
    varying vec3 vO; varying vec3 vN; varying vec3 vW;
    float fbm(vec3 p){ float f=0.0, a=.5; for(int i=0;i<6;i++){ if(float(i)>=oct) break; f+=a*snoise(p); p=p*2.07+vec3(3.1,1.7,5.3); a*=.5; } return f; }
    void main(){
      vec3 d=normalize(vO); vec3 N=normalize(vN); float sl=dot(N,sunDir);
      ${kind ? `
      vec3 w=vec3(snoise(d*1.1+seed+t*.004),snoise(d*1.1+seed+9.0),0.0)*.4;
      float n=fbm(d*vec3(1.4,6.5,1.4)+w+vec3(t*.03,0.0,seed))*.5+.5;
      float e=fwidth(n)*.9+1e-4; float m=smoothstep(.62-e,.62+e,n)*smoothstep(.95,.4,abs(d.y));
      vec3 c=mix(color,tint,.35)*(.25+clamp(sl*1.1+.2,0.0,1.0)*.9);
      float rim=1.0-clamp(dot(N,normalize(camPos-vW)),0.0,1.0); float keep=mix(1.0-fade,1.0,smoothstep(.25,.72,rim));
      gl_FragColor=vec4(c,m*.42*keep*(.2+.8*smoothstep(-.3,.2,sl)));` : `
      vec3 w=vec3(snoise(d*1.3+seed),snoise(d*1.3+seed+7.0),snoise(d*1.3+seed+13.0))*.38;
      float band=.06*cos(d.y*9.0);
      float n=fbm(d*vec3(1.5,2.3,1.5)+w+vec3(t*.012,t*.003,seed))*.5+.5+band;
      float th=1.0-cov, e=fwidth(n)*.8+1e-4;
      float m=smoothstep(th-e,th+e,n), m2=smoothstep(th+.09-e,th+.09+e,n), m3=smoothstep(th+.2-e,th+.2+e,n);
      float l=clamp(sl*1.1+.15,0.0,1.0);
      vec3 c=mix(mix(color,tint,.25),vec3(1.0),.4)*mix(.84,1.0,m2)*(.12+l*.95);
      // éclairs : quelques cellules d'orage s'allument côté nuit, dans les nuages épais
      float night=smoothstep(.12,-.3,sl); vec3 cell=floor(d*16.0+seed); float h=fract(sin(dot(cell,vec3(12.9898,78.233,37.719))+floor(t*2.5)*3.7)*43758.5453);
      float fl=step(1.0-.006*storm,h)*m3*night*(.55+.45*sin(t*47.0+h*30.0));
      c+=vec3(.75,.82,1.0)*fl*1.8;
      float rim=1.0-clamp(dot(N,normalize(camPos-vW)),0.0,1.0); float keep=mix(1.0-fade,1.0,smoothstep(.25,.72,rim));
      gl_FragColor=vec4(c,(m*.9*(.25+.75*smoothstep(-.3,.2,sl))+fl*.6)*keep);`}
    }`;
  const cloudVert = 'varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO=position; vN=normalize(mat3(modelMatrix)*normal); vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const CU = cloudMat.uniforms, procU = {sunDir: CU.sunDir, color: CU.color, camPos: CU.camPos, fade: CU.fade, t: {value: 0}, cov: {value: .5}, seed: {value: 0}, oct: {value: 5}, storm: {value: 1}, tint: {value: new THREE.Color('#ffffff')}};
  const procMat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, extensions: {derivatives: true}, uniforms: procU, vertexShader: cloudVert, fragmentShader: cloudFrag(0)});
  const cirrus = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.33, 96, 64), new THREE.ShaderMaterial({transparent: true, depthWrite: false, extensions: {derivatives: true}, uniforms: procU, vertexShader: cloudVert, fragmentShader: cloudFrag(1)}));
  cirrus.visible = false; scene.add(cirrus);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {col: {value: new THREE.Color('#8ab8f0')}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, k: {value: 1}},
    vertexShader: 'varying vec3 vNv; varying vec3 vNw; void main(){ vNv=normalize(normalMatrix*normal); vNw=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 col; uniform vec3 sunDir; uniform float k; varying vec3 vNv; varying vec3 vNw; void main(){ float i=pow(clamp(.78-dot(vNv,vec3(0.,0.,1.)),0.,1.),2.6); float sd=dot(vNw,sunDir); float s=clamp(sd+.35,0.,1.); float term=exp(-pow((sd-.02)*4.5,2.0)); vec3 c=mix(col,vec3(1.0,.55,.32),term*.35); gl_FragColor=vec4(c*i*(.2+s+term*.15)*k,1.0); }',
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.42, 64, 48), atmoMat); scene.add(atmo);
  const shieldMat = new THREE.ShaderMaterial({
    uniforms: {k: {value: 0}, t: {value: 0}},
    vertexShader: 'varying vec3 vNv; varying vec3 vP; void main(){ vNv=normalize(normalMatrix*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform float k; uniform float t; varying vec3 vNv; varying vec3 vP; void main(){ float f=pow(1.-abs(vNv.z),2.5); float hex=.5+.5*sin(vP.x*3.+t)*sin(vP.y*3.)*sin(vP.z*3.-t*.5); gl_FragColor=vec4(vec3(.5,.9,.95)*(f*.9+hex*.06)*k,1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.3, 48, 32), shieldMat); scene.add(shield);
  const colony = new THREE.Group(); scene.add(colony);
  const orbit = new THREE.Group(); scene.add(orbit);
  const deco = new THREE.Group(); scene.add(deco);
  const fxG = new THREE.Group(); scene.add(fxG);
  const sibs = new THREE.Group(); scene.add(sibs);
  R = {fxG, renderer, scene, cam, ctl, planet, planetMat, clouds, cloudTexMat: cloudMat, cloudProc: procMat, cirrus, atmo, atmoMat, shield, shieldMat, sun, amb, sunSprite, colony, orbit, deco, rovers: [], sibs, glow, ray: new THREE.Raycaster(), hits: [], lightsCnv: document.createElement('canvas'), smoke: []};
  R.lightsTex = new THREE.CanvasTexture(R.lightsCnv); R.lightsTex.generateMipmaps = false; R.lightsTex.minFilter = THREE.LinearFilter; window.__CRP = R; window.__CR_FOCUS = k => focusBuilding(k);
  loadModels().then(n => { if (n) console.log(`${n} modèle(s) 3D chargé(s)`); });
  const fx = document.createElement('div'); fx.id = 'pfx'; document.body.appendChild(fx); R.fx = fx;
  const resize = () => { const w = innerWidth, h = innerHeight; if (window.CR_QUAL) renderer.setPixelRatio(window.CR_QUAL.dpr); renderer.setSize(w, h, false); cam.aspect = w / h; const side = w > 900 ? 430 : 0; if (side) cam.setViewOffset(w, h, side / 2, 0, w, h); else { R.offY = phoneOffY(); cam.setViewOffset(w, h, 0, R.offY, w, h); } /* téléphone : l'action remonte au-dessus du panneau */ cam.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize(); R.resize = resize;
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY}; if (R) R.fly = null; });
  canvas.addEventListener('pointermove', e => { PV.mouse = {x: e.clientX, y: e.clientY}; const h = hitTest(e.clientX, e.clientY); PV.hover = h; bus.emit('phover', h, e.clientX, e.clientY); canvas.style.cursor = h ? (h.k === 'dep' ? 'crosshair' : 'pointer') : 'grab'; });
  canvas.addEventListener('pointerleave', () => { PV.hover = null; bus.emit('phover', null); });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; } down = null;
    const h = hitTest(e.clientX, e.clientY); if (!h) return;
    if (h.k === 'dep') {
      const r = PV.onMine ? PV.onMine(h.id, h.s) : null;
      if (r && typeof r === 'object') { floatText(e.clientX, e.clientY, `+${r.y}`, h.id === 'M' ? '#e6ebf5' : '#7fe7f2'); burst(h.id, h.s); bus.emit('mined'); }
      else if (r) bus.emit('toast', r);
      return;
    }
    bus.emit('pclick', h);
  });
}
function hitTest(x, y) {
  if (!PV.open || !R) return null;
  // bâtiments : sélection en espace écran (tolérante, comme sur la carte galactique), le plus proche du doigt l'emporte
  { const cam = R.rcam || R.cam, cp = cam.position; let best = null, bd = 1e9;
    for (const b of R.blds || []) {
      if (!b.visible) continue; const p0 = b.getWorldPosition(new THREE.Vector3()), up = p0.clone().normalize(); if (up.dot(cp.clone().sub(p0)) <= 0) continue;
      const s0 = b.userData.s0 || BS, c = p0.clone().addScaledVector(up, s0 * .55), e = c.clone().add(new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(s0 * .6));
      const a1 = c.clone().project(cam), a2 = e.clone().project(cam); if (a1.z > 1) continue;
      const sx = (a1.x + 1) / 2 * innerWidth, sy = (1 - a1.y) / 2 * innerHeight, rp = Math.hypot((a2.x - a1.x) / 2 * innerWidth, (a2.y - a1.y) / 2 * innerHeight), d = Math.hypot(sx - x, sy - y);
      if (d < Math.max(20, rp * 1.3) && d < bd) { bd = d; best = b; }
    }
    if (best) return best.userData.hit; }
  R.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), R.rcam || R.cam);
  const hit = R.ray.intersectObjects([R.planet, ...R.hits], true)[0];
  if (!hit) return null;
  let o = hit.object; while (o && !o.userData.hit) o = o.parent;
  if (o) return o.userData.hit;
  // clic sur le sol tout près d'un filon : on le compte comme un clic sur le filon
  for (const k in (R.deps || {})) if (R.deps[k].position.distanceTo(hit.point) < .5) return R.deps[k].userData.hit;
  return null;
}
function floatText(x, y, txt, col) {
  const d = document.createElement('div'); d.className = 'ftxt'; d.textContent = txt; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = col;
  R.fx.appendChild(d); setTimeout(() => d.remove(), 1100);
}
function burst(k, idx) {
  const d = R.deps && R.deps[idx]; if (!d) return;
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.TetrahedronGeometry(.06), k === 'M' ? mats().ore : mats().crys);
    m.position.copy(d.position).addScaledVector(d.userData.up, .3);
    m.userData.v = d.userData.up.clone().multiplyScalar(1.5 + Math.random()).add(new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(1.4)); m.userData.t = 0;
    R.scene.add(m); R.smoke.push(m);
  }
}

// reconstruit la colonie quand elle change
function sig(p) { return [p.owner, p.owner && metF('me', p.owner), p.type, JSON.stringify(p.b), p.q.map(q => q.k).join(), Math.round(p.rsv.M / p.res0.M * 10), Math.round(p.rsv.C / Math.max(1, p.res0.C) * 10), p.vit < 12, (v => v.houses.length + ':' + v.roads.length)(settlementView(p, p.pop)), p.tur || 0, p.turL || 0, Math.round(p.pop / 2), st.G.fleets.filter(x => x.land && x.tid === p.id).map(x => x.id).join()].join('|'); }
// filons cliquables (sur toutes les planètes : colonie ou expédition minière)
function buildDeps(p, accent) {
  // filons (cliquables) répartis sur tout le globe, avec une colonne de lumière pour les repérer depuis l'orbite
  depSites(p).forEach((site, idx) => {
    const k = site.k, left = p.rsv[k] / Math.max(1, p.res0[k]), s0 = (.45 + .55 * Math.sqrt(left)) * (.75 + site.rich * .3), g = new THREE.Group();
    const ext = model(k === 'M' ? 'depM' : 'depC', accent);
    if (ext) g.add(ext);
    else if (k === 'M') for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.18 + (i % 3) * .07), i % 2 ? mats().rock : mats().ore); m.position.set((i - 2.5) * .17, .08, ((i * 7) % 3 - 1) * .14); m.rotation.set(i, i * 2, 0); g.add(m); }
    else for (let i = 0; i < 6; i++) { const m = cyl(0, .08, .35 + (i % 3) * .18, mats().crys, 6); m.position.x = (i - 2.5) * .12; m.position.z = ((i * 5) % 3 - 1) * .1; m.rotation.z = (i - 2.5) * .12; g.add(m); }
    const col = k === 'M' ? '#ffd36a' : '#7fe7f2';
    const halo = new THREE.Mesh(new THREE.RingGeometry(.44, .5, 40), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide})); halo.rotation.x = -Math.PI / 2; halo.position.y = .04; g.add(halo); g.userData.halo = halo;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.03, .09, 1.6, 8, 1, true), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide}));
    beam.position.y = .8; g.add(beam); g.userData.beam = beam;
    g.scale.setScalar(s0 * .9); const up = placeAt(g, p, site.d); if (R.occ) R.occ.add(site.d, .5 * s0);
    g.userData.hit = {k: 'dep', id: k, s: idx}; g.userData.up = up;
    R.colony.add(g); R.hits.push(g); R.deps[idx] = g;
  });
}
// flotte minière posée : ses vaisseaux au sol, près du premier filon
function buildLanded(p) {
  const fl = st.G.fleets.find(x => x.land && x.tid === p.id); if (!fl) return;
  const site = depSites(p)[0], col = F(fl.owner).color; if (!site) return; let n = 0;
  for (const k of SK) for (let i = 0; i < Math.min(fl.ships[k] || 0, 3); i++) {
    const m = model(k, col) || new THREE.Mesh(shipGeo, new THREE.MeshLambertMaterial({color: col})); const a = n * 2.1;
    placeAt(m, p, offset(site.d, Math.cos(a) * (.06 + n * .012), Math.sin(a) * (.06 + n * .012)), .02); m.rotateY(a); R.colony.add(m); n++;
  }
}
// chantiers : grue, bulldozer, cônes et barrière autour des bâtiments en travaux ; pylônes depuis la centrale
function buildSite(p, plan, keys) {
  const S = DECOM.site, r = rng(p.seed + 77);
  const put = (m, d, sink = 0, rot = r() * 6.283) => { const o = m.clone(true); placeAt(o, p, d, sink); o.rotateY(rot); R.colony.add(o); return o; };
  // chantier : les engins sont répartis en couronne autour de la parcelle et repartent un à un à mesure que les travaux avancent
  R.siteProps = [];
  if (S.crane) for (const k of keys) {
    if (!p.q.some(q => q.k === k) && p.b[k]) continue; const d = plan.slots[k].d, a0 = r() * 6.283;
    const ring = (m, ang, rad, th, faceIn = true) => { if (!m) return; const q = offset(d, Math.cos(ang) * rad, Math.sin(ang) * rad); const o = put(m, q, 0, 0); if (faceIn) { const tgt = V3(d).multiplyScalar(surfR(p, d)), up = V3(q).normalize(); const fw = tgt.sub(o.position); fw.addScaledVector(up, -fw.dot(up)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fw.negate(), up)); } R.siteProps.push({o, k, th}); };
    ring(S.crane, a0, .14, .96);
    ring(S.dozer, a0 + 2.3, .13, .8);
    ring(S.sign, a0 + 3.6, .12, .7);
    if (S.cone) for (let i = 0; i < 6; i++) ring(S.cone, a0 + 1.1 + i * .75, .105 + (i % 2) * .012, .15 + i * .09, false);
  }
  if (S.pylon && plan.slots.cen && plan.slots.gov && p.b.cen) {
    const a = V3(plan.slots.cen.d), b = V3(plan.slots.gov.d), ang = a.angleTo(b), n = Math.max(1, Math.floor(ang / .07)), tops = [];
    for (let i = 1; i < n; i++) { const d = a.clone().lerp(b, i / n).normalize(), side = offset([d.x, d.y, d.z], .024, 0); put(S.pylon, side, 0, 0); tops.push(V3(side).multiplyScalar(surfR(p, side) + .57)); }
    if (tops.length > 1) { const g = new THREE.BufferGeometry().setFromPoints(tops); R.colony.add(new THREE.Line(g, new THREE.LineBasicMaterial({color: '#2a2f3a'}))); }
  }
}
function buildColony(p) {
  const {colony, orbit} = R, f = p.owner ? F(p.owner) : null, accent = f ? f.color : '#9aa3b5';
  for (const grp of [colony, orbit]) while (grp.children.length) grp.remove(grp.children[0]);
  R.hits = []; R.anim = []; R.blds = []; R.deps = {}; R.rovers = []; R.fire = R.fireGlow = R.plazaRing = null;
  R.occ = makeOcc(); R.decoFor = null; // le décor est replanté autour de la nouvelle colonie
  if (!p.owner) { buildDeps(p, accent); buildLanded(p); return; }
  // empire pas encore rencontré : vue lointaine, on devine la planète mais pas sa ville
  if (p.owner !== 'me' && !metF('me', p.owner)) { R.peopleMesh = null; R.plots = []; R.tractor = null; buildDeps(p, accent); return; }
  const plan = cityPlan(p), keys = Object.keys(plan.slots).filter(k => (p.b[k] || 0) > 0 || p.q.some(q => q.k === k));
  keys.forEach((k, i) => {
    const L = p.b[k] || 1, building = !p.b[k] || p.q.some(q => q.k === k), m = !p.b[k] && DECOM.site.frame ? Object.assign(DECOM.site.frame.clone(true), {userData: {anim: []}}) : buildingMesh(k, L, accent);
    let s = BS * (1 + Math.min(L, 20) * .03); m.scale.setScalar(s);
    // les bâtiments grandissent avec leur niveau, sans déborder sur la parcelle voisine
    { const fr = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); const rad = Math.max(fr.x, fr.z) / 2; if (rad > .34) { s *= .34 / rad; m.scale.setScalar(s); } m.userData.s0 = s; R.occ.add(plan.slots[k].d, Math.min(rad, .34) + .02); }
    if (building && !DECOM.site.crane) { const sc = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 1.2), mats().scaf); sc.position.y = .8; m.add(sc); const bl = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({color: '#ffb347'})); bl.position.y = 1.65; bl.userData.blink = true; m.add(bl); }
    if (p.vit < 12) m.traverse(o => { if (o.material && o.material.color && !o.userData.win) { o.material = o.material.clone(); o.material.color.multiplyScalar(.45); } });
    const cell = plan.slots[k]; placeAt(m, p, cell.d);
    if (cell.platform) { const pf = new THREE.Mesh(new THREE.CylinderGeometry(1.1, .9, .25, 16), mats().dark); pf.position.y = -.1; m.add(pf); }
    m.userData.hit = {k: 'b', id: k}; m.userData.idx = i; m.userData.k = k;
    { const sk = k + ':' + L + (building ? 'b' : ''), seen = R.bseen && R.bseen.pid === p.id ? R.bseen.set : null; if (seen && !seen.has(sk) && !PV.emerge) m.userData.popAt = performance.now() + 120; (R.bseenNext = R.bseenNext || new Set()).add(sk); }
    colony.add(m); R.hits.push(m); R.blds.push(m); R.anim.push(...m.userData.anim);
  });
  // village organique : maisons le long des rues, hameaux annexes et routes quand la population grandit
  const r = rng(p.seed + 21), HM = DECOM.houses, SV = settlementView(p, p.pop); R.appear = [];
  buildFarm(p, plan, colony, SV); buildTowns(p, plan, colony, SV, accent);
  buildPlaza(p, plan, colony, accent);
  const hr = (HM.small.length ? footR(HM.small[0]) : .08) * .9;
  const items = SV.houses.map((h, i) => ({d: h.d, t: h.t, r: (r() < .5 ? 0 : Math.PI) + (r() - .5) * .25, s: .8 + r() * .35, m: Math.floor(r() * 99), x: r()}))
    .filter(f => { const rad = hr * f.s; if (R.occ.hit(f.d, rad)) return false; R.occ.add(f.d, rad); return true; });
  const n = items.length;
  buildRoads(p, SV, colony); buildLamps(p, SV, colony); buildFields(p, SV, colony); buildPeople(p, SV, plan, colony);
  if (n && HM.small.length) {
    if (PV.emerge) { // fondation : les premières maisons sortent de terre une à une
      items.forEach((f, i) => { const src = HM.small[f.m % HM.small.length], o = src.clone(true); placeAt(o, p, f.d, -.01); o.rotateY(yawAlong(o, f.t) + f.r); o.userData.s = f.s; o.userData.at = 1.2 + i * 1.1; o.scale.setScalar(.001); colony.add(o); R.appear.push(o); });
    } else {
      // maisons nouvelles depuis la dernière visite de cette vue : elles poussent une à une sous les yeux du joueur
      const prev = R.hseen && R.hseen.pid === p.id ? Math.min(R.hseen.n, n) : n, es = (performance.now() - PV.t0) / 1000;
      items.slice(prev).forEach((f, j) => { const src = HM.small[f.m % HM.small.length], o = src.clone(true); placeAt(o, p, f.d, -.01); o.rotateY(yawAlong(o, f.t) + f.r); o.userData.s = f.s; o.userData.at = es + .3 + j * Math.min(.9, 15 / (n - prev)); o.scale.setScalar(.001); colony.add(o); R.appear.push(o); });
      items.length = prev;
      const big = [], small = [], extra = [];
      items.forEach((f, i) => (f.x < .04 && HM.extra.length && i > 6 ? extra : n > 20 && i < n * .3 && HM.big.length && f.x < .75 ? big : small).push(f));
      if (big.length) instScatter(colony, p, HM.big, big, -.01); instScatter(colony, p, HM.small, small, -.01); if (extra.length) instScatter(colony, p, HM.extra, extra, -.01);
    }
  } else if (n) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshLambertMaterial({color: '#a3aecb'}), n), dummy = new THREE.Object3D();
    items.forEach((f, i) => { placeAt(dummy, p, f.d); dummy.rotateY(yawAlong(dummy, f.t)); dummy.translateY(.05); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
    colony.add(inst);
  }
  R.hseen = {pid: p.id, n}; R.bseen = {pid: p.id, set: R.bseenNext || new Set()}; R.bseenNext = null;
  // fosses de mine (épuisement), autour de la mine
  const mc = plan.slots.mine || plan.slots.gov, pits = mc ? Math.floor((1 - p.rsv.M / p.res0.M) * 12) : 0;
  for (let i = 0; i < pits; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(.18 + r() * .3, 18), mats().pit); d.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(d); const a = r() * 6.283, rr = .06 + r() * .1; placeAt(g, p, offset(mc.d, Math.cos(a) * rr, Math.sin(a) * rr), .02); colony.add(g); }
  buildDeps(p, accent); buildLanded(p); buildSite(p, plan, keys);
  buildRovers(p, plan, colony);
  // tourelles de défense : un anneau autour de la ville, leur modèle suit leur niveau
  if (p.tur > 0) {
    const g = gen(p), c = (plan.slots.gov || Object.values(plan.slots)[0] || {d: siteOf(p)}).d, n = Math.min(p.tur, 24), Lm = (p.turL || 0) >= 4 ? 10 : (p.turL || 0) >= 2 ? 5 : 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + .4; let d = null;
      for (const rr of [.3, .24, .36, .42, .19, .5]) for (const da of [0, .15, -.15, .3, -.3]) { if (d) break; const t = offset(c, Math.cos(a + da) * rr, Math.sin(a + da) * rr); if (g.info(...t).land && !R.occ.hit(t, .12)) { d = t; R.occ.add(t, .12); } }
      if (!d) continue;
      const m = buildingMesh('def', Lm, accent); m.scale.setScalar(BS * (.5 + (p.turL || 0) * .04)); placeAt(m, p, d);
      m.userData.hit = {k: 'b', id: 'def'}; colony.add(m); R.anim.push(...(m.userData.anim || []));
    }
  }
  // station orbitale
  if (p.b.cha) { const s = stationMesh(p.b.cha, accent); s.userData.hit = {k: 'b', id: 'cha'}; orbit.add(s); R.hits.push(s); R.station = s; } else R.station = null;
}
function buildSystem(p) {
  const {sibs} = R; while (sibs.children.length) sibs.remove(sibs.children[0]);
  const sys = SY(p.sys); let i = 0;
  for (const id of sys.planets) {
    if (id === p.id) continue; const q = P(id), r = rng(q.seed);
    const m = new THREE.Mesh(new THREE.SphereGeometry(4 + q.size * 1.6 + (q.type === 'gaz' ? 6 : 0), 32, 20), new THREE.MeshLambertMaterial({color: PT[q.type].col[1]}));
    const a = r() * 6.283, d = 260 + i * 90; m.position.set(Math.cos(a) * d, (r() - .3) * 120, Math.sin(a) * d - 120); sibs.add(m); i++;
  }
}
// ---------- curiosités : anneaux, aurores, cristaux géants, lune, îles flottantes ----------
function ringTex(L) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 4; const g = c.getContext('2d'); let s = L.seed;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let x = 0; x < 512; x++) { const a = (Math.sin(x * .05 + r() * .3) * .5 + .5) * (r() < .08 ? .1 : 1) * Math.min(1, x / 40, (512 - x) / 40); const h = (L.ringHue + x * .1) % 360; g.fillStyle = `hsla(${h},35%,${70 + r() * 15}%,${a * .75})`; g.fillRect(x, 0, 1, 4); }
  const t = new THREE.CanvasTexture(c); return t;
}
function buildFx(p, L) {
  const fx = R.fxG; while (fx.children.length) { const o = fx.children[0]; fx.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
  R.fxAnim = []; const F_ = new Set(L.feats); let s = L.seed; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  if (F_.has('rings')) {
    const g = new THREE.RingGeometry(RP * 1.45, RP * 2.4, 128, 1), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) { const l = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (l - RP * 1.45) / (RP * .95), .5); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: ringTex(L), transparent: true, side: THREE.DoubleSide, depthWrite: false}));
    m.rotation.x = Math.PI / 2 + L.ringTilt; m.rotation.y = L.ringTilt * .6; fx.add(m);
  }
  if (F_.has('aurora') && L.atmo) {
    const mat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, extensions: {derivatives: true},
      uniforms: {t: {value: 0}, col: {value: new THREE.Color(...L.aur)}},
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float t; uniform vec3 col; varying vec3 vP;
        void main(){ float lat=abs(vP.y); float band=smoothstep(.72,.8,lat)*(1.0-smoothstep(.86,.95,lat)); float lon=atan(vP.z,vP.x);
          float w=.5+.5*sin(lon*9.0+t*.6+sin(lon*3.0-t*.4)*2.0); float w2=.5+.5*sin(lon*23.0-t*1.1);
          float e=fwidth(w)*.8+1e-4; float r1=smoothstep(.55-e,.55+e,w), r2=smoothstep(.8-e,.8+e,w); float eb=fwidth(band)*.8+1e-4; float bb=smoothstep(.5-eb,.5+eb,band); gl_FragColor=vec4(col*(.75+.25*r2), bb*(r1*.32+r2*.25)); }`});
    const m = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.25, 96, 48), mat); fx.add(m); R.fxAnim.push(t => { mat.uniforms.t.value = t; });
  }
  if (F_.has('crystals') && !L.isGas) {
    const g = gen(p), land = fib().filter((d, i) => i % 3 === 0 && g.info(...d).land), pts = land.filter((d, i) => i % Math.max(1, Math.floor(land.length / 70)) === 0).slice(0, 45);
    if (DECOM.camp.mineral) { // modèle « Mineral » teinté aux couleurs de la planète
      const m = DECOM.camp.mineral.clone(true), tint = new THREE.Color(...L.crystal); m.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({color: o.material.color.clone().lerp(tint, .7), map: o.material.map || null}); } });
      instScatter(fx, p, [m], pts.map(d => ({d, r: r() * 6.283, s: .6 + r() * .7})), -.02);
    } else {
    const geo = new THREE.OctahedronGeometry(.32, 0); geo.scale(.8, 2.4, .8);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({color: new THREE.Color(...L.crystal)}), pts.length), dm = new THREE.Object3D();
    pts.forEach((d, i) => { const k = .4 + r() * .9; placeAt(dm, p, d, .1 * k); dm.rotateY(r() * 3); dm.rotateZ((r() - .5) * .5); dm.scale.setScalar(k); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
    fx.add(im); }
    pts.forEach((d, i) => { if (true) return; const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: new THREE.Color(...L.crystal), transparent: true, opacity: .65, depthWrite: false, blending: THREE.AdditiveBlending})); sp.scale.setScalar(1.6); sp.position.copy(V3(d)).multiplyScalar(surfR(p, d) + .25); fx.add(sp); });
  }
  if (F_.has('moon')) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(RP * .55, 48, 32), new THREE.MeshLambertMaterial({color: new THREE.Color(...L.rock).lerp(new THREE.Color('#c8c8d0'), .5)}));
    m.position.set(Math.cos(L.moonA) * 40, 10 + r() * 6, Math.sin(L.moonA) * 40); fx.add(m);
  }
  if (F_.has('floating')) {
    const geo = new THREE.ConeGeometry(.55, 1.2, 6, 1); geo.rotateX(Math.PI); const cap = new THREE.CylinderGeometry(.55, .55, .12, 6);
    const n = 26, rk = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({color: new THREE.Color(...L.rock)}), n), gr = new THREE.InstancedMesh(cap, new THREE.MeshLambertMaterial({color: new THREE.Color(...L.g1)}), n), dm = new THREE.Object3D(), isl = [];
    for (let i = 0; i < n; i++) { const d = fib()[Math.floor(r() * 2400)], h = .8 + r() * 1.3, k = .3 + r() * .7; isl.push({d, h, k, ph: r() * 6.28}); }
    const upd = t => isl.forEach((o, i) => { dm.position.copy(V3(o.d)).multiplyScalar(surfR(p, o.d) + o.h + Math.sin(t * .4 + o.ph) * .15); dm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V3(o.d)); dm.rotateY(t * .05 + o.ph); dm.scale.setScalar(o.k); dm.updateMatrix(); rk.setMatrixAt(i, dm.matrix); dm.translateY(.06 * o.k); dm.updateMatrix(); gr.setMatrixAt(i, dm.matrix); rk.instanceMatrix.needsUpdate = gr.instanceMatrix.needsUpdate = true; });
    upd(0); fx.add(rk, gr); R.fxAnim.push(upd);
  }
}
function setTerrain(p) {
  const t = planetGeometry(THREE, p, RP, Q().det); if (R.terr === t && R.terrFor === p.id) return false;
  R.terr = t; R.terrFor = p.id; R.planet.geometry = t.geo; R.look = t.look; return true;
}
export function openPlanet(pid, emerge) {
  if (PV.open && R.cam) R.lastLen = R.cam.position.length();
  const p = P(pid); PV.pid = pid; PV.open = true; PV.t0 = performance.now(); PV.emerge = !!emerge; R.emergeFly = 0;
  R.renderer.domElement.style.display = 'block';
  // maillage low poly (en cache) puis nuages peints dans le worker
  const ty = PT[p.type]; setTerrain(p);
  R.clouds.visible = false; const ckey = p.id + ':' + p.seed + ':' + p.type;
  { const U = R.cloudProc.uniforms; U.cov.value = {oce: .47, jar: .42, ter: .4, tox: .5, gla: .36, des: .2}[p.type] ?? .34; U.storm.value = {oce: 1.6, jar: 1, ter: 1, tox: 2.2, gla: .2, des: .3}[p.type] ?? .5;
    U.seed.value = (p.seed % 997) * .37; U.tint.value.set({tox: '#d8e07a', des: '#e8c9a0', gla: '#dfefff'}[p.type] || '#ffffff'); }
  buildMotes(p);
  if (PAINT.has(ckey)) applyPaint(p, PAINT.get(ckey)); else requestPaint(p, 512, 256, r => { PAINT.set(ckey, r); if (PAINT.size > 8) PAINT.delete(PAINT.keys().next().value); applyPaint(p, r); });
  const LK = planetLook(p); R.look = LK; R.atmoBase = LK.atmo ? new THREE.Color(...LK.atmo) : null;
  R.atmo.visible = !!R.atmoBase; if (R.atmoBase) R.atmoMat.uniforms.col.value.copy(R.atmoBase);
  { const U = R.planetMat.uniforms; for (const k of ['g1', 'g2', 'rock', 'peak', 'sand']) U[k].value.setRGB(...LK[k]); U.liq.value.setRGB(...(LK.liq || LK.g1)); U.liqDeep.value.setRGB(...(LK.liqDeep || LK.g2));
    U.hasSea.value = gen(p).sea != null ? 1 : 0; U.caps.value = ['jar', 'ter', 'oce', 'des', 'tox'].includes(p.type) ? .9 : 0; U.gas.value = p.type === 'gaz' ? 1 : 0; U.lavaSea.value = p.type === 'vol' ? 1 : 0;
    if (LK.glow) U.glowCol.value.setRGB(...LK.glow); }
  R.planetMat.uniforms.bioK.value = LK.feats.includes('biolum') ? 1.2 : 0; R.planetMat.uniforms.bioCol.value.setRGB(...LK.crystal);
  buildFx(p, LK);
  R.planet.scale.setScalar(p.type === 'gaz' ? 1 : 1); R.sig = null; R.popSig = -1;
  buildSystem(p); buildColony(p); R.sig = sig(p); buildDeco(p);
  const starC = STARS[SY(p.sys).star].c; R.sun.color.set(starC); R.sunSprite.material.color.set(starC);
  // caméra face à la colonie
  frameColony(emerge ? 2.2 : 1);
  R.resize();
}
// particules d'ambiance près du sol : lucioles la nuit, pollen le jour, neige sur les mondes glacés, cendres sur les volcans
function buildMotes(p) {
  if (R.motes) { R.scene.remove(R.motes); R.motes.geometry.dispose(); R.motes = null; }
  const fx = Q().fx || 0; if (!fx || p.type === 'gaz' || p.type === 'ast') return;
  const n = Math.round(900 * fx), r = rng(p.seed + 999), site = siteOf(p), pos = [], ph = [];
  for (let i = 0; i < n; i++) { const d = offset(site, (r() - .5) * 1.4, (r() - .5) * 1.4), h = surfR(p, d) + .05 + r() * .7; pos.push(d[0] * h, d[1] * h, d[2] * h); ph.push(r()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1));
  const kind = p.type === 'gla' ? 2 : p.type === 'vol' ? 3 : p.type === 'des' ? 4 : 1, col = {1: '#fff3a8', 2: '#ffffff', 3: '#ff8a3c', 4: '#f0d6a0'}[kind];
  const m = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {t: {value: 0}, col: {value: new THREE.Color(col)}, kind: {value: kind}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, scale: {value: innerHeight}},
    vertexShader: `attribute float ph; uniform float t; uniform float kind; uniform vec3 sunDir; uniform float scale; varying float vA;
      void main(){ vec3 up=normalize(position); vec3 e=normalize(cross(up,vec3(0.0,1.0,0.0)+.001)); vec3 n=cross(up,e);
        float sp = kind==2.0 ? .12 : kind==3.0 ? .2 : .05; float y = kind==2.0 ? -mod(t*sp+ph*3.0,1.0)*.6 : kind==3.0 ? mod(t*sp+ph*3.0,1.0)*.7 : 0.0;
        vec3 p=position+e*sin(t*.6+ph*40.0)*.08+n*cos(t*.5+ph*23.0)*.08+up*y;
        float day=clamp(dot(up,sunDir)*2.0+.5,0.0,1.0);
        vA = kind==1.0 ? mix((.5+.5*sin(t*3.0+ph*60.0))*1.0,.35,day) : kind==2.0 ? .75 : kind==3.0 ? (1.0-mod(t*sp+ph*3.0,1.0)) : .4;
        vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=(kind==1.0 ? mix(5.0,2.5,day) : 3.5)*scale/600.0*(6.0/-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform vec3 col; varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,d); gl_FragColor=vec4(col*a*vA,a*vA); }'});
  R.motes = new THREE.Points(g, m); R.motes.frustumCulled = false; R.scene.add(R.motes);
}
// caméra : toujours en orbite autour du centre de la planète
function frameColony(k = 1) {
  R.ctl.target.set(0, 0, 0); R.cam.up.set(0, 1, 0); R.fly = null; R.ctl.vx = R.ctl.vy = 0; R.ctl.zoomTo = null;
  const d = V3(siteOf(P(PV.pid))), {N} = tangent(siteOf(P(PV.pid)));
  // on garde le niveau de zoom de la dernière visite (sauf à la fondation, qui part de loin)
  if (k === 1 && R.lastLen) k = clamp(R.lastLen / 13.24, (RP + .8) / 13.24, 3);
  R.cam.position.copy(d).multiplyScalar(13 * k).addScaledVector(V3(N), -2.5 * k); R.ctl.update();
}
// recentre la caméra sur un bâtiment (ou sur la ville pour un projet, sur le chantier spatial pour un vaisseau)
// « pop » : on grossit trop puis on revient (courbe en retour élastique)
const popK = k => { if (k <= 0) return 0; if (k >= 1) return 1; const c = 2.4, x = k - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
function smoke(pos, size = 1) {
  if (!R.puffs) {
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({color: '#f3eee6', emissive: '#4a4640', flatShading: true}), 400);
    im.count = 0; im.frustumCulled = false; R.scene.add(im); R.puffs = {im, list: [], m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3()};
  }
  const up = pos.clone().normalize(), base = pos.clone().addScaledVector(up, .02 * size), n = Math.round(5 + size * 2);
  for (let i = 0; i < n && R.puffs.list.length < 400; i++) {
    const e = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5); e.addScaledVector(up, -e.dot(up)).normalize();
    R.puffs.list.push({p: base.clone().addScaledVector(e, .015 * size), v: e.multiplyScalar(.09 + Math.random() * .1).addScaledVector(up, .05 + Math.random() * .08).multiplyScalar(size), t0: performance.now() + Math.random() * 90, life: 520 + Math.random() * 380, s: (.028 + Math.random() * .02) * size});
  }
}
function smokeStep(dt) {
  const S = R.puffs; if (!S) return; const now = performance.now(); let n = 0;
  S.list = S.list.filter(o => now - o.t0 < o.life);
  for (const o of S.list) {
    const k = (now - o.t0) / o.life; if (k < 0) continue;
    o.p.addScaledVector(o.v, dt); o.v.multiplyScalar(Math.pow(.05, dt));
    const sc = o.s * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2) * (1 - k * k);
    S.s.setScalar(Math.max(.0001, sc)); S.m.compose(o.p, S.q, S.s); S.im.setMatrixAt(n++, S.m);
  }
  S.im.count = n; S.im.instanceMatrix.needsUpdate = true;
}
function floatPuff(pos) { smoke(pos, 1); return;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({color: '#d8cdb8', transparent: true, opacity: .8, depthWrite: false})); sp.position.copy(pos).multiplyScalar(1.004); sp.scale.setScalar(.05); R.colony.add(sp);
  const t0 = performance.now(); const step = () => { const k = (performance.now() - t0) / 700; if (k >= 1 || !sp.parent) { if (sp.parent) sp.parent.remove(sp); return; } sp.scale.setScalar(.05 + k * .25); sp.material.opacity = .8 * (1 - k); requestAnimationFrame(step); }; requestAnimationFrame(step);
}
export function focusBuilding(k) {
  if (!R || !PV.open) return; const p = P(PV.pid);
  if (k === 'cha' && R.station) { flyTo(R.station.position.clone(), RP + 5); return; }
  const b = k && R.blds.find(o => o.userData.k === k), dir = b ? b.position.clone() : V3(siteOf(p));
  flyTo(dir, b ? RP + 3 : RP + 3.8);
}
// caméra de rendu : de loin, la planète au centre ; en s'approchant, la vue se penche peu à peu vers l'horizon
// (façon « village vu en plongée »). La caméra logique R.cam reste une orbite simple autour du globe.
const _d = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3();
function tiltCam() {
  const c = R.cam, rc = R.rcam || (R.rcam = c.clone()); rc.copy(c);
  // trajectoire en parabole (sans crochet) : en zoomant, la caméra descend vers le sol pendant qu'elle recule doucement
  // et s'incline vers l'horizon ; recul et inclinaison suivent le carré de la progression du zoom (échelle logarithmique)
  // l'inclinaison ne commence qu'une fois que la planète (nuages compris) ne tient plus entière à l'écran ; avant, le zoom reste centré
  const side = innerWidth > 900 ? 430 : 0, asp = Math.max(.3, (innerWidth - side) / innerHeight), hv = c.fov * Math.PI / 360, hh = Math.atan(Math.tan(hv) * asp), fit = RP * 1.22 / Math.sin(Math.min(hv, hh));
  const L = c.position.length(), near = R.ctl.minDistance, far = Math.max(near + .5, Math.min(R.intro ? R.intro.max : R.ctl.maxDistance, fit)), u = clamp(Math.log(far / L) / Math.log(far / near), 0, 1), t = u * u * (2 - u * u); // l'inclinaison s'adoucit en arrivant au plus près
  const ut = R.ctl.tilt || 0; if (t <= .0005 && ut <= 0) return;
  _d.copy(c.position).normalize(); _u.copy(c.up).addScaledVector(_d, -c.up.dot(_d)); if (_u.lengthSq() < 1e-8) return; _u.normalize();
  const a = clamp(t * .92 + ut * (.35 + .65 * t), 0, 1.35), h = L - RP, x = 2.6 * t;
  rc.position.copy(_d).multiplyScalar(RP + h).addScaledVector(_u, -x);
  _t.copy(rc.position).addScaledVector(_d, -Math.cos(a)).addScaledVector(_u, Math.sin(a));
  rc.up.copy(_d).multiplyScalar(Math.sin(a)).addScaledVector(_u, Math.cos(a)); rc.lookAt(_t);
}
export function planetIntro() { if (!R || !PV.open) return; R.fly = null; R.ctl.tilt = 0; R.intro = {t0: performance.now(), dur: 1700, from: 150, to: R.ctl.maxDistance, max: R.ctl.maxDistance}; R.ctl.maxDistance = 200; R.cam.position.setLength(150); if (PV.emerge) PV.t0 = performance.now() + 2600; } // à la fondation, le village naît une fois la caméra posée
function flyTo(dir, dist) { R.ctl.vx = R.ctl.vy = 0; R.ctl.zoomTo = null; R.fly = {dir: dir.clone().normalize(), dist: dist || clamp(R.cam.position.length(), RP + 3, 17)}; }
export function planetView(mode) {
  if (!R || !PV.open) return null;
  if (mode === 'colony') { flyTo(V3(siteOf(P(PV.pid)))); return null; }
  const k = mode === 'nextC' ? 'C' : 'M', list = depSites(P(PV.pid)).map((s, i) => ({...s, i})).filter(s => s.k === k);
  if (!list.length) return 'Aucun gisement de ce type ici.';
  R.siteIdx = R.siteIdx || {}; const n = R.siteIdx[k] = ((R.siteIdx[k] ?? -1) + 1) % list.length, s = list[n];
  flyTo(V3(s.d), clamp(R.cam.position.length(), RP + 4, RP + 8)); PV.focusSite = s.i;
  return `${k === 'M' ? 'Filon de métal' : 'Gisement de cristaux'} ${n + 1}/${list.length} · richesse ×${s.rich}`;
}
export function closePlanet() { if (R && PV.open) R.lastLen = R.cam.position.length(); PV.open = false; if (R) R.renderer.domElement.style.display = 'none'; }
// téléphone : le centre de l'action est le milieu de l'espace vraiment visible, entre la barre du haut et le haut du panneau de la planète
function visMid() {
  const h = innerHeight, top = (document.getElementById('top') || {getBoundingClientRect: () => ({bottom: 70})}).getBoundingClientRect().bottom || 70;
  const ps = document.getElementById('pside'), nav = document.getElementById('nav');
  let bottom = nav ? nav.getBoundingClientRect().top || h : h;
  if (ps && !ps.hidden && !document.body.classList.contains('sheet-full')) { const t = ps.getBoundingClientRect().top; if (t > top + 120) bottom = Math.min(bottom, t); }
  return (top + bottom) / 2;
}
function phoneOffY() { return Math.max(0, Math.min(innerHeight * .3, innerHeight / 2 - visMid())); }
// le point d'action (le sol sous la caméra : village, bâtiment visé) est ramené au milieu de la zone visible,
// y compris quand la vue penche vers l'horizon en zoomant
function phoneView() {
  if (!R || innerWidth > 900 || document.body.classList.contains('sheet-full')) return;
  if (R.offY == null) R.offY = phoneOffY();
  const h = innerHeight, A = R.cam.position.clone().normalize().multiplyScalar(RP).project(R.rcam || R.cam), yNow = (1 - A.y) / 2 * h;
  const want = clamp(yNow + R.offY - visMid(), -h * .15, h * .45);
  if (Math.abs(want - R.offY) < .5) return; R.offY += (want - R.offY) * .18; // glisse en douceur quand le panneau monte ou descend
  R.cam.setViewOffset(innerWidth, innerHeight, 0, R.offY, innerWidth, innerHeight); R.cam.updateProjectionMatrix();
}
export function planetCenter() { // centre écran du globe (il est décalé par le panneau latéral ou, sur téléphone, remonté)
  if (!R) return null; const v = new THREE.Vector3().project(R.rcam || R.cam); return {x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight};
}
export function planetScreen(k) { // position écran d'un bâtiment (pour le tutoriel)
  const o = R && R.blds && R.blds.find(b => b.userData.k === k); if (!o) return null;
  const v = o.getWorldPosition(new THREE.Vector3()).project(R.rcam || R.cam); return {x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight};
}


// ---------- vaisseaux en attente autour de la planète : de la vie ----------
// Chacun suit sa propre orbite (plan incliné, sens, rayon, vitesse) ; de temps en temps il change d'orbite, ou descend se poser
// sur une aire près de la colonie, y reste un moment, puis redécolle. Trajectoires en courbes d'Hermite : vitesse continue.
const _hp = new THREE.Vector3(), _hv = new THREE.Vector3(), _hq = new THREE.Vector3(), _hm = new THREE.Matrix4();
function orbitDef() {
  const n = Math.random() < .65 ? new THREE.Vector3(Math.random() - .5, 1.4 + Math.random(), Math.random() - .5) : new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5);
  if (Math.random() < .5) n.negate(); n.normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(n); if (u.lengthSq() < .01) u.set(0, 0, 1).cross(n); u.normalize();
  return {u, w: n.clone().cross(u), r: 6.1 + Math.random() * 2.4, om: (.07 + Math.random() * .15) * (1 + Math.random() * .3), ph: Math.random() * 6.283};
}
const orbP = (O, t, out) => { const a = O.ph + O.om * t; return out.copy(O.u).multiplyScalar(Math.cos(a) * O.r).addScaledVector(O.w, Math.sin(a) * O.r); };
const orbV = (O, t, out) => { const a = O.ph + O.om * t; return out.copy(O.u).multiplyScalar(-Math.sin(a) * O.r * O.om).addScaledVector(O.w, Math.cos(a) * O.r * O.om); };
function hermite(L, k, out) { const k2 = k * k, k3 = k2 * k, T = L.T; return out.copy(L.p0).multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(L.v0, (k3 - 2 * k2 + k) * T).addScaledVector(L.p1, -2 * k3 + 3 * k2).addScaledVector(L.v1, (k3 - k2) * T); }
// aires d'atterrissage : à l'écart des bâtiments, autour de la colonie
function landPads(p) {
  if (R.pads && R.pads.sig === R.sig) return R.pads.list;
  const site = siteOf(p), list = [];
  for (let i = 0; i < 40 && list.length < 3; i++) {
    const a = i * 2.4 + (p.seed % 7), r = .3 + (i % 4) * .06, d = offset(site, Math.cos(a) * r, Math.sin(a) * r);
    if ((R.occ && R.occ.hit(d, .07)) || surfR(p, d) < RP + .004 || list.some(q => Math.hypot(q.d[0] - d[0], q.d[1] - d[1], q.d[2] - d[2]) < .14)) continue;
    const pad = new THREE.Group(); placeAt(pad, p, d, .012);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.07, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color: '#4a5060', polygonOffset: true, polygonOffsetFactor: -3})); pad.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.062, .07, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: p.owner ? F(p.owner).color : '#9aa3b5'})); ring.position.y = .002; pad.add(ring);
    R.colony.add(pad); const up = V3(d).normalize(); list.push({d, p: up.clone().multiplyScalar(surfR(p, d) + .03), up, busy: null});
  }
  R.pads = {sig: R.sig, list}; return list;
}
// les vaisseaux affichés restent les mêmes : quand une flotte part, ce sont eux qui se regroupent et s'en vont ;
// quand une flotte arrive, ses vaisseaux viennent de loin ; les nouveaux vaisseaux sortent du chantier spatial
function idleFleet(p, t) {
  const g = st.G, col = p.owner ? F(p.owner).color : '#ccc', ships = () => R.orbit.children.filter(o => o.userData.ship);
  if (R.kPid !== p.id) { for (const o of ships()) R.orbit.remove(o); R.kPid = p.id; R.kInit = false; R.seenFl = new Set(g.fleets.map(f => f.id)); R.inbound = new Map(); R.lastIn = null; }
  const sysDir = (fx, fz) => { const s0 = SY(p.sys), v = new THREE.Vector3(fx - s0.x, 0, fz - s0.z); if (v.lengthSq() < .01) v.set(Math.random() - .5, 0, Math.random() - .5); return v.normalize().add(new THREE.Vector3(0, .18, 0)).normalize(); };
  // départs : une flotte vient de quitter cette planète
  for (const fl of g.fleets) {
    if (R.seenFl.has(fl.id)) continue; R.seenFl.add(fl.id);
    if (fl.home !== p.id || fl.owner !== p.owner || fl.t / fl.T > .1 || fl.mis === 'missile') continue;
    const dir = sysDir(fl.ex, fl.ez); let n = 0;
    for (const k of SK) { const want = Math.min(fl.ships[k] || 0, 6); const pool = ships().filter(o => o.userData.kind === k && !o.userData.gone).sort((a, b) => (a.userData.fly && a.userData.fly.mode === 'land') - (b.userData.fly && b.userData.fly.mode === 'land'));
      for (let i = 0; i < want && n < 10; i++) { let o = pool[i]; if (!o) { o = newShip(k, col); placeNear(o); } depart(o, dir, n++, t); } }
    R.lastOut = t;
  }
  // arrivées : on retient la direction des flottes qui approchent ; à leur arrivée, les nouveaux vaisseaux viennent de là
  for (const fl of g.fleets) if (fl.tk === 'p' && fl.tid === p.id && fl.owner === p.owner && !fl.bat) R.inbound.set(fl.id, {dir: sysDir(fl.sx, fl.sz), t});
  for (const [id, v] of R.inbound) if (!g.fleets.some(f => f.id === id)) { R.inbound.delete(id); R.lastIn = {dir: v.dir, t}; }
  // effectifs à l'écran (au plus 8 par type)
  for (const k of SK) {
    const want = Math.min(p.ships[k] || 0, 8), have = ships().filter(o => o.userData.kind === k && !o.userData.gone);
    for (let i = have.length; i < want; i++) { const o = newShip(k, col);
      if (!R.kInit) continue; // à l'ouverture de la vue, ils sont déjà là
      if (R.lastIn && t - R.lastIn.t < 4) arrive(o, R.lastIn.dir, i, t); else if (R.station && !(R.lastOut && t - R.lastOut < 4)) fromYard(o, t); else o.userData.fi = t; }
    for (let i = want; i < have.length; i++) { have[i].userData.gone = 1; have[i].userData.fadeOut = t; } // perdus ou partis sans être vus : ils s'effacent
  }
  R.kInit = true;
  const hide = !!battleFor('p', p.id) || (R.pbat && !R.pbat.defGone);
  for (const o of ships()) {
    if (o.userData.done || (o.userData.fadeOut && t - o.userData.fadeOut > 1.2)) { R.orbit.remove(o); continue; }
    if (hide && !o.userData.dep) { o.visible = false; o.userData.hid = 1; continue; }
    if (o.userData.hid) { o.userData.hid = 0; o.userData.fi = t; } // la bataille finie, les défenseurs reprennent leur ronde
    o.visible = true; idleShip(p, o, t);
  }
}
function newShip(k, col) { const m = model(k, col) || new THREE.Mesh(shipGeo, new THREE.MeshBasicMaterial({color: col})); m.userData.ship = 1; m.userData.kind = k; R.orbit.add(m); return m; }
function placeNear(o) { const O = orbitDef(); orbP(O, performance.now() / 1000, o.position); }
// départ : décollage si besoin, regroupement en V à l'écart, puis route au loin, en accélérant doucement
function depart(o, dir, i, t) {
  o.userData.gone = 1; o.userData.dep = 1;
  const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(dir, up).normalize(), row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
  const slot = dir.clone().multiplyScalar(8.2).addScaledVector(up, 1.4).addScaledVector(dir, -row * .75).addScaledVector(side, sd * row * .6);
  const S = o.userData.fly || (o.userData.fly = {vel: new THREE.Vector3(), last: o.position.clone(), dir: dir.clone()});
  const go = () => { S.leg = {p0: o.position.clone(), v0: S.vel.clone(), p1: slot, v1: dir.clone().multiplyScalar(.5), T: 4.5 + Math.random() * .8, t0: performance.now() / 1000, then: () => { S.mode = 'cruise'; S.c0 = performance.now() / 1000; S.cp = slot.clone(); S.cd = dir.clone(); }}; S.mode = 'leg'; };
  if (S.mode === 'land' && S.pad) { const pad = S.pad; S.leg = {p0: o.position.clone(), v0: pad.up.clone().multiplyScalar(.05), p1: pad.p.clone().addScaledVector(pad.up, .8), v1: pad.up.clone().multiplyScalar(.5), T: 2.4, t0: t, then: () => { pad.busy = null; S.pad = null; go(); }}; S.mode = 'leg'; }
  else go();
}
// arrivée : depuis le lointain, dans la direction d'où vient la flotte, jusqu'à une orbite
function arrive(o, dir, i, t) {
  const O = orbitDef(), T = 9 + Math.random() * 3, far = dir.clone().multiplyScalar(70 + i * 3).add(new THREE.Vector3((Math.random() - .5) * 4, (Math.random() - .5) * 2, (Math.random() - .5) * 4));
  o.position.copy(far); const S = o.userData.fly = {vel: dir.clone().multiplyScalar(-14), last: far.clone(), dir: dir.clone().negate()};
  S.leg = {p0: far, v0: dir.clone().multiplyScalar(-14), p1: orbP(O, t + T, new THREE.Vector3()), v1: orbV(O, t + T, new THREE.Vector3()), T, t0: t, then: () => { S.mode = 'orbit'; S.O = O; S.until = performance.now() / 1000 + 10 + Math.random() * 20; }}; S.mode = 'leg';
}
// vaisseau tout juste construit : il quitte le chantier spatial et gagne son orbite
function fromYard(o, t) {
  const O = orbitDef(), T = 6, p0 = R.station.position.clone(); o.position.copy(p0); const S = o.userData.fly = {vel: new THREE.Vector3(), last: p0.clone(), dir: new THREE.Vector3(0, 0, 1)};
  S.leg = {p0, v0: p0.clone().normalize().multiplyScalar(.6), p1: orbP(O, t + T, new THREE.Vector3()), v1: orbV(O, t + T, new THREE.Vector3()), T, t0: t, then: () => { S.mode = 'orbit'; S.O = O; S.until = performance.now() / 1000 + 10 + Math.random() * 20; }}; S.mode = 'leg';
}
function idleShip(p, o, t) {
  let S = o.userData.fly;
  const startLeg = (p1, v1, T, then) => { S.leg = {p0: o.position.clone(), v0: S.vel.clone(), p1, v1, T, t0: t, then}; S.mode = 'leg'; };
  const toOrbit = T => { const O = orbitDef(), te = t + T; startLeg(orbP(O, te, new THREE.Vector3()), orbV(O, te, new THREE.Vector3()), T, () => { S.mode = 'orbit'; S.O = O; S.until = t + 14 + Math.random() * 30; }); };
  if (!S) {
    S = o.userData.fly = {mode: 'orbit', O: orbitDef(), until: t + 4 + Math.random() * 26, vel: new THREE.Vector3(), last: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1)};
    orbP(S.O, t, o.position); orbV(S.O, t, S.vel);
  }
  if (S.mode === 'orbit') {
    orbP(S.O, t, o.position); orbV(S.O, t, S.vel);
    if (t > S.until) {
      const pads = landPads(p).filter(q => !q.busy);
      if (pads.length && Math.random() < .35) { // descente : au-dessus de l'aire, puis à la verticale
        const pad = pads[Math.floor(Math.random() * pads.length)]; pad.busy = o; S.pad = pad;
        const hover = pad.p.clone().addScaledVector(pad.up, .9);
        startLeg(hover, pad.up.clone().multiplyScalar(-.25), 7 + Math.random() * 3, () => startLeg(pad.p.clone(), pad.up.clone().multiplyScalar(-.03), 3.2, () => { S.mode = 'land'; S.until = t + 10 + Math.random() * 22; S.vel.set(0, 0, 0); }));
      } else toOrbit(5 + Math.random() * 4); // nouvelle orbite : autre plan, autre sens, autre altitude
    }
  } else if (S.mode === 'leg') {
    const L = S.leg, k = Math.min(1, (t - L.t0) / L.T);
    _hq.copy(o.position); hermite(L, k, o.position); S.vel.copy(o.position).sub(_hq).divideScalar(Math.max(1 / 240, t - (S.lt || t - 1 / 60)));
    if (k >= 1) L.then();
  } else if (S.mode === 'cruise') { // en route au loin : vitesse qui monte doucement, longtemps visible avant de disparaître
    const c = t - S.c0; o.position.copy(S.cp).addScaledVector(S.cd, .5 * c + .22 * c * c); S.vel.copy(S.cd).multiplyScalar(.5 + .44 * c);
    if (c > 38) o.userData.done = 1;
  } else if (S.mode === 'land') {
    o.position.copy(S.pad.p);
    if (t > S.until) { const pad = S.pad; S.vel.copy(pad.up).multiplyScalar(.05); startLeg(pad.p.clone().addScaledVector(pad.up, .8), pad.up.clone().multiplyScalar(.5), 2.6, () => { pad.busy = null; S.pad = null; toOrbit(6 + Math.random() * 3); }); }
  }
  S.lt = t;
  // orientation : le nez suit la trajectoire (posé, il garde son cap), le dessus vers le ciel
  const up = _hp.copy(o.position).normalize(), mv = _hv.copy(o.position).sub(S.last); S.last.copy(o.position);
  if (S.mode !== 'land' && mv.lengthSq() > 1e-9) { mv.addScaledVector(up, -mv.dot(up) * (S.mode === 'leg' && S.pad ? .9 : 0)); if (mv.lengthSq() > 1e-9) S.dir.lerp(mv.normalize(), .12).normalize(); }
  _hq.copy(o.position).add(S.dir); _hm.lookAt(_hq, o.position, up); o.quaternion.setFromRotationMatrix(_hm);
  // posés près des maisons, les vaisseaux rapetissent (à l'échelle de la colonie)
  const alt = o.position.length() - RP, fi = o.userData.fi != null ? clamp((t - o.userData.fi) / 1.5, 0, 1) : 1, fo = o.userData.fadeOut ? clamp(1 - (t - o.userData.fadeOut) / 1.2, 0, 1) : 1;
  o.scale.setScalar((.4 + .6 * clamp(alt / 1.4, 0, 1)) * fi * fo);
}
// ---------- bataille vue depuis la planète : assaillants en orbite au-dessus de la ville, défenseurs plus bas,
// tourelles qui tirent vers le ciel, bouclier qui encaisse, explosions (rejoué depuis les manches calculées)
const PBC = 36, pShipGeo = (() => { const g = new THREE.ConeGeometry(.05, .16, 4); g.rotateX(Math.PI / 2); return g; })();
function battlePlanet(p, dt, t) {
  let B = battleShown('p', p.id); if (B && !battleVisible('me', B)) B = null;
  const g = st.G, V = R.pbat;
  if (V && (!B || V.B.id !== B.id || V.done)) { if (!B || V.B.id !== B.id) { disposeFX(V); R.pbat = null; } else { V.g.visible = false; return; } }
  if (!B) return;
  if (!R.pbat) {
    if (B.end && (g.t - B.end) / (g.speed || 1) > 3) return; // fin déjà ancienne
    const c = V3(siteOf(p)), {E, N} = tangent(siteOf(p)), Lp = sphereLayout(RP, c, V3(E), V3(N), {onGround: (q, k) => smoke(q.clone(), Math.min(1.4, k * .55)), departMs: 18000, departDist: 90});
    const cs = SY(p.sys); R.pbat = battleFX({B, L: Lp, parent: R.scene, geo: pShipGeo, cap: PBC, center: {x: cs.x, z: cs.z}, flash: flashScreen});
    // direction d'arrivée : on la ramène dans le plan tangent au-dessus de la ville
    if (B.hx != null) R.pbat.a0 = Math.atan2(B.hz - cs.z, B.hx - cs.x);
  }
  R.pbat.B = B; stepFX(R.pbat, dt, t, PV.open && UI_VIEW_PLANET());
}
const UI_VIEW_PLANET = () => !document.getElementById('pc') || document.getElementById('pc').style.display !== 'none';
export function renderPlanet(dt) {
  if (!PV.open || !st.G || !R) return;
  const p = P(PV.pid), t = performance.now() / 1000;
  const sg = sig(p); if (sg !== R.sig) { if (setTerrain(p)) R.decoFor = null; R.sig = sg; buildColony(p); }
  if (R.decoFor !== p.id + ':' + Math.round((p.owner ? p.vit : 100) / 10)) buildDeco(p);
  moveRovers(p, t);
  const ps = Math.round(p.pop * 2) + ':' + p.owner + ':' + (p.site || []).join(); if (ps !== R.popSig) { R.popSig = ps; lightsCanvas(p, R.lightsCnv); R.lightsTex.needsUpdate = true; R.planetMat.uniforms.lights.value = R.lightsTex; }
  // l'étoile tourne autour de la planète : cycle jour/nuit de 4 minutes
  const th = ((Date.now() / 1000 + (window.__CR_TOFS || 0)) / 240 + (p.seed % 1000) / 1000) * 6.283;
  const sunDir = new THREE.Vector3(Math.sin(th), .32, Math.cos(th)).normalize(); if (window.__CR_SUN) sunDir.copy(window.__CR_SUN).normalize();
  phoneView(); battlePlanet(p, dt, t); moveTractor(p, t, sunDir); mineDust(p, sunDir); if (R.lampGlow) R.lampGlow.uniforms.sunDir.value.copy(sunDir);
  R.sun.position.copy(sunDir).multiplyScalar(100); R.sunSprite.position.copy(sunDir).multiplyScalar(900);
  R.planetMat.uniforms.sunDir.value.copy(sunDir); R.atmoMat.uniforms.sunDir.value.copy(sunDir);
  R.planetMat.uniforms.camPos.value.copy((R.rcam || R.cam).position); R.planetMat.uniforms.time.value = t;
  if (R.look && R.look.glow) R.planetMat.uniforms.glowCol.value.setRGB(...R.look.glow);
  const vit = p.owner ? p.vit / 100 : 1; R.planetMat.uniforms.vit.value = vit;
  for (const f of R.fxAnim || []) f(t);
  if (R.atmo.visible && R.atmoBase) { const base = R.atmoBase.clone(); R.atmoMat.uniforms.col.value.copy(base.lerp(new THREE.Color('#9a7a52'), (1 - vit) * .8)); }
  { const fx = Q().fx || 0, proc = fx > 0; R.clouds.material = proc ? R.cloudProc : R.cloudTexMat; const U = R.cloudProc.uniforms; U.t.value = t; U.oct.value = fx >= 1 ? 5 : 4;
    R.cirrus.visible = R.clouds.visible && fx >= 1; R.cirrus.rotation.y = t * .011;
    if (R.motes) { R.motes.visible = fx > 0 && R.cam.position.length() < RP + 11; R.motes.material.uniforms.t.value = t; R.motes.material.uniforms.sunDir.value.copy(sunDir); } }
  R.planetMat.uniforms.waves.value = (Q().fx || 0) > 0 ? 1 : 0;
  R.clouds.rotation.y = t * .006; if (R.clouds.visible) { R.clouds.material.uniforms.color.value.set(vit < .5 ? '#b8a890' : '#ffffff'); R.clouds.material.uniforms.sunDir.value.copy(sunDir); const cu = R.clouds.material.uniforms; cu.camPos.value.copy((R.rcam || R.cam).position); cu.fade.value = clamp((24 - R.cam.position.length()) / 14, 0, 1) * .9; }
  const em = PV.emerge ? clamp((performance.now() - PV.t0) / 9000, 0, 1) : 1;
  R.planetMat.uniforms.lightK.value = 1.5 * em;
  // nuit sur la colonie : fenêtres allumées
  const night = clamp((.15 - V3(siteOf(p)).dot(sunDir)) / .4, 0, 1);
  mats().win.color.setRGB(.25 + .75 * night, .22 + .63 * night, .15 + .42 * night);
  R.amb.intensity = .22 + .3 * night;
  // apparition des bâtiments
  for (const b of R.blds) {
    const a = PV.emerge ? clamp(em * 3.2 - b.userData.idx * .4, 0, 1) : 1; b.visible = a > 0; let s0 = b.userData.s0 || BS;
    if (b.userData.popAt) { const k = clamp((performance.now() - b.userData.popAt) / 520, 0, 1); if (k > 0 && !b.userData.puffed) { b.userData.puffed = 1; smoke(b.position, 2.2); } s0 *= popK(k); b.visible = k > 0; if (k >= 1) b.userData.popAt = 0; }
    b.scale.set(s0, s0 * Math.max(.02, a), s0);
  }
  { const now = performance.now() / 1000, es = (performance.now() - PV.t0) / 1000;
    if (R.peopleMesh) R.peopleMesh.visible = R.cam.position.length() < RP + 13; // invisibles de loin : on ne les dessine pas
    if (R.peopleMat) { R.peopleMat.uniforms.time.value = now + (window.__PTOFF || 0); R.peopleMat.uniforms.birth.value = PV.emerge ? PV.t0 / 1000 : -1; R.peopleMat.uniforms.sunDir.value.copy(sunDir); }
    for (const o of R.appear || []) { const k = clamp((es - o.userData.at) / .45, 0, 1), b = popK(k); o.scale.setScalar(Math.max(.001, b * o.userData.s)); if (k > 0 && !o.userData.puff) { o.userData.puff = 1; smoke(o.position, 1); } } }
  smokeStep(Math.min(dt, .05));
  if (R.ppuff && PV.emerge) { const es2 = (performance.now() - PV.t0) / 1000; R.ppuff = R.ppuff.filter(o => { if (es2 >= o.z) { smoke(o.p, .55); return false; } return true; }); }
  if (R.fire) { const f = R.fire, s0 = f.userData.s0, k = 1 + Math.sin(t * 11) * .07 + Math.sin(t * 17.3) * .05; f.scale.set(s0.x * (2 - k), s0.y * k, s0.z * (2 - k)); f.rotation.y = t * .6; }
  if (R.fireGlow) R.fireGlow.material.opacity = .18 + Math.sin(t * 7) * .04 + Math.sin(t * 13) * .03;
  if (R.plazaRing) R.plazaRing.rotation.z = t * .5;
  for (const sp of R.siteProps || []) { const q = p.q.find(x => x.k === sp.k), prog = q ? clamp(1 - q.t / q.T, 0, 1) : 0; sp.o.visible = prog < sp.th; }
  for (const [kind, o, sp] of R.anim) { if (kind === 'spinZ') o.rotation.z = t * sp; else o.rotation.y = t * sp; }
  R.colony.traverse(o => { if (o.userData.blink) o.visible = Math.sin(t * 6) > 0; });
  for (const k in R.deps) { const D = R.deps[k], hv = PV.hover && PV.hover.k === 'dep' && PV.hover.s === +k; D.userData.beam.material.opacity = (hv ? .45 : .2) * clamp((R.cam.position.length() - RP - 1) / 8, .15, 1); const h = D.userData.halo; h.material.opacity = (hv ? .75 : .3) + .1 * Math.sin(t * 3); }
  // orbite : station et vaisseaux
  if (R.station) { const a = t * .05; R.station.position.set(Math.sin(a) * 9, 2.5 + Math.sin(a * .7), Math.cos(a) * 9); R.station.lookAt(0, 0, 0); R.station.rotateZ(t * .2); }
  idleFleet(p, t);
  // bouclier
  const ms = maxShield(p); R.shield.visible = ms > 0 && p.shield > 0; if (R.shield.visible) { R.shieldMat.uniforms.k.value = .35 + .5 * p.shield / ms; R.shieldMat.uniforms.t.value = t; }
  // éclats de minage
  for (let i = R.smoke.length - 1; i >= 0; i--) { const m = R.smoke[i]; m.userData.t += dt; m.position.addScaledVector(m.userData.v, dt); m.userData.v.multiplyScalar(.96); m.rotation.x += dt * 5; if (m.userData.t > .9) { R.scene.remove(m); m.geometry.dispose(); R.smoke.splice(i, 1); } }
  R.ctl.update(); tiltCam(); R.renderer.render(R.scene, R.rcam);
  if (R.intro) { // arrivée : on vient de loin et on plonge jusqu'à la vue d'ensemble de la planète
    const I = R.intro; I.el = (I.el || 0) + Math.min(dt * 1000, 40); const k = Math.min(1, I.el / I.dur), e = 1 - Math.pow(1 - k, 3);
    R.ctl.vx = R.ctl.vy = 0; R.ctl.zoomTo = null; R.cam.position.setLength(I.from * Math.pow(I.to / I.from, e)); if (k >= 1) { R.ctl.maxDistance = I.max; R.intro = null; if (PV.emerge) { flyTo(V3(siteOf(P(PV.pid))), RP + 4.2); R.fly.k = .025; } } // fondation : on glisse doucement vers le village
  }
  if (R.fly) { // déplacement doux autour du globe
    const fk = R.fly.k || .08, cur = R.cam.position.clone(), d = cur.length(), nd = d + (R.fly.dist - d) * fk, dir = cur.normalize().lerp(R.fly.dir, fk).normalize();
    R.cam.position.copy(dir.multiplyScalar(nd)); if (dir.angleTo(R.fly.dir) < .01 && Math.abs(nd - R.fly.dist) < .05) R.fly = null;
  }
  R.ctl.rotateSpeed = clamp((R.cam.position.length() - RP) / 13, .06, .5);
  if (PV.emerge && em >= 1) { PV.emerge = false; bus.emit('emerged'); }
  PV.night = night;
  const lbl = document.getElementById('emtxt'); if (lbl) { lbl.style.opacity = PV.emerge ? (1 - em) : 0; lbl.textContent = em < .3 ? 'Les premiers colons posent pied à terre…' : em < .65 ? 'Ils bâtissent leurs foyers…' : 'Votre village est fondé. À vous de bâtir !'; }
}
