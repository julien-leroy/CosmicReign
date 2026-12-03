import {planetLook, gen, dirFromUV} from './terrain.js';
// ===== Carte galactique (Three.js) : disque spiral en relief, nébuleuses, niveaux de détail =====
import {PT, STARS, ZT} from './data.js';
export {battleCenter};
import {st, F, P, SY, Z, majors, owned, range, bus, esc, rnd, clamp, embOf, zero} from './state.js';
import {fleetPos, atWar, fleetVisible, supOf, score, rel, battleVisible, battlePos} from './sim.js';
import {BATTLE, COMBAT} from './data.js';
import {galaxyShape, sample, armAngle as shapeArm} from './gshape.js';
import {Q, phone} from './settings.js';

const THREE = window.THREE;
export const GX = {visible: true, sel: null, target: null, hover: null};
let R = null;
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * v); };
const armAngle = (arm, r) => arm * Math.PI / 2 + r * .0105;

function radialTex(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h); stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c);
}
function glintTex(size = 128) { // étoile à quatre aigrettes
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h * .35); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, size, size);
  for (const [w, l] of [[size * .018, h], [size * .01, h * .62]]) for (const a of [0, Math.PI / 2, ...(l < h ? [Math.PI / 4, -Math.PI / 4] : [])]) {
    g.save(); g.translate(h, h); g.rotate(a); const lg = g.createLinearGradient(-l, 0, l, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.fillRect(-l, -w / 2, l * 2, w); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function ringTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 25, 0, 6.283); g.stroke();
  g.globalAlpha = .35; g.lineWidth = 9; g.beginPath(); g.arc(32, 32, 25, 0, 6.283); g.stroke(); return new THREE.CanvasTexture(c);
}
function cloudTex(seed, n = 30, soft = .2) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.pow(r(), .7) * 70, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * .8, rad = 20 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(255,255,255,${soft})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  // fondu circulaire pour éviter les bords carrés
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(128, 128, 60, 128, 128, 128); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
// brume galactique : bruit fractal (fbm) découpé en volutes, bords fondus ; la résolution suit la qualité
function fogTex(seed, res, sharp = 1) {
  const c = document.createElement('canvas'); c.width = c.height = res; const g = c.getContext('2d'), img = g.createImageData(res, res), d = img.data;
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const N = 64, grid = new Float32Array(N * N); for (let i = 0; i < N * N; i++) grid[i] = r();
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = grid[(xi & 63) + (yi & 63) * N], b = grid[((xi + 1) & 63) + (yi & 63) * N], cc = grid[(xi & 63) + ((yi + 1) & 63) * N], dd = grid[((xi + 1) & 63) + ((yi + 1) & 63) * N];
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v; };
  const oct = res >= 512 ? 6 : res >= 256 ? 5 : 4, ox = r() * 50, oy = r() * 50;
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) {
    const nx = x / res * 4 + ox, ny = y / res * 4 + oy; let f = 0, amp = .5, fr = 1;
    // déformation du domaine : des volutes plutôt que des taches rondes
    const wx = vn(nx * .7 + 9, ny * .7) * 2, wy = vn(nx * .7, ny * .7 + 5) * 2;
    for (let o = 0; o < oct; o++) { f += amp * vn((nx + wx) * fr, (ny + wy) * fr); amp *= .5; fr *= 2.03; }
    const dx = x / res - .5, dy = y / res - .5, fall = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 2);
    const a = Math.max(0, Math.min(1, (f - .32) * 1.9 * sharp)) * fall * fall;
    const i = (x + y * res) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// brumes calculées par la carte graphique : bruit simplex fractal à déformation de domaine, en haute résolution (net, sans grain)
// styles : 0 volutes, 1 filaments (crêtes), 2 nœuds lumineux, 3 poussière (bords plus francs)
const SIMPLEX3 = `vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);} vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){ const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0); vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
 vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=mod289(i); vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
 float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_); vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
 vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw); vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
 vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w); vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
 vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m; return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }`;
