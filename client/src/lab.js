// ===== Labo des visuels : univers jetable pour regarder tourner chaque vue et chaque bataille =====
// play.html?lab (ou ?lab=z3 pour ouvrir directement une scène). Rien n'est sauvegardé.
import {st, F, P, SY, Z, zero, shipCount, LABF, generate, newFaction, startCandidates, touchOwnership, popMax} from './state.js';
import {ZT, PCOLORS, BATTLE, BLD, TUR} from './data.js';
import {presim, joinPlayer, labBattle, labClear, zoneMult, GOALS, step, dispatch} from './sim.js';
import {buildGalaxy, setGalaxyVisible, focusOn, GX} from './galaxy.js';
import {UI, goPlanet, goMap, renderAll, showReport} from './ui.js';
import {openSite, closeSite, SV, FAKE} from './siteview.js';

const $ = s => document.querySelector(s);
const G = () => st.G;
const L = {scene: null, size: 1, speed: 3, loop: true, fight: true, day: false, pid: null, sid: null, again: 0, B: null};

// forces engagées selon la taille choisie
const SIZES = [
  {n: 'Escarmouche', A: {chs: 14, fre: 5}, D: {ships: {chs: 8, fre: 3}, tur: 2, sh: 0, def: 0}, zm: .8},
  {n: 'Bataille', A: {chs: 45, fre: 18, cro: 6}, D: {ships: {chs: 25, fre: 10, cro: 2}, tur: 4, sh: 300, def: 1}, zm: 1.3},
  {n: 'Choc des titans', A: {chs: 120, fre: 50, cro: 20, cui: 6}, D: {ships: {chs: 70, fre: 30, cro: 10, cui: 3}, tur: 10, sh: 800, def: 2}, zm: 2.2}
];
const SPEEDS = [[0, 'Pause'], [1, '×1'], [3, '×3'], [10, '×10']];

// ---------- choix des cibles ----------
const ai = () => Object.values(G().factions).filter(f => f.ai && f.joined && !f.dead && f.capital != null);
const bsum = p => Object.values(p.b).reduce((a, v) => a + v, 0);
function enemyPlanet() {
  if (L.pid != null) { const p = P(L.pid); if (p.owner && p.owner !== 'me') return p; }
  const c = G().planets.filter(p => p.owner && p.owner !== 'me' && p.type !== 'gaz' && p.type !== 'ast' && p.pop > .5).sort((a, b) => bsum(b) - bsum(a));
  const p = c.find(x => F(x.owner).capital !== x.id) || c[0]; L.pid = p.id; return p;
}
function enemyStation(d) {
  const g = G(); let s = L.sid != null ? SY(L.sid) : null;
  if (!s) { const mine = new Set(g.planets.filter(p => p.owner === 'me').map(p => p.sys)); s = g.systems.find(x => !mine.has(x.id) && !x.sta && x.planets.length) || g.systems[1]; L.sid = s.id; }
  const X = ai()[0];
  s.sta = {o: X.id, n: d.tur + 2, ht: g.t, tax: .2, ships: Object.assign(zero(), d.ships)};
  touchOwnership(); return s;
}
const zoneOf = t => G().zones.find(z => z.tier === t);
function freshZone(t) { const z = zoneOf(t); z.guards = Object.assign(zero(), ZT[t - 1].g); z.cd = 0; return z; }
// une flotte assez forte pour battre les gardiens, en y mettant le temps
function zoneFleet(z) {
  const m = zoneMult(z) * 1.35 * SIZES[L.size].zm, A = zero();
  for (const k in z.guards) if (z.guards[k]) A[k] = Math.ceil(z.guards[k] * m);
  A.chs += Math.ceil(6 * z.tier * SIZES[L.size].zm); return A;
}

