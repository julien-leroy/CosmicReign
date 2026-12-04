// ===== Atelier des modèles (page labo) =====
// Chaque modèle du manifeste s'affiche seul, avec des repères : la flèche bleue est l'avant, la verte le haut.
// On le tourne et on le met à l'échelle à la souris ; les réglages s'appliquent au jeu (rechargement) et s'exportent.
import {loadFix, saveFix, listEntries, FIELDS} from './modelfix.js';

const $ = s => document.querySelector(s);
const A = {open: false, man: null, list: [], i: 0, fix: {}, R: null, obj: null, raf: 0};
const SHIPS = new Set(['son', 'col', 'chs', 'fre', 'cro', 'cui']);
const HINT = {
  ship: 'Vaisseau : le nez pointe vers la flèche bleue « Avant », le dessus vers la flèche verte.',
  space: 'Décor spatial (carte et vues rapprochées) : l’avant vers la flèche bleue s’il en a un.',
  build: 'Bâtiment : posé à plat sur la grille, l’entrée ou la façade tournée vers la flèche bleue.',
  deco: 'Décor : debout sur la grille. L’avant vers la flèche bleue s’il en a un (véhicules, statues).'
};
const family = p => { const k = p.split('.')[0]; return SHIPS.has(k) ? 'ship' : k === 'gx' ? 'space' : k === 'deco' ? 'deco' : 'build'; };
const SEC = {ship: 'Vaisseaux', space: 'Espace', build: 'Bâtiments', deco: 'Décors'};
// scène du labo où regarder le modèle en situation
const SEE = {ship: 'pl-carte', space: 'z2', build: 'capitale', deco: 'capitale'};
const cur = () => A.list[A.i];
const base = e => { const d = e.def, o = {}; for (const q of FIELDS) o[q] = d[q] ?? (q === 'scale' ? 1 : 0); return o; };
const val = e => Object.assign(base(e), A.fix[e.path] || {});
const changed = e => { const f = A.fix[e.path]; if (!f) return false; const b = base(e); return FIELDS.some(q => f[q] != null && f[q] !== b[q]) || !!f.note; };

function init() {
  const el = document.createElement('div'); el.id = 'atl'; el.innerHTML = `<canvas id="atlc"></canvas><div id="atlab"></div><aside id="atlp"></aside>`; document.body.appendChild(el);
  const cv = $('#atlc'), r = new THREE.WebGLRenderer({canvas: cv, antialias: true}); r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  r.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#141a28');
  const cam = new THREE.PerspectiveCamera(40, 1, .01, 100); cam.position.set(2.6, 1.9, 3.2);
  const ctl = new THREE.OrbitControls(cam, cv); ctl.target.set(0, .45, 0); ctl.enableDamping = true; ctl.update();
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a3430', .85)); const sun = new THREE.DirectionalLight('#ffffff', .9); sun.position.set(3, 5, 4); scene.add(sun);
  const grid = new THREE.GridHelper(4, 16, '#53607d', '#2b3346'); scene.add(grid);
  const arrow = (dir, col, len) => { const a = new THREE.ArrowHelper(dir, new THREE.Vector3(0, .002, 0), len, col, .14, .08); scene.add(a); return a; };
  arrow(new THREE.Vector3(0, 0, 1), '#4aa8ff', 1.5); arrow(new THREE.Vector3(0, 1, 0), '#5fe39a', 1.3); arrow(new THREE.Vector3(1, 0, 0), '#ff6b6b', .7);
  const loader = new THREE.GLTFLoader(); if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);
  const resize = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; if (w > 700) cam.setViewOffset(w, h, 175, 0, w, h); else cam.setViewOffset(w, h, 0, h * .24, w, h); cam.updateProjectionMatrix(); };
  addEventListener('resize', () => { if (A.open) resize(); });
  A.R = {r, scene, cam, ctl, loader, resize, holder: new THREE.Group(), box: null, cache: new Map()};
  scene.add(A.R.holder);
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onInput);
  addEventListener('keydown', e => { if (!A.open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'r') rot('rotY', 90); else if (e.key === 'Escape') closeAtelier(); });
}
// étiquettes des axes, recalculées à chaque image
function labels() {
  const {cam} = A.R, w = innerWidth, h = innerHeight;
  const at = (x, y, z, t, c) => { const v = new THREE.Vector3(x, y, z).project(cam); return v.z > 1 ? '' : `<span style="left:${(v.x + 1) / 2 * w}px;top:${(1 - v.y) / 2 * h}px;color:${c}">${t}</span>`; };
  $('#atlab').innerHTML = at(0, .04, 1.62, 'Avant', '#7cc2ff') + at(0, 1.42, 0, 'Haut', '#86f0b2') + at(.8, .04, 0, 'Côté (X)', '#ff9a9a');
}
function frame() { if (!A.open) return; A.R.ctl.update(); A.R.r.render(A.R.scene, A.R.cam); labels(); A.raf = requestAnimationFrame(frame); }