let FOGQ = null;
function fogTexGPU(renderer, seed, res, style) {
  if (!FOGQ) {
    const mat = new THREE.ShaderMaterial({uniforms: {seed: {value: 0}, style: {value: 0}, oct: {value: 6}}, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: SIMPLEX3 + `
        uniform float seed; uniform float style; uniform float oct; varying vec2 vUv;
        float fbm(vec3 p){ float f=0.0, a=.5; for(int i=0;i<9;i++){ if(float(i)>=oct) break; f+=a*snoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return f; }
        float ridge(vec3 p){ float f=0.0, a=.5; for(int i=0;i<9;i++){ if(float(i)>=oct) break; f+=a*(1.0-abs(snoise(p))); p=p*2.11+vec3(4.1,2.3,7.7); a*=.5; } return f; }
        void main(){
          vec2 q=(vUv-.5)*2.0; vec3 p=vec3(q*1.5,seed);
          vec3 w=vec3(fbm(p*.6+vec3(seed*1.3,0.,0.)),fbm(p*.6+vec3(0.,seed*.7+4.,0.)),0.)*.9;
          float n = style<.5 ? fbm(p+w)*.5+.5 : style<1.5 ? pow(ridge(p*.9+w*.6),3.0)*1.25 : style<2.5 ? fbm(p*1.3+w)*.5+.5 : fbm(p*1.2+w)*.5+.5;
          float det = fbm(p*3.0+w)*.5+.5;
          float r=length(q), fall=smoothstep(1.0,.35,r); fall*=fall;
          float lo = style<.5 ? .4 : style<1.5 ? .42 : style<2.5 ? .52 : .46, hi = style>2.5 ? lo+.12 : lo+.28;
          float a=smoothstep(lo,hi,n)*fall;
          if(style>1.5&&style<2.5) a*=.55+.9*smoothstep(.55,.85,det);
          // structure interne : la lumière varie dans la brume (plus de relief une fois colorée)
          float b = style>2.5 ? 1.0 : .7+.35*det+.35*smoothstep(.62,.95,n);
          gl_FragColor=vec4(vec3(b),clamp(a,0.,1.));
        }`});
    FOGQ = {mat, scene: new THREE.Scene(), cam: new THREE.Camera()};
    FOGQ.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  }
  const rt = new THREE.WebGLRenderTarget(res, res, {minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false});
  FOGQ.mat.uniforms.seed.value = seed; FOGQ.mat.uniforms.style.value = style; FOGQ.mat.uniforms.oct.value = res >= 1024 ? 6 : res >= 512 ? 5 : 4;
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(FOGQ.scene, FOGQ.cam); renderer.setRenderTarget(prev);
  rt.texture.anisotropy = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  return rt.texture;
}
// points scintillants à taille variable
// profondeur de champ et brouillard : plus on zoome, plus ce qui est loin du point visé grossit, pâlit et s'efface
const FOCUS = {pos: {value: new THREE.Vector3()}, zk: {value: 0}, rad: {value: 400}};
function twinkleMat(map, additive = true) {
  return new THREE.ShaderMaterial({
    uniforms: {map: {value: map}, scale: {value: innerHeight * .5}, time: {value: 0}, fpos: FOCUS.pos, zk: FOCUS.zk, rad: FOCUS.rad},
    vertexShader: `attribute float size; attribute float phase; attribute vec3 acol; varying vec3 vC; varying float vA; uniform float scale; uniform float time; uniform vec3 fpos; uniform float zk; uniform float rad;
      void main(){ vC=acol; vA=.72+.28*sin(time*(.6+phase*.9)+phase*31.0);
        vec3 wp=(modelMatrix*vec4(position,1.0)).xyz; float df=distance(wp,fpos);
        float blur=zk*smoothstep(rad*1.1,rad*4.0,df), fog=zk*smoothstep(rad*1.5,rad*5.0,df);
        vec4 mv=viewMatrix*vec4(wp,1.0); float ps=clamp(size*scale/-mv.z,1.2,120.0)*(1.0+blur*.6);
        vA*=(1.0-fog*.96)/(1.0+blur*7.0)*(1.0-zk*(1.0-smoothstep(rad*.2,rad*.75,-mv.z))*.85); gl_PointSize=ps; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a*vA,t.a*vA); }',
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}
// poussière en mouvement : des nuées de particules qui tournent lentement avec la galaxie (rotation différentielle) et ondulent
function driftMat(map) {
  return new THREE.ShaderMaterial({
    uniforms: {map: {value: map}, scale: {value: innerHeight * .5}, time: {value: 0}, fpos: FOCUS.pos, zk: FOCUS.zk, rad: FOCUS.rad},
    vertexShader: `attribute float size; attribute float phase; attribute vec3 acol; varying vec3 vC; varying float vA; uniform float scale; uniform float time; uniform vec3 fpos; uniform float zk; uniform float rad;
      void main(){ vC=acol; float r=length(position.xz), a=atan(position.z,position.x)+time*(.9/(r*.02+1.5))*.02*(.6+phase*.8);
        vec3 p=vec3(cos(a)*r, position.y+sin(time*.4+phase*20.0)*2.5, sin(a)*r)+vec3(sin(time*.23+phase*9.0),0.0,cos(time*.19+phase*7.0))*4.0;
        float df=distance(p,fpos), blur=zk*smoothstep(rad*1.1,rad*4.0,df), fog=zk*smoothstep(rad*1.5,rad*5.0,df);
        vec4 mv=viewMatrix*vec4(p,1.0); vA=(.55+.45*sin(time*(.8+phase)+phase*40.0))*(1.0-fog*.95)/(1.0+blur*7.0)*smoothstep(rad*.3,rad*1.1,-mv.z);
        gl_PointSize=clamp(size*scale/-mv.z,1.0,9.0)*(1.0+blur*.6); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a*vA,t.a*vA); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
function pointsGeo(pos, col, size, phase) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('acol', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1)); g.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  return g;
}

export function initGalaxy(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: Q().aa});
  renderer.setPixelRatio((window.CR_QUAL || {}).dpr || Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020309);
  const cam = new THREE.PerspectiveCamera(50, 1, .05, 9000); cam.position.set(0, 330, 640);
  const ctl = new THREE.OrbitControls(cam, canvas);
  Object.assign(ctl, {enableDamping: true, dampingFactor: .07, minPolarAngle: .02, maxPolarAngle: Math.PI - .02, minDistance: 7, maxDistance: 1500, screenSpacePanning: false, rotateSpeed: .5, zoomSpeed: 1.1, enableZoom: false});
  // zoom vers la sélection (ou vers le point visé au centre de l'écran) : la molette rapproche ou éloigne de la cible
  // au zoom maximal, insister encore fait entrer dans la planète visée (molette ou pincement)
  const inPush = amt => { const now = performance.now(); if (!R.push || now - R.push.t > 700) R.push = {v: 0, t: now}; R.push.v += amt; R.push.t = now; if (R.push.v > 1) { R.push = null; const pid = aimedPlanet(); if (pid != null) bus.emit('galaxyIn', pid); } };
  R_inPush = inPush;
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); if (!R) return;
    if (e.deltaY < 0 && !R.dive && !R.rise && (R.focus ? R.focus.off.length() : R.cam.position.distanceTo(R.ctl.target)) <= ctl.minDistance + .3) inPush(Math.min(.6, Math.abs(e.deltaY) / 260));
    const k = Math.exp(Math.sign(e.deltaY) * Math.min(.35, Math.abs(e.deltaY) * .0016 * ctl.zoomSpeed)), off = (R.focus ? R.focus.off : cam.position.clone().sub(ctl.target));
    const d = clamp(off.length() * k, ctl.minDistance, ctl.maxDistance); off.setLength(d);
    if (!R.focus) cam.position.copy(ctl.target).add(off);
  }, {passive: false});
  const qr = Q().spriteRes, glow = radialTex([[0, 1], [.15, .7], [.4, .18], [1, 0]], qr);
  const soft = radialTex([[0, .9], [.3, .35], [1, 0]], qr);
  // point d'étoile net : cœur plein, bord court (plus de flou sur les étoiles du disque)
  const sharp = radialTex([[0, 1], [.2, .95], [.3, .5], [.42, .08], [.5, 0], [1, 0]], Math.max(64, qr));
  R = {renderer, scene, cam, ctl, glow, soft, sharp, ring: ringTex(), clouds: [cloudTex(7), cloudTex(91, 40, .16), cloudTex(1234, 22, .26)], detail: new Map(), fleets: new Map(), v: new THREE.Vector3(), focus: null, fx: [], mats: []};
  R.cloud = R.clouds[0]; window.__CRG = R; R.terrAt = (x, y) => territoryAt(x, y); R.pickAt = (x, y) => pickAt(x, y);
  // --- ciel lointain : étoiles, nébuleuses de fond, galaxies lointaines ---
  {
    const n = Math.round(4000 * Q().far), pos = [], col = [], size = [], ph = [];
    for (let i = 0; i < n; i++) {
      const u = rnd(-1, 1), th = rnd(0, 6.283), s = Math.sqrt(1 - u * u), r = 4200;
      pos.push(Math.cos(th) * s * r, u * r, Math.sin(th) * s * r);
      const c = new THREE.Color().setHSL(rnd(.55, .7), rnd(.1, .5), rnd(.55, .9)); col.push(c.r, c.g, c.b);
      size.push(Math.random() < .03 ? rnd(30, 60) : rnd(8, 22)); ph.push(Math.random());
    }
    const m = twinkleMat(glow); R.mats.push(m); scene.add(new THREE.Points(pointsGeo(pos, col, size, ph), m));
    const far = [['#2a1a5e', .5], ['#123a5e', .45], ['#5e1a3a', .35], ['#1a4a4a', .3]];
    for (let i = 0, nf = Math.round(14 * Q().far); i < nf; i++) {
      const [c, o] = far[i % far.length], sp = new THREE.Sprite(new THREE.SpriteMaterial({map: R.clouds[i % 3], color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending}));
      const u = rnd(-.6, .6), th = rnd(0, 6.283), s = Math.sqrt(1 - u * u); sp.position.set(Math.cos(th) * s * 3800, u * 3800, Math.sin(th) * s * 3800);
      const k = rnd(1400, 2600); sp.scale.set(k, k * rnd(.5, 1), 1); sp.material.rotation = rnd(0, 6); scene.add(sp); sp.userData.op = o; (R.farNeb = R.farNeb || []).push(sp);
    }
    for (let i = 0; i < 6; i++) { // galaxies lointaines
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: soft, color: pick2(['#c8b8ff', '#ffd8b0', '#b0d8ff']), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending}));
      const u = rnd(-.8, .8), th = rnd(0, 6.283), s = Math.sqrt(1 - u * u); sp.position.set(Math.cos(th) * s * 3500, u * 3500, Math.sin(th) * s * 3500);
      sp.scale.set(rnd(60, 120), rnd(18, 40), 1); sp.material.rotation = rnd(0, 3); scene.add(sp);
    }
  }
  buildSky();
  // --- le disque galactique : construit pour chaque univers (buildDisc), selon sa forme et la qualité ---
  const D = new THREE.Group(); scene.add(D); R.disc = D;
  R.world = new THREE.Group(); scene.add(R.world);
  scene.add(new THREE.AmbientLight(0x8090b0, .45)); const dl = new THREE.DirectionalLight(0xffffff, .9); dl.position.set(.6, 1, .8); cam.add(dl); scene.add(cam);
  R.terr = new THREE.Group(); scene.add(R.terr);
  R.fleetG = new THREE.Group(); scene.add(R.fleetG);
  R.detailG = new THREE.Group(); scene.add(R.detailG);
  const ringMat = c => new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false});
  R.selRing = new THREE.Mesh(new THREE.RingGeometry(9, 10, 64).rotateX(-Math.PI / 2), ringMat(0xffffff)); R.selRing.visible = false; scene.add(R.selRing);
  R.rangeRing = new THREE.Mesh(new THREE.RingGeometry(.985, 1, 180).rotateX(-Math.PI / 2), ringMat(0x3ad1ff)); R.rangeRing.visible = false; scene.add(R.rangeRing);
  R.rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: 0x3ad1ff, transparent: true, opacity: .05, depthWrite: false})); R.rangeFill.visible = false; scene.add(R.rangeFill);
  R.pathGeo = new THREE.BufferGeometry();
  R.paths = new THREE.LineSegments(R.pathGeo, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, opacity: .8})); scene.add(R.paths);
  R.prevGeo = new THREE.BufferGeometry();
  R.preview = new THREE.Line(R.prevGeo, new THREE.LineDashedMaterial({color: 0xffffff, dashSize: 4, gapSize: 3})); R.preview.visible = false; scene.add(R.preview);
  const resize = () => { const w = innerWidth, h = innerHeight; if (window.CR_QUAL) renderer.setPixelRatio(window.CR_QUAL.dpr); renderer.setSize(w, h, false); cam.aspect = w / h; R.vo = null; cam.updateProjectionMatrix(); for (const m of R.mats) m.uniforms.scale.value = h * .5 * renderer.getPixelRatio(); };
  addEventListener('resize', resize); resize(); R.resize = resize;
  // pointeur
  let down = null;
  // pincer à deux doigts : zoom vers la cible (les contrôles d'orbite sont suspendus pendant le geste)
  const pts = new Map(); let pd = null;
  const pdist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const pmid = () => { const [a, b] = [...pts.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };
  // le geste se verrouille sur ce qu'il fait d'abord : pincer (zoom seul) ou glisser à deux doigts (déplacement seul), jusqu'au lâcher
  let lock = null, p0 = null, m0 = null;
  canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (pts.size === 2) { pd = p0 = pdist(); m0 = pmid(); lock = null; R.ctl.enabled = false; down = null; } });
  // deux doigts : l'écart pince (zoom), le déplacement commun fait glisser la carte (comme une carte sur téléphone)
  let pm = null;
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (pts.size !== 2 || !pd) return;
    const d = pdist(), m = pmid(); R.focus = null;
    if (!lock) { const dz = Math.abs(d - p0), dm = Math.hypot(m.x - m0.x, m.y - m0.y); if (Math.max(dz, dm) < 12) { pd = d; pm = m; return; } lock = dz > dm ? 'zoom' : 'pan'; }
    const off = R.cam.position.clone().sub(R.ctl.target); if (lock === 'zoom') { if (d > pd && off.length() <= R.ctl.minDistance + .3 && R_inPush) R_inPush((d - pd) / 120); off.setLength(clamp(off.length() * pd / Math.max(1, d), R.ctl.minDistance, R.ctl.maxDistance)); } pd = d;
    if (pm && lock === 'pan') {
      const dx = m.x - pm.x, dy = m.y - pm.y, L = off.length(), k = L * 2 * Math.tan(R.cam.fov * Math.PI / 360) / innerHeight;
      const right = new THREE.Vector3().setFromMatrixColumn(R.cam.matrixWorld, 0); right.y = 0; right.normalize();
      const fwd = off.clone().negate(); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1).applyQuaternion(R.cam.quaternion).setY(0); fwd.normalize();
      const mv = right.multiplyScalar(-dx * k).addScaledVector(fwd, dy * k);
      R.ctl.target.add(mv); const lim = (st.G.R || 430) * 1.3; if (R.ctl.target.length() > lim) R.ctl.target.setLength(lim);
    }
    pm = m; R.cam.position.copy(R.ctl.target).add(off);
  });
  const pup = e => { pts.delete(e.pointerId); if (pts.size < 2) { pd = null; pm = null; lock = null; R.ctl.enabled = true; } };
  canvas.addEventListener('pointerup', pup); canvas.addEventListener('pointercancel', pup);
  canvas.addEventListener('pointerdown', e => { if (pts.size > 1) return; down = {x: e.clientX, y: e.clientY, b: e.button}; });
  canvas.addEventListener('pointermove', e => { GX.mouse = {x: e.clientX, y: e.clientY}; const h = pickAt(e.clientX, e.clientY); GX.hover = h; canvas.style.cursor = h ? 'pointer' : ''; const mouse = e.pointerType === 'mouse' || !e.pointerType; bus.emit('hover', h || (GX.target || !mouse ? null : territoryAt(e.clientX, e.clientY)), e.clientX, e.clientY); });
  canvas.addEventListener('pointerleave', () => { GX.hover = null; bus.emit('hover', null); });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), b = down.b; down = null;
    if (moved > 6) return;
    if (b === 2) { bus.emit('rclick'); return; }
    if (b !== 0) return;
    // double clic / double tap : la caméra a pu glisser après le premier clic (centrage), on garde donc l'objet du premier
    const now = performance.now(), touch = e.pointerType !== 'mouse', L = lastTap;
    let h = pickAt(e.clientX, e.clientY, touch ? 26 : 14);
    // recliquer sur ce qui est déjà sélectionné le garde sélectionné (la planète tourne et la caméra se recentre : on tolère l'écart)
    const sel = GX.sel; if (sel && (!h || (h.k === 's' && sel.k === 'p'))) { const sp = sel.k === 'p' ? planetOnMap(sel.id) : (o => scr(o.x, o.y || 0, o.z))(objPos(sel)); if (sp && Math.hypot(sp.x - e.clientX, sp.y - e.clientY) < (touch ? 48 : 30)) h = sel; }
    if (L && now - L.t < 420 && Math.hypot(e.clientX - L.x, e.clientY - L.y) < (touch ? 40 : 24) && (h || L.h)) { lastTap = null; bus.emit('dpick', L.h || h); return; }
    // clic dans une zone de supervision (hors de tout objet) : on sélectionne le système de cette zone, la caméra s'y centre
    const terr = !h && !GX.target ? territoryAt(e.clientX, e.clientY) : null;
    lastTap = {t: now, x: e.clientX, y: e.clientY, h}; bus.emit('pick', h || (terr ? {k: 's', id: terr.sys} : null));
    if (touch && !GX.target) bus.emit('tapinfo', h && h.k === 'p' ? h : h ? null : terr, e.clientX, e.clientY); // au doigt : fiche flottante de la planète ou de l'empire touché
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}
const pick2 = a => a[Math.floor(Math.random() * a.length)];

