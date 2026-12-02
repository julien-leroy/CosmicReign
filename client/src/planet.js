// ===== Vue planète en 3D : le globe, sa colonie, ses filons =====
// Le globe ne tourne pas sur lui-même : c'est l'étoile qui tourne autour (cycle jour/nuit de 4 min),
// pour que la colonie reste face à la caméra. On fait pivoter la vue à la souris.
import {PT, STARS, SK} from './data.js';
import {st, F, P, SY, bus, clamp, depSites} from './state.js';
import {maxShield} from './sim.js';

const THREE = window.THREE;
export const PV = {pid: null, hover: null, open: false, t0: 0, emerge: false, mouse: {x: 0, y: 0}};
const RP = 10;                       // rayon de la planète
const BS = .72;                      // échelle des bâtiments
let R = null;
const texCache = new Map();

// ---------- textures procédurales ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const PAL = {
  ter: [[.40, '#16365f'], [.48, '#245a96'], [.5, '#c9b98a'], [.6, '#6f8f4a'], [.7, '#4b6f38'], [.8, '#8a7d66'], [.9, '#a89c84'], [1, '#e8eef5']],
  jar: [[.42, '#18518f'], [.5, '#2a72b8'], [.52, '#d8c99a'], [.66, '#4fa65a'], [.78, '#2f7d4f'], [.9, '#6f8f5a'], [1, '#f0f4f8']],
  oce: [[.55, '#123e78'], [.66, '#1f5fa8'], [.68, '#d8c99a'], [.8, '#4f9a5a'], [1, '#e8eef5']],
  des: [[.3, '#8a5a2e'], [.5, '#c99a55'], [.65, '#e2b46a'], [.8, '#b07a40'], [1, '#6e4524']],
  gla: [[.35, '#7fa7cc'], [.5, '#a9cbe6'], [.7, '#d7e9f6'], [1, '#ffffff']],
  vol: [[.36, '#ff7a2a'], [.42, '#b8361c'], [.5, '#3a2222'], [.7, '#2a1c1c'], [1, '#4d3530']],
  tox: [[.4, '#3f5216'], [.5, '#6f8226'], [.65, '#a7b83a'], [.8, '#c6d24a'], [1, '#e2e98a']],
  ast: [[.4, '#3e3e46'], [.55, '#5d5d66'], [.7, '#7d7d86'], [1, '#a5a5ae']],
  gaz: [[.25, '#94603a'], [.45, '#c98f58'], [.6, '#e8bb84'], [.75, '#f6dcb2'], [1, '#b47a4a']]
};
const ATMO = {jar: '#7fc4ff', ter: '#8ab8f0', oce: '#6fb8ff', des: '#f0b878', gla: '#cfe8ff', vol: '#ff7a40', tox: '#d6e070', gaz: '#f2c890', ast: null};
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function noise(seed) {
  const r = rng(seed), N = 64, lat = new Float32Array(N * N); for (let i = 0; i < lat.length; i++) lat[i] = r();
  const sm = t => t * t * (3 - 2 * t);
  return (x, y, f) => {
    const X = x * f, Y = y * f, xi = Math.floor(X), yi = Math.floor(Y), xf = sm(X - xi), yf = sm(Y - yi), P0 = Math.round(f);
    const at = (a, b) => lat[((a % P0) + P0) % P0 % N + ((b % N + N) % N) * N];
    const a0 = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * xf, a1 = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * xf;
    return a0 + (a1 - a0) * yf;
  };
}
function surfaceTex(p) {
  const key = p.id + p.type; if (texCache.has(key)) return texCache.get(key);
  const W = 1536, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const vn = noise(p.seed), pal = PAL[p.type].map(([t, h]) => [t, hexRGB(h)]), img = g.createImageData(W, H), d = img.data, gas = p.type === 'gaz';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    let n = gas ? .5 + .3 * Math.sin(v * 26 + vn(u, v, 8) * 3) + (vn(u, v, 16) - .5) * .3
      : vn(u, v, 4) * .5 + vn(u, v, 8) * .25 + vn(u, v, 16) * .15 + vn(u, v, 32) * .1;
    if (['ter', 'jar', 'oce', 'gla'].includes(p.type) && Math.abs(v - .5) > .41) n = Math.max(n, .92 + (Math.abs(v - .5) - .41) * 2);
    let col = pal[pal.length - 1][1]; for (const [t, cc] of pal) if (n <= t) { col = cc; break; }
    const k = (y * W + x) * 4, sh = .86 + vn(u, v, 64) * .2 + vn(u, v, 128) * .08;
    d[k] = col[0] * sh; d[k + 1] = col[1] * sh; d[k + 2] = col[2] * sh; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  try { g.filter = 'blur(.8px)'; g.drawImage(c, 0, 0); g.filter = 'none'; } catch (e) {}
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; texCache.set(key, t); return t;
}
function cloudTex(seed) {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const vn = noise(seed + 99), img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = y / H, n = vn(u, v, 6) * .55 + vn(u, v, 12) * .3 + vn(u, v, 24) * .15; const a = clamp((n - .55) * 3.2, 0, 1); const k = (y * W + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 210; }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
// colonie au centre de la face visible : longitude u=.25 (axe +z), latitude 18°
const COL = {u: .25, lat: 18 * Math.PI / 180};
function lightsCanvas(p, cnv) {
  const W = 2048, H = 1024, c = cnv || document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (!p.owner) return c;
  const r = rng(p.seed + 5), n = Math.floor(Math.min(p.pop, 60) * 260), spread = 18 + Math.sqrt(p.pop) * 30;
  const cxp = COL.u * W, cyp = (.5 - COL.lat / Math.PI) * H;
  for (let i = 0; i < n; i++) {
    let x, y;
    if (i % 5 === 0 && p.pop > 4) { const a = r() * 6.283, d = Math.sqrt(r()) * spread * 3; x = cxp + Math.cos(a) * d * 1.6; y = cyp + Math.sin(a) * d; }
    else { const a = r() * 6.283, d = Math.abs(gaussR(r)) * spread; x = cxp + Math.cos(a) * d * 1.6; y = cyp + Math.sin(a) * d; }
    g.fillStyle = `rgba(255,${190 + r() * 50 | 0},${110 + r() * 60 | 0},${.35 + r() * .55})`; g.fillRect(((x % W) + W) % W, y, 1, 1);
  }
  return c;
}
function gaussR(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * v); }
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.2, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