// ---------- scènes ----------
function toMap(o, dist) { closeSite(); if (UI.view !== 'map') goMap(); GX.sel = o; focusOn(o, dist); renderAll(true); }
function toPlanet(pid) { closeSite(); goPlanet(pid); }
function planetBattle(view) {
  labClear(); const p = enemyPlanet(), d = SIZES[L.size].D;
  Object.assign(p.ships, zero(), d.ships); p.tur = d.tur; p.shield = d.sh; if (d.def) p.b.def = d.def; else delete p.b.def; p.pop = Math.max(p.pop, 2);
  L.B = labBattle('me', 'p', p.id, SIZES[L.size].A);
  if (view === 'map') toMap({k: 'p', id: p.id}, 70); else toPlanet(p.id);
}
function stationScene(view) {
  labClear(); const d = SIZES[L.size].D, s = enemyStation(d);
  L.B = L.fight ? labBattle('me', 's', s.id, SIZES[L.size].A) : null;
  if (view === 'map') toMap({k: 's', id: s.id}, 70); else { GX.sel = {k: 's', id: s.id}; openSite('s', s.id); }
}
function zoneScene(t, view) {
  labClear(); const z = freshZone(t);
  L.B = L.fight ? labBattle('me', 'z', z.id, zoneFleet(z)) : null;
  if (view === 'map') toMap({k: 'z', id: z.id}, 70); else { GX.sel = {k: 'z', id: z.id}; openSite('z', z.id); }
}
function capital() {
  labClear(); const c = ai().map(f => P(f.capital)).sort((a, b) => bsum(b) - bsum(a))[0];
  toPlanet(c.id);
}