// disque galactique : étoiles, bulbe, barre, brumes, nébuleuses des amas et couloirs de poussière, d'après la forme de l'univers
function buildDisc(G) {
  const D = R.disc, q = Q(), S = galaxyShape(G.gseed);
  while (D.children.length) { const c = D.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
  R.mats = R.mats.filter(m => !m.userData.disc);
  if (!R.fog || R.fogRes !== q.fogRes) {
    if (R.fog) for (const t of R.fog) t.dispose();
    R.fogRes = q.fogRes;
    try { R.fog = [[3.1, 0], [7.7, 1], [12.3, 0], [19.9, 2], [27.4, 1], [33.3, 3]].map(([sd, st_]) => fogTexGPU(R.renderer, sd, q.fogRes, st_)); }
    catch (e) { R.fog = [fogTex(7, 256), fogTex(91, 256, 1.3), fogTex(1234, 256, .8), fogTex(555, 256, 1.6), fogTex(9, 256), fogTex(77, 256, 1.6)]; }
  }
  let seed = (G.gseed || 1) >>> 0; const r = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, R_ = (a, b) => a + (b - a) * r();
  const g = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * v); };
  const pos = [], col = [], size = [], ph = [];
  const warm = new THREE.Color('#ffd7a0'), white = new THREE.Color('#e8eeff'), blue = new THREE.Color('#9ec2ff'), pink = new THREE.Color('#ff86c2'), dim = new THREE.Color('#6a74b8'), young = new THREE.Color('#b8d4ff');
  const push = (x, y, z, c, sz) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); size.push(sz); ph.push(r()); };
  const NS = Math.round(30000 * q.stars);
  for (let i = 0; i < NS; i++) {
    const p = sample(S, r, g), rr = Math.hypot(p.x, p.z), th = 1 - rr / 560, y = g() * (4 + 10 * Math.max(0, th));
    const c = rr < 90 ? warm.clone().lerp(white, rr / 90) : p.kind === 'clump' ? (r() < .3 ? pink : young) : p.kind === 'field' ? dim : r() < .04 ? pink : r() < .55 ? blue : white;
    push(p.x, y, p.z, c.clone().multiplyScalar(R_(.35, .9)), r() < .02 ? R_(9, 14) : R_(2.5, 6));
  }
  for (let i = 0, n = Math.round(9000 * q.stars); i < n; i++) { // bulbe, étiré le long de la barre s'il y en a une
    let rr = Math.abs(g()) * 62, a = R_(0, 6.283), x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (S.bar && r() < .5) { const p = sample(S, r, g, 'bar'); x = p.x; z = p.z; rr = Math.hypot(x, z); }
    push(x, g() * 26 * Math.max(.15, 1 - rr / 130), z, warm.clone().multiplyScalar(R_(.5, 1)), R_(2.5, 7));
  }
  { const m = twinkleMat(R.sharp); m.userData.disc = 1; R.mats.push(m); const pts = new THREE.Points(pointsGeo(pos, col, size, ph), m); pts.renderOrder = 0; D.add(pts); }
  // poussière d'étoiles : une multitude de petits points nets qui dessinent les bras (bien définis, sans halo)
  { pos.length = col.length = size.length = ph.length = 0;
    for (let i = 0, n = Math.round(45000 * q.stars); i < n; i++) {
      const p = sample(S, r, g, r() < .8 ? 'arm' : undefined), rr = Math.hypot(p.x, p.z), y = g() * (3 + 6 * Math.max(0, 1 - rr / 560));
      const c = p.kind === 'clump' ? (r() < .5 ? pink : young) : rr < 90 ? warm.clone().lerp(white, rr / 90) : r() < .6 ? blue : white;
      push(p.x + g() * 3, y, p.z + g() * 3, c.clone().multiplyScalar(R_(.45, 1)), R_(1.1, 2.4));
    }
    const m = twinkleMat(R.sharp); m.userData.disc = 1; R.mats.push(m); const pts = new THREE.Points(pointsGeo(pos, col, size, ph), m); pts.renderOrder = 0; D.add(pts); }
  const spr = (map, color, op, x, y, z, k, kk, rot, add = true, order = 1) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({map, color, transparent: true, opacity: add && map !== R.glint ? op * .75 : op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending}));
    sp.scale.set(k, k * kk, 1); sp.material.rotation = rot; sp.position.set(x, y, z); sp.renderOrder = order; D.add(sp); sp.userData.op = sp.material.opacity; sp.userData.k = k; (R.neb = R.neb || []).push(sp); return sp;
  };
  R.neb = [];
  const F = R.fog, hazeC = ['#3a4fae', '#5a3f9e', '#2f6a9a', '#7a4a8a'], nebC = ['#ff4fa0', '#4f7dff', '#36d6c8', '#8f5cff', '#ff9a4a', '#5fb8ff', '#ff6a6a'];
  // grande brume diffuse qui suit les bras
  const haze = [F[0], F[2]], wisp = [F[1], F[4]], knot = F[3], dust = F[5];
  for (let i = 0, n = Math.round(120 * q.fog); i < n; i++) { const p = sample(S, r, g, r() < .85 ? 'arm' : 'spur'); spr(haze[i % 2], hazeC[i % hazeC.length], R_(.07, .13), p.x, g() * 4, p.z, R_(90, 240), R_(.45, .8), R_(0, 6.28)); }
  // filaments lumineux qui dessinent les bras (nets, fins)
  for (let i = 0, n = Math.round(60 * q.fog); i < n; i++) { const p = sample(S, r, g, r() < .8 ? 'arm' : 'spur'); spr(wisp[i % 2], nebC[(i * 3) % nebC.length], R_(.08, .16), p.x, g() * 3, p.z, R_(70, 170), R_(.4, .7), R_(0, 6.28)); }
  // nébuleuses le long des bras
  for (let i = 0, n = Math.round(170 * q.fog); i < n; i++) { const p = sample(S, r, g, r() < .7 ? 'arm' : 'spur'); spr(i % 3 ? haze[i % 2] : knot, nebC[(i * 7) % nebC.length], R_(.08, .2), p.x, g() * 5, p.z, R_(30, 110), R_(.5, .9), R_(0, 6.28)); }
  // régions de formation d'étoiles : les amas brillent de nébuleuses vives
  for (const c of S.clumps) { const hue = c.hue < .5 ? ['#ff4f8f', '#ff7ab0', '#ffb0d0'] : ['#5fd0ff', '#36d6c8', '#a8f0ff']; for (let j = 0, n = Math.max(1, Math.round((3 + c.k * 3) * q.fog)); j < n; j++) spr(j % 2 ? knot : haze[0], hue[j % 3], R_(.1, .24) * c.k, c.x + g() * c.rad * .4, g() * 3, c.z + g() * c.rad * .4, c.rad * R_(1.2, 2.6), R_(.6, 1), R_(0, 6.28), true, 2); }
  // nœuds de formation d'étoiles : petits, vifs et nets, avec leurs jeunes étoiles
  for (const c of S.clumps) {
    const hue = c.hue < .5 ? ['#ff5c9a', '#ff9ac4'] : ['#6fe0ff', '#b4f4ff'];
    for (let j = 0, n = Math.round((4 + c.k * 5) * q.fog); j < n; j++) spr(knot, hue[j % 2], R_(.25, .5), c.x + g() * c.rad * .35, g() * 2, c.z + g() * c.rad * .35, R_(6, 18), R_(.7, 1), R_(0, 6.28), true, 2);
  }
  // étoiles brillantes à aigrettes, semées dans les bras
  if (!R.glint) R.glint = glintTex(Math.min(256, q.spriteRes * 2));
  for (let i = 0, n = Math.round(90 * q.stars); i < n; i++) { const p = sample(S, r, g, r() < .7 ? 'arm' : 'clump'), c = r() < .5 ? '#cfe2ff' : r() < .5 ? '#fff1d6' : '#ffc6e0'; spr(R.glint, c, R_(.5, .95), p.x, g() * 3, p.z, R_(5, 11), 1, R_(0, .8), true, 5); }
  // nuées de particules en mouvement le long des bras
  { pos.length = col.length = size.length = ph.length = 0; const cl = [new THREE.Color('#ff9ad5'), new THREE.Color('#8fd8ff'), new THREE.Color('#ffd9a0'), new THREE.Color('#c9b2ff')];
    for (let i = 0, n = Math.round(26000 * q.stars); i < n; i++) { const p = sample(S, r, g, r() < .85 ? 'arm' : 'clump'); push(p.x + g() * 6, g() * 4, p.z + g() * 6, cl[i % 4].clone().multiplyScalar(R_(.35, .8)), R_(.7, 1.6)); }
    const m = driftMat(R.sharp); m.userData.disc = 1; R.mats.push(m); const pts = new THREE.Points(pointsGeo(pos, col, size, ph), m); pts.renderOrder = 1; pts.frustumCulled = false; D.add(pts); }
  // couloirs de poussière sombres, sur le bord intérieur des bras
  for (let i = 0, n = Math.round(150 * q.fog); i < n; i++) {
    const ai = Math.floor(r() * S.arms.length), A = S.arms[ai], rr = R_(Math.max(60, A.r0), A.rmax - 20), a = shapeArm(S, ai, rr) - R_(.1, .2);
    spr(dust, '#000000', R_(.3, .55), Math.cos(a) * rr, g() * 2, Math.sin(a) * rr, R_(28, 80), R_(.35, .65), a + 1.57, false, 3);
  }
  // cœur lumineux (étiré par la barre)
  for (const [k, o, c] of [[420, .32, '#ffb070'], [210, .55, '#ffcf99'], [80, .9, '#fff4e0']]) spr(R.glow, c, o, 0, 0, 0, k, S.bar ? .75 : 1, S.bar ? -S.bar.ang : 0, true, 4);
  if (S.bar) spr(R.glow, '#ffd9a8', .35, 0, 0, 0, S.bar.len * 2.6, .28, -S.bar.ang, true, 4);
}
export function rebuildQuality() { if (R) buildSky(); if (R && st.G) { buildDisc(st.G); R.resize(); } }

// ---------- ciel de nébuleuse (panorama) : très loin, tamisé, désaturé, en lente rotation ----------
// Il s'assombrit encore quand on zoome pour laisser la place à l'action. Résolution selon la qualité (absent en Économie).
const SKY = {base: .85, sat: .78, close: .35};
function buildSky() {
  const q = Q(), res = q.sky && (phone() || R.renderer.capabilities.maxTextureSize < 8192) ? Math.min(4, q.sky) : q.sky; // 8k sur ordinateur en Splendeur, 4k au plus sur téléphone
  if (R.sky && R.sky.userData.res === res) return;
  if (R.sky) { R.scene.remove(R.sky); R.sky.geometry.dispose(); const m = R.sky.material; if (m.uniforms.map.value) m.uniforms.map.value.dispose(); m.dispose(); R.sky = null; }
  for (const sp of R.farNeb || []) sp.material.opacity = sp.userData.op * (res ? .35 : 1); // les nappes lointaines procédurales s'effacent devant le panorama
  if (!res) return;
  const mat = new THREE.ShaderMaterial({
    uniforms: {map: {value: null}, k: {value: 0}, sat: {value: SKY.sat}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float k, sat; varying vec2 vUv;
      void main(){ vec3 c = texture2D(map, vUv).rgb; float l = dot(c, vec3(.299, .587, .114));
        c = mix(vec3(l), c, sat); c = c * c * 1.25 + c * .15; c = c / (1.0 + c * 1.6); // les noirs restent noirs, les gros soleils du panorama sont écrasés (ils ne doivent pas passer pour des étoiles de la carte)
        gl_FragColor = vec4(c * k, 1.0); }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false});
  const m = new THREE.Mesh(new THREE.SphereGeometry(6000, 64, 32), mat); m.renderOrder = -100; m.frustumCulled = false; m.userData.res = res;
  m.rotation.set(.35, 0, .12); R.scene.add(m); R.sky = m; R.skyK = 0;
  new THREE.TextureLoader().load(`sky/nebula-${res}k.jpg`, tx => { if (R.sky !== m) { tx.dispose(); return; } tx.anisotropy = 8; mat.uniforms.map.value = tx; m.userData.ready = performance.now(); });
}
let skyLast = 0;
function skyFx(t) {
  const dt = Math.min(.1, Math.max(0, t - skyLast)); skyLast = t;
  const m = R.sky; if (!m || !m.userData.ready) return;
  m.position.copy(R.cam.position); m.rotation.y = t * .004; // lente dérive
  const fade = clamp((performance.now() - m.userData.ready) / 2500, 0, 1), want = SKY.base * (1 - SKY.close * (R.zk || 0)) * fade;
  R.skyK += (want - R.skyK) * (1 - Math.exp(-dt * 4)); m.material.uniforms.k.value = R.skyK;
}
// ---------- vie du ciel et lisibilité : étoiles filantes au loin, ondes de repérage sur les zones, vignette au zoom ----------
function liveFx(t, dt) {
  const fx = Q().fx;
  // vignette : en zoom rapproché, les bords de l'écran s'assombrissent et l'œil va au centre de l'action
  const vg = document.getElementById('gxvig'); if (vg) vg.style.opacity = (.85 * (R.zk || 0)).toFixed(3);
  if (!fx) return;
  // ondes de repérage : un anneau s'élargit de temps en temps autour de chaque zone d'intérêt
  if (R.zones && st.G) st.G.zones.forEach((z, i) => { const Zr = R.zones[i]; if (!Zr) return;
    if (!Zr.ping) { Zr.ping = new THREE.Mesh(R.pingGeo || (R.pingGeo = new THREE.RingGeometry(.92, 1, 64).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({color: ZT[z.tier - 1].col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide})); Zr.g.add(Zr.ping); }
    const per = 5.5, u = ((t + i * 1.37) % per) / 1.8, cool = z.cd > st.G.t; Zr.ping.visible = u < 1 && !cool;
    if (u < 1) { Zr.ping.scale.setScalar(4 + u * (22 + z.tier * 6)); Zr.ping.material.opacity = .5 * (1 - u) * (1 - u) * (.6 + .4 * (R.zk || 0)); } });
  // étoiles filantes : rares traits de lumière qui traversent le lointain
  R.shoot = R.shoot || []; R.shootT = R.shootT || t + 3;
  if (t > R.shootT) { R.shootT = t + (fx >= 1 ? 4 : 8) + Math.random() * 7;
    const dir = new THREE.Vector3(Math.random() - .5, Math.random() * .6 - .2, Math.random() - .5).normalize(), side = new THREE.Vector3(-dir.z, Math.random() - .5, dir.x).normalize();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, .95, .85, 0, 0, 0], 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false})); l.frustumCulled = false; l.renderOrder = -50; R.scene.add(l);
    R.shoot.push({l, p: dir.multiplyScalar(3000), v: side.multiplyScalar(900 + Math.random() * 700), t: 0, life: .9 + Math.random() * .6}); }
  for (let i = R.shoot.length - 1; i >= 0; i--) { const s = R.shoot[i]; s.t += dt; const u = s.t / s.life;
    if (u >= 1) { R.scene.remove(s.l); s.l.geometry.dispose(); s.l.material.dispose(); R.shoot.splice(i, 1); continue; }
    const head = s.p.clone().addScaledVector(s.v, s.t).add(R.cam.position), tail = head.clone().addScaledVector(s.v, -.18), a = s.l.geometry.attributes.position;
    a.setXYZ(0, head.x, head.y, head.z); a.setXYZ(1, tail.x, tail.y, tail.z); a.needsUpdate = true; s.l.material.opacity = Math.sin(u * Math.PI) * .8 * (1 - .6 * (R.zk || 0)); }
}
addEventListener('cr-quality', rebuildQuality);
export function buildGalaxy() {
  const G = st.G, W = R.world;
  buildDisc(G); R.disc.scale.setScalar((G.R || 430) / 430);
  while (W.children.length) { const c = W.children.pop(); c.geometry && c.geometry.dispose(); }
  // systèmes : cœur brillant + halo coloré
  const pos = [], col = [], size = [], ph = [], hpos = [], hcol = [], hsize = [], hph = [];
  for (const s of G.systems) {
    const st_ = STARS[s.star], c = new THREE.Color(st_.c);
    pos.push(s.x, s.y, s.z); col.push(c.r, c.g, c.b); size.push(14 * st_.s); ph.push(Math.random());
    hpos.push(s.x, s.y, s.z); const hc = c.clone().multiplyScalar(.55); hcol.push(hc.r, hc.g, hc.b); hsize.push(46 * st_.s); hph.push(Math.random());
  }
  R.starMat = twinkleMat(R.glow); R.mats.push(R.starMat);
  const halo = twinkleMat(R.soft); R.mats.push(halo);
  const hp = new THREE.Points(pointsGeo(hpos, hcol, hsize, hph), halo); hp.renderOrder = 4; W.add(hp);
  const sp = new THREE.Points(pointsGeo(pos, col, size, ph), R.starMat); sp.renderOrder = 5; W.add(sp);
  // tiges verticales dégradées (relief 2.5D) et pied sur le plan
  const stem = [], sc = [], foot = [], fc = [], fs = [], fp = [];
  for (const s of G.systems) {
    const c = new THREE.Color(STARS[s.star].c).multiplyScalar(.45);
    stem.push(s.x, s.y, s.z, s.x, -4, s.z); sc.push(c.r, c.g, c.b, 0, 0, 0);
    foot.push(s.x, -4, s.z); fc.push(c.r, c.g, c.b); fs.push(4); fp.push(0);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(stem, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  W.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})));
  const fm = twinkleMat(R.ring); R.mats.push(fm); W.add(new THREE.Points(pointsGeo(foot, fc, fs, fp), fm));
  // zones PvE : plusieurs nuages qui tournent en sens contraire + cœur lumineux
  R.zones = G.zones.map(z => {
    const g = new THREE.Group(), col = ZT[z.tier - 1].col, layers = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: R.fog ? R.fog[[3, 0, 1][i]] : R.clouds[i], color: col, transparent: true, opacity: R.fog ? [.85, .55, .45][i] : .55, depthWrite: false, blending: THREE.AdditiveBlending}));
      const k = (16 + z.tier * 5) * (1 - i * .18); s.scale.set(k, k, 1); s.material.rotation = i * 2; g.add(s); layers.push(s);
    }
    const core = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: col, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending}));
    core.scale.set(4 + z.tier, 4 + z.tier, 1); g.add(core); layers.push(core);
    g.position.set(z.x, z.y, z.z); W.add(g); return {g, layers};
  });
  R.resize(); G.dirty = true;
}