async function load(e) {
  const {loader, cache} = A.R;
  if (!cache.has(e.file)) cache.set(e.file, new Promise(res => loader.load('models/' + e.file, g => res(g.scene), undefined, () => res(null))));
  const src = await cache.get(e.file); return src && src.clone(true);
}
// même mise à l'échelle que dans le jeu (planet.js : normalize), ici sur 1,4 unité pour bien voir
function place() {
  const {holder} = A.R, e = cur(); if (!A.obj) return;
  const v = val(e), o = A.obj; holder.clear(); o.position.set(0, 0, 0); o.scale.setScalar(1);
  o.rotation.set(v.rotX * Math.PI / 180, v.rotY * Math.PI / 180, v.rotZ * Math.PI / 180);
  const w = new THREE.Group(); w.add(o); holder.add(w);
  const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()); o.scale.setScalar(1.4 / Math.max(sz.x, sz.y, sz.z, 1e-6));
  const b2 = new THREE.Box3().setFromObject(o), c = b2.getCenter(new THREE.Vector3()); o.position.set(-c.x, -b2.min.y, -c.z);
  w.scale.setScalar(v.scale);
  const box = new THREE.BoxHelper(w, '#ffd36a'); box.material.transparent = true; box.material.opacity = .35; holder.add(box);
}
async function show() {
  const e = cur(); A.obj = null; A.R.holder.clear(); panel();
  const o = await load(e); if (e !== cur()) return;
  if (!o) { $('#atlmsg').textContent = 'Fichier introuvable : ' + e.file; return; }
  A.obj = o; place();
}
function go(d) { A.i = (A.i + d + A.list.length) % A.list.length; show(); }
function set(e, q, v) { const f = A.fix[e.path] = A.fix[e.path] || {}; f[q] = v; saveFix(A.fix); }
function rot(q, d) { const e = cur(), v = val(e); set(e, q, ((Math.round(v[q] + d) % 360) + 540) % 360 - 180); place(); panel(); }