// ---------- scénarios de défense et de développement ----------
const myCap = () => P(F('me').capital);
const foe = () => ai()[0];
function atWarWith(X) { const me = F('me'); me.rel[X.id] = 'guerre'; X.rel.me = 'guerre'; }
// la capitale à un stade donné : bâtiments, population, réserves
function develop(lv) {
  const p = myCap(), me = F('me');
  for (const k in BLD) if (k !== 'cha' || lv > 3) p.b[k] = k === 'gov' ? Math.min(lv, 9) : lv;
  p.pop = popMax(p) * .95; p.vit = 100; p.born = Math.min(p.born || 0, G().t - 60 * 86400); p.tur = Math.min(TUR.max(p), lv); for (const k of ['M', 'E', 'C']) me.res[k] = 1e6;
  touchOwnership(); return p;
}
function defend(kind) {
  labClear(); const p = myCap(), X = foe(); atWarWith(X);
  Object.assign(p.ships, zero()); p.shield = 0;
  if (kind === 'tur') { p.tur = 6; p.turL = 1; }
  if (kind === 'big') { p.tur = 8; p.turL = 2; p.b.def = 2; p.shield = 600; Object.assign(p.ships, {chs: 30, fre: 12, cro: 3}); }
  const A = kind === 'big' ? {chs: 90, fre: 35, cro: 12, cui: 4} : {chs: 10, fre: 3};
  L.B = labBattle(X.id, 'p', p.id, A); return p;
}
// une flotte ennemie part vers notre capitale depuis l'extérieur de notre zone de surveillance
function incoming() {
  labClear(); const g = G(), p = myCap(), s = SY(p.sys), X = foe(); atWarWith(X); Object.assign(p.ships, zero()); p.tur = 4; p.turL = 1;
  const xs = SY(P(X.capital).sys), dx = xs.x - s.x, dz = xs.z - s.z, d = Math.hypot(dx, dz) || 1, far = 190;
  const fl = {id: g.nid++, owner: X.id, ships: Object.assign(zero(), {chs: 12, fre: 4}), home: X.capital, mis: 'atk', tk: 'p', tid: p.id, sx: s.x + dx / d * far, sy: 0, sz: s.z + dz / d * far, ex: s.x, ey: s.y || 0, ez: s.z, t: 0, T: 50 * g.speed, lab: 1};
  g.fleets.push(fl); L.watch = fl.id; L.B = null;
  toMap({k: 's', id: s.id}, 330);
}
// une flotte quitte la capitale (au bout de quelques secondes, pour voir les vaisseaux au repos d'abord)
const neighbour = () => { const g = G(), s = SY(myCap().sys); return g.systems.filter(x => x.id !== s.id).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; };
function departScene(view) {
  labClear(); const p = myCap(); Object.assign(p.ships, zero(), {chs: 8, fre: 4, cro: 2});
  if (view === 'map') toMap({k: 'p', id: p.id}, 34); else toPlanet(p.id);
  L.pending = {at: performance.now() + (view === 'map' ? 4500 : 6000), fn: () => { const e = dispatch('me', 'launch', {from: p.id, tk: 's', tid: neighbour().id, mis: 'pos', ships: {chs: 5, fre: 3, cro: 1}}); const fl = G().fleets[G().fleets.length - 1]; if (!e && fl) { fl.lab = 1; if (view === 'map') GX.sel = {k: 'f', id: fl.id}; } }};
}
// une flotte rentre à la capitale depuis un système voisin
function returnScene() {
  labClear(); const g = G(), p = myCap(), s = SY(p.sys), n = neighbour(); Object.assign(p.ships, zero(), {chs: 3});
  g.fleets.push({id: g.nid++, owner: 'me', ships: Object.assign(zero(), {chs: 5, fre: 3, cro: 1}), home: p.id, mis: 'move', tk: 'p', tid: p.id, sx: n.x, sy: n.y || 0, sz: n.z, ex: s.x, ey: s.y || 0, ez: s.z, t: 0, T: 8 * g.speed, lab: 1});
  toPlanet(p.id);
}
const SCENES = [
  {g: 'Outils', id: 'atelier', n: 'Atelier des modèles', d: 'Orienter et mettre à l’échelle chaque modèle 3D', run: () => { labClear(); const back = L.prev || 'galaxie'; import('./atelier.js').then(m => { if (!document.getElementById('atlcss')) { const c = document.createElement('style'); c.id = 'atlcss'; c.textContent = m.ATELIER_CSS; document.head.appendChild(c); } m.openAtelier(() => run(back)); }); }},
  {g: 'Vues', id: 'galaxie', n: 'Galaxie entière', run: () => { labClear(); closeSite(); if (UI.view !== 'map') goMap(); GX.sel = null; focusOn({k: 's', id: 0}, 900); const R = window.__CRG; if (R) R.focus.t.set(0, 0, 0); renderAll(true); }},
  {g: 'Vues', id: 'capitale', n: 'Capitale développée', d: 'Villes, champs, habitants, lampadaires', run: capital},
  {g: 'Vues', id: 'colonie', n: 'Ma jeune colonie', d: 'Le village de départ', run: () => { labClear(); toPlanet(F('me').capital); }},
  {g: 'Vues', id: 'repos', n: 'Flotte au repos', d: 'Vos vaisseaux en attente autour de la capitale : orbites, atterrissages, décollages', run: () => { labClear(); const p = myCap(); Object.assign(p.ships, zero(), {chs: 6, fre: 4, cro: 2, cui: 1}); toPlanet(p.id); }},
  {g: 'Flottes en mouvement', id: 'depart-pl', n: 'Départ, vue planète', d: 'Une partie de la flotte au repos part vers un système voisin', run: () => departScene('planet')},
  {g: 'Flottes en mouvement', id: 'depart-gx', n: 'Départ, sur la carte', d: 'La flotte décolle de son orbite et prend sa route à sa vraie vitesse', run: () => departScene('map')},
  {g: 'Flottes en mouvement', id: 'retour', n: 'Retour d’une flotte, vue planète', d: 'Une flotte rentre : ses vaisseaux arrivent de loin et se mettent en orbite', run: returnScene},
  {g: 'Vues', id: 'ville', n: 'Grande ville', d: 'Votre capitale très développée : tous les bâtiments haut niveau, pleine de monde', run: () => { labClear(); develop(12); toPlanet(F('me').capital); }},
  {g: 'Vues', id: 'ville-moy', n: 'Ville moyenne', d: 'Votre capitale à mi-parcours', run: () => { labClear(); develop(5); toPlanet(F('me').capital); }},
  {g: 'Défense de votre planète', id: 'detect', n: 'Une flotte ennemie approche', d: 'Elle part hors de votre zone de surveillance : regardez-la apparaître en y entrant, puis attaquer', bat: 1, run: incoming},
  {g: 'Défense de votre planète', id: 'tourelles', n: 'Petite attaque, tourelles seules', d: 'Aucun vaisseau pour défendre : seules les tourelles tirent', bat: 1, run: () => { defend('tur'); toPlanet(F('me').capital); }},
  {g: 'Défense de votre planète', id: 'repousse', n: 'Attaque déjà repoussée', d: 'La bataille s’est jouée pendant votre absence : le rapport vous attend', run: () => { const p = defend('tur'); const B = L.B; for (let i = 0; i < 400 && B && !B.end; i++) step(10); L.B = null; toPlanet(p.id); setTimeout(() => B && showReport(B.id), 1500); }},
  {g: 'Défense de votre planète', id: 'gros', n: 'Grand assaut contre vos défenses', d: 'Flotte, tourelles, Défense orbitale et bouclier contre une armada', bat: 1, run: () => { defend('big'); toPlanet(F('me').capital); }},
  {g: 'Bataille planétaire', id: 'renforts', n: 'Avec renforts en cours de route', d: 'Une deuxième flotte rejoint la bataille à la 2e manche', bat: 1, run: () => { planetBattle('map'); L.reinf = 1; }},
  {g: 'Bataille planétaire', id: 'epilogue', n: 'Victoire rapide : regroupement et départ', d: 'Pour regarder la fin : explosions, ralenti, formation, retour avec le butin', bat: 1, run: () => { labClear(); const z = freshZone(1); L.B = labBattle('me', 'z', z.id, {chs: 40, fre: 14, cro: 4}); GX.sel = {k: 'z', id: z.id}; openSite('z', z.id); }},
  {g: 'Bataille planétaire', id: 'pl-carte', n: 'Sur la carte', bat: 1, run: () => planetBattle('map')},
  {g: 'Bataille planétaire', id: 'pl-vue', n: 'Vue planète', bat: 1, run: () => planetBattle('planet')},
  {g: 'Station de supervision', id: 'st-carte', n: 'Sur la carte', bat: 1, run: () => stationScene('map')},
  {g: 'Station de supervision', id: 'st-vue', n: 'Vue rapprochée', bat: 1, run: () => stationScene('site')},
  ...ZT.map(z => ({g: 'Zones PvE, vue rapprochée', id: 'z' + z.tier, n: `${z.tier}. ${z.n}`, bat: 1, run: () => zoneScene(z.tier, 'site')})),
  {g: 'Zones PvE, vue rapprochée', id: 'z-carte', n: 'Expédition sur la carte', bat: 1, run: () => zoneScene(2, 'map')}
];