function refreshOwnership() {
  const G = st.G; G.dirty = false;
  // anneaux de propriétaires
  if (R.own) { R.world.remove(R.own); R.own.geometry.dispose(); }
  const list = G.systems.filter(s => s.owner);
  const pos = [], col = [], size = [], ph = [];
  list.forEach(s => { pos.push(s.x, s.y, s.z); const c = new THREE.Color(F(s.owner).color); col.push(c.r, c.g, c.b); size.push(s.owner === 'me' ? 22 : 16); ph.push(5); });
  const g = pointsGeo(pos, col, size, ph);
  if (!R.ownMat) { R.ownMat = twinkleMat(R.ring, false); R.mats.push(R.ownMat); R.resize(); }
  R.own = new THREE.Points(g, R.ownMat); R.world.add(R.own);
  buildTerritory();
  for (const [id, d] of R.detail) { R.detailG.remove(d.g); } R.detail.clear();
}
function buildTerritory() {
  const G = st.G, T = R.terr;
  while (T.children.length) { const c = T.children.pop(); c.geometry.dispose(); c.material.dispose(); }
  const n = G.systems.length, pts = G.systems.map(s => [s.x, s.z]), GK = (G.R || 430) / 430;
  for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2; pts.push([Math.cos(a) * 480 * GK, Math.sin(a) * 480 * GK]); }
  const del = window.d3.Delaunay.from(pts), vor = del.voronoi([-560 * GK, -560 * GK, 560 * GK, 560 * GK]);
  const lines = {}, fills = {};
  for (let i = 0; i < n; i++) {
    const s = G.systems[i], so = supOf(s); if (!so) continue;
    const poly = vor.cellPolygon(i); if (!poly) continue;
    // on limite la cellule à un rayon autour de l'étoile (frontières plus organiques)
    const cl = poly.map(([x, z]) => { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), m = 42; return d > m ? [s.x + dx / d * m, s.z + dz / d * m] : [x, z]; });
    const shape = new THREE.Shape(cl.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, -z)));
    const gg = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2); gg.translate(0, -4.5, 0);
    (fills[so] = fills[so] || []).push(gg);
    const nbs = [...del.neighbors(i)];
    for (let k = 0; k < cl.length - 1; k++) {
      const p = cl[k], q = cl[k + 1], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, di = Math.hypot(mx - s.x, mz - s.z);
      let j = -1, bd = Infinity;
      for (const c of nbs) { const e = Math.abs(Math.hypot(mx - pts[c][0], mz - pts[c][1]) - di); if (e < bd) { bd = e; j = c; } }
      const oj = j >= 0 && j < n && bd < 1 ? supOf(G.systems[j]) : null;
      if (oj === so) continue;
      const arr = lines[so] = lines[so] || [];
      const P1 = [p[0] + (s.x - p[0]) * .04, p[1] + (s.z - p[1]) * .04], Q1 = [q[0] + (s.x - q[0]) * .04, q[1] + (s.z - q[1]) * .04];
      arr.push([P1, Q1]);
    }
  }
  // station : un anneau orbital incliné (tore) qui tourne lentement autour de l'étoile
  for (const s of G.systems) if (s.sta && F(s.sta.o)) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8, .22, 6, 64), new THREE.MeshBasicMaterial({color: F(s.sta.o).color, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false}));
    ring.rotation.x = Math.PI / 2 - .35; ring.position.set(s.x, (s.y || 0), s.z); ring.userData.spin = 1; T.add(ring);
  }
  for (const fid in fills) {
    for (const gg of fills[fid]) T.add(new THREE.Mesh(gg, new THREE.MeshBasicMaterial({color: F(fid).color, transparent: true, opacity: fid === 'me' ? .07 : .045, depthWrite: false, side: THREE.DoubleSide})));
  }
  // frontières en volume : un rideau d'énergie vertical le long de chaque bord, lumineux au pied et qui s'efface vers le haut,
  // parcouru de lignes de balayage qui montent (le champ de supervision « scanne » l'espace)
  for (const fid in lines) {
    const pos = [], uv = [], idx = [], H0 = -4.5, HW = fid === 'me' ? 11 : 8; let n = 0, run = 0;
    for (const [p, q] of lines[fid]) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      pos.push(p[0], H0, p[1], q[0], H0, q[1], q[0], H0 + HW, q[1], p[0], H0 + HW, p[1]);
      uv.push(run, 0, run + L, 0, run + L, 1, run, 1); run += L;
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({uniforms: {col: {value: new THREE.Color(F(fid).color)}, time: {value: 0}, op: {value: fid === 'me' ? 1 : .75}},
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 col; uniform float time, op; varying vec2 vUv;
        void main(){ float h = vUv.y, base = pow(1.0 - h, 2.2) * .4, edge = smoothstep(.06, .0, h) * .75;
          float scan = smoothstep(.0, .5, fract(h * 3.0 - time * .35)) * smoothstep(1.0, .9, fract(h * 3.0 - time * .35)) * .22 * (1.0 - h);
          float ripple = .85 + .15 * sin(vUv.x * .45 - time * 1.6);
          gl_FragColor = vec4(col * (base + edge + scan) * ripple * op, 1.0); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
    m.userData.wall = 1; T.add(new THREE.Mesh(g, m));
  }
}

// ---------- niveau de détail : systèmes planétaires ----------
const planetR = p => .45 + p.size * .17 + (p.type === 'gaz' ? .45 : 0);
// Splendeur : chaque planète vue de près porte une carte grossière de son vrai terrain (continents, mers, calottes, bandes des géantes)
// calculée à partir du même générateur que la vue planète, en 96 × 48, une planète par image pour ne jamais saccader
const PTEX = new Map();
function planetTex(p) {
  const key = p.id + ':' + p.seed + ':' + p.type; if (PTEX.has(key)) return PTEX.get(key);
  const W = 96, H = 48, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), img = ctx.createImageData(W, H), L = planetLook(p), g = gen(p);
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const caps = ['jar', 'ter', 'oce', 'des', 'tox'].includes(p.type);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lat = (.5 - (y + .5) / H) * Math.PI, d = dirFromUV((x + .5) / W, lat); let col;
    if (p.type === 'gaz') { const b = Math.sin(lat * 9 + g.fbm(g.n1, d[0] * 2, d[1] * 6, d[2] * 2, 3) * 3); col = mix(L.g1, L.g2, b * .5 + .5); col = mix(col, L.peak, sm(.75, .95, g.fbm(g.n2, d[0] * 3, d[1] * 3, d[2] * 3, 2) * .5 + .5) * .5); }
    else {
      const i = g.info(...d);
      if (!i.land) col = mix(L.liqDeep, L.liq, sm(-.25, -.05, i.alt));
      else { col = mix(L.g1, L.g2, sm(.45, .6, i.moist)); if (g.sea != null) col = mix(L.sand, col, sm(.02, .06, i.alt)); col = mix(col, L.rock, sm(.3, .4, i.alt)); col = mix(col, L.peak, sm(.6, .7, i.alt)); }
      if (caps) col = mix(col, L.peak, sm(1.2, 1.3, Math.abs(lat) + (i.moist - .5) * .2) * .9);
    }
    const o = (y * W + x) * 4; img.data[o] = col[0] * 255; img.data[o + 1] = col[1] * 255; img.data[o + 2] = col[2] * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 2;
  if (PTEX.size > 160) PTEX.delete(PTEX.keys().next().value);
  PTEX.set(key, t); return t;
}
const orbitR = i => 4.2 + i * 3.1;
function detailFor(s) {
  const g = new THREE.Group(); const planets = [];
  for (const pid of s.planets) {
    const p = P(pid), r = orbitR(p.orb);
    const pts = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * 6.283; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0x6a7ab8, transparent: true, opacity: .28})));
    const m = new THREE.Mesh(new THREE.SphereGeometry(planetR(p), 20, 14), (() => { const L = planetLook(p), c = new THREE.Color(...(p.type === 'oce' || p.type === 'jar' || p.type === 'ter' ? L.liq.map((v, i) => v * .5 + L.g1[i] * .5) : L.g1)); return new THREE.MeshLambertMaterial({color: c, emissive: c.clone().multiplyScalar(.25)}); })());
    g.add(m); m.rotation.y = p.seed % 6.28;
    // Splendeur : vraie carte du terrain (calculée plus tard, une planète par image) et halo d'atmosphère
    if ((Q().fx || 0) >= 1) {
      R.texQ = R.texQ || []; R.texQ.push({p, m});
      const L = planetLook(p); if (L.atmo && p.type !== 'ast') { const h = new THREE.Sprite(new THREE.SpriteMaterial({map: R.soft, color: new THREE.Color(...L.atmo), transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending})); h.scale.setScalar(planetR(p) * 3.1); m.add(h); }
    }
    let ring = null;
    if (p.owner) { ring = new THREE.Mesh(new THREE.RingGeometry(planetR(p) + .45, planetR(p) + .75, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: F(p.owner).color, side: THREE.DoubleSide, transparent: true})); g.add(ring); }
    planets.push({p, m, ring, r});
  }
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: STARS[s.star].c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
  sun.scale.set(5 * STARS[s.star].s, 5 * STARS[s.star].s, 1); g.add(sun);
  g.position.set(s.x, s.y, s.z);
  return {g, planets};
}
function updateDetail(t) {
  const G = st.G, camD = R.cam.position.distanceTo(R.ctl.target), want = new Set();
  if (camD < 190) for (const s of G.systems) { const dx = s.x - R.ctl.target.x, dz = s.z - R.ctl.target.z; if (dx * dx + dz * dz < 150 * 150) want.add(s.id); }
  for (const [id, d] of R.detail) if (!want.has(id)) { R.detailG.remove(d.g); d.g.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }); R.detail.delete(id); }
  for (const id of want) if (!R.detail.has(id)) { const d = detailFor(SY(id)); R.detailG.add(d.g); R.detail.set(id, d); }
  const k = camD < 190 ? clamp((190 - camD) / 60, 0, 1) : 0;
  for (const [, d] of R.detail) for (const q of d.planets) {
    const a = q.p.ang + t * .02 / (q.p.orb + 1); q.m.position.set(Math.cos(a) * q.r, 0, Math.sin(a) * q.r);
    if (q.ring) q.ring.position.copy(q.m.position);
    q.m.material.opacity = k; q.m.material.transparent = k < 1; q.m.rotation.y += .0025;
  }
  // une texture de terrain par image au plus
  if (R.texQ && R.texQ.length) { const j = R.texQ.shift(); if (j.m.parent) { const tx = planetTex(j.p); j.m.material.map = tx; j.m.material.color.set(0xffffff); j.m.material.emissive.set(0x0b0d14); j.m.material.needsUpdate = true; } }
  R.detailK = k;
}