// ---------- géométrie de la colonie ----------
const dirOf = (u, lat) => { const phi = u * 6.283; return new THREE.Vector3(-Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)); };
const C0 = dirOf(COL.u, COL.lat), EAST = new THREE.Vector3(0, 1, 0).cross(C0).normalize().negate(), NORTH = C0.clone().cross(EAST).normalize().negate();
// emplacements (est, nord) en unités de surface
const SLOT = {hab: [0, 0], gov: [0, 1.8], lab: [1.9, 1], pro: [3.4, .2], ars: [2.9, -1.6], def: [1.3, -2.4], mine: [-2.1, -1.4], raf: [-3.4, .15], cen: [-2, 1.7], eco: [-.45, 3.2]};
for (const k in SLOT) { SLOT[k][0] *= 1; }
function surfPoint(e, n, lift = 0) {
  const v = C0.clone().addScaledVector(EAST, e / RP).addScaledVector(NORTH, n / RP).normalize();
  return {pos: v.clone().multiplyScalar(RP + lift), up: v};
}
function place(obj, e, n, lift = 0) {
  const {pos, up} = surfPoint(e, n, lift); obj.position.copy(pos);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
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
  const ext = model(k, accent); if (ext) { ext.userData.anim = []; return ext; }
  const M = mats(), g = new THREE.Group(), acc = new THREE.MeshBasicMaterial({color: accent}), anim = [];
  const add = (o, x = 0, y = 0, z = 0) => { o.position.x += x; o.position.y += y; o.position.z += z; g.add(o); return o; };
  switch (k) {
    case 'hab': {
      const n = Math.min(7, 2 + Math.floor(L / 2));
      for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = i ? .38 : 0, h = .55 + ((i * 37) % 9) / 12 + L * .03, x = Math.cos(a) * r, z = Math.sin(a) * r; add(box(.2, h, .2, i % 2 ? M.wall : M.wall2), x, 0, z); for (let y = .12; y < h - .08; y += .14) add(box(.208, .035, .208, M.win), x, y, z).userData.win = true; }
      if (L >= 10) add(new THREE.Mesh(new THREE.SphereGeometry(.75, 20, 10, 0, 6.283, 0, Math.PI / 2), M.glass));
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
// {"hab": "habitations.glb", "station": {"file": "station.glb", "size": 2.6, "rotY": 90}}
// Tout modèle absent garde sa forme procédurale.
const MODELS = {};
const MODEL_SIZE = {station: 2.6, depM: 1.1, depC: 1.1, son: .35, col: .75, chs: .4, fre: .55, cro: .75, cui: 1};
function normalize(o, size) {
  const b = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); b.getSize(sz);
  o.scale.multiplyScalar(size / Math.max(sz.x, sz.y, sz.z, 1e-6));
  const b2 = new THREE.Box3().setFromObject(o), c = new THREE.Vector3(); b2.getCenter(c);
  o.position.x -= c.x; o.position.z -= c.z; o.position.y -= b2.min.y;
  const w = new THREE.Group(); w.add(o); return w;
}
export async function loadModels() {
  if (!THREE.GLTFLoader) return 0;
  let man; try { const r = await fetch('models/manifest.json'); if (!r.ok) return 0; man = await r.json(); } catch (e) { return 0; }
  const loader = new THREE.GLTFLoader();
  await Promise.all(Object.entries(man).map(([k, m]) => new Promise(res => {
    const def = typeof m === 'string' ? {file: m} : m;
    loader.load('models/' + def.file, g => { const o = g.scene; if (def.rotY) o.rotation.y = def.rotY * Math.PI / 180; MODELS[k] = normalize(o, def.size || MODEL_SIZE[k] || 1.3); res(); }, undefined, e => { console.warn('Modèle introuvable :', def.file, e); res(); });
  })));
  if (R) R.sig = null; // reconstruit la colonie avec les modèles
  return Object.keys(MODELS).length;
}
function model(k, accent) {
  const src = MODELS[k]; if (!src) return null;
  const o = src.clone(true);
  // les matériaux nommés « accent » ou « faction » prennent la couleur de l'empire
  o.traverse(c => { if (c.isMesh && c.material && /accent|faction/i.test(c.material.name || '')) { c.material = c.material.clone(); c.material.color.set(accent); } });
  return o;
}

const shipGeo = (() => { const g = new THREE.ConeGeometry(.12, .45, 4); g.rotateX(Math.PI / 2); return g; })();

// ---------- scène ----------
export function initPlanet(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020309);
  const cam = new THREE.PerspectiveCamera(42, 1, .1, 4000);
  const ctl = new THREE.OrbitControls(cam, canvas);
  Object.assign(ctl, {enableDamping: true, dampingFactor: .08, enablePan: false, minDistance: RP + 1.6, maxDistance: 75, rotateSpeed: .5, zoomSpeed: .9});
  const glow = glowTex();
  // ciel étoilé
  { const n = 3500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 6.283, s = Math.sqrt(1 - u * u); p.set([Math.cos(t) * s * 1500, u * 1500, Math.sin(t) * s * 1500], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({size: 1.4, color: 0xc8d2ff, sizeAttenuation: false, transparent: true, opacity: .8}))); }
  const sun = new THREE.DirectionalLight(0xffffff, 1.15); scene.add(sun);
  const amb = new THREE.AmbientLight(0x8090b8, .22); scene.add(amb);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); sunSprite.scale.set(160, 160, 1); scene.add(sunSprite);
  // planète
  const planetMat = new THREE.ShaderMaterial({
    uniforms: {map: {value: null}, lights: {value: null}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, vit: {value: 1}, amb: {value: .07}, lightK: {value: 1.4}},
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform sampler2D lights; uniform vec3 sunDir; uniform float vit; uniform float amb; uniform float lightK; varying vec2 vUv; varying vec3 vN;
      void main(){ vec3 c=texture2D(map,vUv).rgb; float g=dot(c,vec3(.3,.59,.11)); vec3 dead=mix(vec3(g),vec3(.46,.38,.29),.65); c=mix(c,dead,(1.0-vit)*.8);
        float d=dot(normalize(vN),sunDir); float lit=clamp(d*1.15+.05,0.0,1.0); vec3 col=c*(amb+lit*1.08);
        float night=smoothstep(.12,-.22,d); col+=texture2D(lights,vUv).rgb*night*lightK; gl_FragColor=vec4(col,1.0); }`
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(RP, 96, 64), planetMat); scene.add(planet);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.012, 64, 48), new THREE.MeshLambertMaterial({transparent: true, depthWrite: false, opacity: .85})); scene.add(clouds);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {col: {value: new THREE.Color('#8ab8f0')}, sunDir: {value: new THREE.Vector3(1, 0, 0)}, k: {value: 1}},
    vertexShader: 'varying vec3 vNv; varying vec3 vNw; void main(){ vNv=normalize(normalMatrix*normal); vNw=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 col; uniform vec3 sunDir; uniform float k; varying vec3 vNv; varying vec3 vNw; void main(){ float i=pow(clamp(.78-dot(vNv,vec3(0.,0.,1.)),0.,1.),2.6); float s=clamp(dot(vNw,sunDir)+.35,0.,1.); gl_FragColor=vec4(col*i*(.2+s)*k,1.0); }',
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.09, 64, 48), atmoMat); scene.add(atmo);
  const shieldMat = new THREE.ShaderMaterial({
    uniforms: {k: {value: 0}, t: {value: 0}},
    vertexShader: 'varying vec3 vNv; varying vec3 vP; void main(){ vNv=normalize(normalMatrix*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform float k; uniform float t; varying vec3 vNv; varying vec3 vP; void main(){ float f=pow(1.-abs(vNv.z),2.5); float hex=.5+.5*sin(vP.x*3.+t)*sin(vP.y*3.)*sin(vP.z*3.-t*.5); gl_FragColor=vec4(vec3(.5,.9,.95)*(f*.9+hex*.06)*k,1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(RP * 1.3, 48, 32), shieldMat); scene.add(shield);
  const colony = new THREE.Group(); scene.add(colony);
  const orbit = new THREE.Group(); scene.add(orbit);
  const sibs = new THREE.Group(); scene.add(sibs);
  R = {renderer, scene, cam, ctl, planet, planetMat, clouds, atmo, atmoMat, shield, shieldMat, sun, amb, sunSprite, colony, orbit, sibs, glow, ray: new THREE.Raycaster(), hits: [], lightsCnv: document.createElement('canvas'), smoke: []};
  R.lightsTex = new THREE.CanvasTexture(R.lightsCnv); window.__CRP = R;
  if (window.CR_BACKEND) loadModels().then(n => { if (n) console.log(`${n} modèle(s) 3D chargé(s)`); });
  const fx = document.createElement('div'); fx.id = 'pfx'; document.body.appendChild(fx); R.fx = fx;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; const side = w > 900 ? 430 : 0; if (side) cam.setViewOffset(w, h, side / 2, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); };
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
  R.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), R.cam);
  const hit = R.ray.intersectObjects([R.planet, ...R.hits], true)[0];
  if (!hit) return null;
  let o = hit.object; while (o && !o.userData.hit) o = o.parent;
  if (o) return o.userData.hit;
  // clic sur le sol tout près d'un filon : on le compte comme un clic sur le filon
  for (const k in (R.deps || {})) if (R.deps[k].position.distanceTo(hit.point) < .9) return R.deps[k].userData.hit;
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
function sig(p) { return [p.owner, p.type, JSON.stringify(p.b), p.q.map(q => q.k).join(), Math.round(p.rsv.M / p.res0.M * 10), Math.round(p.rsv.C / Math.max(1, p.res0.C) * 10), p.vit < 12, Math.round(p.pop)].join('|'); }
function buildColony(p) {
  const {colony, orbit} = R, f = p.owner ? F(p.owner) : null, accent = f ? f.color : '#9aa3b5';
  for (const grp of [colony, orbit]) while (grp.children.length) grp.remove(grp.children[0]);
  R.hits = []; R.anim = []; R.blds = []; R.deps = {};
  if (!p.owner) return;
  const keys = Object.keys(SLOT).filter(k => (p.b[k] || 0) > 0 || p.q.some(q => q.k === k));
  keys.forEach((k, i) => {
    const L = p.b[k] || 1, m = buildingMesh(k, L, accent), building = !p.b[k] || p.q.some(q => q.k === k);
    const s = BS * (1 + Math.min(L, 20) * .03); m.scale.setScalar(s);
    if (building) { const sc = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 1.2), mats().scaf); sc.position.y = .8; m.add(sc); const bl = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({color: '#ffb347'})); bl.position.y = 1.65; bl.userData.blink = true; m.add(bl); }
    if (p.vit < 12) m.traverse(o => { if (o.material && o.material.color && !o.userData.win) { o.material = o.material.clone(); o.material.color.multiplyScalar(.45); } });
    place(m, SLOT[k][0], SLOT[k][1]); m.userData.hit = {k: 'b', id: k}; m.userData.idx = i; m.userData.k = k;
    colony.add(m); R.hits.push(m); R.blds.push(m); R.anim.push(...m.userData.anim);
  });
  // maisons : la population
  const r = rng(p.seed + 21), n = Math.min(260, Math.floor(p.pop * 12));
  if (n) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .1, .09), new THREE.MeshLambertMaterial({color: '#9aa6c4'}), n), dummy = new THREE.Object3D();
    const spread = 2 + Math.sqrt(p.pop) * .6;
    for (let i = 0; i < n; i++) {
      let e, nn, tries = 0; do { const a = r() * 6.283, d = .6 + Math.sqrt(r()) * spread; e = Math.cos(a) * d * 1.3; nn = Math.sin(a) * d; tries++; } while (tries < 8 && Object.values(SLOT).some(([x, y]) => Math.hypot(x - e, y - nn) < .75));
      place(dummy, e, nn); const h = .6 + r() * 1.4 * (p.pop > 15 ? 1.8 : 1); dummy.scale.set(1, h, 1); dummy.translateY(.05 * h); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    }
    colony.add(inst);
  }
  // fosses de mine (épuisement)
  const pits = Math.floor((1 - p.rsv.M / p.res0.M) * 10);
  for (let i = 0; i < pits; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(.25 + r() * .35, 18), mats().pit); d.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(d); place(g, -1.6 - 1.6 * r() - .6, -1.1 - 1.8 * r() + .6, .015); colony.add(g); }
  // filons (cliquables) répartis sur tout le globe, avec une colonne de lumière pour les repérer depuis l'orbite
  depSites(p).forEach((site, idx) => {
    const k = site.k, left = p.rsv[k] / Math.max(1, p.res0[k]), s0 = (.45 + .55 * Math.sqrt(left)) * (.75 + site.rich * .3), g = new THREE.Group();
    const ext = model(k === 'M' ? 'depM' : 'depC', accent);
    if (ext) g.add(ext);
    else if (k === 'M') for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.18 + (i % 3) * .07), i % 2 ? mats().rock : mats().ore); m.position.set((i - 2.5) * .17, .08, ((i * 7) % 3 - 1) * .14); m.rotation.set(i, i * 2, 0); g.add(m); }
    else for (let i = 0; i < 6; i++) { const m = cyl(0, .08, .35 + (i % 3) * .18, mats().crys, 6); m.position.x = (i - 2.5) * .12; m.position.z = ((i * 5) % 3 - 1) * .1; m.rotation.z = (i - 2.5) * .12; g.add(m); }
    const col = k === 'M' ? '#ffd36a' : '#7fe7f2';
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: col, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending})); halo.scale.set(1.6, 1.6, 1); halo.position.y = .3; g.add(halo); g.userData.halo = halo;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .14, 3.2, 8, 1, true), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide}));
    beam.position.y = 1.6; g.add(beam); g.userData.beam = beam;
    const up = dirOf(site.u, site.lat); g.scale.setScalar(s0 * .9); g.position.copy(up).multiplyScalar(RP); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    g.userData.hit = {k: 'dep', id: k, s: idx}; g.userData.up = up;
    colony.add(g); R.hits.push(g); R.deps[idx] = g;
  });
  // station orbitale
  if (p.b.cha) { const s = stationMesh(p.b.cha, accent); s.userData.hit = {k: 'b', id: 'cha'}; orbit.add(s); R.hits.push(s); R.station = s; } else R.station = null;
}
function buildSystem(p) {
  const {sibs} = R; while (sibs.children.length) sibs.remove(sibs.children[0]);
  const sys = SY(p.sys); let i = 0;
  for (const id of sys.planets) {
    if (id === p.id) continue; const q = P(id), r = rng(q.seed);
    const m = new THREE.Mesh(new THREE.SphereGeometry(4 + q.size * 1.6 + (q.type === 'gaz' ? 6 : 0), 32, 20), new THREE.MeshLambertMaterial({map: surfaceTex(q)}));
    const a = r() * 6.283, d = 260 + i * 90; m.position.set(Math.cos(a) * d, (r() - .3) * 120, Math.sin(a) * d - 120); sibs.add(m); i++;
  }
}
export function openPlanet(pid, emerge) {
  const p = P(pid); PV.pid = pid; PV.open = true; PV.t0 = performance.now(); PV.emerge = !!emerge;
  R.renderer.domElement.style.display = 'block';
  R.planetMat.uniforms.map.value = surfaceTex(p);
  const ty = PT[p.type];
  R.clouds.visible = !['ast', 'gaz', 'vol'].includes(p.type); if (R.clouds.visible) { R.clouds.material.map = cloudTex(p.seed); R.clouds.material.needsUpdate = true; }
  R.atmo.visible = !!ATMO[p.type]; if (ATMO[p.type]) R.atmoMat.uniforms.col.value.set(ATMO[p.type]);
  R.planet.scale.setScalar(p.type === 'gaz' ? 1 : 1); R.sig = null; R.popSig = -1;
  buildSystem(p); buildColony(p); R.sig = sig(p);
  const starC = STARS[SY(p.sys).star].c; R.sun.color.set(starC); R.sunSprite.material.color.set(starC);
  // caméra face à la colonie
  frameColony(emerge ? 2.2 : 1);
  R.resize();
}
// caméra : toujours en orbite autour du centre de la planète
function frameColony(k = 1) {
  R.ctl.target.set(0, 0, 0); R.cam.up.set(0, 1, 0); R.fly = null;
  R.cam.position.copy(C0).multiplyScalar(26 * k).addScaledVector(NORTH, -5 * k); R.ctl.update();
}
function flyTo(dir, dist) { R.fly = {dir: dir.clone().normalize(), dist: dist || clamp(R.cam.position.length(), RP + 5, 30)}; }
export function planetView(mode) {
  if (!R || !PV.open) return null;
  if (mode === 'colony') { flyTo(C0.clone().addScaledVector(NORTH, -.15)); return null; }
  const k = mode === 'nextC' ? 'C' : 'M', list = depSites(P(PV.pid)).map((s, i) => ({...s, i})).filter(s => s.k === k);
  if (!list.length) return 'Aucun gisement de ce type ici.';
  R.siteIdx = R.siteIdx || {}; const n = R.siteIdx[k] = ((R.siteIdx[k] ?? -1) + 1) % list.length, s = list[n];
  flyTo(dirOf(s.u, s.lat), clamp(R.cam.position.length(), RP + 8, RP + 14)); PV.focusSite = s.i;
  return `${k === 'M' ? 'Filon de métal' : 'Gisement de cristaux'} ${n + 1}/${list.length} · richesse ×${s.rich}`;
}
export function closePlanet() { PV.open = false; if (R) R.renderer.domElement.style.display = 'none'; }
export function planetScreen(k) { // position écran d'un bâtiment (pour le tutoriel)
  const o = R && R.blds && R.blds.find(b => b.userData.k === k); if (!o) return null;
  const v = o.getWorldPosition(new THREE.Vector3()).project(R.cam); return {x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight};
}

export function renderPlanet(dt) {
  if (!PV.open || !st.G || !R) return;
  const p = P(PV.pid), t = performance.now() / 1000;
  const sg = sig(p); if (sg !== R.sig) { R.sig = sg; buildColony(p); }
  const ps = Math.round(p.pop * 2); if (ps !== R.popSig) { R.popSig = ps; lightsCanvas(p, R.lightsCnv); R.lightsTex.needsUpdate = true; R.planetMat.uniforms.lights.value = R.lightsTex; }
  // l'étoile tourne autour de la planète : cycle jour/nuit de 4 minutes
  const th = ((Date.now() / 1000) / 240 + (p.seed % 1000) / 1000) * 6.283;
  const sunDir = new THREE.Vector3(Math.sin(th), .32, Math.cos(th)).normalize();
  R.sun.position.copy(sunDir).multiplyScalar(100); R.sunSprite.position.copy(sunDir).multiplyScalar(900);
  R.planetMat.uniforms.sunDir.value.copy(sunDir); R.atmoMat.uniforms.sunDir.value.copy(sunDir);
  const vit = p.owner ? p.vit / 100 : 1; R.planetMat.uniforms.vit.value = vit;
  if (R.atmo.visible) { const base = new THREE.Color(ATMO[p.type]); R.atmoMat.uniforms.col.value.copy(base.lerp(new THREE.Color('#9a7a52'), (1 - vit) * .8)); }
  R.clouds.rotation.y = t * .006; if (R.clouds.visible) R.clouds.material.color.set(vit < .5 ? '#b8a890' : '#ffffff');
  const em = PV.emerge ? clamp((performance.now() - PV.t0) / 9000, 0, 1) : 1;
  R.planetMat.uniforms.lightK.value = 1.5 * em;
  // nuit sur la colonie : fenêtres allumées
  const night = clamp((.15 - C0.dot(sunDir)) / .4, 0, 1);
  mats().win.color.setRGB(.25 + .75 * night, .22 + .63 * night, .15 + .42 * night);
  R.amb.intensity = .22 + .3 * night;
  // apparition des bâtiments
  for (const b of R.blds) { const a = PV.emerge ? clamp(em * 3.2 - b.userData.idx * .4, 0, 1) : 1; b.visible = a > 0; const s0 = BS * (1 + Math.min(p.b[b.userData.k] || 1, 20) * .03); b.scale.set(s0, s0 * Math.max(.02, a), s0); }
  for (const [kind, o, sp] of R.anim) { if (kind === 'spinZ') o.rotation.z = t * sp; else o.rotation.y = t * sp; }
  R.colony.traverse(o => { if (o.userData.blink) o.visible = Math.sin(t * 6) > 0; });
  for (const k in R.deps) { const D = R.deps[k], hv = PV.hover && PV.hover.k === 'dep' && PV.hover.s === +k; D.userData.beam.material.opacity = (hv ? .45 : .2) * clamp((R.cam.position.length() - RP - 1) / 8, .15, 1); const h = D.userData.halo; h.material.opacity = (hv ? .75 : .3) + .1 * Math.sin(t * 3); }
  // orbite : station et vaisseaux
  if (R.station) { const a = t * .05; R.station.position.set(Math.sin(a) * 17, 5 + Math.sin(a * .7) * 2, Math.cos(a) * 17); R.station.lookAt(0, 0, 0); R.station.rotateZ(t * .2); }
  const want = SK.reduce((a, k) => a + Math.min(p.ships[k] || 0, 8), 0);
  const kinds = []; for (const k of SK) for (let n = 0; n < Math.min(p.ships[k] || 0, 8); n++) kinds.push(k);
  const kSig = kinds.join(); if (R.kSig !== kSig) { R.kSig = kSig; for (const o of R.orbit.children.filter(o => o.userData.ship)) R.orbit.remove(o); }
  while (R.orbit.children.filter(o => o.userData.ship).length < want) { const kind = kinds[R.orbit.children.filter(o => o.userData.ship).length], col = p.owner ? F(p.owner).color : '#ccc'; const m = model(kind, col) || new THREE.Mesh(shipGeo, new THREE.MeshBasicMaterial({color: col})); m.userData.ship = 1 + R.orbit.children.length; R.orbit.add(m); }
  let si = 0; for (const o of R.orbit.children) { if (!o.userData.ship) continue; if (si >= want) { o.visible = false; continue; } o.visible = true; const a = t * (.12 + (si % 3) * .03) + si * 1.7, rr = 13 + (si % 4) * .8, inc = (si % 5 - 2) * .15; o.position.set(Math.sin(a) * rr, Math.sin(a) * rr * inc + (si % 3 - 1), Math.cos(a) * rr); o.lookAt(Math.sin(a + .1) * rr, Math.sin(a + .1) * rr * inc + (si % 3 - 1), Math.cos(a + .1) * rr); si++; }
  // bouclier
  const ms = maxShield(p); R.shield.visible = ms > 0 && p.shield > 0; if (R.shield.visible) { R.shieldMat.uniforms.k.value = .35 + .5 * p.shield / ms; R.shieldMat.uniforms.t.value = t; }
  // éclats de minage
  for (let i = R.smoke.length - 1; i >= 0; i--) { const m = R.smoke[i]; m.userData.t += dt; m.position.addScaledVector(m.userData.v, dt); m.userData.v.multiplyScalar(.96); m.rotation.x += dt * 5; if (m.userData.t > .9) { R.scene.remove(m); m.geometry.dispose(); R.smoke.splice(i, 1); } }
  R.ctl.update(); R.renderer.render(R.scene, R.cam);
  if (PV.emerge && em < 1) { const d = R.cam.position.length(); if (d > 26) R.cam.position.multiplyScalar(1 - dt * .12); }
  if (R.fly) { // déplacement doux autour du globe
    const cur = R.cam.position.clone(), d = cur.length(), nd = d + (R.fly.dist - d) * .08, dir = cur.normalize().lerp(R.fly.dir, .08).normalize();
    R.cam.position.copy(dir.multiplyScalar(nd)); if (dir.angleTo(R.fly.dir) < .01 && Math.abs(nd - R.fly.dist) < .05) R.fly = null;
  }
  R.ctl.rotateSpeed = clamp((R.cam.position.length() - RP) / 26, .06, .5);
  if (PV.emerge && em >= 1) { PV.emerge = false; bus.emit('emerged'); }
  PV.night = night;
  const lbl = document.getElementById('emtxt'); if (lbl) { lbl.style.opacity = PV.emerge ? (1 - em) : 0; lbl.textContent = em < .35 ? 'Les premiers foyers s’allument…' : em < .7 ? 'Une civilisation émerge…' : 'Votre peuple vous attend.'; }
}