function run(id) {
  const sc = SCENES.find(s => s.id === id) || SCENES[4]; if (L.scene && L.scene.id !== 'atelier') L.prev = L.scene.id;
  L.scene = sc; L.B = null; L.again = 0; L.watch = null; L.reinf = 0; L.pending = null; G().speed = L.speed;
  try { sc.run(); } catch (e) { console.error(e); }
  try { history.replaceState(null, '', location.pathname + '?lab=' + sc.id); } catch (e) {}
  panel();
  if (matchMedia('(max-width: 900px)').matches) $('#lab').classList.add('min');
}

// ---------- panneau ----------
function panel() {
  let el = $('#lab');
  if (!el) {
    el = document.createElement('div'); el.id = 'lab'; document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-l]'); if (!b) return; const [k, v] = b.dataset.l.split(':');
      if (k === 'sc') run(v);
      else if (k === 'size') { L.size = +v; if (L.scene.bat) run(L.scene.id); else panel(); }
      else if (k === 'spd') { L.speed = +v; G().speed = L.speed; panel(); }
      else if (k === 'loop') { L.loop = !L.loop; panel(); }
      else if (k === 'fight') { L.fight = !L.fight; run(L.scene.id); }
      else if (k === 'day') { L.day = !L.day; panel(); }
      else if (k === 'again') run(L.scene.id);
      else if (k === 'min') el.classList.toggle('min');
    });
  }
  let html = `<button class="lab-pill" data-l="min">Labo</button><div class="lab-body"><div class="lab-h"><b>Labo des visuels</b><button class="lab-x" data-l="min" aria-label="Réduire">–</button></div>`, grp = '';
  html += `<div class="lab-st" id="labst"></div><button class="btn lab-again" data-l="again">Relancer la scène</button>`;
  html += `<div class="lab-row"><span>Forces</span>${SIZES.map((z, i) => `<button class="${L.size === i ? 'on' : ''}" data-l="size:${i}">${z.n}</button>`).join('')}</div>`;
  html += `<div class="lab-row"><span>Temps</span>${SPEEDS.map(([v, n]) => `<button class="${L.speed === v ? 'on' : ''}" data-l="spd:${v}">${n}</button>`).join('')}</div>`;
  html += `<div class="lab-row"><button class="${L.fight ? 'on' : ''}" data-l="fight">Avec combat</button><button class="${L.loop ? 'on' : ''}" data-l="loop">Relancer à la fin</button><button class="${L.day ? 'on' : ''}" data-l="day">Jour et nuit accélérés</button></div>`;
  html += '<div class="lab-list">';
  for (const s of SCENES) {
    if (s.g !== grp) { grp = s.g; html += `<div class="lab-g">${grp}</div>`; }
    html += `<button class="lab-s${L.scene === s ? ' on' : ''}" data-l="sc:${s.id}"${s.d ? ` title="${s.d}"` : ''}>${s.n}</button>`;
  }
  html += '</div>';
  html += `<div class="lab-note">Modèles simulés en attendant les vrais : ${Object.values(FAKE).map(x => x.replace(/ \(.*\)$/, '')).join(', ')}, vaisseaux en bataille (cônes).</div></div>`;
  const min = el.classList.contains('min'); el.innerHTML = html; el.classList.toggle('min', min);
  status();
}
const PH = {approach: 'Approche en cercle', fight: 'Combat', bomb: 'Coup de grâce', loot: 'Fouille', end: 'Terminée'};
const HOW = {won: 'victoire', lost: 'flotte anéantie', retreat: 'repli', stall: 'combat rompu', gone: 'flotte partie', order: 'rappel'};
function status() {
  const el = $('#labst'); if (!el) return; const g = G(), B = L.B;
  if (L.watch != null) { const fl = g.fleets.find(f => f.id === L.watch); if (fl) { el.innerHTML = `<b>Flotte ennemie en route</b><br>Arrivée dans ${Math.ceil((fl.T - fl.t) / (g.speed || 1))} s. Elle n’apparaît qu’en entrant dans votre zone de surveillance.`; return; } }
  if (!L.scene || !L.scene.bat || !B) { el.textContent = L.scene && L.scene.bat ? 'Sans combat.' : 'Vue libre : faites tourner la caméra.'; return; }
  const live = (g.battles || []).includes(B);
  if (B.end || !live) { el.innerHTML = `Bataille terminée : ${HOW[B.how] || 'fin'} en ${B.round} manches.${L.loop ? ' Nouvelle bataille dans un instant…' : ''}`; return; }
  const next = g.speed ? Math.max(0, (B.next - g.t) / g.speed) : 0, A = B.fl.map(id => g.fleets.find(f => f.id === id)).filter(Boolean).reduce((a, f) => a + shipCount(f.ships), 0);
  el.innerHTML = `<b>${PH[B.phase] || B.phase}</b>${B.round ? `, manche ${B.round}` : ''}<br>${B.att === 'me' ? 'Vos vaisseaux' : 'Assaillants'} : ${A}<br>${g.speed ? `Prochaine manche dans ${Math.ceil(next)} s` : 'En pause'} (une manche = ${BATTLE.round} s de jeu)`;
}
setInterval(() => {
  if (!LABF.on || !L.scene) return; status();
  const me = F('me'); for (const k of ['M', 'E', 'C']) me.res[k] = Math.max(me.res[k], 1e6); // l'entretien des grosses flottes ne doit rien casser
  const B = L.B, g = G();
  if (L.pending && performance.now() > L.pending.at) { const f = L.pending.fn; L.pending = null; f(); }
  if (L.reinf === 1 && B && B.round >= 2 && !B.end) { L.reinf = 2; labBattle('me', 'p', B.pid, {chs: 20, fre: 8, cro: 3}); }
  if (L.watch != null) { const fl = g.fleets.find(f => f.id === L.watch); if (fl && fl.bat) { L.B = (g.battles || []).find(x => x.id === fl.bat) || null; if (L.B) L.B.lab = 1; L.watch = null; } else if (!fl && !L.B) { const bb = (g.battles || []).find(x => x.pid === F('me').capital && !x.end); if (bb) { L.B = bb; bb.lab = 1; } } }
  if (L.loop && !UI.modalOpen && L.scene.bat && B && (B.end || !(g.battles || []).includes(B))) { L.again += .5; if (L.again >= 10) run(L.scene.id); } // on laisse l'épilogue se jouer
}, 500);
let lastF = performance.now();
(function dayLoop(now) { const dt = Math.min(.1, (now - lastF) / 1000); lastF = now; if (L.day) window.__CR_TOFS = (window.__CR_TOFS || 0) + dt * 7; requestAnimationFrame(dayLoop); })(lastF);