// ---------- picking en espace écran ----------
// position écran d'une planète sur la carte (centre du tunnel de plongée)
export function planetOnMap(pid) {
  if (!R || !st.G) return null; const p = P(pid), d = R.detail.get(p.sys), q = d && d.planets.find(x => x.p.id === pid);
  const w = q ? q.m.getWorldPosition(new THREE.Vector3()) : (() => { const s = SY(p.sys); return new THREE.Vector3(s.x, s.y || 0, s.z); })();
  return scr(w.x, w.y, w.z);
}
function scr(x, y, z) { R.v.set(x, y, z).project(R.cam); if (R.v.z > 1) return null; return {x: (R.v.x + 1) / 2 * innerWidth, y: (1 - R.v.y) / 2 * innerHeight}; }
let lastTap = null;
// zone de supervision sous un point de l'écran : la cellule de l'étoile la plus proche (même découpage que les frontières)
export function territoryAt(x, y) {
  if (!R || !st.G) return null;
  const v = new THREE.Vector3((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1, .5).unproject(R.cam).sub(R.cam.position).normalize();
  if (Math.abs(v.y) < 1e-4) return null; const k = (-2 - R.cam.position.y) / v.y; if (k < 0) return null;
  const px = R.cam.position.x + v.x * k, pz = R.cam.position.z + v.z * k;
  let best = null, bd = 1e9; for (const s of st.G.systems) { const d = Math.hypot(s.x - px, s.z - pz); if (d < bd) { bd = d; best = s; } }
  if (!best || bd > 42) return null; const o = supOf(best); return o ? {k: 't', id: o, sys: best.id} : null;
}
export function pickAt(x, y, rad = 14) {
  if (!R || !st.G) return null;
  let best = null, bd = 1e9;
  for (const [id, m] of R.fleets) { const s = scr(m.position.x, m.position.y, m.position.z); if (!s) continue; const dd = Math.hypot(s.x - x, s.y - y); if (dd < rad && dd < bd) { bd = dd; best = {k: 'f', id}; } }
  if (best) return best;
  if (R.detailK > .3) for (const [sid, d] of R.detail) for (const q of d.planets) {
    const w = q.m.getWorldPosition(new THREE.Vector3()), s = scr(w.x, w.y, w.z); if (!s) continue;
    const dd = Math.hypot(s.x - x, s.y - y); if (dd < rad && dd < bd) { bd = dd; best = {k: 'p', id: q.p.id}; }
  }
  if (best) return best;
  for (const s of st.G.systems) { const p = scr(s.x, s.y, s.z); if (!p) continue; const dd = Math.hypot(p.x - x, p.y - y); if (dd < rad + 2 && dd < bd) { bd = dd; best = {k: 's', id: s.id}; } }
  for (const z of st.G.zones) { const p = scr(z.x, z.y, z.z); if (!p) continue; const dd = Math.hypot(p.x - x, p.y - y); if (dd < 22 && dd < bd) { bd = dd; best = {k: 'z', id: z.id}; } }
  return best;
}
// plongée vers une planète : la caméra fonce sur elle, puis la vue planète prend le relais
export function diveTo(pid, done) {
  if (!R || !GX.visible) { done(); return; }
  const p = P(pid), sys = SY(p.sys), d = R.detail.get(p.sys), q = d && d.planets.find(x => x.p.id === pid);
  const to = q ? q.m.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(sys.x, sys.y || 0, sys.z);
  const off = R.cam.position.clone().sub(R.ctl.target);
  R.focus = null; R.dive = {el: 0, dur: 200, fT: R.ctl.target.clone(), tT: to, L0: off.length(), L1: Math.max(1.4, planetR(p) * 2.2), dir: off.normalize(), done};
  document.getElementById('c').style.zIndex = 1;
}
// vignette : un cadre sombre qui se referme très vite (fin de la plongée) puis se rouvre sur la planète
export function vignette(close) {
  return; /* remplacé par l'effet tunnel (tunnel.js) */
  const w = document.getElementById('warp'), c = w && w.firstElementChild; if (!c) return;
  if (close) { w.style.visibility = 'visible'; c.style.transition = 'none'; c.style.transform = 'scale(1)'; c.getBoundingClientRect(); c.style.transition = 'transform 200ms cubic-bezier(.55,0,1,.45)'; c.style.transform = 'scale(0)'; }
  else { c.style.transition = 'transform 650ms cubic-bezier(.2,.7,.3,1)'; c.style.transform = 'scale(1)'; clearTimeout(w._t); w._t = setTimeout(() => { w.style.visibility = 'hidden'; }, 700); }
}
function diveStep(dt) {
  const D = R.dive; if (!D) return false;
  D.el += Math.min(dt * 1000, 40); // pas de saut même si une image est lente (la planète se construit pendant la plongée)
  const k = Math.min(1, D.el / D.dur), e = k * k; // accélération franche : un zoom éclair
  R.ctl.target.lerpVectors(D.fT, D.tT, Math.min(1, e * 1.25));
  const L = D.L0 * Math.pow(D.L1 / D.L0, e); R.cam.position.copy(R.ctl.target).addScaledVector(D.dir, L);
  if (k >= 1) { R.dive = null; document.getElementById('c').style.zIndex = ''; D.done(); }
  return true;
}
// remontée : on quitte une planète en dézoomant au-delà du maximum ; la carte s'ouvre tout près d'elle puis recule vite
export function riseFrom(pid) {
  if (!R) return; const p = P(pid), s = SY(p.sys), a = p.ang + performance.now() / 1000 * .02 / (p.orb + 1), r = orbitR(p.orb);
  const at = new THREE.Vector3(s.x + Math.cos(a) * r, s.y || 0, s.z + Math.sin(a) * r), dir = R.cam.position.clone().sub(R.ctl.target).normalize();
  if (dir.y < .35) { dir.y = .5; dir.normalize(); }
  R.focus = null; R.dive = null; R.selKey = selKey(); R.ctl.target.copy(at); R.cam.position.copy(at).addScaledVector(dir, planetR(p) * 2.4);
  R.rise = {el: 0, dur: 420, L0: planetR(p) * 2.4, L1: 30, dir, pid};
}
function riseStep(dt) {
  const D = R.rise; if (!D) return false; D.el += Math.min(dt * 1000, 40);
  const k = Math.min(1, D.el / D.dur), e = 1 - Math.pow(1 - k, 3), p = P(D.pid), s = SY(p.sys), a = p.ang + performance.now() / 1000 * .02 / (p.orb + 1), r = orbitR(p.orb);
  R.ctl.target.set(s.x + Math.cos(a) * r * (1 - e), s.y || 0, s.z + Math.sin(a) * r * (1 - e)); // on glisse de la planète vers son système
  R.cam.position.copy(R.ctl.target).addScaledVector(D.dir, D.L0 * Math.pow(D.L1 / D.L0, e));
  if (k >= 1) R.rise = null;
  return true;
}
// la planète visée : la sélection si c'est une planète, sinon la plus proche du centre de la vue parmi celles affichées
let R_inPush = null;
function aimedPlanet() {
  if (GX.sel && GX.sel.k === 'p') return GX.sel.id;
  let best = null, bd = 1e9; const v = new THREE.Vector3();
  for (const [, d] of R.detail) for (const q of d.planets) { q.m.getWorldPosition(v); const dd = v.distanceTo(R.ctl.target); if (dd < bd) { bd = dd; best = q.p.id; } }
  return bd < 40 ? best : null;
}
export function objPos(o) { if (o.k === 'f') { const fl = st.G.fleets.find(x => x.id === o.id); return fl ? fleetPos(fl) : {x: 0, y: 0, z: 0}; } return o.k === 'z' ? Z(o.id) : o.k === 's' ? SY(o.id) : SY(P(o.id).sys); }
// la vue de la carte est conservée quand on passe sur une planète puis qu'on revient
export function saveCam() { if (R) R.saved = {p: R.cam.position.clone(), t: R.ctl.target.clone()}; }
export function restoreCam() { if (R && R.saved) { R.focus = null; R.cam.position.copy(R.saved.p); R.ctl.target.copy(R.saved.t); R.ctl.update(); R.selKey = selKey(); } }
const selKey = () => GX.sel ? GX.sel.k + ':' + GX.sel.id : '';
export function focusOn(o, dist) {
  const p = objPos(o); const off = (R.focus ? R.focus.off : R.cam.position.clone().sub(R.ctl.target)).clone();
  const d = dist || off.length(); off.setLength(d);
  R.focus = {t: new THREE.Vector3(p.x, p.y || 0, p.z), off}; R.selKey = selKey();
}
// la caméra suit la sélection : on tourne et on zoome autour d'elle ; sans sélection, autour du centre de la galaxie
function followSel() {
  const k = selKey(); if (k === R.selKey) return; R.selKey = k;
  if (GX.target) return;
  const off = R.cam.position.clone().sub(R.ctl.target);
  if (GX.sel) { const p = objPos(GX.sel); R.focus = {t: new THREE.Vector3(p.x, p.y || 0, p.z), off: off.setLength(Math.min(off.length(), GX.sel.k === 'p' ? 140 : 260))}; }
  else R.focus = {t: new THREE.Vector3(0, 0, 0), off};
}
// la zone de jeu reste centrée dans l'espace laissé libre par les panneaux (à droite sur ordinateur, en bas sur téléphone)
function viewOffset() {
  const w = innerWidth, h = innerHeight, side = document.getElementById('side'), open = side && !side.hidden;
  const tx = w > 900 && open ? 205 : 0, ty = w <= 900 && open ? h * (document.body.classList.contains('sheet-full') ? .26 : .12) : 0;
  const v = R.vo || (R.vo = {x: tx, y: ty}); v.x += (tx - v.x) * .12; v.y += (ty - v.y) * .12;
  if (Math.abs(v.x) < .5 && Math.abs(v.y) < .5) R.cam.clearViewOffset(); else R.cam.setViewOffset(w, h, v.x, v.y, w, h);
}
export function camDist() { return R ? R.cam.position.distanceTo(R.ctl.target) : 0; }

// ---------- étiquettes ----------
let pool = [];
// zoomer dégage l'action : les nappes devant la caméra et autour du point visé s'effacent, le lointain se noie dans le brouillard
function depthFx() {
  const camD = R.cam.position.distanceTo(R.ctl.target), zk = clamp((320 - camD) / 260, 0, 1); R.zk = zk;
  FOCUS.pos.value.copy(R.ctl.target); FOCUS.zk.value = zk; FOCUS.rad.value = Math.max(12, camD);
  if (!R.neb) return; const cp = R.cam.position, tg = R.ctl.target;
  for (const sp of R.neb) {
    const dc = sp.position.distanceTo(cp), dt = sp.position.distanceTo(tg), half = sp.userData.k * .5;
    const front = clamp((dc - half * .6) / (half * 1.2 + camD * .3), 0, 1);                         // nappe qui enveloppe la caméra ou passe devant
    const clear = 1 - zk * .85 * (1 - clamp((dt - camD * .25) / (camD * 1.1 + half), 0, 1));        // autour de l'action
    const fog = 1 - zk * .95 * clamp((dt - camD * 1.5) / (camD * 2.5), 0, 1);                           // brouillard au loin
    sp.material.opacity = sp.userData.op * (zk > 0 ? front * clear * fog : 1);
  }
}
function labels() {
  const G = st.G, box = document.getElementById('labels'), camD = R.cam.position.distanceTo(R.ctl.target), tg = R.ctl.target;
  if (!pool.length) for (let i = 0; i < 150; i++) { const d = document.createElement('div'); d.className = 'lbl'; d.innerHTML = '<i></i><span></span>'; box.appendChild(d); pool.push(d); }
  const req = [];
  for (const s of G.systems) {
    const near = Math.hypot(s.x - tg.x, s.z - tg.z);
    let pr = 0;
    if (s.owner === 'me') pr = 4; else if (s.owner && camD < 900) pr = 2.5; else if (camD < 420 && near < camD * .9) pr = 1;
    if (GX.sel && GX.sel.k === 's' && GX.sel.id === s.id) pr = 6;
    if (pr && !(R.detailK > .6 && near < 150)) req.push({x: s.x, y: s.y, z: s.z, t: s.name, c: s.owner ? F(s.owner).color : null, pr, cls: (s.owner === 'me' ? 'me' : '') + (s.owner ? ' ic' : ''), u: s.owner ? `url(icons/emblem-${embOf(F(s.owner))}.png)` : null});
  }
  if (GX.cands) for (const pid of GX.cands) { const s = SY(P(pid).sys); req.push({x: s.x, y: s.y, z: s.z, t: '◆ ' + P(pid).name, c: '#ffffff', pr: 9, cls: 'cand'}); }
  for (const z of G.zones) if (camD < 1000) req.push({x: z.x, y: z.y, z: z.z, t: `${z.name} · ${ZT[z.tier - 1].group ? 'menace commune' : '★'.repeat(z.tier)}${(G.raids || []).some(R => !R.done && R.zid === z.id) ? ' · raid ouvert' : ''}`, c: ZT[z.tier - 1].col, pr: z.cd > G.t ? 1.5 : 2.6, cls: 'zone' + (z.cd > G.t ? ' cool' : ''), u: `url(icons/zone-${['debris', 'pirates', 'epave', 'faille', 'leviathan', 'devoreur'][z.tier - 1]}.png)`});
  if (R.detailK > .6) for (const [, d] of R.detail) for (const q of d.planets) { const w = q.m.getWorldPosition(new THREE.Vector3()); req.push({x: w.x, y: w.y, z: w.z, t: q.p.name, c: q.p.owner ? F(q.p.owner).color : null, pr: q.p.owner === 'me' ? 7 : 5, cls: 'pl'}); }
  req.sort((a, b) => b.pr - a.pr);
  // sur téléphone : moins d'étiquettes et plus d'espace entre elles, pour ne pas noyer l'écran
  const occ = new Set(), phone = innerWidth < 600, cap = phone ? 14 : pool.length, cw = phone ? 120 : 90, ch = phone ? 24 : 18; let i = 0;
  for (const r of req) {
    if (i >= Math.min(cap, pool.length)) break;
    const s = scr(r.x, r.y, r.z); if (!s || s.x < -50 || s.x > innerWidth + 50 || s.y < 0 || s.y > innerHeight) continue;
    const key = Math.round(s.x / cw) + ':' + Math.round(s.y / ch); if (occ.has(key)) continue; occ.add(key);
    const d = pool[i++]; d.style.display = 'flex'; d.style.transform = `translate(${(s.x + 9).toFixed(0)}px,${(s.y - 8).toFixed(0)}px)`;
    { const far = Math.hypot(r.x - tg.x, r.z - tg.z), o = r.pr >= 6 ? 1 : 1 - (R.zk || 0) * clamp((far - camD * 1.2) / (camD * 2), 0, .9); d.style.opacity = o.toFixed(2); }
    if (d._t !== r.t) { d.lastChild.textContent = r.t; d._t = r.t; }
    d.style.setProperty('--c', r.c || 'transparent'); d.className = 'lbl ' + r.cls; if (d._u !== r.u) { d._u = r.u; if (r.u) d.style.setProperty('--u', r.u); else d.style.removeProperty('--u'); }
  }
  for (; i < pool.length; i++) pool[i].style.display = 'none';
}

// ---------- icônes dans l'espace ----------
// une pastille cliquable par flotte visible et par station : on retrouve et on sélectionne vite ce qui compte.
// Vos flottes et les attaques qui vous visent restent au bord de l'écran quand elles en sortent.
// Les images de client/public/icons/ (listées dans icons/manifest.json) remplacent les pictogrammes de base.
const GLYPH = {
  bat: '<path d="M4 4l9 9M4 4v4M4 4h4M20 4l-9 9M20 4v4M20 4h-4M8 16l-4 4M16 16l4 4M7.5 13.5l3 3M16.5 13.5l-3 3"/>',
  pos: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>', atk: '<path d="M5 19L19 5M14 5h5v5M5 14l5 5M3 21l3-3"/>',
  col: '<path d="M12 3c3 3 4 6 4 10l-4 3-4-3c0-4 1-7 4-10z"/><path d="M9 17l-2 4M15 17l2 4"/>', mine: '<path d="M4 20l8-8M14 4c3 0 6 3 6 6l-4-1-3-3z"/><path d="M11 9l4 4"/>',
  scout: '<circle cx="12" cy="12" r="3"/><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/>', sup: '<circle cx="12" cy="12" r="3.2"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><path d="M12 3v3M12 18v3"/>',
  ret: '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 0 0-10"/>', pve: '<path d="M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3z"/><circle cx="9.5" cy="11" r="1.3"/><circle cx="14.5" cy="11" r="1.3"/>',
  int: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', move: '<path d="M4 12h14M13 6l6 6-6 6"/>', station: '<path d="M12 2l4 10-4 10-4-10z"/><circle cx="12" cy="12" r="2"/>'
};
GLYPH.raid = GLYPH.pve; GLYPH.gar = GLYPH.pos; GLYPH.missile = GLYPH.atk;
let ICONS = null; fetch('icons/manifest.json').then(r => r.ok ? r.json() : []).then(l => { ICONS = new Set(l); }).catch(() => { ICONS = new Set(); });
export const iconImg = (k, cls = 'ico') => ICONS && ICONS.has(k + '.png') ? `<img class="${cls}" src="icons/${k}.png" alt="">` : '';
const iconHTML = (k, g) => ICONS && ICONS.has(k + '.png') ? `<img src="icons/${k}.png" alt="">` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[g] || GLYPH.move}</svg>`;
const mpool = [];
// classement des empires (recalculé chaque seconde) : bannières dans l'espace et panneau de la carte
let rankC = {t: 0, list: []};
export function ranking() {
  const t = performance.now(); if (t - rankC.t < 1000 && rankC.g === st.G) return rankC.list;
  const list = majors().filter(f => f.joined && owned(f.id).length).map(f => ({f, sc: score(f.id)})).sort((a, b) => b.sc - a.sc);
  list.forEach((x, i) => { x.rank = i + 1; }); rankC = {t, g: st.G, list}; return list;
}
function marks() {
  const G = st.G, box = document.getElementById('labels'); if (!box || !G) return;
  const req = [], me = 'me';
  for (const fl of G.fleets) {
    if (!fleetVisible(me, fl)) continue; const m = R.fleets.get(fl.id); if (!m) continue;
    const mine = fl.owner === me, threat = !mine && fl.mis === 'atk' && ((fl.tk === 'p' && P(fl.tid).owner === me) || (fl.tk === 's' && SY(fl.tid).sta && SY(fl.tid).sta.o === me));
    const k = 'mission-' + (fl.hold && fl.mis === 'pos' ? 'pos' : fl.mis);
    req.push({id: 'f' + fl.id, o: {k: 'f', id: fl.id}, p: m.position, icon: k, g: fl.hold && fl.mis === 'pos' ? 'pos' : fl.mis, c: F(fl.owner).color, hostile: !mine && atWar(me, fl.owner), threat, edge: mine || threat, n: Object.values(fl.ships).reduce((a, b) => a + b, 0), sel: GX.sel && GX.sel.k === 'f' && GX.sel.id === fl.id});
  }
  // bannières : l'emblème de chaque empire flotte au-dessus de sa capitale, avec son rang
  for (const x of ranking()) { const f = x.f; if (f.capital == null) continue; const s = SY(P(f.capital).sys), r = f.id === me ? 'self' : rel(me, f.id);
    req.push({id: 'b' + f.id, o: {k: 's', id: s.id}, p: {x: s.x, y: (s.y || 0) + 14, z: s.z}, icon: null, g: 'ban', c: f.color, ban: 1, emb: embOf(f), rank: x.rank, rel: f.vassalOf === me ? 'prot' : F(me).vassalOf === f.id ? 'tut' : r, edge: false, n: 0, sel: false}); }
  // batailles visibles : une icône d'épées croisées au-dessus de la planète (pulsante si on y est engagé)
  for (const B of G.battles || []) { if (B.end || !battleVisible(me, B)) continue; const pp = battleCenter(B), mine = B.att === me || B.def === me || (B.side || []).includes(me);
    req.push({id: 'w' + B.id, o: B.kind === 'z' ? {k: 'z', id: B.zid} : B.kind === 's' ? {k: 's', id: B.sid} : {k: 'p', id: B.pid}, bat: B.id, p: {x: pp.x, y: pp.y + 7, z: pp.z}, icon: 'battle', g: 'bat', c: '#ff5a5f', hostile: false, threat: mine, edge: mine, n: 0, sel: false}); }
  for (const s of G.systems) if (s.sta && F(s.sta.o)) req.push({id: 's' + s.id, o: {k: 's', id: s.id}, p: {x: s.x + 9, y: (s.y || 0) + 6, z: s.z}, icon: 'station', g: 'station', c: F(s.sta.o).color, hostile: atWar(me, s.sta.o), edge: false, n: 0, sta: 1, sel: GX.sel && GX.sel.k === 's' && GX.sel.id === s.id});
  // regroupe les pastilles qui se superposent
  const cells = new Map(), W = innerWidth, Hh = innerHeight, pad = 22;
  for (const r of req) {
    const s = scr(r.p.x, r.p.y, r.p.z); let x, y, off = false, ang = 0;
    if (!s || s.x < 0 || s.x > W || s.y < 60 || s.y > Hh) {
      if (!r.edge) continue;
      // hors écran : on l'accroche au bord, dans sa direction
      R.v.set(r.p.x, r.p.y, r.p.z).project(R.cam); let dx = R.v.x, dy = -R.v.y; if (R.v.z > 1) { dx = -dx; dy = -dy; }
      const k = 1 / Math.max(Math.abs(dx), Math.abs(dy), 1e-3); x = W / 2 + dx * k * (W / 2 - pad); y = Hh / 2 + dy * k * (Hh / 2 - pad); y = clamp(y, 70, Hh - pad); off = true; ang = Math.atan2(dy, dx);
    } else { x = s.x; y = s.y - 16; }
    const key = (r.ban ? 'b' : r.sta ? 's' : r.bat ? 'w' : 'f') + Math.round(x / 26) + ':' + Math.round(y / 26), c = cells.get(key);
    if (c) { c.cnt++; if (r.threat || r.sel) Object.assign(c, r, {x: c.x, y: c.y, cnt: c.cnt}); continue; }
    cells.set(key, {...r, x, y, off, ang, cnt: 1});
  }
  let i = 0;
  for (const c of cells.values()) {
    let d = mpool[i]; if (!d) { d = document.createElement('button'); d.className = 'mk'; d.addEventListener('click', e => { e.stopPropagation(); if (d._o) { R.focus = null; bus.emit('pick', d._o); } }); d.addEventListener('mouseenter', e => { if (d._bat) bus.emit('hover', {k: 'bat', id: d._bat}, e.clientX, e.clientY); }); d.addEventListener('mouseleave', () => { if (d._bat) bus.emit('hover', null); }); box.appendChild(d); mpool.push(d); }
    i++; d._o = c.o; d._bat = c.bat || null; d.style.display = 'grid'; d.style.transform = `translate(${c.x.toFixed(0)}px,${c.y.toFixed(0)}px)`; d.style.setProperty('--c', c.c);
    const sig = (c.ban ? 'ban' + c.emb + c.rank + c.rel : c.icon) + '|' + c.cnt + '|' + (ICONS ? ICONS.size : -1) + '|' + c.off;
    if (d._sig !== sig && c.ban) { d.innerHTML = `<i class="emb" style="--u:url(icons/emblem-${c.emb}.png)"></i><em>${c.rank === 1 ? '♛' : c.rank}</em>` + (['alliance', 'guerre', 'tut', 'prot'].includes(c.rel) ? `<b class="relb ${c.rel}"></b>` : ''); d._sig = sig; }
    else if (d._sig !== sig) { d.innerHTML = iconHTML(c.icon, c.g) + (c.cnt > 1 ? `<em>${c.cnt}</em>` : '') + (c.off ? '<b class="arr"></b>' : ''); d._sig = sig; }
    if (c.off) d.lastChild.style.transform = `rotate(${c.ang}rad) translateX(17px)`;
    d.className = 'mk' + (c.ban ? ' ban r-' + c.rel : '') + (c.hostile ? ' hos' : '') + (c.threat ? ' thr' : '') + (c.sel ? ' sel' : '') + (c.sta ? ' sta' : '') + (c.bat ? ' bat' : '') + (c.off ? ' off' : '');
    d.title = c.bat ? 'Bataille en cours' : c.ban ? 'Capitale' : c.sta ? 'Station de supervision' : (c.cnt > 1 ? c.cnt + ' flottes' : 'Flotte');
  }
  for (; i < mpool.length; i++) mpool[i].style.display = 'none';
}

// ---------- flottes ----------
const coneGeo = (() => { const g = new THREE.ConeGeometry(1.6, 4.6, 4); g.rotateX(Math.PI / 2); return g; })();
function fleets() {
  const G = st.G, seen = new Set(), segs = [], cols = [], tmp = new THREE.Vector3();
  for (const fl of G.fleets) {
    if (!fleetVisible('me', fl)) continue; // brouillard : hors de nos zones de supervision, on ne voit rien
    seen.add(fl.id);
    let m = R.fleets.get(fl.id);
    if (!m) {
      if (fl.mis === 'missile' && R.gxm && R.gxm.missile) { // un missile : le modèle, pointe vers sa cible, avec une lueur de réacteur
        m = new THREE.Group(); const o = R.gxm.missile.clone(true); o.rotation.x = Math.PI / 2; o.position.z = -2; m.add(o);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glint || null, color: '#ffb02e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); glow.scale.set(5, 5, 1); glow.position.z = -4.5; m.add(glow); m.material = glow.material;
      } else if (fl.owner === 'P' && R.gxm && R.gxm.pirate) { // pillards : une petite escadre de vaisseaux pirates
        m = new THREE.Group(); for (let i = 0; i < 3; i++) { const o = R.gxm.pirate.clone(true); o.position.set((i - 1) * 2.2, 0, -Math.abs(i - 1) * 2); m.add(o); } m.material = {dispose() {}};
      } else m = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({color: F(fl.owner).color}));
      R.fleetG.add(m); R.fleets.set(fl.id, m);
    }
    m.visible = !fl.bat; if (fl.bat) continue; // en bataille : la scène de bataille montre ses vaisseaux
    const p = fleetPos(fl); m.position.set(p.x, p.y + 3, p.z); tmp.set(fl.ex, fl.ey + 3, fl.ez); if (tmp.distanceToSquared(m.position) > .01) m.lookAt(tmp);
    const hostile = fl.owner !== 'me' && fl.tk === 'p' && P(fl.tid).owner === 'me' && (fl.mis === 'atk' || fl.mis === 'missile' || fl.mis === 'pill');
    if (fl.owner === 'me' || hostile) {
      const c = new THREE.Color(hostile ? '#ff4d5a' : F('me').color);
      segs.push(p.x, p.y + 3, p.z, fl.ex, fl.ey + 3, fl.ez); cols.push(c.r, c.g, c.b, c.r * .3, c.g * .3, c.b * .3);
    }
  }
  for (const [id, m] of R.fleets) if (!seen.has(id)) { R.fleetG.remove(m); m.material.dispose(); R.fleets.delete(id); }
  R.pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  R.pathGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
}
export function fxAt(x, y, z, c) { R && R.fx.push({x, y, z, c, t: 0}); }

// ---------- décors 3D de la carte : stations de supervision, pirates des repaires, astéroïdes des champs de débris, comètes ----------
bus.on('gxmodels', m => { R.gxm = m; R.propsV = -1; });
const tint = (o, col) => { o.traverse(c => { if (c.isMesh) { c.material = c.material.clone(); c.material.emissive = new THREE.Color(col).multiplyScalar(.35); } }); return o; };
function buildProps() {
  const G = st.G; if (!R.gxm || !R.scene) return;
  if (R.props) R.scene.remove(R.props); R.props = new THREE.Group(); R.scene.add(R.props); R.anim = [];
  const add = (k, x, y, z, a = {}) => { const src = R.gxm[k]; if (!src) return null; const o = src.clone(true); o.position.set(x, y, z); if (a.s) o.scale.multiplyScalar(a.s); R.props.add(o); R.anim.push(Object.assign({o, k, x, y, z, ph: Math.random() * 6.28}, a)); return o; };
  for (const s of G.systems) if (s.sta && F(s.sta.o)) tint(add('station', s.x + 9, (s.y || 0) + 3, s.z + 2, {spin: .25}), F(s.sta.o).color);
  for (const z of G.zones) {
    if (z.tier === 2) for (let i = 0; i < 3; i++) add('pirate', z.x, z.y || 0, z.z, {orbit: 8 + i * 2.5, sp: .35 + i * .08, ph: i * 2.1, bob: 1});
    if (z.tier === 1) add('asteroid', z.x, (z.y || 0) - 1, z.z, {spin: .05, s: 1 + Math.random() * .4});
  }
  const R0 = G.R || 430;
  for (let i = 0; i < 2; i++) add('comet', 0, 0, 0, {comet: R0 * (.55 + i * .3), sp: .012 + i * .006, ph: i * 3, tilt: (i ? -1 : 1) * .25});
  R.propsV = G.ov; R.propsG = G;
}
// embuscade : quelques pirates surgissent un instant autour de la flotte attaquée
bus.on('ambush', (x, y, z, n) => { if (!R || !R.gxm || !R.gxm.pirate || !R.props) return; const k = Math.min(4, Math.max(2, Math.round(n / 3)));
  for (let i = 0; i < k; i++) { const o = R.gxm.pirate.clone(true); R.props.add(o); R.anim.push({o, k: 'pirate', x, y, z, orbit: 4 + i * 1.5, sp: 1.6, ph: i * 6.28 / k, bob: .5, until: performance.now() + 7000}); } });
function animProps(t) {
  if (!R.anim) return;
  for (let i = R.anim.length - 1; i >= 0; i--) { const a = R.anim[i], o = a.o;
    if (a.until && performance.now() > a.until) { R.props.remove(o); R.anim.splice(i, 1); continue; }
    if (a.spin) o.rotation.y = t * a.spin + a.ph;
    if (a.orbit) { const an = t * a.sp + a.ph; o.position.set(a.x + Math.cos(an) * a.orbit, a.y + (a.bob ? Math.sin(t * 1.3 + a.ph) * a.bob : 0), a.z + Math.sin(an) * a.orbit); o.rotation.y = -an; }
    if (a.comet) { const an = t * a.sp + a.ph, r = a.comet; o.position.set(Math.cos(an) * r, Math.sin(an * 2) * 20 + a.tilt * Math.sin(an) * r * .3, Math.sin(an) * r * .7);
      const nx = -Math.sin(an) * r, nz = Math.cos(an) * r * .7; o.rotation.set(0, Math.atan2(nx, nz), Math.PI / 2); }
  }
}

// ---------- batailles : le spectacle, rejoué depuis le détail des manches calculées par la simulation ----------
// approche : les assaillants tournent au large ; puis la charge : tirs (lasers, salves, traits lourds des cuirassés), bouclier
// qui encaisse, et chaque vaisseau détruit par le calcul explose ici. Bombardement final : explosions au sol.
const BV = new Map(), BCAP = 40, shipGeoB = (() => { const g = new THREE.ConeGeometry(.3, .95, 4); g.rotateX(Math.PI / 2); return g; })();
const SHOTC = {chs: '#9fe7ff', fre: '#7fd0ff', cro: '#ffd36a', cui: '#ff7a3a', tur: '#ffe08a', def: '#ffb0ff'};
function planetWorld(pid) {
  const p = P(pid), d = R.detail.get(p.sys); if (d) { const q = d.planets.find(q => q.p.id === pid); if (q) return q.m.getWorldPosition(new THREE.Vector3()); }
  const s = SY(p.sys); return new THREE.Vector3(s.x, s.y || 0, s.z);
}
// centre de la scène : la planète, la station (à côté de son étoile) ou le cœur de la zone PvE
function battleCenter(B) {
  if (B.kind === 's') { const s = SY(B.sid); return new THREE.Vector3(s.x + 9, (s.y || 0) + 3, s.z + 2); }
  if (B.kind === 'z') { const z = Z(B.zid); return new THREE.Vector3(z.x, z.y || 0, z.z); }
  return planetWorld(B.pid);
}
export const defShips = B => B.kind === 'z' ? Z(B.zid).guards : B.kind === 's' ? ((SY(B.sid).sta || {}).ships || zero()) : P(B.pid).ships;
export const defColor = B => B.kind === 'z' ? ZT[Z(B.zid).tier - 1].col : F(B.def) ? F(B.def).color : '#ff5a5f';
function bForces(B) {
  const G = st.G, A = zero(), D = zero(), ds = defShips(B);
  for (const fl of G.fleets) if (fl.bat === B.id) for (const k of MILK) A[k] += fl.ships[k] || 0;
  for (const k of MILK) D[k] += ds[k] || 0;
  return {A, D, nA: MILK.reduce((a, k) => a + A[k], 0), nD: MILK.reduce((a, k) => a + D[k], 0)};
}
const MILK = ['chs', 'fre', 'cro', 'cui'];
function initBattleV(B) {
  const g = new THREE.Group(); R.scene.add(g);
  const mk = col => { const m = new THREE.InstancedMesh(shipGeoB, new THREE.MeshBasicMaterial({color: col}), BCAP); m.count = 0; m.frustumCulled = false; g.add(m); return m; };
  const V = {B, g, mA: mk(F(B.att) ? F(B.att).color : '#ff5a5f'), mD: mk(defColor(B)), core: B.kind === 's' ? .9 : B.kind === 'z' ? 1.6 : 1.4, A: [], D: [], shots: [], booms: [], r: B.round, ph: Math.random() * 6.28, endAt: 0};
  V.shield = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({color: '#7fd8ff', transparent: true, opacity: .08, depthWrite: false, blending: THREE.AdditiveBlending})); g.add(V.shield);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(600 * 6), 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(600 * 6), 3)); lg.setDrawRange(0, 0);
  V.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); V.lines.frustumCulled = false; g.add(V.lines);
  BV.set(B.id, V); return V;
}
// tient le nombre de vaisseaux affichés à jour (au plus BCAP par camp, chacun peut représenter une escadrille)
function syncShips(V, arr, n, side) {
  const want = Math.min(BCAP, n), alive = arr.filter(s => !s.dead);
  for (let i = alive.length; i < want; i++) arr.push({a: Math.random() * 6.283, r: side === 'A' ? 1 : 0, h: (Math.random() - .5) * 2.2, sp: .25 + Math.random() * .25, rr: Math.random(), dead: 0, inT: performance.now()});
}
function aliveOf(arr) { return arr.filter(s => !s.dead && !s.dying); }
function shipPos(V, s, side, t, out) {
  const ph = V.B.phase, chg = ph === 'fight' || ph === 'bomb';
  let rad = side === 'A' ? (chg ? 4.6 + Math.max(0, Math.sin(t * .7 + s.rr * 9)) * 4.2 + Math.sin(t * 2.1 + s.rr * 5) * .5 : 11 + s.rr * 2) : 2.9 + s.rr * 1.1 + Math.sin(t * 1.7 + s.rr * 11) * .5;
  if (side === 'A' && s.inT) { const k = Math.min(1, (performance.now() - s.inT) / 2500); rad += (1 - k) * 14; }
  const a = s.a + t * s.sp * (side === 'A' ? 1 : -1.3);
  return out.set(Math.cos(a) * rad, s.h + Math.sin(t * (side === 'D' ? 1.3 : .9) + s.rr * 7) * (side === 'D' ? .5 : 1.1), Math.sin(a) * rad);
}
function boomAt(V, pos, big) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: R.glow, color: big ? '#ffb347' : '#ffd38a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
  sp.position.copy(pos); V.g.add(sp); V.booms.push({sp, t: 0, k: big ? 3.2 : 2});
}
function battleScene(dt) {
  const G = st.G, now = performance.now(), t = now / 1000, live = new Set(), far = R.cam.position.distanceTo(R.ctl.target) > 700, tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (const B of G.battles || []) {
    if (!battleVisible('me', B)) continue; live.add(B.id);
    const V = BV.get(B.id) || initBattleV(B); V.B = B; V.g.visible = !far; V.g.position.copy(battleCenter(B));
    if (B.end && !V.endAt) V.endAt = now;
    const f = bForces(B); syncShips(V, V.A, B.end ? 0 : f.nA, 'A'); syncShips(V, V.D, f.nD, 'D');
    // une nouvelle manche calculée : on programme ses tirs et ses pertes sur la durée de la manche
    const h = B.hist && B.hist[B.hist.length - 1];
    if (h && h.r > V.r) {
      V.r = h.r; const dur = Math.max(4, BATTLE.round / (G.speed || 1)) * 1000, aA = aliveOf(V.A), aD = aliveOf(V.D);
      for (const [side, k, tg, n, hit] of h.ev) {
        const vis = Math.min(n, k === 'tur' || k === 'def' ? 14 : 22), hv = Math.round(vis * hit / Math.max(1, n));
        const from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA;
        for (let i = 0; i < vis; i++) V.shots.push({at: now + Math.random() * dur * .9, side, k, tg, hit: i < hv, from: from.length ? from[Math.floor(Math.random() * from.length)] : null, to: to.length ? to[Math.floor(Math.random() * to.length)] : null, ground: k === 'tur' || k === 'def'});
      }
      for (const side of ['A', 'D']) for (const tg in h.K[side]) {
        const pool = aliveOf(side === 'A' ? V.A : V.D), tot = side === 'A' ? f.nA + h.K.A[tg] : f.nD + h.K.D[tg], ratio = Math.min(1, BCAP / Math.max(1, tot));
        if (tg === 'tur') { for (let i = 0; i < Math.min(4, h.K[side][tg]); i++) V.booms.push({ground: 1, at: now + dur * (.3 + Math.random() * .7)}); continue; }
        const nv = Math.min(pool.length, Math.max(1, Math.round(h.K[side][tg] * ratio)));
        for (let i = 0; i < nv; i++) { const s = pool[i]; s.dying = now + dur * (.25 + Math.random() * .7); }
      }
    }
    // vaisseaux
    for (const [arr, m, side] of [[V.A, V.mA, 'A'], [V.D, V.mD, 'D']]) {
      let i = 0;
      for (const s of arr) {
        if (s.dead) continue;
        shipPos(V, s, side, t, tmp);
        if (s.dying && now >= s.dying) { s.dead = 1; boomAt(V, tmp, side === 'D' || Math.random() < .3); continue; }
        if (i >= BCAP) continue; const a = s.a + t * s.sp * (side === 'A' ? 1 : -1.3);
        Q.setFromAxisAngle(up, -a + (side === 'A' ? 0 : Math.PI)); M4.compose(tmp, Q, S1); m.setMatrixAt(i++, M4);
      }
      m.count = i; m.instanceMatrix.needsUpdate = true;
    }
    // feu nourri : entre deux manches calculées, les escadres continuent d'échanger des tirs (sans pertes : seules celles du calcul comptent)
    if ((B.phase === 'fight' || B.phase === 'bomb') && !B.end) { const aA = aliveOf(V.A), aD = aliveOf(V.D), rate = clamp((aA.length + aD.length) * .45, 2, 26);
      for (let i = 0, nn = Math.floor(rate * dt + Math.random()); i < nn; i++) { const side = Math.random() < aA.length / Math.max(1, aA.length + aD.length) ? 'A' : 'D', from = side === 'A' ? aA : aD, to = side === 'A' ? aD : aA;
        if (!from.length) continue; const tg = !to.length ? (side === 'A' ? 'tur' : null) : null; if (!to.length && side === 'D') continue;
        V.shots.push({at: now, side, k: MILK[Math.floor(Math.random() * 3)], tg: tg || 'x', hit: Math.random() < .45, from: from[Math.floor(Math.random() * from.length)], to: to.length ? to[Math.floor(Math.random() * to.length)] : null}); } }
    // bouclier
    const p = B.kind === 'p' || !B.kind ? P(B.pid) : {shield: 0}, shOn = (p.shield || 0) > 1 && !B.end; V.shield.visible = shOn; if (shOn) V.shield.material.opacity += (.08 - V.shield.material.opacity) * .1;
    // tirs : un trait bref ; manqué, il file à côté
    const pos = V.lines.geometry.attributes.position, col = V.lines.geometry.attributes.color; let n = 0; const cA = new THREE.Color(F(B.att) ? F(B.att).color : '#fff'), cc = new THREE.Color();
    V.shots = V.shots.filter(sh => now < sh.at + 260);
    for (const sh of V.shots) {
      if (now < sh.at || n >= 600) continue; const age = (now - sh.at) / 260;
      if (sh.ground) { const a = Math.random() * 6.28; tmp.set(Math.cos(a) * V.core, V.core * .7, Math.sin(a) * V.core); } else if (sh.from && !sh.from.dead) shipPos(V, sh.from, sh.side, t, tmp); else continue;
      if (sh.tg === 'sh') { tmp2.copy(tmp).setLength(2.6); if (age < .2) V.shield.material.opacity = Math.min(.45, V.shield.material.opacity + .05); }
      else if (sh.tg === 'tur') tmp2.copy(tmp).setLength(V.core);
      else if (sh.to && !sh.to.dead) shipPos(V, sh.to, sh.side === 'A' ? 'D' : 'A', t, tmp2); else continue;
      if (!sh.hit) tmp2.add(new THREE.Vector3((Math.random() - .5) * 3, (Math.random() - .5) * 2, (Math.random() - .5) * 3));
      const head = tmp.clone().lerp(tmp2, Math.min(1, age * 1.6)), tail = tmp.clone().lerp(tmp2, Math.max(0, age * 1.6 - .35));
      cc.set(SHOTC[sh.k] || '#ffffff'); if (sh.side === 'A') cc.lerp(cA, .35);
      pos.setXYZ(n * 2, tail.x, tail.y, tail.z); pos.setXYZ(n * 2 + 1, head.x, head.y, head.z); col.setXYZ(n * 2, cc.r * .3, cc.g * .3, cc.b * .3); col.setXYZ(n * 2 + 1, cc.r, cc.g, cc.b); n++;
      if (sh.hit && age > .55 && !sh.sp && sh.tg !== 'sh') { sh.sp = 1; if (Math.random() < .35) V.booms.push({sp: null, small: tmp2.clone(), t: 0}); }
    }
    V.lines.geometry.setDrawRange(0, n * 2); pos.needsUpdate = true; col.needsUpdate = true;
    // bombardement : impacts au sol
    if (B.phase === 'bomb' && Math.random() < dt * 3) { const a = Math.random() * 6.28, b = Math.random() * 1.2 - .6; boomAt(V, tmp.set(Math.cos(a) * 1.3 * Math.cos(b), Math.sin(b) * 1.3, Math.sin(a) * 1.3 * Math.cos(b)), true); }
    // explosions
    for (let i = V.booms.length - 1; i >= 0; i--) { const b = V.booms[i];
      if (b.ground) { if (now >= b.at) { const a = Math.random() * 6.28; boomAt(V, tmp.set(Math.cos(a) * 1.3, .4, Math.sin(a) * 1.3), true); V.booms.splice(i, 1); } continue; }
      if (b.small) { boomAt(V, b.small, false); V.booms[V.booms.length - 1].k = .9; V.booms.splice(i, 1); continue; }
      b.t += dt / .7; const k = b.t; b.sp.scale.setScalar(b.k * (.3 + k)); b.sp.material.opacity = Math.max(0, 1 - k * k); if (k >= 1) { V.g.remove(b.sp); b.sp.material.dispose(); V.booms.splice(i, 1); } }
    if (V.endAt && now - V.endAt > 5000) V.g.visible = false;
  }
  for (const [id, V] of BV) if (!live.has(id)) { R.scene.remove(V.g); V.g.traverse(o => { if (o.geometry && o.geometry !== shipGeoB) o.geometry.dispose(); if (o.material) o.material.dispose(); }); BV.delete(id); }
}
export function renderGalaxy(dt) {
  if (!R) return;
  if (!st.G || !R.starMat) { for (const m of R.mats) m.uniforms.time.value = performance.now() / 1000; R.zk = 0; skyFx(performance.now() / 1000); R.ctl.autoRotate = true; R.ctl.autoRotateSpeed = .25; R.ctl.update(); R.renderer.render(R.scene, R.cam); return; }
  R.ctl.autoRotate = false;
  const G = st.G, t = performance.now() / 1000;
  if (G.dirty) refreshOwnership();
  if (R.gxm && (R.propsV !== G.ov || R.propsG !== G)) buildProps();
  animProps(performance.now() / 1000);
  updateDetail(t); fleets(); battleScene(dt);
  for (const m of R.mats) m.uniforms.time.value = t;
  depthFx(); skyFx(t); liveFx(t, dt);
  for (const c of R.terr.children) { if (c.material.userData.wall) c.material.uniforms.time.value = t; else if (c.userData.spin) c.rotation.y = Math.sin(t * .4) * .35; }
  G.zones.forEach((z, i) => { const Zr = R.zones[i], cool = z.cd > G.t; Zr.layers.forEach((s, k) => { s.material.opacity = (k === 3 ? .55 : .45) * (cool ? .3 : 1) * (k === 3 ? (.75 + .25 * Math.sin(t * 2 + i)) : 1); if (k < 3) s.material.rotation = t * (.04 + k * .03) * (k % 2 ? -1 : 1) + i; }); });
  // sélection
  if (GX.sel) { const p = objPos(GX.sel); R.selRing.visible = true; R.selRing.position.set(p.x, p.y, p.z); R.selRing.rotation.y = t * .5; const s = GX.sel.k === 'z' ? 2.2 : GX.sel.k === 'p' ? .5 : 1; R.selRing.scale.setScalar(s * (1 + Math.sin(t * 3) * .04)); } else R.selRing.visible = false;
  // mode ciblage : portée
  if (GX.target) {
    const T = GX.target, tf = T.fl != null ? st.G.fleets.find(x => x.id === T.fl) : null, o = tf ? fleetPos(tf) : SY(P(T.from).sys), rg = T.mis === 'move' ? 0 : tf ? range(F('me')) : range(F('me'), P(T.from));
    R.rangeRing.visible = R.rangeFill.visible = rg > 0;
    R.rangeRing.position.set(o.x, -3, o.z); R.rangeRing.scale.setScalar(rg); R.rangeFill.position.set(o.x, -3.2, o.z); R.rangeFill.scale.setScalar(rg);
    R.rangeRing.material.color.set(F('me').color); R.rangeFill.material.color.set(F('me').color);
    if (GX.hover) { const p = objPos(GX.hover); R.prevGeo.setFromPoints([new THREE.Vector3(o.x, o.y + 2, o.z), new THREE.Vector3(p.x, p.y + 2, p.z)]); R.preview.computeLineDistances(); R.preview.visible = true; } else R.preview.visible = false;
  } else { R.rangeRing.visible = R.rangeFill.visible = R.preview.visible = false; }
  // effets de combat
  for (let i = R.fx.length - 1; i >= 0; i--) {
    const f = R.fx[i];
    if (!f.m) { f.m = new THREE.Mesh(new THREE.RingGeometry(1, 1.8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: f.c, transparent: true, side: THREE.DoubleSide})); f.m.position.set(f.x, f.y, f.z); R.scene.add(f.m); }
    f.t += dt; const k = f.t / 1.4; f.m.scale.setScalar(1 + k * 14); f.m.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) { R.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); R.fx.splice(i, 1); }
  }
  if (R.focus) { const d = R.focus.t.clone().sub(R.ctl.target).multiplyScalar(.1); const o = R.cam.position.clone().sub(R.ctl.target); o.lerp(R.focus.off, .1); R.ctl.target.add(d); R.cam.position.copy(R.ctl.target).add(o); if (d.length() < .05 && o.distanceTo(R.focus.off) < .5) R.focus = null; }
  // dézoom limité : au plus loin, la galaxie occupe toute la largeur de l'écran, et elle se recentre d'elle-même
  { const Rg = (st.G && st.G.R || 430) * 1.12, hf = Math.tan(R.cam.fov * Math.PI / 360) * Math.max(.5, R.cam.aspect), D = Rg / hf;
    R.ctl.maxDistance = D; const off = R.cam.position.clone().sub(R.ctl.target), L = off.length();
    if (L > D) { off.setLength(D); R.cam.position.copy(R.ctl.target).add(off); }
    if (!R.focus && !R.dive && !GX.target) { const k = clamp((L - D * .72) / (D * .28), 0, 1); if (k > 0 && R.ctl.target.lengthSq() > .01) { const d = R.ctl.target.clone().multiplyScalar(-.08 * k); R.ctl.target.add(d); R.cam.position.add(d); } } }
  if (!diveStep(dt) && !riseStep(dt)) { followSel(); viewOffset(); R.ctl.update(); } else R.cam.lookAt(R.ctl.target); R.renderer.render(R.scene, R.cam); labels(); marks();
}
export function setGalaxyVisible(v) { GX.visible = v; document.getElementById('c').style.display = v ? 'block' : 'none'; document.getElementById('labels').style.display = v ? 'block' : 'none'; const vg = document.getElementById('gxvig'); if (vg) vg.style.display = v ? 'block' : 'none'; }
export function screenOf(o) { const p = objPos(o); return scr(p.x, p.y, p.z); }