function exportJSON() {
  const out = {}; for (const e of A.list) if (changed(e)) { const f = A.fix[e.path], b = base(e), o = {file: e.file}; for (const q of FIELDS) if (f[q] != null && f[q] !== b[q]) o[q] = f[q]; if (f.note) o.note = f.note; out[e.path] = o; }
  return JSON.stringify(out, null, 1);
}
function mergedManifest() {
  const m = JSON.parse(JSON.stringify(A.man));
  for (const e of listEntries(m)) { const f = A.fix[e.path]; if (!f) continue; const seg = e.path.split('.'); let o = m; for (let i = 0; i < seg.length - 1; i++) o = o[seg[i]]; const k = seg[seg.length - 1]; if (typeof o[k] === 'string') o[k] = {file: o[k]}; for (const q of FIELDS) if (f[q] != null) { if (q === 'scale' ? f[q] === 1 : !f[q]) delete o[k][q]; else o[k][q] = f[q]; } }
  return JSON.stringify(m, null, 1).replace(/\.json"/g, '.glb"'); // l'artefact sert les modèles en .json : on revient aux noms d'origine
}

function panel() {
  const e = cur(), v = val(e), fam = family(e.path), n = A.list.filter(changed).length;
  let opts = '', grp = '';
  A.list.forEach((x, i) => { const g = SEC[family(x.path)]; if (g !== grp) { opts += (grp ? '</optgroup>' : '') + `<optgroup label="${g}">`; grp = g; } opts += `<option value="${i}" ${i === A.i ? 'selected' : ''}>${changed(x) ? '● ' : ''}${x.path}</option>`; });
  const rr = q => `<div class="atr"><span>${{rotX: 'Bascule avant / arrière (X)', rotY: 'Pivot gauche / droite (Y)', rotZ: 'Roulis (Z)'}[q]}</span><div><button data-a="rot" data-q="${q}" data-d="-90">−90°</button><button data-a="rot" data-q="${q}" data-d="-15">−15°</button><b>${v[q]}°</b><button data-a="rot" data-q="${q}" data-d="15">+15°</button><button data-a="rot" data-q="${q}" data-d="90">+90°</button></div></div>`;
  $('#atlp').innerHTML = `<div class="ath"><b>Atelier des modèles</b><button data-a="close" class="atx">Retour au labo</button></div>
    <div class="atnav"><button data-a="prev" aria-label="Modèle précédent">‹</button><select id="atsel">${opts}</optgroup></select><button data-a="next" aria-label="Modèle suivant">›</button></div>
    <p class="atf">${e.file}</p><p class="athint">${HINT[fam]}</p><p id="atlmsg" class="atmsg"></p>
    ${rr('rotY')}${rr('rotX')}${rr('rotZ')}
    <div class="atr"><span>Taille dans le jeu</span><div><button data-a="sc" data-d="0.8">−20 %</button><button data-a="sc" data-d="0.95">−5 %</button><b>×${(+v.scale).toFixed(2)}</b><button data-a="sc" data-d="1.05">+5 %</button><button data-a="sc" data-d="1.25">+20 %</button></div></div>
    <p class="atsmall">La taille se juge en situation : le cadre jaune montre juste l’encombrement relatif.</p>
    <label class="atnote">Note pour Claude (à quoi sert ce modèle, ce qui cloche…)<textarea id="atnote" rows="3">${(A.fix[e.path] || {}).note || ''}</textarea></label>
    <div class="atacts"><button data-a="reset">Annuler les réglages de ce modèle</button><button data-a="see">Voir en situation</button></div>
    <div class="atexp"><b>${n} modèle${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}</b><div><button data-a="copy" ${n ? '' : 'disabled'}>Copier les réglages</button><button data-a="dl" ${n ? '' : 'disabled'}>Télécharger manifest.json</button></div><textarea id="atout" rows="4" readonly hidden></textarea></div>
    <p class="atsmall">Raccourcis : ← → pour changer de modèle, R pour pivoter de 90°. Les réglages sont gardés dans ce navigateur et appliqués au jeu au prochain chargement.</p>`;
}
function onInput(ev) {
  const t = ev.target;
  if (t.id === 'atsel' && ev.type === 'change') { A.i = +t.value; show(); }
  else if (t.id === 'atnote') { set(cur(), 'note', t.value.trim()); }
}
async function onClick(ev) {
  const b = ev.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, e = cur();
  if (a === 'close') closeAtelier();
  else if (a === 'prev') go(-1); else if (a === 'next') go(1);
  else if (a === 'rot') rot(b.dataset.q, +b.dataset.d);
  else if (a === 'sc') { set(e, 'scale', Math.round(val(e).scale * +b.dataset.d * 100) / 100); place(); panel(); }
  else if (a === 'reset') { delete A.fix[e.path]; saveFix(A.fix); place(); panel(); }
  else if (a === 'see') { location.href = location.pathname + '?lab=' + SEE[family(e.path)]; }
  else if (a === 'copy') { const txt = exportJSON(), o = $('#atout'); o.hidden = false; o.value = txt; o.select(); try { await navigator.clipboard.writeText(txt); b.textContent = 'Copié !'; } catch (er) { b.textContent = 'Sélectionné : copiez-le'; } }
  else if (a === 'dl') { const url = URL.createObjectURL(new Blob([mergedManifest()], {type: 'application/json'})), l = document.createElement('a'); l.href = url; l.download = 'manifest.json'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

export async function openAtelier(onClose) {
  if (!A.R) init();
  A.onClose = onClose; A.open = true; document.body.classList.add('atelier'); $('#atl').hidden = false;
  if (!A.man) { try { A.man = await (await fetch('models/manifest.json')).json(); } catch (e) { A.man = {}; } }
  A.fix = loadFix(); A.list = listEntries(A.man).sort((a, b) => Object.keys(SEC).indexOf(family(a.path)) - Object.keys(SEC).indexOf(family(b.path)));
  A.R.resize(); show(); cancelAnimationFrame(A.raf); frame();
}
export function closeAtelier() { A.open = false; cancelAnimationFrame(A.raf); document.body.classList.remove('atelier'); $('#atl').hidden = true; if (A.onClose) A.onClose(); }

export const ATELIER_CSS = `
#atl{position:fixed;inset:0;z-index:70}#atlc{position:absolute;inset:0;width:100%;height:100%;display:block}
#atlab span{position:absolute;transform:translate(-50%,-130%);font:600 12px system-ui;pointer-events:none;text-shadow:0 1px 3px #000}
#atlp{position:absolute;top:10px;right:10px;bottom:10px;width:330px;overflow-y:auto;background:rgba(9,13,26,.92);border:1px solid rgba(160,185,255,.16);border-radius:14px;padding:12px;color:#dfe6f5;font:13px/1.4 system-ui}
#atlp button{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:7px;color:#dfe6f5;font:inherit;font-size:12px;padding:5px 8px;cursor:pointer}
#atlp button:hover{background:rgba(255,255,255,.12)}#atlp button:disabled{opacity:.4;cursor:default}
#atlp button:focus-visible,#atlp select:focus-visible,#atlp textarea:focus-visible{outline:2px solid var(--me,#5ab0ff);outline-offset:1px}
#atlp .ath{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
#atlp .atnav{display:flex;gap:6px}#atlp select{flex:1;min-width:0;background:#0f1525;color:#dfe6f5;border:1px solid rgba(255,255,255,.15);border-radius:7px;padding:5px;font:inherit}
#atlp .atnav button{font-size:16px;padding:2px 10px}
#atlp .atf{color:#8592ad;font-size:11.5px;margin:6px 2px 0;word-break:break-all}
#atlp .athint{background:rgba(74,168,255,.1);border-left:3px solid #4aa8ff;border-radius:6px;padding:7px 9px;margin:10px 0}
#atlp .atmsg{color:#ff9a9d;margin:0}
#atlp .atr{margin:10px 0}#atlp .atr>span{display:block;color:#9aa7bd;font-size:12px;margin-bottom:4px}
#atlp .atr>div{display:flex;gap:4px;align-items:center}#atlp .atr b{flex:1;text-align:center;font-variant-numeric:tabular-nums}
#atlp .atsmall{color:#76819a;font-size:11.5px;margin:6px 2px}
#atlp .atnote{display:block;color:#9aa7bd;font-size:12px;margin-top:12px}
#atlp textarea{width:100%;box-sizing:border-box;margin-top:4px;background:#0f1525;color:#dfe6f5;border:1px solid rgba(255,255,255,.15);border-radius:7px;padding:6px;font:12px/1.4 system-ui;resize:vertical}
#atlp .atacts{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
#atlp .atexp{border-top:1px solid rgba(255,255,255,.1);padding-top:10px;margin-top:6px}#atlp .atexp>div{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
body.atelier #lab,body.atelier .hud,body.atelier header,body.atelier #c,body.atelier #pc,body.atelier #sv,body.atelier #labels{visibility:hidden}
@media (max-width:700px){#atlp{top:auto;left:6px;right:6px;width:auto;max-height:52vh}}
`;