const CSS = `
#lab{position:fixed;top:74px;left:10px;width:258px;z-index:60;font:13px/1.35 var(--font,system-ui);color:#dfe6f5}
#lab .lab-body{background:rgba(9,13,26,.9);border:1px solid rgba(160,185,255,.16);border-radius:14px;padding:10px 10px 12px;max-height:calc(100vh - 96px);overflow-y:auto;backdrop-filter:blur(8px)}
#lab .lab-pill{display:none;padding:7px 14px;border-radius:20px;background:rgba(9,13,26,.9);border:1px solid rgba(160,185,255,.25);color:#dfe6f5;font:inherit;cursor:pointer}
#lab.min .lab-body{display:none}#lab.min .lab-pill{display:block}
#lab .lab-h{display:flex;justify-content:space-between;align-items:center;margin:0 2px 6px}
#lab .lab-x{background:none;border:0;color:#9fb0d0;font-size:18px;cursor:pointer;padding:0 6px}
#lab .lab-g{color:#8592ad;font-size:12px;margin:10px 4px 4px}
#lab .lab-s{display:block;width:100%;text-align:left;background:none;border:0;border-radius:8px;color:#dfe6f5;font:inherit;padding:6px 8px;cursor:pointer}
#lab .lab-s:hover{background:rgba(255,255,255,.06)}#lab .lab-s.on{background:color-mix(in srgb,var(--me,#5ab0ff) 26%,transparent);color:#fff}
#lab .lab-row{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:4px 2px}
#lab .lab-row span{color:#8592ad;width:52px}
#lab .lab-row button{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:7px;color:#c9d3e8;font:inherit;font-size:12px;padding:4px 7px;cursor:pointer}
#lab .lab-row button.on{border-color:var(--me,#5ab0ff);color:#fff;background:color-mix(in srgb,var(--me,#5ab0ff) 22%,transparent)}
#lab .lab-st{margin:10px 2px 8px;padding:8px;border-radius:8px;background:rgba(255,255,255,.04);min-height:52px;font-size:12px}
#lab .lab-again{width:100%}
#lab .lab-note{color:#76819a;font-size:11px;margin:8px 2px 0}
#lab button:focus-visible{outline:2px solid var(--me,#5ab0ff);outline-offset:1px}
body.lab #tuto,body.lab #emtxt,body.lab .tutpill,body.lab #protT{display:none!important}
@media (max-width:900px){#lab{top:calc(var(--toph,56px) + 6px);left:6px;width:min(300px,calc(100vw - 12px))}#lab .lab-body{max-height:55vh}}
`;

