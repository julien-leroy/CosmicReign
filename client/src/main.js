// ===== Démarrage, boucle de jeu, rattrapage hors ligne, synchronisation serveur =====
import './vendor.js';
import {SET, Q} from './settings.js';
import {st, F, P, save, loadSave, H, touchOwnership, newFaction, owned, LABF} from './state.js';
import {step, SIMF} from './sim.js';
import {initGalaxy, buildGalaxy, renderGalaxy, setGalaxyVisible, focusOn, GX} from './galaxy.js';
import {initPlanet, renderPlanet, PV} from './planet.js';
import {SV, renderSite} from './siteview.js';
import {UI, NET, renderAll, initStart, initNetStart, goPlanet, catchupSummary} from './ui.js';
import {initPWA} from './pwa.js';

const $ = s => document.querySelector(s);
let lastT = performance.now(), uiT = 0, saveT = 0, srvT = 20, acc = 0, pollT = 3;

// ---------- sauvegarde côté serveur (si le jeu est servi par le serveur Node) ----------
const API = window.CR_BACKEND ? 'api' : null;
function token() {
  const q = new URLSearchParams(location.search).get('code');
  try { if (q) localStorage.setItem('cr-token', q); let t = localStorage.getItem('cr-token'); if (!t) { t = Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8); localStorage.setItem('cr-token', t); } return t; } catch (e) { return q || 'invite'; }
}
export const SYNC = {code: API ? token() : null, ok: null};
window.CR_SYNC = SYNC;
async function serverLoad() {
  if (!API) return null;
  try { const r = await fetch(`${API}/save/${SYNC.code}`); SYNC.ok = r.ok || r.status === 404; if (!r.ok) return null; const j = await r.json(); return j && j.data ? JSON.parse(j.data) : null; } catch (e) { SYNC.ok = false; return null; }
}
function serverSave(beacon) {
  const G = st.G; if (!API || !G || !G.started || LABF.on) return;
  const body = JSON.stringify({savedAt: G.savedAt, data: JSON.stringify(G)});
  if (beacon && navigator.sendBeacon) { navigator.sendBeacon(`${API}/save/${SYNC.code}`, new Blob([body], {type: 'application/json'})); return; }
  fetch(`${API}/save/${SYNC.code}`, {method: 'POST', headers: {'content-type': 'application/json'}, body}).then(r => { SYNC.ok = r.ok; }).catch(() => { SYNC.ok = false; });
}

function loop(now) {
  try {
  const dt = Math.min(.25, (now - lastT) / 1000); lastT = now;
  const G = st.G;
  if (G && G.started && !UI.catching) {
    acc += dt * G.speed;
    while (acc > 0) { const d = Math.min(5, acc); step(d); acc -= d; }
    if (NET.on) { if (G.tut !== net.tut) { net.tut = G.tut; try { localStorage.setItem('cr-tut-' + net.u, G.tut); } catch (e) {} } }
    else { saveT -= dt; if (saveT <= 0) { saveT = 10; save(); }
    srvT -= dt; if (srvT <= 0) { srvT = 30; serverSave(); } }
  }
  adaptQuality(dt);
  if (SV.open) renderSite(dt); else if (UI.view === 'map' || GX.visible) renderGalaxy(dt); if (UI.view !== 'map') renderPlanet(dt); // pendant la plongée, la galaxie continue d'être rendue par-dessus
  if (G) { uiT -= dt; if (uiT <= 0) { uiT = .35; renderAll(); } }
  } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}