export async function bootLab() {
  LABF.on = true; document.body.classList.add('lab');
  const go = $('#go'); if (go) { go.disabled = true; go.textContent = 'Préparation du labo…'; }
  await new Promise(r => setTimeout(r, 30));
  generate(3, 'small');
  const g = G(); g.factions.me = newFaction('me', 'Labo', PCOLORS[0], false, 'ind'); g.factions.me.joined = false;
  presim();
  // une zone de chaque niveau, même celles qui n'apparaissent qu'en cours de partie
  for (const zt of ZT) if (!zoneOf(zt.tier)) { const a = Math.random() * 6.283, r = 60 + 20 * zt.tier; g.zones.push({id: g.zones.length, tier: zt.tier, name: zt.n, x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, r, guards: Object.assign(zero(), zt.g), cd: 0, sc: {}, hitT: 0}); }
  joinPlayer('me', startCandidates()[0]);
  const me = F('me'); Object.assign(me.tech, {pro: 30, arm: 4, bli: 3}); P(me.capital).b.ars = 3; me.protD = 0; g.tut = -1; me.goals = Object.fromEntries(GOALS.map(x => [x.id, 1])); // pas de fenêtres d'objectifs
  g.speed = L.speed;
  for (const f of ai()) { (me.met = me.met || {})[f.id] = g.t; (f.met = f.met || {}).me = g.t; }
  window.__CR_NOANIM = 1;
  const st_ = document.createElement('style'); st_.textContent = CSS; document.head.appendChild(st_);
  $('#start').hidden = true; UI.mode = 'play'; document.documentElement.style.setProperty('--me', me.color);
  buildGalaxy(); setGalaxyVisible(true); g.dirty = true; renderAll(true);
  const want = (new URLSearchParams(location.search).get('lab') || '').trim();
  run(SCENES.some(s => s.id === want) ? want : 'pl-carte');
}