// ---------- mode en ligne : univers partagé simulé par le serveur ----------
const net = {u: null, tut: 0, pending: null, sig: '', busy: false};
async function fetchState() {
  const r = await fetch(`api/u/${net.u}/state?token=${encodeURIComponent(SYNC.code)}`);
  if (!r.ok) throw new Error(r.status === 404 ? 'Univers introuvable' : 'Serveur injoignable');
  return r.json();
}
function ownSig(G) { let s = ''; for (const p of G.planets) if (p.owner) s += p.id + p.owner; return s; }
function applySnapshot(j) {
  const G = j.G, old = st.G;
  G.started = true; G.tut = net.tut;
  if (!j.meta.joined && net.pending) G.factions.me = net.pending;
  const sg = ownSig(G); G.dirty = !old || sg !== net.sig; net.sig = sg;
  st.G = G; NET.uni = j.meta;
  return G;
}
// rapport d'absence en ligne : on retient où en était le joueur à sa dernière visite
function markSeen() { const me = F('me'); if (!me || !me.joined) return; try { localStorage.setItem('cr-seen-' + net.u, JSON.stringify({t: st.G.t, res: me.res, n: owned('me').length, pop: owned('me').reduce((a, p) => a + p.pop, 0)})); } catch (e) {} }
async function poll() {
  if (net.busy) return; net.busy = true;
  try { applySnapshot(await fetchState()); markSeen(); } catch (e) {} finally { net.busy = false; }
}
async function post(path, body) {
  try {
    const r = await fetch(`api/u/${net.u}/${path}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({token: SYNC.code, ...body})});
    const j = await r.json().catch(() => ({})); pollT = .3;
    return j.err || (r.ok ? null : 'Le serveur a refusé l’action.');
  } catch (e) { return 'Serveur injoignable.'; }
}
async function netBoot(u) {
  net.u = u; SIMF.ai = false; NET.on = true;
  setInterval(() => { pollT -= .5; if (pollT <= 0) { pollT = 3; poll(); } }, 500);
  try { net.tut = +(localStorage.getItem('cr-tut-' + u) ?? 0); } catch (e) {}
  NET.send = (type, a) => post('act', {type, a});
  NET.join = async pid => {
    const f = net.pending; let pseudo = ''; try { pseudo = localStorage.getItem('cr-pseudo') || ''; } catch (e) {}
    const err = await post('join', {pid, name: f.name, color: f.color, doc: f.doc, pseudo, emb: f.emb}); if (err) return err;
    net.pending = null; applySnapshot(await fetchState()); return null;
  };
  let j; try { j = await fetchState(); } catch (e) { document.querySelector('.tag').textContent = e.message + '. Vérifiez le lien.'; return; }
  applySnapshot(j); buildGalaxy();
  const me = F('me');
  if (j.meta.joined && me && (me.joined || me.exile)) {
    document.getElementById('start').hidden = true;
    document.documentElement.style.setProperty('--me', me.color);
    if (me.capital != null && me.joined) goPlanet(me.capital); else renderAll(true);
    let before = null; try { before = JSON.parse(localStorage.getItem('cr-seen-' + u) || 'null'); } catch (e) {}
    if (before && me.joined && st.G.t - before.t > 600 * st.G.speed) catchupSummary(before);
    markSeen();
    return;
  }
  initNetStart(j.meta, setup => { net.pending = Object.assign(newFaction('me', setup.name, setup.color, false, setup.doc), {joined: false, emb: setup.emb}); st.G.factions.me = net.pending; });
}

// rattrapage du temps écoulé depuis la dernière visite (plafonné à 24 h réelles)
async function catchUp() {
  const G = st.G, missedReal = Math.min(24 * H, Math.max(0, (Date.now() - G.savedAt) / 1000));
  const game = missedReal * G.speed; if (game < 30) return;
  UI.catching = true; const box = $('#catch'); box.hidden = false;
  const me = F('me'), before = {t: G.t, res: {...me.res}, n: owned('me').length, pop: owned('me').reduce((a, p) => a + p.pop, 0)};
  const dt = Math.max(5, game / 12000); let done = 0;
  while (done < game) {
    const end = performance.now() + 30;
    while (done < game && performance.now() < end) { const d = Math.min(dt, game - done); step(d); done += d; }
    $('#catchbar').style.width = (done / game * 100).toFixed(1) + '%';
    await new Promise(r => setTimeout(r, 0));
  }
  box.hidden = true; UI.catching = false; touchOwnership(); save();
  catchupSummary(before);
}

async function boot() {
  if (!window.THREE || !THREE.OrbitControls || !window.d3) {
    $('#go').disabled = true; $('.tag').textContent = 'Impossible de charger le moteur 3D. Vérifiez votre connexion puis rechargez la page.'; return;
  }
  initGalaxy($('#c')); initPlanet($('#pc')); setGalaxyVisible(true);
  if (!API) { const h = document.querySelector('.home'); if (h) h.remove(); }
  initPWA('game');
  let uni = new URLSearchParams(location.search).get('u');
  // lancée depuis l'icône de l'appli : on reprend le dernier univers joué
  if (!uni && new URLSearchParams(location.search).get('app') && API) { try { uni = localStorage.getItem('cr-last-u'); } catch (e) {} if (uni) history.replaceState(null, '', 'play.html?u=' + encodeURIComponent(uni)); }
  if (uni) try { localStorage.setItem('cr-last-u', uni); } catch (e) {}
  if (API && uni) { requestAnimationFrame(loop); await netBoot(uni); return; }
  // page labo : univers jetable pour regarder tourner les vues et les batailles
  const lab = () => import('./lab.js').then(m => m.bootLab());
  if (/[?&#]lab/.test(location.search + location.hash)) { requestAnimationFrame(loop); lab(); return; }
  $('#labgo').addEventListener('click', lab);
  const local = loadSave(), remote = await serverLoad();
  const saved = [local, remote].filter(x => x && x.v === 3 && x.started).sort((a, b) => b.savedAt - a.savedAt)[0] || null;
  initStart(!!saved, async () => {
    st.G = saved; $('#start').hidden = true;
    document.documentElement.style.setProperty('--me', F('me').color);
    buildGalaxy(); touchOwnership();
    await catchUp();
    const me = F('me');
    if (me.capital != null) goPlanet(me.capital); else renderAll(true);
  });
  addEventListener('beforeunload', () => { save(); serverSave(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); serverSave(true); } else if (st.G && st.G.started && !UI.catching) { catchUp(); } });
  requestAnimationFrame(loop);
}
// qualité : la résolution de rendu suit le réglage choisi (Économie, Équilibrée, Splendeur) ; à l'intérieur de ses bornes,
// elle baisse si l'image ne suit pas et remonte quand tout va bien
const QUAL = window.CR_QUAL = {dpr: 1, max: 1, min: .75, acc: 0, n: 0};
function qualBounds() {
  const q = Q(), dev = window.devicePixelRatio || 1;
  QUAL.max = SET.quality === 'high' ? Math.min(q.dprMax, Math.max(1.5, dev)) : Math.min(q.dprMax, Math.max(q.dprMin, dev));
  QUAL.min = Math.min(q.dprMin, QUAL.max); QUAL.dpr = QUAL.max; QUAL.acc = QUAL.n = 0;
}
qualBounds();
addEventListener('cr-quality', () => { qualBounds(); dispatchEvent(new Event('resize')); });
function adaptQuality(dt) {
  if (dt <= 0 || dt > .5) return; QUAL.acc += dt; QUAL.n++;
  if (QUAL.acc < 2.5) return; const fps = QUAL.n / QUAL.acc; QUAL.acc = 0; QUAL.n = 0; const old = QUAL.dpr;
  if (fps < 40 && QUAL.dpr > QUAL.min) QUAL.dpr = Math.max(QUAL.min, QUAL.dpr - .25); else if (fps > 57 && QUAL.dpr < QUAL.max) QUAL.dpr = Math.min(QUAL.max, QUAL.dpr + .25);
  if (QUAL.dpr !== old) dispatchEvent(new Event('resize'));
}
boot();
window.__CR = {st, step};
import("./planet.js").then(m => { window.__CR.openPlanet = m.openPlanet; }); import("./sim.js").then(m => { window.__CR.dispatch = m.dispatch; }); import("./terrain.js").then(m => { window.__CR.look = m.planetLook; });
