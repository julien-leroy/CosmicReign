import {planetLook, FEATS, speciesOf, wealthOf} from './terrain.js';
import {SET, QUALS, saveSettings} from './settings.js';
// ===== Interface : barre du haut, panneaux, tiroirs, départ, tutoriel =====
import {BATTLE} from './data.js';
import {RES, RN, PT, STARS, BLD, BORDER, PROJ, TECH, SHIP, SK, MIL, ZT, ARTS, DOCS, SPEEDS, PCOLORS, GSIZES, TUR, MINE_UP, APROJ, STATION, MIS_N, COLONY, VASSAL, EMBLEMS} from './data.js';
import {st, H, F, P, SY, Z, majors, owned, zero, shipCount, milPow, planetRates, popMax, workers, habOf, qSlots, waitCap, bCost, bTime, bReq, projReq,
  techCap, techCost, techTime, shipCost, shipReq, canPay, range, colonyCap, bioOk, esc, fmt, dur, d3, clamp, bus, log, save, wipeSave,
  generate, newFaction, startCandidates, hpM, atkM, ecoCap, ecoLoad, depF, vitProd, stamNow, stamMax, resMult, ECO, art, depSites, foodOf, startWhy, startRisk, worldOpen, freeWorlds, stamMs, allyProj, embOf} from './state.js';
import {startBuild, cancelBuild, startProj, startResearch, queueShips, launch, travelTime, inRange, maxShield, zonePower, defPower, zoneMult,
  rel, atWar, powerOf, protectedMe, presim, joinPlayer, fleetPos, fleetSpeed, capCost, CAP_CD, dispatch, OFFER, score, fleetCargo, fleetStam, fleetStamMax, turretStats, GOALS, openRaids, canJoinRaid, raidWindow, atkWait,
  fleetVisible, zoneAt, supOf, supCheck, stationCap, stationsOf, interceptWhy, stationTargets, stationETA, stationReach, staAtkWhy, rebelWait, missileWhy, missileDmg, missileRange, metF, protLeft, battleAt, battleOf, battleVisible, battleFor, battleShown, bName, canAutoRetreat} from './sim.js';
import {goFullscreen} from './pwa.js';
import {SV, openSite, closeSite} from './siteview.js';
import {GX, focusOn, setGalaxyVisible, buildGalaxy, camDist, fxAt, saveCam, restoreCam, diveTo, vignette, riseFrom, planetOnMap, iconImg, ranking} from './galaxy.js';
import {PV, openPlanet, closePlanet, planetView, focusBuilding, planetIntro, planetCenter} from './planet.js';
import {tunnel} from './tunnel.js';
import {sfx, setMusic, combat, setVolume, previewVolume, vol} from './audio.js';

const $ = s => document.querySelector(s);
// mode en ligne : branché par main.js quand le jeu est servi par un serveur Cosmic Reign
export const NET = {on: false, send: null, join: null, uni: null};
export function doAction(type, a) {
  const r = dispatch('me', type, a);          // effet immédiat (prédiction locale)
  if (typeof r === 'string') sfx('deny', 150);
  else if (['build', 'ships', 'research', 'mineup'].includes(type)) sfx('build', 120);
  else if (['launch', 'fgo'].includes(type)) sfx(type === 'launch' && a.mis === 'sup' ? 'build' : 'launch', 300);
  else if (type === 'mine' || type === 'fmine') sfx('mine', 60);
  else if (type === 'dip' && a.v === 'rebel') { sfx('rage'); combat(600); }
  if (NET.on) NET.send(type, a).then(err => { if (err && (r == null || typeof r === 'object')) toast(err); });
  return r;
}
export const UI = {msgOpen: SET.msgOpen ?? !(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 900px)').matches), mch: 'ev', mdm: null, view: 'map', mode: 'play', ptab: 'b', drawer: null, comp: zero(), modalOpen: false, setup: {color: PCOLORS[0], doc: 'ind', speed: 3}, cands: []};
try { const t = localStorage.getItem('cr-ptab'); if (t) UI.ptab = t; } catch (e) {}
const modalQ = [];
const last = {};
const G = () => st.G;
const rt = s => dur(s / G().speed);                 // durée réelle
const ph = v => v * G().speed;                       // production par heure réelle
function setHTML(el, h) { if (!el) return; if (el.id === 'side' || el.id === 'pside') h = GRAB + h; if (last[el.id] !== h) { last[el.id] = h; el.innerHTML = h; } }
// poignée des panneaux en « feuille » sur téléphone : un appui agrandit ou réduit le panneau
const GRAB = '<button class="grab" data-act="sheet" aria-label="Agrandir ou réduire le panneau"><i></i></button>';
export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3500); }
const costHTML = (f, c) => Object.keys(c).filter(r => c[r]).map(r => `<span class="r ${r}${f && f.res[r] < c[r] ? ' lack' : ''}">${fmt(c[r])}</span>`).join(' ');
const pips = (n, max, cls = '') => `<span class="pips ${cls}">${Array.from({length: max}, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</span>`;
// emblème de l'empire, teinté à sa couleur ; et les petits pictogrammes (ressources, vaisseaux) en masque
const embI = (f, cls = 'emb') => f ? `<i class="${cls}" style="--c:${f.color};--u:url(icons/emblem-${embOf(f)}.png)" aria-hidden="true"></i>` : '';
const mi = k => `<i class="mi" style="--u:url(icons/${k}.png)" aria-hidden="true"></i>`;
const fspan = id => `<span class="own" style="--c:${F(id).color}">${embI(F(id))}${esc(F(id).name)}</span>`;
const bar = (k, c) => `<div class="bar" style="--c:${c || 'var(--me)'}"><i style="width:${Math.round(clamp(k, 0, 1) * 100)}%"></i></div>`;
const ICON = {
  msg: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5h13v9h-7l-4 3v-3h-2z"/><path d="M7 8h6M7 10.6h4"/></svg>',
  trophy: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8v4a4 4 0 0 1-8 0V3zM6 5H3.5a2.5 2.5 0 0 0 3 3M14 5h2.5a2.5 2.5 0 0 1-3 3M10 11v3M7 17h6M8 14h4v3H8z"/></svg>',
  gear: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2.6"/><path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4M4.2 4.2l1.7 1.7M14.1 14.1l1.7 1.7M4.2 15.8l1.7-1.7M14.1 5.9l1.7-1.7"/><circle cx="10" cy="10" r="5.4"/></svg>',
  build: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17h14M5 17V9l5-4 5 4v8M8 17v-4h4v4"/></svg>',
  tech: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2"/><ellipse cx="10" cy="10" rx="8" ry="3.2"/><ellipse cx="10" cy="10" rx="8" ry="3.2" transform="rotate(60 10 10)"/><ellipse cx="10" cy="10" rx="8" ry="3.2" transform="rotate(120 10 10)"/></svg>',
  empire: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15l2-8 3.5 4L10 5l1.5 6L15 7l2 8z"/><path d="M3 17h14"/></svg>',
  diplo: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10l4-4 4 3 4-3 4 4-6 6z"/><path d="M8 11l2 2"/></svg>',
  fleets: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2l3 9-3 2-3-2z"/><path d="M7 11l-3 4h4M13 11l3 4h-4M10 13v5"/></svg>',
  home: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6"/><circle cx="10" cy="10" r="2"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2"/></svg>',
  help: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M8 8a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2V12M10 14.5v.1"/></svg>',
  map: '<svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="2.2" fill="currentColor"/><ellipse cx="10" cy="10" rx="8" ry="3.2" fill="none" stroke="currentColor" stroke-width="1.4" transform="rotate(-25 10 10)"/></svg>',
  web: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="4" cy="5" r="2"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="15" r="2.4"/><path d="M6 5.3l8 .5M5 6.8l3.8 6.4M14.9 7.8l-3.6 5.4"/></svg>',
  more: '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><circle cx="4" cy="10" r="1.8"/><circle cx="10" cy="10" r="1.8"/><circle cx="16" cy="10" r="1.8"/></svg>',
  back: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
};

// ================= BARRE DU HAUT =================
function renderTop() {
  const me = F('me'), g = G(); if (!me || !me.joined) { $('#top').style.display = UI.mode === 'choose' ? 'flex' : 'none'; }
  else $('#top').style.display = 'flex';
  const r = me.rate || {M: 0, E: 0, C: 0, S: 0};
  setHTML($('#res'), RES.concat(me.res.X > 0 ? ['X'] : []).map(k => `<div class="rc" data-tip="res:${k}"><b class="r ${k}"><i class="ri" style="--u:url(icons/res-${k.toLowerCase()}.png)" aria-hidden="true"></i>${fmt(me.res[k])}</b>${k === 'X' ? '<small>exotiques</small>' : `<small class="${r[k] < 0 ? 'neg' : ''}">${RN[k]} ${r[k] >= 0 ? '+' : ''}${fmt(ph(r[k]))}/h</small>`}</div>`).join('')
    + `<div class="rc" data-tip="pop"><b>${owned('me').reduce((a, p) => a + p.pop, 0).toFixed(1)} M</b><small>habitants</small></div>`);
  const n = owned('me').length;
  let s = `<span class="stat" data-tip="cap">Planètes <b>${n}/${colonyCap(me)}</b></span>`;
  if (protectedMe()) s += `<span class="chip" style="--c:#7fe7f2" data-tip="prot">Protégé</span>`;
  if (me.vassalOf) s += `<span class="chip" style="--c:${F(me.vassalOf).color}">Sous la tutelle de ${esc(F(me.vassalOf).name)}</span>`;
  if (me.rebelUntil > g.t) s += `<span class="chip rage" style="--c:#ff4d6d" data-tip="rage">${iconImg('stat-rage')}${VASSAL.rage} · ${rt(me.rebelUntil - g.t)}</span>`;
  if (me.short) s += `<span class="chip" style="--c:#ff5a5f" data-tip="short">Pénurie d’énergie</span>`;
  if (me.rq) s += `<span class="stat" data-tip="rq">${TECH[me.rq.k].n} ${me.rq.lvl} · <b>${rt(me.rq.t)}</b></span>`;
  s += `<span class="chip" style="--c:#b9c6d6" data-tip="speed">Univers ×${g.speed}</span>`;
  setHTML($('#status'), s);
  const threats = g.fleets.filter(f => f.owner !== 'me' && (f.mis === 'atk' || f.mis === 'pill' || f.mis === 'missile') && f.tk === 'p' && P(f.tid).owner === 'me' && fleetVisible('me', f)).length;
  const btn = (k, l, ic, cl = '') => `<button class="btn sm ${cl} ${UI.drawer === k ? 'on' : ''}" data-act="drawer" data-v="${k}" title="${l}">${ic}<span class="nl">${l}</span></button>`;
  const goalsN = openRaids().filter(R => !R.members.includes('me') && canJoinRaid('me', R)).length;
  const inP = UI.view === 'planet', mineP = inP && PV.pid != null && P(PV.pid).owner === 'me';
  // en vue planète, le premier bouton ouvre la construction ; la carte (ou la capitale, depuis la carte) passe tout à droite
  const goBtn = inP ? `<button class="btn sm go" data-act="map" title="Carte galactique">${ICON.map}<span class="nl">Carte</span></button>` : `<button class="btn sm go" data-act="home" title="Capitale" ${me.capital == null ? 'disabled' : ''}>${ICON.home}<span class="nl">Capitale</span></button>`;
  setHTML($('#nav'), (mineP ? `<button class="btn sm ${!UI.drawer && UI.ptab === 'b' && document.body.classList.contains('sheet-full') ? 'on' : ''}" data-act="bmenu" title="Construction">${ICON.build}<span class="nl">Construire</span></button>` : '')
    + btn('tech', 'Recherche', ICON.tech) + btn('empire', 'Empire', ICON.empire, 'sec') + btn('diplo', 'Diplomatie', ICON.diplo, mineP ? 'sec' : '') + `<button class="btn sm sec" data-act="empires" title="Empires de la galaxie">${ICON.web}<span class="nl">Empires</span></button>` + btn('fleets', 'Flottes', ICON.fleets + (threats ? `<em class="badge">${threats}</em>` : '')) + `<button class="btn sm ${UI.msgOpen ? 'on' : ''}" data-act="msgs" title="Messages et événements">${ICON.msg}${(n => n ? `<em class="badge">${n}</em>` : '')(msgBadge())}<span class="nl">Messages</span></button>` + btn('goals', 'Objectifs', ICON.trophy + (goalsN ? `<em class="badge gold">${goalsN}</em>` : ''), 'sec') + `<button class="btn sm" data-act="help" aria-label="Aide">${ICON.help}<span class="nl">Aide</span></button>` + btn('settings', 'Réglages', ICON.gear, 'sec')
    + btn('more', 'Plus', ICON.more + (goalsN ? `<em class="badge gold">${goalsN}</em>` : ''), 'mob') + goBtn);
}

// exigence « Requiert X n » : mise en avant ; un clic mène à la construction du bâtiment (ou à la recherche) qui manque
// noms courts pour les pastilles d'exigence
const LOCK = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="2"/><path d="M6.8 9V6.4a3.2 3.2 0 0 1 6.4 0V9"/><path d="M10 12.4v2"/></svg>';
const SHORTB = {farm: 'Fermes', hab: 'Habitations', rec: 'Récolteurs', mine: 'Mine', cen: 'Centrale', raf: 'Raffinerie', lab: 'Recherche', pro: 'Labo propulsion', ars: 'Arsenal', cha: 'Chantier', def: 'Défense', eco: 'Station éco', gov: 'Administration'};
const BLDN = Object.fromEntries(Object.entries(BLD).map(([k, b]) => [b.n, k])), TECHN = Object.fromEntries(Object.entries(TECH).map(([k, t]) => [t.n, k]));
function needHTML(req, pid, label) {
  const m = /^Requiert (.+?)(?: (\d+))?$/.exec(req || ''), name = m && m[1];
  if (name && BLDN[name]) { const k = BLDN[name], sn = SHORTB[k] || name; return `<button class="btn sm need" data-act="gobuild" data-v="${k}" ${pid != null ? `data-p="${pid}"` : ''} title="${esc(name)} : aller à la construction">${LOCK}<span>${esc(label || (m[2] ? `${sn} ${m[2]}` : sn))}</span></button>`; }
  if (name && TECHN[name]) return `<button class="btn sm need" data-act="drawer" data-v="tech" title="Ouvrir la recherche">${LOCK}<span>${esc(label || (m[2] ? `${name} ${m[2]}` : name))}</span></button>`;
  return `<span class="mut sm">${esc(req)}</span>`;
}
// aller construire le bâtiment k : sur la planète donnée, sinon celle où il est le plus avancé (à défaut la planète ouverte, puis la capitale)
function goBuild(k, pid) {
  const me = F('me'), mine = owned('me');
  if (pid == null) { const best = mine.slice().sort((a, b) => (b.b[k] || 0) - (a.b[k] || 0) || (b.id === me.capital) - (a.id === me.capital))[0];
    pid = best && best.b[k] ? best.id : UI.view === 'planet' && PV.pid != null && P(PV.pid).owner === 'me' ? PV.pid : me.capital; }
  if (pid == null) return;
  if (UI.view !== 'planet' || PV.pid !== pid) goPlanet(pid);
  UI.drawer = null; UI.ptab = 'b'; UI.focusB = k; const B = document.body.classList; B.remove('sheet-min'); B.add('sheet-full'); renderAll(true);
  let n = 0; const go = () => { const el = document.getElementById('bld-' + k); if (!el) { if (++n < 30) setTimeout(go, 100); return; }
    el.scrollIntoView({block: 'center', behavior: 'smooth'}); el.classList.add('flash'); setTimeout(() => { el.classList.remove('flash'); }, 1600); focusBuilding(k); };
  setTimeout(go, 60); setTimeout(() => { if (UI.focusB === k) UI.focusB = null; }, 60000);
}

// ================= JAUGE D'EXTRACTION (sur la vue planète) =================
function renderMineHud() {
  const el = $('#minehud'); if (!el) return; const p = PV.pid != null ? P(PV.pid) : null;
  if (UI.view !== 'planet' || !p || p.owner !== 'me' || p.type === 'gaz' || UI.mode !== 'play') { el.hidden = true; return; }
  const me = F('me'), sn = Math.floor(stamNow(p)), sm = stamMax(p);
  const html = `<span class="mh-i">⛏</span><span><b>${sn}</b> / ${sm} coups</span><span class="mut">${fmtS(stamMs(me) / 1000)}</span><i style="width:${Math.round(sn / sm * 100)}%"></i>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } el.hidden = false;
}
setInterval(() => { try { renderMineHud(); } catch (e) {} }, 500);
// ================= PANNEAU LATÉRAL (carte) =================
function renderSide() {
  const el = $('#side'), g = G();
  if (UI.view !== 'map' || (!GX.sel && UI.mode !== 'choose' && !GX.target)) { el.hidden = true; last.side = null; return; }
  el.hidden = false;
  let h = '';
  if (UI.mode === 'choose') h = sideChoose();
  else if (GX.target && !GX.sel) h = `<h2>Choisir une cible</h2><p class="mut">${esc(missionName(GX.target.mis))} depuis ${esc(tOrig(GX.target).name)}. Cliquez sur un système ou une zone dans le cercle de portée.</p><div class="acts"><button class="btn" data-act="untarget">Annuler</button></div>`;
  else if (GX.sel.k === 's') h = sideSystem(GX.sel.id);
  else if (GX.sel.k === 'z') h = sideZone(GX.sel.id);
  else if (GX.sel.k === 'f') h = sideFleet(GX.sel.id);
  else if (GX.sel.k === 'p') h = sideSystem(P(GX.sel.id).sys, GX.sel.id);
  setHTML(el, h);
}
// flotte étrangère repérée : ce qu'on sait d'elle et ce qu'on peut faire
function sideFleet(id) {
  const g = G(), fl = g.fleets.find(x => x.id === id), me = F('me');
  if (!fl || !fleetVisible('me', fl)) { GX.sel = null; return '<p class="mut">Flotte hors de vue.</p>'; }
  const o = F(fl.owner), pos = fleetPos(fl), z = zoneAt('me', pos), mine = fl.owner === 'me', eta = Math.max(0, fl.T - fl.t);
  const tn = fl.tk === 'p' ? P(fl.tid).name : fl.tk === 'z' ? Z(fl.tid).name : fl.tk === 's' ? SY(fl.tid).name : fl.tk === 'f' ? 'une flotte' : '?';
  let h = `<h2>${mine ? 'Votre flotte' : 'Flotte de ' + esc(o.pseudo || o.name)}</h2><div class="sub">${fspan(fl.owner)}${z ? `<span class="chip" style="--c:#7fe7f2">${supOf(z) === 'me' ? 'Dans votre zone' : 'Zone alliée'} · ${esc(z.name)}</span>` : ''}</div>`;
  h += `<div class="row"><span>Mission</span><b>${esc(missionName(fl.mis))} → ${esc(tn)}</b></div>`;
  h += `<div class="row"><span>${fl.hold || fl.land ? 'Sur place' : 'Arrivée dans'}</span><b>${fl.hold || fl.land ? '—' : rt(eta)}</b></div>`;
  h += `<div class="row"><span>Composition</span><b>${SK.filter(k => fl.ships[k]).map(k => fl.ships[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ') || '—'}</b></div>`;
  h += `<div class="row"><span>Puissance estimée</span><b>${Math.round(milPow(fl.ships) * atkM(o) * hpM(o))}</b></div>`;
  if (mine) {
    if (fl.bat) { const B = battleOf(fl.bat); if (B && !B.end) return h + battleBox(B); }
    if (fl.land || fl.rid || fl.mis === 'sup') return h + `<p class="mut sm">${fl.mis === 'sup' ? 'La station avance vers son système.' : 'Cette flotte est engagée : elle ne peut pas changer d’ordre maintenant.'}</p>`;
    const mil = MIL.some(k => fl.ships[k] > 0), o = (m, l, ok = true) => `<button class="btn sm" data-act="fgo" data-v="${fl.id}" data-m="${m}" ${ok ? '' : 'disabled'}>${l}</button>`;
    return h + (fl.mis === 'pos' && fl.hold ? '<p class="mut sm">En garnison : elle défend ce système contre vos ennemis qui y arrivent.</p>' : '')
      + `<h3>Nouvel ordre</h3><div class="acts">${o('pos', 'Se positionner ailleurs')}${o('atk', 'Attaquer', mil)}${o('pve', 'Expédition PvE', mil)}${o('gar', 'Renforcer une station', mil && stationsOf('me').length > 0)}${o('scout', 'Sonder', fl.ships.son > 0)}<button class="btn sm" data-act="fret" data-v="${fl.id}">Rentrer</button></div>`;
  }
  if (fl.mis === 'atk' && fl.tk === 'p' && P(fl.tid).owner === 'me') h += `<div class="hint warn">Cette flotte vient attaquer ${esc(P(fl.tid).name)}.</div>`;
  const why = interceptWhy(me, fl), src = interceptFrom(fl);
  h += `<h3>Options</h3><div class="acts"><button class="btn" data-act="fwarn" data-v="${fl.id}">Avertir</button><button class="btn" data-act="dm" data-v="${fl.owner}">Message</button>`
    + `<button class="btn ${why || !src ? '' : 'pri'}" data-act="fint" data-v="${fl.id}" ${why || !src ? 'disabled' : ''}>Intercepter</button></div>`;
  h += why ? `<p class="mut sm">${esc(why)}${/guerre/.test(why) ? ' Déclarez la guerre (Diplomatie) pour pouvoir l’intercepter.' : ''}</p>`
    : src ? `<p class="mut sm">Depuis ${esc(src.p.name)} : ${src.n} vaisseaux de combat (puissance ${Math.round(src.pw)}), en position dans ${rt(src.T)}${src.T < eta ? ', avant son arrivée.' : ' : après son arrivée, elle pourrait avoir agi.'} Vos vaisseaux l’attendent à son point d’arrivée.</p>`
    : '<p class="mut sm">Aucune de vos planètes à portée n’a de vaisseaux de combat.</p>';
  return h;
}
// meilleure planète d'où intercepter : à portée du point d'arrivée, la plus puissante (puis la plus rapide)
function interceptFrom(fl) {
  const me = F('me'); let best = null;
  for (const p of owned('me')) {
    const ships = {}; for (const k of MIL) if (p.ships[k]) ships[k] = p.ships[k]; const n = shipCount(ships); if (!n || !inRange(me, p.id, 'f', fl.id)) continue;
    const pw = milPow(ships) * atkM(me) * hpM(me), T = travelTime(me, p.id, 'f', fl.id, ships);
    if (!best || pw > best.pw * 1.2 || (pw > best.pw * .8 && T < best.T)) best = {p, ships, n, pw, T};
  }
  return best;
}
function sideChoose() {
  let h = `<h2>Choisissez votre monde</h2><p class="mut">Cliquez sur n’importe quelle planète de la carte pour la visiter de près, puis établissez-vous si elle vous plaît. Toute planète vierge de taille 3 ou plus dotée d’une atmosphère peut accueillir votre civilisation, même au cœur ou à côté d’un empire si vous aimez le défi. Les mondes hostiles (désert, glace, volcans, toxiques) sont un défi : peu de vivres, croissance lente.</p>`;
  // système sélectionné sur la carte : toutes ses planètes, visitables
  if (GX.sel && (GX.sel.k === 's' || GX.sel.k === 'p')) {
    const s = SY(GX.sel.k === 's' ? GX.sel.id : P(GX.sel.id).sys), hl = GX.sel.k === 'p' ? GX.sel.id : null;
    h += `<h3>${esc(s.name)}</h3>`;
    for (const pid of s.planets) {
      const p = P(pid), ty = PT[p.type], why = startWhy(pid);
      h += `<div class="card ${hl === pid ? 'on' : ''}" data-pick="${pid}"><div class="fh"><b>${esc(p.name)}</b><span class="chip" style="--c:${ty.col[1]}">${ty.n}</span></div><div class="fm"><span>Taille ${p.size}/5</span>${p.owner ? `<span>${fspan(p.owner)}</span>` : ''}</div>
        ${why ? `<small class="mut">${esc(why)}</small>` : (() => { const rk = startRisk(pid); return rk.length ? `<small style="color:#ffb36a">Possible, mais risqué : ${esc(rk.join(', '))}.</small>` : '<small style="color:#4fe39a">Peut devenir votre monde natal.</small>'; })()}
        <div class="acts"><button class="btn sm" data-act="cvisit" data-v="${pid}">Visiter</button>${why ? '' : `<button class="btn sm pri" data-act="settle" data-v="${pid}">S’établir ici</button>`}</div></div>`;
    }
  }
  h += `<h3>Suggestions</h3>`;
  for (const pid of UI.cands) {
    const p = P(pid), s = SY(p.sys), ty = PT[p.type];
    const zn = G().zones.slice().sort((a, b) => d3(a, s) - d3(b, s))[0], nb = majors().filter(f => f.joined && f.capital != null).map(f => d3(SY(P(f.capital).sys), s)).sort((a, b) => a - b)[0];
    const on = GX.sel && ((GX.sel.k === 's' && GX.sel.id === p.sys) || (GX.sel.k === 'p' && GX.sel.id === pid));
    h += `<div class="card ${on ? 'on' : ''}" data-pick="${pid}"><div class="fh"><b>${esc(p.name)}</b><span class="chip" style="--c:${ty.col[1]}">${ty.n}</span></div>
      <div class="fm"><span>Taille ${p.size}/5</span><span>Étoile : ${STARS[s.star].n}</span><span>${s.planets.length} planète${s.planets.length > 1 ? 's' : ''} dans le système</span></div>
      <div class="fm"><span>Métal ×${ty.rich.M}</span><span>Énergie ×${(ty.rich.E * STARS[s.star].e).toFixed(1)}</span><span>Cristaux ×${ty.rich.C}</span></div>
      <div class="fm"><span>Zone PvE la plus proche : ${esc(zn.name)} ${'★'.repeat(zn.tier)}</span><span>Empire voisin à ${Math.round(nb || 999)} al</span></div>
      <div class="acts"><button class="btn sm" data-act="cvisit" data-v="${pid}">Visiter</button><button class="btn sm pri" data-act="settle" data-v="${pid}">S’établir ici</button></div></div>`;
  }
  return h;
}
function missionName(m) { return MIS_N[m] || m; }
// origine d'un ciblage : une planète (lancement) ou une flotte déjà dehors (nouvel ordre)
const tEtaDist = (o, tk, tid) => { const b = tk === 's' ? SY(tid) : tk === 'z' ? Z(tid) : tk === 'f' ? (G().fleets.find(x => x.id === tid) ? (t => ({x: t.ex, y: t.ey, z: t.ez}))(G().fleets.find(x => x.id === tid)) : o) : SY(P(tid).sys); return Math.hypot(b.x - o.x, (b.y || 0) - o.y, b.z - o.z); };
function tOrig(T) {
  if (T.fl != null) { const fl = G().fleets.find(x => x.id === T.fl); return {pos: fl ? fleetPos(fl) : {x: 0, y: 0, z: 0}, name: 'votre flotte', R: range(F('me')), fl}; }
  return {pos: SY(P(T.from).sys), name: P(T.from).name, R: T.mis === 'move' ? Infinity : range(F('me'), P(T.from))};
}
function tEta(T, tk, tid) {
  const me = F('me'), o = tOrig(T); if (!o.fl) return travelTime(me, T.from, tk, tid, T.ships);
  const b = tk === 's' ? SY(tid) : tk === 'z' ? Z(tid) : tk === 'f' ? (() => { const t = G().fleets.find(x => x.id === tid); return t ? {x: t.ex, y: t.ey, z: t.ez} : o.pos; })() : SY(P(tid).sys);
  return Math.hypot(b.x - o.pos.x, (b.y || 0) - o.pos.y, b.z - o.pos.z) / fleetSpeed(me, T.ships) * H + 120;
}
const landedAt = pid => G().fleets.find(fl => fl.owner === 'me' && fl.land && fl.tid === pid);
const cargoOf = fl => fl.cargo ? fl.cargo.M + fl.cargo.C + fl.cargo.S + (fl.cargo.E || 0) : 0;
function sideSystem(sid, hl) {
  const s = SY(sid), me = F('me'), T = GX.target;
  let h = `<div class="ph"><div><h2>${esc(s.name)}</h2><div class="sub"><span class="chip" style="--c:${STARS[s.star].c}">${STARS[s.star].n}</span>${s.owner ? fspan(s.owner) : '<span class="mut">Système libre</span>'}</div></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>`;
  if (hl != null && !T) h += `<p class="mut sm">${esc(P(hl).name)} est sélectionnée : double-cliquez dessus (double tap sur téléphone), ou utilisez son bouton ci-dessous, pour l’ouvrir.</p>`;
  if (T) { const o = tOrig(T).pos, d = d3(o, s), R = tOrig(T).R; h += `<div class="hint ${d > R ? 'warn' : ''}">${d > R ? `Hors de portée (${Math.round(d)} / ${Math.round(R)} al). Améliorez la Propulsion.` : `À ${Math.round(d)} al de ${esc(P(T.from).name)}.`}</div>`; }
  if (T) { const ok = targetCheck(T, 's', sid); if (ok === true) h += `<div class="acts"><button class="btn pri" data-act="aim" data-k="s" data-v="${sid}">${T.mis === 'missile' ? 'Frapper ce système' : T.mis === 'gar' ? 'Renforcer la station' : T.mis === 'pos' ? 'Se positionner ici' : 'Attaquer la station'}</button></div>`; }
  h += stationSide(s);
  for (const pid of s.planets) {
    const p = P(pid), ty = PT[p.type], o = p.owner;
    let act = '';
    if (T) {
      const ok = targetCheck(T, 'p', pid);
      act = ok === true ? `<button class="btn sm pri" data-act="aim" data-k="p" data-v="${pid}">Choisir</button>` : `<small class="mut">${esc(ok)}</small>`;
    } else act = `<button class="btn sm" data-act="open" data-v="${pid}">${o === 'me' ? 'Gérer' : 'Observer'}</button>`;
    h += `<div class="pl ${hl === pid ? 'on' : ''}" data-pick="${pid}"><span class="dot" style="--c:${ty.col[1]}"></span><div><b>${esc(p.name)}</b><small>${ty.n} · taille ${p.size}${o ? ' · ' + esc(F(o).name) : ''}${o === 'me' || me.intel[pid] ? ` · ${p.pop.toFixed(1)} M hab.` : ''}${!o && !bioOk(me, p) ? ` · Biologie ${ty.bio} requise` : ''}</small></div>${act}</div>`;
  }
  return h;
}
// règles d'une station ou d'un protectorat : 10, 20 (par défaut) ou 30 %
const taxBtns = (act, id, cur) => STATION.taxLv.map(t => `<button class="btn sm ${Math.abs(cur - t) < .001 ? 'on' : ''}" data-act="${act}" data-v="${id}" data-t="${t}" ${Math.abs(cur - t) < .001 ? 'disabled' : ''}>${Math.round(t * 100)} %</button>`).join('');
function stationSide(s) {
  const me = F('me'), sta = s.sta;
  if (!sta) {
    if (GX.target || !stationReach('me', s)) return '';
    const from = owned('me').slice().sort((a, b) => d3(SY(a.sys), s) - d3(SY(b.sys), s))[0];
    return from ? `<div class="hint">Système libre, voisin de votre zone : une station de supervision peut s’y déployer.<div class="acts"><button class="btn sm" data-act="stgo" data-v="${s.id}" data-from="${from.id}">Envoyer une station (${rt(stationETA(me, from.id, s.id))})</button></div></div>` : '';
  }
  const mine = sta.o === 'me', g = shipCount(sta.ships || {}), SB = battleFor('s', s.id);
  let h = (SB && battleVisible('me', SB) ? battleBox(SB) : '') + `<h3>Station de supervision</h3><div class="acts"><button class="btn sm" data-act="site" data-v="s:${s.id}">Observer la station</button></div><div class="row"><span>Propriétaire</span>${fspan(sta.o)}</div><div class="row"><span>Défenses</span><b>${Math.floor(sta.n ?? STATION.guns)}/${STATION.guns} batteries</b></div>`;
  h += `<div class="row"><span>Garnison</span><b>${g ? SK.filter(k => sta.ships[k]).map(k => sta.ships[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ') : 'aucune'}</b></div>`;
  h += `<div class="row"><span>Prélèvement sur les colonies étrangères</span><b>${Math.round(sta.tax * 100)} %</b></div>`;
  if (mine) h += `<div class="acts">${taxBtns('sttax', s.id, sta.tax)}${g ? `<button class="btn sm" data-act="stback" data-v="${s.id}">Rappeler la garnison</button>` : ''}</div><p class="mut sm">Pour renforcer la garnison : onglet Flotte d’une planète, « Renforcer une station ». Une station sans garnison tombe vite face à une flotte ennemie.</p>`;
  else if (!staAtkWhy(me, s)) h += `<div class="acts"><button class="btn sm pri" data-act="statk" data-v="${s.id}">Attaquer la station</button></div><p class="mut sm">Détruisez-la (batteries et garnison) pour pouvoir y envoyer la vôtre. Pas besoin d’être en guerre.</p>`;
  else h += `<p class="mut sm">${esc(staAtkWhy(me, s))}</p>`;
  return h;
}
// vue d'ensemble : où sont les empires, qui est allié, en guerre ou sous tutelle de qui, et où en est chacun
function empiresHTML() {
  const g = G(), fs = majors().filter(f => f.joined && owned(f.id).length);
  if (!fs.length) return '<p class="mut">Aucun empire pour l’instant.</p>';
  const pos = f => { const c = f.capital != null ? P(f.capital) : owned(f.id)[0]; return SY(c.sys); };
  const xs = fs.map(f => pos(f).x), zs = fs.map(f => pos(f).z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const W = 520, Hh = 300, k = Math.min((W - 120) / (x1 - x0 || 1), (Hh - 80) / (z1 - z0 || 1));
  const XY = f => { const s = pos(f); return [W / 2 + (s.x - (x0 + x1) / 2) * k, Hh / 2 + (s.z - (z0 + z1) / 2) * k]; };
  const pw = Object.fromEntries(fs.map(f => [f.id, powerOf(f.id)])), pmax = Math.max(1, ...Object.values(pw));
  let lines = '';
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
    const a = fs[i], b = fs[j], [ax, ay] = XY(a), [bx, by] = XY(b), r = rel(a.id, b.id);
    if (!metF('me', a.id) || !metF('me', b.id)) continue; // les liens d'un empire inconnu restent inconnus
    if (a.vassalOf === b.id || b.vassalOf === a.id) { const [p, c] = a.vassalOf === b.id ? [b, a] : [a, b], [px, py] = XY(p), [cx, cy] = XY(c); lines += `<line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="#4fe39a" stroke-width="2" marker-end="url(#arT)"/>`; }
    else if (r === 'alliance') lines += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#3ad1ff" stroke-width="2.4"/>`;
    else if (r === 'guerre') lines += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#ff5a5f" stroke-width="1.8" stroke-dasharray="6 5"/>`;
  }
  const nodes = fs.map(f => { const [x, y] = XY(f), kn = metF('me', f.id), r = kn ? 10 + 14 * Math.sqrt(pw[f.id] / pmax) : 13, lab = kn ? (f.pseudo || f.name) : f.name;
    const e = r * 1.25, mid = 'em' + String(f.id).replace(/\W/g, '');
    return `<g><circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="${f.color}" fill-opacity=".18" stroke="${f.color}" stroke-width="${f.id === 'me' ? 3 : 1.5}"/><mask id="${mid}"><image href="icons/emblem-${embOf(f)}.png" x="${(x - e / 2).toFixed(1)}" y="${(y - e / 2).toFixed(1)}" width="${e.toFixed(1)}" height="${e.toFixed(1)}"/></mask><rect x="${(x - e / 2).toFixed(1)}" y="${(y - e / 2).toFixed(1)}" width="${e.toFixed(1)}" height="${e.toFixed(1)}" fill="${f.color}" mask="url(#${mid})"/><text x="${x}" y="${(y + r + 12).toFixed(0)}" text-anchor="middle" fill="#e9eef7" font-size="11" font-weight="${f.id === 'me' ? 700 : 500}">${esc(lab.length > 16 ? lab.slice(0, 15) + '…' : lab)}</text></g>`; }).join('');
  const svg = `<svg class="empmap" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Carte des empires et de leurs liens"><defs><marker id="arT" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#4fe39a"/></marker></defs>${lines}${nodes}</svg>
    <div class="emplg"><span><i style="background:#3ad1ff"></i>${iconImg('stat-alliance')}Alliance</span><span><i style="background:#ff5a5f"></i>${iconImg('stat-guerre')}Guerre</span><span><i style="background:#4fe39a"></i>Tutelle (flèche vers le protecteur)</span><span class="mut">Taille : puissance</span></div>`;
  const rows = fs.map(f => ({f, sc: score(f.id)})).sort((a, b) => b.sc - a.sc).map(({f, sc}, i) => {
    if (!metF('me', f.id)) return `<tr class="unk"><td>?</td><td><span class="fn" style="--c:${f.color}">${embI(f)}${esc(f.name)}</span></td><td class="mut">Pas encore rencontré</td><td>?</td><td>?</td><td class="mut">?</td><td>?</td></tr>`;
    const r = f.id === 'me' ? 'Vous' : f.vassalOf === 'me' ? 'Votre protectorat' : F('me').vassalOf === f.id ? 'Votre protecteur' : {guerre: 'Guerre', alliance: 'Alliance', paix: 'Paix'}[rel('me', f.id)] || '';
    return `<tr><td>${i + 1}</td><td><span class="fn" style="--c:${f.color}">${embI(f)}${esc(f.name)}</span>${f.pseudo ? `<br><small class="mut">${esc(f.pseudo)}</small>` : ''}</td><td>${esc(r)}${f.vassalOf && f.vassalOf !== 'me' && F('me').vassalOf !== f.id ? `<br><small class="mut">tutelle de ${esc(F(f.vassalOf).name)}</small>` : ''}</td><td>${owned(f.id).length}</td><td>${stationsOf(f.id).length}</td><td style="min-width:90px">${bar(pw[f.id] / pmax, f.color)}</td><td>${fmt(sc)}</td></tr>`; }).join('');
  return svg + `<table class="emptab"><thead><tr><th>#</th><th>Empire</th><th>Lien</th><th>Planètes</th><th>Stations</th><th>Puissance</th><th>Score</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function sideZone(zid) {
  const z = Z(zid), zt = ZT[z.tier - 1], me = F('me'), g = G(), T = GX.target;
  const sc = z.sc.me != null;
  let h = `<div class="ph"><div><h2>${esc(z.name)}</h2><div class="sub"><span class="chip" style="--c:${zt.col}">Danger ${'★'.repeat(z.tier)}</span>${z.cd > g.t ? `<span class="chip" style="--c:#8d97b8">Pillée · revient dans ${rt(z.cd - g.t)}</span>` : ''}</div></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>`;
  { const ZB = battleFor('z', zid); if (ZB && battleVisible('me', ZB)) h += battleBox(ZB); h += `<div class="acts"><button class="btn sm" data-act="site" data-v="z:${zid}">Observer la zone</button></div>`; }
  h += `<p class="mut">${esc(zt.d)}</p>`;
  h += `<h3>Forces gardiennes</h3>`;
  h += sc ? `<div class="ships">${MIL.filter(k => z.guards[k]).map(k => `<div><b>${z.guards[k]}</b><span>${mi('ship-' + k)} ${SHIP[k].n}</span></div>`).join('') || '<div><b>0</b><span>aucune</span></div>'}</div><div class="row"><span>Puissance estimée</span><b>${Math.round(zonePower(z))}</b></div>` : `<div class="hint">Forces inconnues. Envoyez une Sonde pour les révéler (puissance typique ≈ ${Math.round(zonePower({guards: zt.g, tier: z.tier}))}).</div>`;
  h += `<h3>Butin</h3><div class="row"><span>Ressources</span><span>${costHTML(null, zt.loot)}</span></div><div class="row"><span>Chance de technologie</span><b>${Math.round(zt.tech * 100)} %</b></div><div class="row"><span>Chance d’artefact</span><b>${Math.round(zt.art * 100)} %</b></div>`;
  if (T) { const ok = targetCheck(T, 'z', zid); h += ok === true ? `<div class="acts"><button class="btn pri" data-act="aim" data-k="z" data-v="${zid}">Choisir comme cible</button></div>` : `<div class="hint warn">${esc(ok)}</div>`; }
  else {
    const R = (g.raids || []).find(x => !x.done && x.zid === zid);
    if (R) h += `<h3>Raid commun</h3>` + raidCard(R);
    else if (z.cd <= g.t) h += `<h3>Raid commun</h3><p class="mut sm">Rassemblez vos alliés : pendant ${rt(raidWindow())}, chacun d’eux peut envoyer une flotte. Les flottes arrivées à temps attaquent ensemble.</p><div class="acts"><button class="btn ${zt.group ? 'pri' : ''}" data-act="raidcall" data-v="${zid}" ${me.tech.pro ? '' : 'disabled'}>Organiser un raid commun</button></div>`;
    h += zt.group ? `<div class="hint warn">Menace commune : trop forte pour un seul empire, elle ravage régulièrement les mondes voisins. Seul un raid commun peut l’abattre, et lui seul rapporte des noyaux exotiques.</div>` : `<div class="hint">Pour attaquer seul : ouvrez une de vos planètes, onglet Flotte, puis « Expédition PvE ».</div>`;
  }
  return h;
}
function targetCheck(T, tk, tid) {
  const me = F('me'), m = T.mis;
  if (m === 'missile') return missileWhy(me, T.from, tk, tid) || true;
  if (T.fl != null) { const o = tOrig(T); if (!o.fl) return 'Flotte perdue'; if (tEtaDist(o.pos, tk, tid) > o.R) return 'Hors de portée'; if (m === 'pos') return tk === 's' ? true : 'Choisissez un système'; }
  else if (m !== 'move' && !inRange(me, T.from, tk, tid)) return 'Hors de portée';
  if (m === 'pos') return tk === 's' ? true : 'Choisissez un système';
  if (tk === 'z' && m === 'pve' && ZT[Z(tid).tier - 1].group) return 'Menace commune : organisez ou rejoignez un raid commun avec vos alliés.';
  if (tk === 'p' && m === 'atk' && P(tid).owner && P(tid).owner !== 'me' && atkWait(me, P(tid).owner) > 0) return `Déjà attaqué récemment : prochain assaut contre cet empire dans ${rt(atkWait(me, P(tid).owner))}.`;
  if (tk === 'z') return m === 'pve' || m === 'scout' ? true : 'Mission inadaptée';
  if (tk === 's') { const sta = SY(tid).sta; if (m === 'gar') return sta && sta.o === 'me' ? true : 'Pas de station à vous ici'; if (m === 'atk') return staAtkWhy(me, SY(tid)) || true; return 'Mission inadaptée'; }
  const p = P(tid);
  if (m === 'col') return p.owner ? 'Occupée' : !bioOk(me, p) ? `Biologie ${PT[p.type].bio} requise` : owned('me').length >= colonyCap(me) ? 'Limite de colonies' : true;
  if (m === 'move') return p.owner === 'me' && p.id !== T.from && T.fl == null ? true : '—';
  if (m === 'scout') return p.owner !== 'me' ? true : '—';
  if (m === 'atk') return !p.owner || p.owner === 'me' ? '—' : !atWar('me', p.owner) ? 'Pas en guerre' : true;
  if (m === 'mine') return p.owner ? 'Planète libre requise' : p.rsv.M + p.rsv.C < 10 ? 'Gisements épuisés' : true;
  return '—';
}

// ================= VUE PLANÈTE : panneau =================
function renderPlanetPanel() {
  const el = $('#pside');
  if (UI.view !== 'planet') { el.hidden = true; last.pside = null; return; }
  el.hidden = false;
  const p = P(PV.pid), me = F('me'), mine = p.owner === 'me', ty = PT[p.type];
  let h = `<div class="ph"><div><h2>${esc(p.name)}</h2><div class="sub"><span class="chip" style="--c:${ty.col[1]}">${ty.n}</span><span>Taille ${p.size}/5</span><span>Habitabilité ${Math.round(habOf(p) * 100)} %</span>${p.owner ? fspan(p.owner) + (F(p.owner).capital === p.id ? ' · capitale' : '') : '<span class="mut">Libre</span>'}</div></div></div>`;
  { const B = battleAt(p.id); if (B && battleVisible('me', B)) h += battleBox(B); }
  { const sta = SY(p.sys).sta; if (!mine && sta && F(sta.o) && p.owner && p.owner !== sta.o) h += `<div class="hint ${p.owner === 'me' && p.tax ? 'warn' : ''}">Station de supervision de ${fspan(sta.o)} dans ce système : ${p.tax ? Math.round(p.tax * 100) + ' % de la production de cette colonie lui revient' : 'colonie exemptée'}.</div>`; }
  if (p.owner && p.owner !== 'me' && !metF('me', p.owner)) h += `<div class="hint">Vous n’avez pas encore rencontré cet empire : de si loin, on ne distingue ni sa ville ni ses habitants. Envoyez une sonde ou une flotte dans sa zone de supervision.</div>`;
  else if (!mine && p.owner && p.type !== 'gaz') h += `<div class="row" data-tip="species"><span>Habitants</span><span>${esc(speciesOf(p).name)}</span></div>`;
  { const fe = planetLook(p).feats; if (!mine && fe.length) h += `<div class="feats">${fe.map(k => `<span class="chip feat" title="${esc(FEATS[k].d)}">✦ ${FEATS[k].n}</span>`).join('')}</div>`; }
  if (!mine) {
    const intel = me.intel[p.id];
    h += `<div class="row"><span>Richesse</span><span>Métal ×${ty.rich.M} · Énergie ×${ty.rich.E} · Cristaux ×${ty.rich.C}</span></div>`;
    { const W = wealthOf(p); h += `<div class="row"><span>Sous-sol</span><span style="color:${W.k === 'rich' ? '#ffd36a' : W.k === 'poor' ? '#ff9a7a' : 'inherit'}">${W.n}</span></div>`; }
    if (p.owner && intel) h += `<div class="row"><span>Population (sonde)</span><b>${p.pop.toFixed(1)} M</b></div><div class="row"><span>Défense estimée</span><b>${Math.round(defPower(p))}</b></div>`;
    else if (p.owner) h += `<div class="hint">Envoyez une Sonde pour connaître sa population et ses défenses.</div>`;
    else if (UI.mode === 'choose') { const why = startWhy(p.id); h += why ? `<div class="hint warn">${esc(why)}</div><div class="acts"><button class="btn" data-act="map">Choisir un autre monde</button></div>` : `<div class="hint">Ce monde peut devenir le berceau de votre civilisation.${startRisk(p.id).length ? ` <b>Risqué</b> : ${esc(startRisk(p.id).join(', '))}.` : ''}${['jar', 'ter', 'oce'].includes(p.type) ? '' : ' <b>Monde hostile</b> : peu de vivres, une population limitée et une croissance lente. Un vrai défi.'}</div><div class="acts"><button class="btn pri" data-act="settle" data-v="${p.id}">S’établir ici</button><button class="btn" data-act="map">Voir d’autres mondes</button></div>`; }
    else h += `<div class="hint">${bioOk(me, p) ? 'Planète libre : un Vaisseau colonial peut s’y établir.' : `Trop hostile pour l’instant : Biologie ${ty.bio} requise.`}</div>`;
    const fl = landedAt(p.id);
    if (fl) {
      const cap = fleetCargo(fl.ships), u = cargoOf(fl), sn = fleetStam(fl), sm = fleetStamMax(fl);
      if (p.type === 'gaz') h += `<h3>Plongée atmosphérique</h3><div class="stats"><div data-tip="cargo"><small>Soute</small><b>${Math.floor(u)} / ${cap}</b>${bar(u / cap, '#ffd36a')}</div></div><div class="row"><span>Gaz récoltés</span><span><span class="r E">${Math.floor(fl.cargo.E || 0)}</span> <span class="r S">${Math.floor(fl.cargo.S)}</span>${(fl.arts || []).length ? ` · ${fl.arts.length} artefact${fl.arts.length > 1 ? 's' : ''}` : ''}</span></div><div class="hint">Pas de sol à miner : la flotte récolte des gaz (énergie) et ses sondes fouillent les profondeurs à la recherche de vestiges.</div><div class="acts"><button class="btn pri" data-act="frecall" data-v="${fl.id}">Rentrer décharger</button></div>`;
      else {
      h += `<h3>Expédition minière</h3><div class="stats"><div data-tip="cargo"><small>Soute</small><b>${Math.floor(u)} / ${cap}</b>${bar(u / cap, '#ffd36a')}</div><div data-tip="rsv"><small>Gisements restants</small><b><span class="r M">${Math.round(p.rsv.M / p.res0.M * 100)} %</span> <span class="r C">${p.res0.C ? Math.round(p.rsv.C / p.res0.C * 100) + ' %' : '—'}</span></b></div></div>`;
      h += `<div class="row"><span>Cargaison</span><span><span class="r M">${Math.floor(fl.cargo.M)}</span> <span class="r C">${Math.floor(fl.cargo.C)}</span>${fl.cargo.E ? ` <span class="r E">${Math.floor(fl.cargo.E)}</span>` : ''} <span class="r S">${Math.floor(fl.cargo.S)}</span>${(fl.arts || []).length ? ` · ${fl.arts.length} artefact${fl.arts.length > 1 ? 's' : ''}` : ''}</span></div>`;
      h += `<div class="row" data-tip="stam"><span>Extraction manuelle</span><b>${Math.floor(sn)} / ${sm} coups</b></div>${bar(sn / sm, '#ffd36a')}`;
      h += `<div class="hint">Cliquez sur les filons pour remplir la soute plus vite. Les sondes de la flotte repèrent les veines rares et les objets anciens.</div><div class="acts"><button class="btn pri" data-act="frecall" data-v="${fl.id}">Rentrer décharger</button></div>`;
      }
    }
    setHTML(el, h); return;
  }
  const {r, wk, eff} = planetRates(p), pm = popMax(p), food = foodOf(p), fed = food / Math.max(.05, p.pop), fc = fed >= 1.1 ? '#4fe39a' : fed >= 1 ? '#ffb36a' : '#ff5a5f', vc = p.vit > 60 ? '#4fe39a' : p.vit > 30 ? '#ffb36a' : '#ff5a5f';
  const alerts = planetAlerts(p, eff, fed);
  // en-tête compact : quatre jauges ; un toucher ouvre l'onglet Planète
  h += `<div class="pvit"><button data-act="ptab" data-v="i" data-tip="ppop"><small>Population</small><b>${p.pop.toFixed(1)}<span class="mut"> / ${pm.toFixed(1)} M</span></b></button><button data-act="ptab" data-v="i" data-tip="food"><small>Vivres</small><b style="color:${fc}">${fed >= 1.1 ? 'Assez' : fed >= 1 ? 'Juste' : 'Famine'}</b></button><button data-act="ptab" data-v="i" data-tip="eco"><small>Écosystème</small><b style="color:${vc}">${Math.round(p.vit)} %</b></button><button data-act="ptab" data-v="i" class="${alerts.length ? 'warn' : ''}"><small>Alertes</small><b>${alerts.length ? '⚠ ' + alerts.length : '—'}</b></button></div>`;
  const tabs = [['b', 'Construire'], ['p', 'Projets'], ['y', 'Chantier'], ['d', 'Défense'], ['f', 'Flotte'], ['i', 'Planète']];
  if (!tabs.some(t => t[0] === UI.ptab)) UI.ptab = 'b';
  h += `<div class="tabs ptabs">${tabs.map(([k, l]) => `<button class="${UI.ptab === k ? 'on' : ''}" data-act="ptab" data-v="${k}">${l}${k === 'i' && alerts.length ? ' <em class="badge">' + alerts.length + '</em>' : ''}</button>`).join('')}</div>`;
  h += UI.ptab === 'b' ? tabBuild(p) : UI.ptab === 'p' ? tabProj(p) : UI.ptab === 'y' ? tabYard(p) : UI.ptab === 'd' ? tabDef(p) : UI.ptab === 'i' ? tabInfo(p, {r, wk, eff, pm, food, fed, fc, vc, alerts}) : tabFleet(p);
  setHTML(el, h);
}
function planetAlerts(p, eff, fed) {
  const a = [];
  if (p.warT && G().t - p.warT < 6 * H) a.push('Planète bombardée récemment : morts et retombées radioactives. Les tourelles et la Défense orbitale limitent les pertes.');
  if (p.vit < 40) a.push(`L’écosystème s’effondre : production réduite${p.vit < 30 ? ', la population dépérit' : ''}${p.vit < 12 ? ', les bâtiments tombent en ruine' : ''}. Bâtissez une Station écologique, ralentissez l’industrie ou lancez les projets écologiques.`);
  if (eff < .99) a.push(`Main-d’œuvre insuffisante : la production tourne à ${Math.round(eff * 100)} %. Construisez des Habitations ou attendez la croissance.`);
  if (fed < 1) a.push('Famine : les vivres ne suffisent pas, des habitants meurent. Construisez des Fermes.');
  if (p.strike) a.push('Grève : vivres ou énergie manquent, la moitié des ouvriers ont cessé le travail.');
  const sta = SY(p.sys).sta; if (sta && F(sta.o) && sta.o !== 'me' && p.tax) a.push(`Station de supervision de ${F(sta.o).name} dans ce système : ${Math.round(p.tax * 100)} % de la production de cette colonie lui revient.`);
  return a;
}
// onglet Planète : tout ce qui décrit la colonie
function tabInfo(p, x) {
  const me = F('me'); let h = '';
  for (const a of x.alerts) h += `<div class="hint warn">${esc(a)}</div>`;
  if (p.type !== 'gaz') h += `<div class="row" data-tip="species"><span>Habitants</span><span>${esc(speciesOf(p).name)}</span></div>`;
  { const fe = planetLook(p).feats; if (fe.length) h += `<div class="feats">${fe.map(k => `<span class="chip feat" title="${esc(FEATS[k].d)}">✦ ${FEATS[k].n}</span>`).join('')}</div>`; }
  h += `<div class="stats">
    <div data-tip="ppop"><small>Population</small><b>${p.pop.toFixed(1)} / ${x.pm.toFixed(1)} M</b>${bar(p.pop / x.pm, '#ffe9a8')}</div>
    <div id="tg-workers" data-tip="work"><small>Main-d’œuvre</small><b class="${x.eff < .99 ? 'warnc' : ''}">${Math.round(x.eff * 100)} %</b> <span class="mut sm">${x.wk.toFixed(1)} M requis</span></div>
    <div data-tip="eco" id="tg-eco"><small>Écosystème</small><b style="color:${x.vc}">${Math.round(p.vit)} %</b>${bar(p.vit / 100, x.vc)}</div>
    <div data-tip="rsv"><small>Gisements restants</small><b><span class="r M">${Math.round(p.rsv.M / p.res0.M * 100)} %</span> <span class="r C">${p.res0.C ? Math.round(p.rsv.C / p.res0.C * 100) + ' %' : '—'}</span></b></div>
  </div>
  <div class="row" data-tip="food"><span>Vivres</span><span><b style="color:${x.fc}">${x.food.toFixed(1)} M nourris</b> <span class="mut sm">pour ${p.pop.toFixed(1)} M</span>${p.strike ? ' <span class="chip" style="--c:#ff5a5f">Grève</span>' : ''}${x.fed < 1 ? ' <span class="chip" style="--c:#ff5a5f">Famine</span>' : ''}</span></div>
  <div class="row" data-tip="prod"><span>Production /h</span><span>${['M', 'E', 'C', 'S'].map(k => `<span class="r ${k}">${fmt(ph(x.r[k]))}</span>`).join(' ')}</span></div>
  <div class="row"><span>Type</span><span>${PT[p.type].n} · taille ${p.size}/5 · habitabilité ${Math.round(habOf(p) * 100)} %</span></div>`;
  if (me.capital !== p.id) {
    const cc = capCost(me), wait = CAP_CD - (G().t - me.capMoveT);
    h += `<h3>Gouvernement</h3><div class="bld"><div class="fh"><b>Élire comme capitale</b><button class="btn sm" data-act="capmove" ${wait > 0 || !canPay(me, cc) ? 'disabled' : ''}>Déménager ici</button></div><small>Transfère le gouvernement et le Centre administratif sur ${esc(p.name)}. Utile quand votre capitale s’épuise.${wait > 0 ? ` Disponible dans ${rt(wait)}.` : ''}</small><small>${costHTML(me, cc)}</small></div>`;
  }
  return h;
}
// onglet Défense : tourelles, bouclier, missiles, station de supervision
function tabDef(p) {
  let h = '';
  const t = turretStats(p), L = p.turL || 0, mx = TUR.max(p), q = p.tq ? p.tq.n : 0, upc = TUR.up(L), canUp = L + 1 <= TUR.lvlMax(p);
  h += `<h3>Tourelles</h3><div class="row" data-tip="tur"><span>Tourelles</span><span><b>${t.n}</b> / ${mx} · niveau ${L}${q ? ` · <span class="mut sm">+${q} en construction (${dur(p.tq.t)})</span>` : ''}${p.tup ? ` · <span class="mut sm">niveau ${p.tup.lvl} dans ${dur(p.tup.t)}</span>` : ''}</span></div>
    <div class="acts tur"><button class="btn sm" data-act="turret" data-v="1" ${t.n + q >= mx ? 'disabled' : ''} title="${esc(TUR.d)}">+1 tourelle ${costHTML(F('me'), TUR.cost)}</button>${t.n + q + 3 <= mx ? `<button class="btn sm" data-act="turret" data-v="3">+3</button>` : ''}<button class="btn sm" data-act="turup" ${!canUp || p.tup ? 'disabled' : ''} title="${canUp ? `Puissance ×${TUR.k(L + 1).toFixed(1)} pour toutes les tourelles` : `Requiert Défense orbitale ${L + 1}`}">Améliorer ${canUp ? costHTML(F('me'), upc) : needHTML('Requiert ' + BLD.def.n + ' ' + (L + 1), p.id)}</button></div>`;
  const ms = maxShield(p); h += ms ? `<div class="row"><span>Bouclier</span><span>${fmt(p.shield)} / ${fmt(ms)}</span></div>` : `<div class="row"><span>Bouclier</span><span>${needHTML('Requiert ' + BLD.def.n + ' 1', p.id)}</span></div>`;
  return h + missileBox(p) + stationBox(p);
}
function tabBuild(p) {
  const me = F('me'); let h = '';
  if (p.q.length) h += `<h3>En construction (${p.q.length}/${qSlots(p)})</h3>` + p.q.map((q, i) => `<div class="row"><span>${BLD[q.k].n} → ${q.lvl}</span><span>${rt(q.t)} <button class="btn sm" data-act="bcancel" data-v="${i}" title="Annuler (70 % remboursés)">×</button></span></div>${bar(1 - q.t / q.T)}`).join('');
  else h += `<div class="hint">Aucune construction en cours : le chantier est libre.</div>`;
  const wq = p.wq || [], cap = waitCap(me);
  if (wq.length) h += `<h3>File d’attente (${wq.length}/${cap})</h3>` + wq.map((k, i) => `<div class="row"><span>${i + 1}. ${BLD[k].n}</span><span>${i === 0 && p.wqStall ? '<span class="mut sm">en attente de ressources</span> ' : ''}<button class="btn sm" data-act="unqueue" data-v="${i}" title="Retirer de la file">×</button></span></div>`).join('');
  else if (!cap) h += `<p class="mut sm">Pas de file d’attente : un seul ordre à la fois. La recherche Logistique ajoute une place de file par niveau.</p>`;
  let hidB = 0;
  for (const k of BORDER) {
    const b = BLD[k], L = p.b[k] || 0, lvl = L + 1, req = bReq(p, k), c = bCost(p, k, lvl), inq = p.q.some(q => q.k === k);
    if (b.cap && me.capital !== p.id) continue;
    if (!SET.showAll && !nearB(p, k) && UI.focusB !== k) { hidB++; continue; }
    const busy = p.q.length >= qSlots(p) || inq || wq.length, canQ = busy && wq.length < cap, full = busy && !canQ;
    h += `<div class="bld" data-b="${k}" id="bld-${k}"><div class="fh"><b>${b.n} <span class="lv">${L ? 'niv. ' + L : 'non construit'}</span></b>${req ? needHTML(req, p.id) : `${inq ? '<span class="chip">En cours</span> ' : ''}${!inq || cap ? `<button class="btn sm ${L || canQ ? '' : 'pri'}" data-act="build" data-v="${k}" ${full || (!canQ && !canPay(me, c)) ? 'disabled' : ''} title="${canQ ? 'Payé au démarrage de la construction' : ''}">${canQ ? 'Mettre en file' : L ? 'Améliorer' : 'Construire'}</button>` : ''}`}</div>
      <small>${b.d}${b.wk ? ` · ${b.wk} M travailleurs/niv.` : ''}${LOADTXT(k)}</small><small>${costHTML(me, c)} · ${rt(bTime(k, lvl))}</small></div>`;
  }
  h += eyeBtn(hidB);
  return h;
}
// affichage progressif : on ne montre que ce qui est disponible ou à un niveau près ; l'œil révèle le reste
const gapB = (p, req) => { let n = 0; for (const r in req || {}) n += Math.max(0, req[r] - (p.b[r] || 0)); return n; };
const gapT = (f, req) => { let n = 0; for (const r in req || {}) n += Math.max(0, req[r] - (f.tech[r] || 0)); return n; };
const nearB = (p, k) => (p.b[k] || 0) > 0 || gapB(p, BLD[k].req) <= 1;
const nearP = (p, k) => !!p.proj[k] || gapB(p, PROJ[k].req.b) + gapT(F(p.owner), PROJ[k].req.t) <= 1;
const nearS = (f, p, k) => Math.max(0, SHIP[k].cha - (p.b.cha || 0)) + gapT(f, SHIP[k].req) <= 1;
const nearT = (f, k) => f.tech[k] > 0 || techCap(f, k) > 0;
const EYE = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.4"/></svg>';
const eyeBtn = n => n || SET.showAll ? `<button class="eye ${SET.showAll ? 'on' : ''}" data-act="showall" title="${SET.showAll ? 'Masquer ce qui est encore loin d’être disponible' : 'Afficher aussi ce qui est encore loin d’être disponible'}">${EYE}<span>${SET.showAll ? 'tout est affiché' : n + ' masqué' + (n > 1 ? 's' : '')}</span></button>` : '';
function LOADTXT(k) { const v = {mine: .6, raf: .6, cen: .45, ars: .3, cha: .3, pro: .2, def: .1, lab: .1, gov: .1}[k]; return v ? ` · pollution ${v}/niv.` : k === 'eco' ? ' · dépollue' : ''; }
function tabProj(p) {
  const me = F('me'); let h = '';
  if (p.pq) h += `<h3>Projet en cours</h3><div class="row"><span>${PROJ[p.pq.k].n}</span><span>${rt(p.pq.t)}</span></div>${bar(1 - p.pq.t / p.pq.T, '#ffd36a')}`;
  h += `<p class="mut">Les projets sont de grands chantiers uniques qui transforment durablement la planète. Un seul à la fois.</p>`;
  let megaH = false, hidP = 0;
  for (const k in PROJ) {
    const x = PROJ[k], done = p.proj[k], req = projReq(p, k);
    if (!SET.showAll && !nearP(p, k)) { hidP++; continue; }
    if (x.mega && !megaH) { megaH = true; h += `<h3>Mégastructures</h3><p class="mut sm">Les chantiers de fin de partie. Ils demandent des noyaux exotiques, qu’on n’obtient qu’en abattant les menaces communes lors de raids à plusieurs.</p>`; }
    h += `<div class="bld" data-p="${k}"><div class="fh"><b>${x.n}</b>${done ? '<span class="chip" style="--c:#4fe39a">Achevé</span>' : req ? needHTML(req, p.id) : `<button class="btn sm" data-act="proj" data-v="${k}" ${p.pq || !canPay(me, x.base) ? 'disabled' : ''}>Lancer</button>`}</div><small>${x.d}</small>${done ? '' : `<small>${costHTML(me, x.base)} · ${rt(x.t)}</small>`}</div>`;
  }
  if (h.indexOf('class="bld"') < 0 && !SET.showAll) h += `<div class="hint">Aucun projet n’est encore à votre portée : ils se débloquent avec le niveau des bâtiments.</div>`;
  h += eyeBtn(hidP);
  return h;
}
function tabYard(p) {
  const me = F('me'); let h = '';
  if (!p.b.cha) return `<div class="hint">Construisez un Chantier spatial sur cette planète pour produire des vaisseaux.</div><div class="acts">${needHTML('Requiert ' + BLD.cha.n + ' 1', p.id, 'Construire le Chantier spatial')}</div>`;
  if (p.yard.length) h += `<h3>File du chantier</h3>` + p.yard.map((y, i) => `<div class="row"><span>${y.n} × ${SHIP[y.k].n}</span><span>${i === 0 ? rt(y.t / (1 + .25 * (p.b.cha - 1))) + ' / unité' : 'en attente'}</span></div>${i === 0 ? bar(1 - y.t / y.T) : ''}`).join('');
  if (me.short) h += `<div class="hint warn">Pénurie d’énergie : le chantier est à l’arrêt.</div>`;
  let hidS = 0;
  for (const k of SK) {
    if (!SET.showAll && !nearS(me, p, k)) { hidS++; continue; }
    const s = SHIP[k], req = shipReq(me, p, k), c = shipCost(me, p, k), c5 = {}; for (const r in c) c5[r] = c[r] * 5;
    h += `<div class="bld" data-b="cha"><div class="fh"><b>${mi(k === 'col' ? 'mission-col' : k === 'msl' ? 'mission-atk' : 'ship-' + k)} ${s.n}</b>${req ? needHTML(req, p.id) : `<span><button class="btn sm" data-act="ship" data-v="${k}" data-n="1" ${canPay(me, c) ? '' : 'disabled'}>+1</button> <button class="btn sm" data-act="ship" data-v="${k}" data-n="5" ${canPay(me, c5) ? '' : 'disabled'}>+5</button></span>`}</div>
      <small>${s.d}${s.atk ? ` · attaque ${s.atk} · coque ${s.hp}` : ''}${s.up ? ` · entretien ${s.up * 2} E/h` : ''} · soute ${s.cargo}</small><small>${costHTML(me, c)} · ${rt(s.t)}</small></div>`;
  }
  h += eyeBtn(hidS);
  return h;
}
function tabFleet(p) {
  const me = F('me'), c = UI.comp; let h = `<h3>Vaisseaux en orbite</h3>`;
  for (const k of SK) c[k] = Math.min(c[k] || 0, p.ships[k] || 0);
  if (!shipCount(p.ships)) return h + `<div class="hint">Aucun vaisseau ici. Construisez-en au Chantier.</div>`;
  h += SK.filter(k => p.ships[k]).map(k => k === 'msl' ? '' : `<div class="cmp"><span>${mi(k === 'col' ? 'mission-col' : 'ship-' + k)} ${SHIP[k].n}</span><button class="btn" data-act="cmp" data-v="${k}" data-d="-1" aria-label="Moins">−</button><b>${c[k]}/${p.ships[k]}</b><button class="btn" data-act="cmp" data-v="${k}" data-d="1" aria-label="Plus">+</button><button class="btn sm" data-act="cmp" data-v="${k}" data-d="all">tout</button></div>`).join('');
  const n = shipCount(c), mil = MIL.some(k => c[k] > 0);
  h += `<div class="row"><span>Puissance de la sélection</span><b>${Math.round(milPow(c) * atkM(me) * hpM(me))}</b></div>`;
  h += `<div class="row" data-tip="cargo"><span>Soute de la sélection</span><b>${fleetCargo(c)}${c.son ? ` · ${c.son} scanner${c.son > 1 ? 's' : ''}` : ''}</b></div>`;
  h += `<div class="row"><span>Portée</span><b>${me.tech.pro ? Math.round(range(me)) + ' al' : 'Propulsion 1 requise'}</b></div>`;
  const M = [['col', 'Coloniser', p.ships.col > 0], ['pve', 'Expédition PvE', mil], ['atk', 'Attaquer une planète', mil], ['scout', 'Sonder', p.ships.son > 0], ['mine', 'Expédition minière', fleetCargo(c) > 0], ['gar', 'Renforcer une station', mil && stationsOf('me').length > 0], ['pos', 'Stationner dans un système', n > 0], ['move', 'Transférer', n > 0]];
  h += `${!mil && !c.col && !c.son ? '<p class="mut sm">Sélectionnez des vaisseaux de combat pour les expéditions et assauts.</p>' : ''}<div class="acts">${M.map(([m, l, ok]) => `<button class="btn ${m === 'col' && ok ? 'pri' : ''}" data-act="mission" data-v="${m}" ${ok && (me.tech.pro || m === 'move') ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
  if (!me.tech.pro) h += `<div class="hint">Recherchez Propulsion 1 pour quitter cette planète.</div>`;
  return h;
}
// missiles : une frappe à distance, un tir à la fois
function missileBox(p) {
  const me = F('me'); if (!(me.tech.arm >= 2 && me.tech.pro >= 2)) return `<h3>${mi('mission-atk')} Missiles</h3><p class="mut sm">Débloqués par Armement 2 et Propulsion 2 : une frappe à distance qui fait d’énormes dégâts sur une planète ennemie, une station ou une zone, et ne revient pas.</p>`;
  const n = p.ships.msl || 0;
  return `<h3>Missiles · ${n} en stock</h3><div class="row"><span>Dégâts par impact</span><b>${fmt(missileDmg(me))}</b></div><div class="row"><span>Portée</span><b>${Math.round(missileRange(me, p))}</b></div><p class="mut sm">Plus destructeurs à chaque niveau d’Armement, plus lointains et rapides avec la Propulsion. Les tourelles de la cible peuvent les abattre. Ils se construisent au Chantier.</p><div class="acts"><button class="btn ${n ? 'pri' : ''}" data-act="mslfire" data-v="${p.id}" ${n ? '' : 'disabled'}>Tirer un missile</button></div>`;
}
// envoyer une station de supervision depuis cette planète (les vaisseaux sélectionnés l'escortent et restent en garnison)
function stationBox(p) {
  const me = F('me'), n = stationsOf('me').length, cap = stationCap(me);
  return `<h3>Station de supervision · ${n}/${cap}</h3><p class="mut sm">Une station spatiale part, lentement, vers un système voisin de votre zone : elle étend votre supervision et prélève une part de la production des colonies étrangères du système. Une seule par système. Coût : ${costHTML(me, STATION.cost)}.</p>
    <div class="acts"><button class="btn" data-act="stsend" data-v="${p.id}" ${me.tech.pro && n < cap ? '' : 'disabled'}>Choisir un système</button></div>`;
}
function stationPick(from) {
  const me = F('me'), c = UI.comp, esc_ = SK.filter(k => c[k]).map(k => c[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ');
  const list = stationTargets(me).slice(0, 14);
  if (!list.length) { toast('Aucun système libre à portée de votre zone.'); return; }
  modal({title: 'Envoyer une station de supervision', html: `<p>Départ de ${esc(P(from).name)} · escorte : ${esc_ || 'aucune'} (sélectionnée dans l’onglet Flotte, elle restera en garnison).</p><p>Coût : ${costHTML(me, STATION.cost)}</p>
    <div class="list">${list.map(s => { const fo = [...new Set(s.planets.map(P).filter(q => q.owner && q.owner !== 'me').map(q => q.owner))]; return `<button data-act="stgo" data-v="${s.id}" data-from="${from}"><span>${esc(s.name)}<br><small>${s.planets.length} planète${s.planets.length > 1 ? 's' : ''}${fo.length ? ' · colonies de ' + fo.map(o => esc(F(o).name)).join(', ') : ''}</small></span><b>${rt(stationETA(me, from, s.id))}</b></button>`; }).join('')}</div>`,
    choices: [{l: 'Annuler'}]});
}

// ================= TIROIRS =================
function renderDrawer() {
  const el = $('#drawer'); if (!UI.drawer) { el.hidden = true; last.drawer = null; return; }
  el.hidden = false;
  const h = {tech: drTech, empire: drEmpire, diplo: drDiplo, fleets: drFleets, settings: drSettings, goals: drGoals, more: drMore}[UI.drawer]();
  setHTML(el, `<div class="ph"><h2>${{tech: 'Recherche', empire: 'Empire', diplo: 'Diplomatie', fleets: 'Flottes', settings: 'Réglages', goals: 'Objectifs et raids', more: 'Plus'}[UI.drawer]}</h2><button class="x" data-act="drawer" data-v="${UI.drawer}" aria-label="Fermer">×</button></div>` + h);
}
// ---- objectifs et raids communs ----
function raidCard(R) {
  const z = Z(R.zid), g = G(), me = F('me'), mine = R.members.includes('me'), ok = canJoinRaid('me', R);
  let h = `<div class="card ${mine ? 'on' : ''}"><div class="fh"><b>${esc(z.name)} ${'★'.repeat(z.tier)}</b><span>${R.done ? 'terminé' : `départ dans ${rt(R.t0 - g.t)}`}</span></div>
    <div class="fm"><span>Organisé par ${fspan(R.by)}</span><span>${R.members.length} empire${R.members.length > 1 ? 's' : ''} inscrit${R.members.length > 1 ? 's' : ''}</span></div>
    <small class="mut">${R.members.map(fspan).join(' · ')}</small>`;
  if (!R.done) {
    if (!ok) h += `<div class="hint warn">Raid réservé aux alliés de l’organisateur.</div>`;
    else {
      const pl = owned('me').filter(p => MIL.some(k => p.ships[k] > 0) && inRange(me, p.id, 'z', R.zid));
      if (!pl.length) h += `<p class="mut sm">Aucune de vos planètes n’a de vaisseaux de combat à portée.</p>`;
      for (const p of pl) {
        const s = {}; for (const k of MIL) s[k] = p.ships[k] || 0; const late = g.t + travelTime(me, p.id, 'z', R.zid, s) > R.t0;
        h += `<div class="row"><span>${esc(p.name)} · puissance ${Math.round(milPow(p.ships) * atkM(me) * hpM(me))}</span><span>${late ? '<span class="mut sm">arriverait trop tard</span>' : `<button class="btn sm" data-act="raidjoin" data-v="${R.id}" data-p="${p.id}" data-r=".5">50 %</button> <button class="btn sm pri" data-act="raidjoin" data-v="${R.id}" data-p="${p.id}" data-r="1">Tout envoyer</button>`}</span></div>`;
      }
    }
  }
  return h + `<div class="acts"><button class="btn sm" data-act="zview" data-v="${R.zid}">Voir la zone</button></div></div>`;
}
// téléphone : ce qui ne tient pas dans la barre du bas
function drMore() {
  const goalsN = openRaids().filter(R => !R.members.includes('me') && canJoinRaid('me', R)).length;
  const it = (act, v, ic, l, d, badge = '') => `<button class="morei" data-act="${act}" ${v ? `data-v="${v}"` : ''}>${ic}<span><b>${l}${badge}</b><small>${d}</small></span></button>`;
  return `<div class="morel">${UI.view === 'planet' ? it('drawer', 'diplo', ICON.diplo, 'Diplomatie', 'Relations, alliances, guerres') : ''}${it('drawer', 'empire', ICON.empire, 'Empire', 'Planètes, économie, stations')}${it('empires', '', ICON.web, 'Empires de la galaxie', 'Classement et liens entre empires')}${it('drawer', 'goals', ICON.trophy, 'Objectifs et raids', 'Grands objectifs, raids communs', goalsN ? ` <em class="badge gold">${goalsN}</em>` : '')}${it('help', '', ICON.help, 'Aide', 'Le tutoriel et le guide')}${it('drawer', 'settings', ICON.gear, 'Réglages', 'Qualité graphique, affichage')}</div>`;
}
function drGoals() {
  const me = F('me'), g = G(), done = me.goals || {}; let h = '';
  const open = openRaids(), past = (g.raids || []).filter(R => R.done).slice(-3).reverse();
  h += `<h3>Raids communs</h3><p class="mut sm">Un raid réunit des empires alliés contre une zone dangereuse ou une menace commune. Les alliés de l’organisateur peuvent s’inscrire pendant la fenêtre d’inscription ; le butin est partagé selon la puissance engagée. Les noyaux exotiques, indispensables aux mégastructures, ne tombent que des menaces communes.</p>`;
  h += open.length ? open.map(raidCard).join('') : `<div class="hint">Aucun raid en préparation. Ouvrez une zone dangereuse sur la carte pour en organiser un.</div>`;
  const men = g.zones.filter(z => ZT[z.tier - 1].group);
  if (men.length) h += `<h3>Menaces communes</h3>` + men.map(z => `<div class="row"><span>${esc(z.name)} ${z.cd > g.t ? `<span class="mut sm">abattue, revient dans ${rt(z.cd - g.t)}</span>` : '<span class="chip" style="--c:#ff3df0">active</span>'}</span><button class="btn sm" data-act="zview" data-v="${z.id}">Voir</button></div>`).join('');
  if (past.length) h += `<h3>Derniers raids</h3>` + past.map(R => `<div class="row"><span>${esc(Z(R.zid).name)}</span><span class="mut sm">${R.members.length} empire${R.members.length > 1 ? 's' : ''}</span></div>`).join('');
  const n = GOALS.filter(x => done[x.id]).length;
  h += `<h3>Objectifs (${n}/${GOALS.length})</h3>${bar(n / GOALS.length, '#ffd36a')}`;
  for (const x of GOALS) {
    const ok = done[x.id], pr = !ok && x.p ? x.p(me) : null;
    h += `<div class="goal ${ok ? 'ok' : ''}"><span class="gi">${ok ? '✓' : ''}</span><div><b>${esc(x.n)}</b><small>${esc(x.d)}</small>${pr ? `<small class="mut">${Math.min(pr[0], pr[1])} / ${pr[1]}</small>` : ''}<small>${costHTML(null, x.rew)}</small></div></div>`;
  }
  return h;
}
function drTech() {
  const me = F('me'); let h = '';
  if (me.rq) h += `<div class="card on"><div class="fh"><b>${TECH[me.rq.k].n} niveau ${me.rq.lvl}</b><span>${rt(me.rq.t)}</span></div>${bar(1 - me.rq.t / me.rq.T)}</div>`;
  else h += `<div class="hint">Aucune recherche en cours. Une seule recherche à la fois pour tout l’empire.</div>`;
  const lockedBy = new Set(); let hidT = 0;
  for (const k in TECH) {
    if (!SET.showAll && !nearT(me, k)) { hidT++; lockedBy.add(BLD[TECH[k].bld].n); continue; }
    const t = TECH[k], L = me.tech[k], cap = techCap(me, k), c = techCost(k, L + 1);
    const blocked = cap < L + 1 ? `Requiert ${BLD[t.bld].n} ${L + 1}` : null;
    h += `<div class="card"><div class="fh"><b>${t.n} <span class="lv">niv. ${L}</span></b>${blocked ? needHTML(blocked) : `<button class="btn sm pri" data-act="research" data-v="${k}" ${me.rq || !canPay(me, c) ? 'disabled' : ''}>Rechercher</button>`}</div><small>${t.d}</small><small>${costHTML(me, c)} · ${rt(techTime(k, L + 1))}</small></div>`;
  }
  if (hidT) h += `<p class="mut sm">${hidT} recherche${hidT > 1 ? 's' : ''} se débloquer${hidT > 1 ? 'ont' : 'a'} avec : ${[...lockedBy].map(n => needHTML('Requiert ' + n)).join(' ')}</p>`;
  h += eyeBtn(hidT);
  return h;
}
const fmtS = v => (v < 1.05 ? '1' : v.toFixed(1).replace('.', ',').replace(',0', '')) + ' s';
function mineUpHTML(me) {
  const mu = me.mu || {};
  let h = `<h3 id="mineups">Extraction manuelle</h3><p class="mut sm">Améliorations valables pour tout l’empire. Les premiers niveaux ne coûtent presque rien, les derniers coûtent une fortune.</p>`;
  for (const k in MINE_UP) {
    const U = MINE_UP[k], L = mu[k] || 0, max = L >= U.max, v = U.v(L), nv = max ? v : U.v(L + 1), c = max ? null : U.cost(L);
    const fv = x => k === 'cd' ? fmtS(x) : k === 'yld' ? '×' + x.toFixed(2).replace('.', ',').replace(/,?0+$/, '') : x + ' coups';
    h += `<div class="bld"><div class="fh"><b>${U.n} <span class="lv">niv. ${L}/${U.max}</span></b>${max ? '<span class="chip" style="--c:#4fe39a">Maximum</span>' : `<button class="btn sm" data-act="mineup" data-v="${k}" ${canPay(me, c) ? '' : 'disabled'}>Améliorer</button>`}</div>
      <small>${U.d.replace('{v}', fv(v))}</small><small>${max ? '' : `Niveau ${L + 1} : ${fv(nv)} · ${costHTML(me, c)}`}</small></div>`;
  }
  return h;
}
function drEmpire() {
  const me = F('me'), mine = owned('me').slice().sort((a, b) => (b.id === me.capital) - (a.id === me.capital));
  let h = `<div class="fh"><span class="fn" style="--c:${me.color}">${esc(me.name)}</span><span class="chip" style="--c:${me.color}">${DOCS[me.doc].n}</span></div><p class="mut">${DOCS[me.doc].d}</p>`;
  h += `<div class="row"><span>Colonies gérables</span><b>${mine.length} / ${colonyCap(me)}</b></div><small class="mut">3 + Administration + Centre administratif de la capitale + artefacts.</small>`;
  h += mineUpHTML(me);
  if (protectedMe()) h += `<div class="hint">Protection des nouveaux arrivants : les autres empires ne peuvent pas vous attaquer avant ${rt(protLeft('me'))}, tant que vous avez moins de 6 planètes et que vous n’attaquez personne.</div>`;
  h += `<h3>Planètes</h3><div class="list">` + mine.map(p => `<button data-act="open" data-v="${p.id}"><span>${me.capital === p.id ? '◆ ' : ''}${esc(p.name)}<br><small>${PT[p.type].n} · ${p.pop.toFixed(1)} M hab.</small></span><span style="text-align:right"><small>${p.q.length ? BLD[p.q[0].k].n + ' · ' + rt(p.q[0].t) : '<span class="warnc">file libre</span>'}</small></span></button>`).join('') + `</div>`;
  h += `<h3>Artefacts (${me.arts.length}/${Object.keys(ARTS).length})</h3>`;
  h += `<div class="arts">${Object.entries(ARTS).map(([k, a]) => `<div class="art ${me.arts.includes(k) ? 'got' : ''}" title="${esc(a.d)}"><i></i><b>${me.arts.includes(k) ? esc(a.n) : '???'}</b><small>${me.arts.includes(k) ? esc(a.d) : 'À découvrir en zone PvE'}</small></div>`).join('')}</div>`;
  const sy = window.CR_SYNC;
  h += `<h3>Univers</h3><div class="row"><span>Vitesse</span><b>×${G().speed}</b></div>`;
  if (sy && sy.code) h += `<div class="row" title="Ouvrez le jeu avec ?code=${esc(sy.code)} sur un autre appareil pour retrouver cet univers"><span>Sauvegarde serveur</span><b>${sy.ok === false ? '<span class="warnc">hors ligne</span>' : esc(sy.code)}</b></div><small class="mut">Sur un autre appareil, ajoutez <code>?code=${esc(sy.code)}</code> à l’adresse du jeu.</small>`;
  h += `<div class="acts"><button class="btn sm red" data-act="wipe">Abandonner et recréer un univers</button></div>`;
  return h;
}
// ---------- réglages : profil du joueur, qualité graphique, partie ----------
function drSettings() {
  const me = F('me'), sy = window.CR_SYNC; let pseudo = ''; try { pseudo = localStorage.getItem('cr-pseudo') || ''; } catch (e) {}
  let h = `<h3>Votre civilisation</h3>
    <label class="fl" for="st-name">Nom</label><input class="inp" id="st-name" maxlength="28" value="${esc(me.name)}">
    ${NET.on ? `<label class="fl" for="st-pseudo">Pseudo (affiché au classement)</label><input class="inp" id="st-pseudo" maxlength="20" value="${esc(me.pseudo || pseudo)}">` : ''}
    <label class="fl">Couleur</label><div class="sw" id="st-sw">${PCOLORS.map(c => `<button type="button" style="--c:${c}" class="${c === me.color ? 'on' : ''}" data-act="stcolor" data-v="${c}" aria-label="Couleur ${c}"></button>`).join('')}<label class="swc" title="Autre couleur"><input type="color" id="st-color" value="${me.color}"></label></div>
    <div class="acts"><button class="btn pri" data-act="stsave">Enregistrer le profil</button><span class="mut sm" id="st-msg"></span></div>`;
  { const v = vol(), sl = (k, l, val) => `<label class="fl" for="vol-${k}">${l} <b id="vol-${k}-v">${Math.round(val * 100)} %</b></label><input type="range" class="rng" id="vol-${k}" data-vol="${k}" min="0" max="100" step="5" value="${Math.round(val * 100)}">`;
    h += `<h3>Son</h3>${sl('music', 'Musique', v.music)}${sl('sfx', 'Bruitages et alertes', v.sfx)}<div class="acts"><button class="btn ${v.mute ? 'pri' : ''}" data-act="mute">${v.mute ? 'Réactiver le son' : 'Couper tout le son'}</button></div><p class="mut sm">La musique suit votre position : galaxie, colonie, et combat dès qu’une bataille éclate ou qu’une attaque approche.</p>`; }
  { const el = document.documentElement, full = !!(document.fullscreenElement || document.webkitFullscreenElement); if (el.requestFullscreen || el.webkitRequestFullscreen) h += `<h3>Affichage</h3><div class="acts"><button class="btn" data-act="fullscr">${full ? 'Quitter le plein écran' : 'Passer en plein écran'}</button></div>`; }
  h += `<h3>Qualité graphique</h3><div class="qopts">${Object.entries(QUALS).map(([k, q]) => `<button class="${SET.quality === k ? 'on' : ''}" data-act="stqual" data-v="${k}"><b>${q.n}</b><span>${q.d}</span></button>`).join('')}</div>
    <p class="mut sm">Le changement s’applique tout de suite. Le lissage des bords suit au prochain chargement de la page.</p>`;
  const perm = typeof Notification === 'undefined' ? 'none' : Notification.permission;
  h += `<h3>Notifications</h3><p class="mut sm">Quand l’onglet du jeu est en arrière-plan : attaques, objectifs, artefacts, propositions diplomatiques et raids communs auxquels vous pouvez vous joindre.</p>
    <div class="acts">${perm === 'none' ? '<span class="mut sm">Votre navigateur ne les gère pas.</span>' : perm === 'denied' ? '<span class="mut sm">Bloquées dans les réglages du navigateur pour ce site.</span>' : `<button class="btn ${SET.notif && perm === 'granted' ? '' : 'pri'}" data-act="stnotif">${SET.notif && perm === 'granted' ? 'Désactiver les notifications' : 'Activer les notifications'}</button>`}</div>`;
  h += `<h3>Votre partie</h3>`;
  if (sy && sy.code) h += `<div class="row"><span>Code de sauvegarde</span><b>${esc(sy.code)}</b></div><p class="mut sm">Pour reprendre cette partie sur un autre appareil, ouvrez le lien de l’univers en ajoutant <code>?code=${esc(sy.code)}</code> à la fin de l’adresse.</p>`;
  h += `<div class="acts"><button class="btn" data-act="help">Aide</button><button class="btn" data-act="tutoagain">Revoir le tutoriel</button><a class="btn" href="./">Site de Cosmic Reign</a></div>`;
  return h;
}
// projets d'alliance : chacun verse sa part, la barre montre l'avancement ; actifs tant que l'alliance tient
function allyProjHTML(f) {
  const me = F('me'), pr = allyProj('me', f.id); let h = `<div class="aproj"><b class="sm">Projets communs</b>`;
  for (const k in APROJ) {
    const P_ = APROJ[k], j = pr[k] || {paid: {M: 0, E: 0, C: 0}, by: {}}, tot = Object.values(P_.cost).reduce((a, b) => a + b, 0), paid = Object.keys(P_.cost).reduce((a, r) => a + Math.min(j.paid[r] || 0, P_.cost[r]), 0);
    const left = {}; for (const r in P_.cost) left[r] = Math.max(0, P_.cost[r] - (j.paid[r] || 0));
    const mine = j.by && j.by.me ? Math.round(j.by.me / tot * 100) : 0;
    h += `<div class="bld"><div class="fh"><b>${P_.n}</b>${j.done ? '<span class="chip" style="--c:#4fe39a">Actif</span>' : `<span class="mut sm">${Math.round(paid / tot * 100)} %</span>`}</div><small>${P_.d}</small>`;
    const lock = P_.req && !(pr[P_.req] || {}).done;
    if (lock && !j.done) h += `<small class="mut">Requiert « ${APROJ[P_.req].n} ».</small>`;
    else if (!j.done) h += `${bar(paid / tot, '#3ad1ff')}<small>Reste : ${costHTML(me, left)}${mine ? ` · votre part : ${mine} %` : ''}</small><div class="acts"><button class="btn sm" data-act="acontrib" data-v="${k}" data-f="${f.id}" data-r=".25">Verser 25 %</button><button class="btn sm pri" data-act="acontrib" data-v="${k}" data-f="${f.id}" data-r="1">Tout ce que je peux</button></div>`;
    h += `</div>`;
  }
  return h + `</div>`;
}
function drDiplo() {
  const me = F('me'), pm = Math.max(1, powerOf('me')); let h = '';
  if (me.vassalOf) { const w = rebelWait(me); h += `<div class="hint warn">Vous versez ${Math.round(me.trib * 100)} % de votre production à ${esc(F(me.vassalOf).name)}, qui vous protège. ${w > 0 ? `Rébellion possible dans ${rt(w)}.` : `Vous pouvez vous soulever : la ${VASSAL.rage} double l’attaque et la défense de vos flottes pendant ${Math.round(VASSAL.boost / 60)} minutes.`}</div>`; }
  if (me.rebelUntil > G().t) h += `<div class="hint">${VASSAL.rage} : attaque et défense ×${VASSAL.boostK} encore ${rt(me.rebelUntil - G().t)}. Reprenez vos systèmes !</div>`;
  for (const f of majors()) {
    if (f.id === 'me') continue;
    if (!f.joined) { h += `<div class="fac"><div class="fh"><span class="fn" style="--c:${f.color}">${esc(f.name)}</span><span class="chip" style="--c:#8d97b8">En exil</span></div></div>`; continue; }
    if (!metF('me', f.id)) { h += `<div class="fac unk"><div class="fh"><span class="fn" style="--c:${f.color}">${embI(f)}${esc(f.name)}</span><span class="chip" style="--c:#8d97b8">Pas encore rencontré</span></div><p class="mut sm">On ne connaît de lui que son nom, son emblème et sa zone. Envoyez une sonde ou une flotte dans sa zone de supervision pour le rencontrer.</p><div class="acts">${f.capital != null ? `<button class="btn sm" data-act="locate" data-v="${f.capital}">Voir sa zone</button>` : ''}</div></div>`; continue; }
    const r = rel('me', f.id), p = powerOf(f.id), att = Math.round(f.att.me || 0), n = owned(f.id).length;
    const [st_, sc] = f.vassalOf === 'me' ? ['Votre protectorat', '#4fe39a'] : me.vassalOf === f.id ? ['Votre protecteur', '#ffb02e'] : r === 'guerre' ? ['Guerre', '#ff5a5f'] : r === 'alliance' ? ['Alliance', '#3ad1ff'] : ['Paix', '#b9c6d6'];
    const b = (v, l, cls = '') => `<button class="btn sm ${cls}" data-act="dip" data-v="${v}" data-f="${f.id}">${l}</button>`;
    let a = '';
    if (f.vassalOf === 'me') a = `<span class="mut sm">Tribut</span>${taxBtns('vtax', f.id, f.trib || 0)}` + b('free', 'Libérer') + b('gift', 'Cadeau (500 M, 500 E)');
    else if (me.vassalOf === f.id) a = rebelWait(me) > 0 ? `<span class="mut sm">Rébellion possible dans ${rt(rebelWait(me))}</span>` : b('rebel', 'Se soulever', 'red');
    else if (r === 'guerre') a = b('peace', 'Proposer la paix') + b('demand', 'Imposer la tutelle', 'pri');
    else if (r === 'alliance') a = b('gift', 'Cadeau (500 M, 500 E)') + b('unally', 'Rompre', 'red');
    else a = b('war', 'Déclarer la guerre', 'red') + b('ally', 'Alliance') + b('gift', 'Cadeau (500 M, 500 E)');
    const wars = majors().filter(o => o.id !== f.id && o.id !== 'me' && atWar(f.id, o.id)).map(o => esc(o.name)).join(', ');
    h += `<div class="fac"><div class="fh"><span class="fn" style="--c:${f.color}">${esc(f.name)}</span><span class="chip" style="--c:${sc}">${st_}</span></div>
      <div class="fm">${f.pseudo ? `<span class="chip" style="--c:#ffffff">${esc(f.pseudo)}</span>` : ''}<span>${DOCS[f.doc].n}</span><span>${n} planète${n > 1 ? 's' : ''}</span><span>Puissance ${fmt(p)} (${p > pm ? '×' + (p / pm).toFixed(1) : Math.round(p / pm * 100) + ' %'})</span>${f.vassalOf && f.vassalOf !== 'me' ? `<span>Sous la tutelle de ${esc(F(f.vassalOf).name)}</span>` : ''}${wars ? `<span>En guerre : ${wars}</span>` : ''}</div>
      <div class="att">Relation <div class="bar"><i style="left:${att < 0 ? 50 + att / 2 : 50}%;width:${Math.abs(att) / 2}%;background:${att < 0 ? '#ff5a5f' : '#4fe39a'}"></i></div><b>${att}</b></div>
      <div class="acts">${a}<button class="btn sm" data-act="dm" data-v="${f.id}">Message</button>${f.capital != null ? `<button class="btn sm" data-act="locate" data-v="${f.capital}">Localiser</button>` : ''}</div>${r === 'alliance' ? allyProjHTML(f) : ''}</div>`;
  }
  return h;
}
function drFleets() {
  let g = G(), mine = g.fleets.filter(f => f.owner === 'me'), threats = g.fleets.filter(f => f.owner !== 'me' && (f.mis === 'atk' || f.mis === 'pill' || f.mis === 'missile') && f.tk === 'p' && P(f.tid).owner === 'me' && fleetVisible('me', f));
  const tname = fl => fl.tk === 'z' ? Z(fl.tid).name : fl.tk === 's' ? SY(fl.tid).name : fl.tk === 'f' ? 'flotte' : P(fl.tid).name;
  const row = (fl, c) => `<button data-act="locfl" data-v="${fl.id}"><span>${fl.owner === 'me' ? '' : `<span style="color:${F(fl.owner).color}">${esc(F(fl.owner).name)}</span> → `}${esc(missionName(fl.mis === 'ret' ? 'ret' : fl.mis)).replace('ret', 'Retour')} · ${esc(tname(fl))}<br><small>${SK.filter(k => fl.ships[k]).map(k => fl.ships[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ')}</small></span><span style="text-align:right;color:${c}">${rt(fl.T - fl.t)}</span></button>`;
  let h = '';
  const spot = g.fleets.filter(f => f.owner !== 'me' && !threats.includes(f) && fleetVisible('me', f));
  h += `<h3>Repli automatique</h3>${retreatRow(null)}`;
  { const reps = (F('me').reps || []).slice(0, 6); if (reps.length) h += `<h3>Rapports de bataille</h3><div class="list">${reps.map(r => { const v = repView(r); return `<button data-act="rep" data-v="${r.id}"><span><span style="color:${v.good ? '#7be3a4' : '#ff9a9d'}">${esc(v.title)}</span><br><small>${r.rounds} manches · ${ago(r.t)}</small></span></button>`; }).join('')}</div>`; }
  if (threats.length) h += `<h3 style="color:#ff9a9d">Menaces en approche</h3><div class="list">${threats.map(f => row(f, '#ff9a9d')).join('')}</div>`;
  const landed = mine.filter(fl => fl.land);
  if (landed.length) h += `<h3>Expéditions minières</h3><div class="list">${landed.map(fl => `<button data-act="open" data-v="${fl.tid}"><span>${esc(P(fl.tid).name)}<br><small>Soute ${Math.floor(cargoOf(fl))} / ${fleetCargo(fl.ships)}${fl.finds ? ` · ${fl.finds} trouvaille${fl.finds > 1 ? 's' : ''}` : ''}</small></span><span>${Math.round(cargoOf(fl) / fleetCargo(fl.ships) * 100)} %</span></button>`).join('')}</div>`;
  if (spot.length) h += `<h3>Flottes repérées</h3><p class="mut sm">Vous ne voyez les flottes étrangères que dans vos zones de supervision (et celles de vos alliés reliés par un projet commun).</p><div class="list">${spot.map(f => row(f, F(f.owner).color)).join('')}</div>`;
  { const sts = stationsOf('me'); h += `<h3>Stations de supervision · ${sts.length}/${stationCap(F('me'))}</h3>` + (sts.length ? `<div class="list">${sts.map(s => `<button data-act="locsys" data-v="${s.id}"><span>${esc(s.name)}<br><small>${Math.floor(s.sta.n ?? STATION.guns)}/${STATION.guns} batteries · garnison ${shipCount(s.sta.ships || {})} · prélèvement ${Math.round(s.sta.tax * 100)} %</small></span></button>`).join('')}</div>` : `<div class="hint">Vos colonies surveillent leurs environs. Pour étendre votre zone, envoyez une station de supervision vers un système voisin depuis l’onglet Flotte d’une planète.</div>`); }
  mine = mine.filter(fl => !fl.land);
  h += `<h3>Vos flottes en vol</h3>` + (mine.length ? `<div class="list">${mine.map(f => row(f, 'inherit')).join('')}</div>` : `<div class="hint">Aucune flotte en vol.</div>`);
  h += `<h3>Garnisons</h3><div class="list">` + owned('me').filter(p => shipCount(p.ships)).map(p => `<button data-act="open" data-v="${p.id}"><span>${esc(p.name)}<br><small>${SK.filter(k => p.ships[k]).map(k => p.ships[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ')}</small></span><span>${Math.round(milPow(p.ships))}</span></button>`).join('') + `</div>`;
  return h;
}

// ================= JOURNAL, BANDEAU, TUTO =================
export function mergedLog(n) { const me = F('me'); return [...(me && me.log || []), ...G().log].sort((a, b) => b.t - a.t || (b.id || 0) - (a.id || 0)).slice(0, n); }
// propositions reçues, artefacts découverts, exil : détectés dans l'état (marche en local comme en ligne)
const seen = {offers: new Set(), art: new Set(), ids: new Set(), raids: new Set(), init: false, unread: 0};
// notifications du navigateur, seulement quand l'onglet est en arrière-plan
function notify(title, body) {
  if (typeof document === 'undefined' || !document.hidden) return;
  seen.unread++; document.title = `(${seen.unread}) Cosmic Reign`;
  if (!SET.notif || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try { const n = new Notification(title, {body: body.replace(/<[^>]+>/g, ''), tag: 'cr-' + title, icon: 'favicon.svg'}); n.onclick = () => { window.focus(); n.close(); }; } catch (e) {}
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { seen.unread = 0; document.title = 'Cosmic Reign'; } });
function watchEvents() {
  const me = F('me'); if (!me) return;
  if (!seen.init) { seen.init = true; for (const l of me.log || []) { seen.ids.add(l.id); if (l.c === 'art') seen.art.add(l.id); } for (const R of G().raids || []) seen.raids.add(R.id); }
  seen.reps = seen.reps || new Set(); const firstR = !seen.repInit; seen.repInit = true;
  for (const r of me.reps || []) { if (seen.reps.has(r.id)) continue; seen.reps.add(r.id); if (firstR) continue;
    const v = repView(r); sfx(v.good ? 'goal' : 'war', 1200);
    if (watching(r.loc)) setTimeout(() => showReport(r.id), 9000); else // on laisse d'abord se jouer l'épilogue (regroupement, départ)
      toast(`${v.title}. Le rapport est dans Flottes et dans les messages.`); }
  for (const l of me.log || []) {
    if (seen.ids.has(l.id)) continue; seen.ids.add(l.id);
    if (l.c === 'goal') { modal({title: 'Objectif accompli !', text: l.m.replace(/<[^>]+>/g, ''), choices: [{l: 'Continuer', p: 1}, {l: 'Voir les objectifs', fn: () => { UI.drawer = 'goals'; renderAll(true); }}]}); notify('Objectif accompli', l.m); }
    else if (l.c === 'alert') { sfx('alert', 1500); combat(); toast(l.m.replace(/<[^>]+>/g, '')); notify('Attaque en approche !', l.m); }
    else if (l.c === 'zone') { sfx('zone', 1200); toast(l.m.replace(/<[^>]+>/g, '')); notify('Zone de supervision', l.m); }
    else if (l.c === 'war' || l.c === 'crisis') { sfx('war', 1500); notify('Cosmic Reign : alerte', l.m); }
    else if (l.c === 'gold' || l.c === 'art') { sfx('goal', 1500); notify('Cosmic Reign', l.m); }
    else if (l.c === 'good') sfx('done', 800);
  }
  for (const m of G().msgs || []) {
    if (seen.ids.has('m' + m.id)) continue; seen.ids.add('m' + m.id); if (!seen.msgInit || m.from === 'me') continue;
    if (m.to === 'me' || m.to === 'ally') sfx('message', 800);
    if (m.to === 'me') { const f = F(m.from); notify('Message de ' + (f ? f.pseudo || f.name : '?'), m.m); if (!UI.msgOpen || UI.mch !== 'dm' || UI.mdm !== m.from) toast(`Message de ${f ? f.pseudo || f.name : '?'} : ${m.m.slice(0, 80)}`); }
    else if (m.to === 'ally') notify('Alliance', m.m);
  }
  seen.msgInit = true;
  for (const R of openRaids()) {
    if (seen.raids.has(R.id)) continue; seen.raids.add(R.id);
    if (R.by === 'me' || !canJoinRaid('me', R)) continue;
    const t = `Votre allié ${F(R.by).name} appelle à un raid commun contre ${Z(R.zid).name} (départ dans ${rt(R.t0 - G().t)}).`;
    toast(t + ' Voir Objectifs.'); notify('Raid commun', t);
  }
  for (const o of me.offers || []) {
    if (seen.offers.has(o.id) || !F(o.from)) continue; seen.offers.add(o.id); notify('Proposition diplomatique', OFFER[o.type](o, F(o.from)).title);
    const t = OFFER[o.type](o, F(o.from));
    modal({title: t.title, text: t.text, choices: [{l: t.yes, p: 1, fn: () => { const r = doAction('offer', {id: o.id, ok: true}); if (r) toast(r); }}, {l: t.no, fn: () => doAction('offer', {id: o.id, ok: false})}]});
  }
  for (const l of me.log || []) if (l.c === 'art' && !seen.art.has(l.id)) { seen.art.add(l.id); modal({title: 'Artefact découvert !', text: l.m.replace(/<[^>]+>/g, ''), choices: [{l: 'Magnifique', p: 1}]}); }
  if ((me.dead || me.exile) && UI.mode !== 'choose' && UI.deadSeen !== me.deadT) {
    // la civilisation s'est éteinte : écran de fin, puis on peut en fonder une nouvelle si le monde accepte encore des venus
    UI.deadSeen = me.deadT; const open = worldOpen(), age = me.joinT != null ? G().t - me.joinT : 0;
    const html = `<p>Votre dernier monde est tombé : votre civilisation s’est éteinte.</p><ul class="how"><li>Elle aura duré ${rt(Math.max(0, age))}.</li><li>Science accumulée : ${Object.values(me.tech).reduce((a, b) => a + b, 0)} niveaux de recherche.</li><li>${(me.arts || []).length} artefact${(me.arts || []).length > 1 ? 's' : ''} découvert${(me.arts || []).length > 1 ? 's' : ''}.</li></ul>`
      + (open ? `<p>Il reste ${freeWorlds()} monde${freeWorlds() > 1 ? 's' : ''} vierge${freeWorlds() > 1 ? 's' : ''} habitable${freeWorlds() > 1 ? 's' : ''} : vous pouvez fonder une nouvelle civilisation, en repartant de zéro.</p>` : '<p>Toutes les planètes viables ont été prises : cet univers n’accepte plus de nouvelles civilisations. Vous pouvez continuer à l’observer.</p>');
    if (open) { UI.mode = 'choose'; UI.cands = startCandidates(); GX.cands = UI.cands; goMap(); }
    else goMap();
    modal({title: 'Votre civilisation s’est éteinte', html, choices: [{l: open ? 'Fonder une nouvelle civilisation' : 'Observer la galaxie', p: 1}]});
  }
}
// ================= MESSAGES ET ÉVÉNEMENTS =================
// panneau qu'on cache ou rouvre avec l'icône Messages : historique des événements, canal général, alliance, messages privés
const RKEY = () => 'cr-read-' + (NET.on && NET.uni ? NET.uni.id : 'solo');
function readP() { if (!UI.read) { try { UI.read = JSON.parse(localStorage.getItem(RKEY()) || 'null'); } catch (e) {} if (!UI.read) { const mx = maxId(); UI.read = {ev: mx, gen: mx, ally: mx, dm: {}, dm0: mx}; } } return UI.read; }
const saveRead = () => { try { localStorage.setItem(RKEY(), JSON.stringify(UI.read)); } catch (e) {} };
const maxId = () => Math.max(0, ...(G().msgs || []).map(m => m.id), ...((F('me') && F('me').log) || []).map(l => l.id || 0));
const myMsgs = () => G().msgs || [];
const dmWith = (m, fid) => (m.from === 'me' && m.to === fid) || (m.from === fid && m.to === 'me');
const dmPeers = () => [...new Set(myMsgs().filter(m => m.to && m.to !== 'ally').map(m => m.from === 'me' ? m.to : m.from))].filter(F);
function unread(ch, fid) {
  const R = readP(), M = myMsgs();
  if (ch === 'ev') return ((F('me').log) || []).filter(l => l.c === 'alert' && l.id > R.ev).length;
  if (ch === 'gen') return M.filter(m => !m.to && m.from !== 'me' && m.id > R.gen).length;
  if (ch === 'ally') return M.filter(m => m.to === 'ally' && m.from !== 'me' && m.id > R.ally).length;
  if (fid) return M.filter(m => m.from === fid && m.to === 'me' && m.id > (R.dm[fid] ?? R.dm0)).length;
  return dmPeers().reduce((a, f) => a + unread('dm', f), 0);
}
const msgBadge = () => unread('dm') + unread('ev');
function openMsgs(ch, fid) { UI.msgOpen = true; if (ch) UI.mch = ch; if (fid) UI.mdm = fid; saveSettings({msgOpen: true}); renderAll(true); setTimeout(() => { const i = $('#msgs input'); if (i && ch && ch !== 'ev' && !matchMedia('(pointer: coarse)').matches) i.focus(); }, 50); }
function initMsgs() {
  if ($('#msgs')) return;
  const el = document.createElement('aside'); el.id = 'msgs'; el.className = 'hud'; el.hidden = true;
  el.innerHTML = `<div class="mh"><div class="mtabs"></div><button class="x" data-act="msgs" aria-label="Masquer les messages">×</button></div><div class="mto"></div><div class="mlist" aria-live="polite"></div>
    <form class="msend"><input class="inp" maxlength="300" placeholder="Votre message" aria-label="Message"><button class="btn sm pri" type="submit">Envoyer</button></form>`;
  document.body.appendChild(el);
  el.querySelector('form').addEventListener('submit', e => {
    e.preventDefault(); const i = el.querySelector('input'), m = i.value.trim(); if (!m) return;
    const to = UI.mch === 'ally' ? 'ally' : UI.mch === 'dm' ? UI.mdm : null; if (UI.mch === 'dm' && !to) { toast('Choisissez un destinataire.'); return; }
    const r = doAction('chat', {to, m}); if (typeof r === 'string') { toast(r); return; } i.value = ''; last.mlist = null; renderMsgs();
  });
}
const ago = t => { const d = (G().t - t) / (G().speed || 1); return d < 60 ? 'à l’instant' : 'il y a ' + dur(d); };
const who = fid => { const f = F(fid); if (!f) return '?'; return fid === 'me' ? '<b class="own" style="--c:var(--me)">Vous</b>' : `<b class="own" style="--c:${f.color}">${esc(f.pseudo || f.name)}</b>${f.pseudo ? ` <small class="mut">${esc(f.name)}</small>` : ''}`; };
function renderMsgs() {
  initMsgs(); const el = $('#msgs'), me = F('me'); el.hidden = !UI.msgOpen; document.body.classList.toggle('msgs-open', !!UI.msgOpen); if (!UI.msgOpen) return;
  const ch = UI.mch || 'ev', R = readP(), allies = majors().filter(o => o.id !== 'me' && rel('me', o.id) === 'alliance');
  const tab = (k, l) => { const n = unread(k); return `<button class="${ch === k ? 'on' : ''}" data-act="mch" data-v="${k}">${l}${n ? ` <em class="badge">${n}</em>` : ''}</button>`; };
  setHTML(el.querySelector('.mtabs'), tab('ev', 'Événements') + tab('gen', 'Général') + tab('ally', 'Alliance') + tab('dm', 'Privé'));
  let to = '', list = '';
  const line = m => `<div class="mm ${m.from === 'me' ? 'mine' : ''}"><div>${who(m.from)} <small class="mut">${ago(m.t)}</small></div><p>${esc(m.m)}</p></div>`;
  if (ch === 'ev') {
    list = mergedLog(80).map(l => `<div class="ev ${l.c}"><small class="mut">${ago(l.t)}</small> ${l.m}${l.rep != null ? ` <button class="btn sm rpb" data-act="rep" data-v="${l.rep}">Rapport</button>` : ''}</div>`).join('') || '<p class="mut">Aucun événement.</p>';
    R.ev = Math.max(R.ev, ...((me.log || []).map(l => l.id || 0)));
  } else if (ch === 'gen') {
    list = myMsgs().filter(m => !m.to).map(line).join('') || '<p class="mut">Le canal général est calme. Lancez la conversation.</p>'; R.gen = maxId();
  } else if (ch === 'ally') {
    to = allies.length ? `<small class="mut">Vos alliés : ${allies.map(o => esc(o.pseudo || o.name)).join(', ')}</small>` : '<small class="mut">Vous n’avez pas encore d’allié : proposez une alliance depuis la Diplomatie.</small>';
    list = myMsgs().filter(m => m.to === 'ally').map(line).join('') || '<p class="mut">Aucun message d’alliance.</p>'; R.ally = maxId();
  } else {
    const peers = [...new Set([...dmPeers(), ...majors().filter(o => o.id !== 'me' && o.joined).map(o => o.id)])];
    if (!UI.mdm || !F(UI.mdm)) UI.mdm = dmPeers()[0] || peers[0] || null;
    to = `<select class="inp" data-dm>${peers.map(fid => { const f = F(fid), n = unread('dm', fid); return `<option value="${fid}" ${fid === UI.mdm ? 'selected' : ''}>${esc(f.pseudo || f.name)}${f.pseudo ? ' · ' + esc(f.name) : ''}${n ? ` (${n})` : ''}</option>`; }).join('')}</select>`;
    list = UI.mdm ? (myMsgs().filter(m => dmWith(m, UI.mdm)).map(line).join('') || '<p class="mut">Pas encore de message avec cet empire.</p>') : '<p class="mut">Choisissez un empire.</p>';
    if (UI.mdm) R.dm[UI.mdm] = maxId();
  }
  saveRead();
  setHTML(el.querySelector('.mto'), to);
  const L = el.querySelector('.mlist'), atBottom = L.scrollHeight - L.scrollTop - L.clientHeight < 40;
  if (last.mlist !== list) { last.mlist = list; L.innerHTML = list; if (atBottom || last.mch !== ch) L.scrollTop = ch === 'ev' ? 0 : L.scrollHeight; }
  last.mch = ch; el.querySelector('form').hidden = ch === 'ev'; el.classList.toggle('evmode', ch === 'ev');
  const sel = el.querySelector('[data-dm]'); if (sel && !sel.dataset.on) { sel.dataset.on = 1; sel.addEventListener('change', () => { UI.mdm = sel.value; last.mlist = null; renderMsgs(); }); }
}
function renderLog() {
  renderMsgs();
  const b = $('#banner');
  if (GX.target && UI.view === 'map') { b.style.display = 'block'; b.textContent = `${missionName(GX.target.mis)} depuis ${tOrig(GX.target).name} : choisissez une cible dans le cercle de portée (Échap pour annuler).`; }
  else b.style.display = 'none';
}
// Tutoriel : chaque conseil attend le bon moment (la bonne vue, l'étape précédente accomplie) et passe tout seul au suivant
// quand le joueur l'a fait. On peut le réduire en pastille (jamais le fermer) : un clic sur la pastille ou sur l'icône d'aide le rouvre.
// view : vue où le conseil a du sens ('planet' ou 'map') ; done : accompli → on enchaîne
const TUTO = [
  {t: 'Une civilisation émerge', view: 'planet', x: p => `Vos premiers colons viennent de fonder un village sur ${esc(p.name)}. Ils ne sont qu’une poignée et ne rapportent presque rien : à vous de les nourrir, de les loger et de bâtir la ville. Les emplacements des bâtiments sont prévus par le relief ; quand la population grandit, des hameaux et des routes apparaissent.`},
  {t: 'Les ressources', x: () => 'En haut : Métal, Énergie, Cristaux et Science, avec la production par heure. Chaque construction coûte des ressources et du temps, et l’univers continue de tourner quand vous fermez la page.', hl: '#res'},
  {t: 'À la sueur du front', view: 'planet', x: () => 'Au début, vos mines tournent au ralenti. Touchez les filons de métal (colonnes dorées) ou de cristaux (colonnes cyan) pour extraire à la main. « Filon suivant » fait tourner la planète vers le prochain gisement. Mais chaque coup vide la planète et abîme son écosystème. Donnez trois coups de pioche pour continuer.', done: () => (UI.mined || 0) >= 3, hl: '#minehud'},
  {t: 'Nourrir son peuple', view: 'planet', x: () => 'La cueillette ne nourrit que quelques familles. Construisez des Fermes (bouton Construire) : avec des vivres et de la place, la population fait vite des enfants. Mal nourris, les habitants meurent ou travaillent moins.', done: p => (p.b.farm || 0) >= 1 || p.q.some(q => q.k === 'farm'), hl: '#bld-farm', tab: 'b'},
  {t: 'De la place pour grandir', view: 'planet', x: () => 'Les Habitations font de la place pour de nouveaux habitants. Gardez toujours un peu d’avance sur les Fermes : sans vivres, les nouveaux logements restent vides.', done: p => (p.b.hab || 0) >= 1 || p.q.some(q => q.k === 'hab'), hl: '#bld-hab', tab: 'b'},
  {t: 'Les premières récoltes', view: 'planet', x: () => 'Le Camp de récolteurs envoie vos habitants explorer la planète : ils rapportent métal, énergie et un peu de cristaux sans que vous ayez à cliquer. Au niveau 2, il ouvre la voie aux Mines et aux Centrales.', done: p => (p.b.rec || 0) >= 1 || p.q.some(q => q.k === 'rec'), hl: '#bld-rec', tab: 'b'},
  {t: 'La science', view: 'planet', x: () => 'Quand la ville tient debout (Habitations 2, Fermes 2), construisez un Centre de recherche (il demande des Cristaux), puis un Laboratoire de propulsion. La recherche Propulsion 1 (bouton Recherche) permet de quitter votre monde.', done: p => p.b.lab || p.q.some(q => q.k === 'lab'), hl: '#bld-lab', tab: 'b'},
  {t: 'Vers les étoiles', view: 'planet', x: () => 'Le Chantier spatial (Mine niveau 2) construit votre premier Vaisseau colonial. Ensuite, dans l’onglet Flotte : Coloniser, puis choisissez une planète dans le cercle de portée.', done: p => (p.b.cha || 0) >= 1 || p.q.some(q => q.k === 'cha') || (p.ships.col || 0) > 0},
  {t: 'La galaxie', view: 'map', x: () => 'Zoomez pour révéler les planètes des systèmes. Les nébuleuses colorées sont des zones PvE : faciles en bordure, redoutables vers le cœur. Les autres empires ne montrent de loin que leur nom, leur emblème et leur zone : envoyez une sonde ou une flotte dans leur zone pour les rencontrer.'}
];
const TUTN = TUTO.length;
export const tutoActive = () => { const g = G(); return !!(g && g.started && F('me') && F('me').capital != null && UI.mode === 'play' && g.tut >= 0 && g.tut < TUTN); };
function tutoMin(v) { UI.tutMin = v; try { localStorage.setItem('cr-tut-min', v ? '1' : ''); } catch (e) {} }
try { UI.tutMin = !!localStorage.getItem('cr-tut-min'); } catch (e) {}
function renderTuto() {
  const el = $('#tuto'), g = G();
  document.querySelectorAll('.tg-hl').forEach(e => e.classList.remove('tg-hl'));
  // pas pendant le choix du monde natal, ni pendant la fondation ou une fenêtre
  if (!tutoActive() || UI.modalOpen || PV.emerge) { el.hidden = true; last.tuto = null; return; }
  const s = TUTO[g.tut], cap = P(F('me').capital), done = !!(s.done && s.done(cap)), here = !s.view || UI.view === s.view;
  // accompli : on félicite un instant puis on enchaîne tout seul
  if (done && UI.tutDone !== g.tut) { UI.tutDone = g.tut; const k = g.tut; setTimeout(() => { const G_ = G(); if (G_ && G_.tut === k) { G_.tut++; UI.tutDone = null; if (!NET.on) save(); renderAll(true); } }, 2600); }
  // sur téléphone, un panneau ouvert en grand ou un tiroir réduit le tutoriel le temps de s'en servir
  const phoneBusy = innerWidth <= 900 && (UI.drawer || document.body.classList.contains('sheet-full') || UI.msgOpen);
  const min = UI.tutMin || phoneBusy;
  el.hidden = false; el.classList.toggle('min', min); el.classList.toggle('ok', done);
  { const r = $('#rank'); el.style.top = innerWidth > 900 && UI.view === 'map' && r && !r.hidden ? Math.round(r.getBoundingClientRect().bottom + 10) + 'px' : ''; } // sur la carte, sous le classement
  const head = `<small>Tutoriel ${g.tut + 1}/${TUTN}</small>`;
  if (min) { setHTML(el, `<button class="tmin" data-act="tutopen" aria-label="Rouvrir le tutoriel">${ICON.help}<span>${done ? '✓ ' : ''}${g.tut + 1}/${TUTN} · ${esc(s.t)}</span></button>`); return; }
  let body, acts;
  if (done) { body = `<p class="tok">✓ Bien joué ! Conseil suivant dans un instant…</p>`; acts = ''; }
  else if (!here) {
    body = `<p>${s.view === 'planet' ? 'La suite se passe sur votre planète.' : 'La suite se passe sur la carte galactique.'}</p>`;
    acts = s.view === 'planet' ? `<button class="btn sm pri" data-act="home">Aller sur ma planète</button>` : `<button class="btn sm pri" data-act="map">Ouvrir la carte</button>`;
  } else {
    body = `<p>${s.x(cap)}</p>`;
    acts = s.done ? `<span class="mut sm">Passe tout seul à la suite une fois fait.</span>` : `<button class="btn sm pri" data-act="tnext">${g.tut === TUTN - 1 ? 'Terminer' : 'Suivant'}</button>`;
  }
  setHTML(el, `<div class="thd">${head}<button class="tx" data-act="tutmin" aria-label="Réduire le tutoriel" title="Réduire">−</button></div><h3>${s.t}</h3>${body}<div class="acts">${acts}<button class="btn sm ghost" data-act="tskip">Passer le tutoriel</button></div>`);
  if (here && !done && s.hl) { const t = $(s.hl); if (t) t.classList.add('tg-hl'); }
}

export function renderAll(force) {
  if (force) for (const k in last) last[k] = null;
  if (!G() || !F('me')) return;
  setMusic(UI.view === 'planet' ? 'planet' : 'galaxy');
  if (F('me').rebelUntil > G().t || (G().battles || []).some(B => !B.end && (B.att === 'me' || B.def === 'me' || (B.side || []).includes('me'))) || G().fleets.some(f => f.owner !== 'me' && (f.mis === 'atk' || f.mis === 'pill' || f.mis === 'missile') && f.tk === 'p' && P(f.tid).owner === 'me' && fleetVisible('me', f))) combat(20);
  watchEvents(); renderTop(); renderSide(); renderPlanetPanel(); renderMineHud(); renderDrawer(); renderLog(); renderCrumb(); renderRank(); renderProt(); renderTuto(); renderBatBan();
  $('#back').hidden = UI.view !== 'planet'; $('#pviews').hidden = UI.view !== 'planet' || UI.mode === 'choose';
}

// bandeau de bataille : quand on regarde une bataille (vue rapprochée, vue planète ou sélection sur la carte), sa phase et le rapport de forces en direct
function watchedBattle() {
  const ok = B => B && battleVisible('me', B) && (!B.end || (G().t - B.end) / (G().speed || 1) < 9) ? B : null;
  if (SV.open) return ok(battleShown(SV.kind, SV.id));
  if (UI.view === 'planet' && PV.pid != null) return ok(battleShown('p', PV.pid));
  const s = GX.sel; if (!s || UI.view !== 'map') return null;
  if (s.k === 'p' || s.k === 'z') return ok(battleShown(s.k, s.id));
  if (s.k === 's') return ok(battleShown('s', s.id)) || ok((G().battles || []).filter(B => B.sys === s.id && (!B.kind || B.kind === 'p')).pop());
  if (s.k === 'f') { const fl = G().fleets.find(x => x.id === s.id); return fl && fl.bat ? ok(battleOf(fl.bat)) : null; }
  return null;
}
function batPhase(B) {
  const g = G(), prog = (g.t - B.t0) / (BATTLE.round * BATTLE.approach), next = Math.max(0, Math.ceil((B.next - g.t) / (g.speed || 1)));
  if (B.end) { const meA = B.att === 'me' || (B.side || []).includes('me') && B.def !== 'me', win = B.how === 'won'; return [meA ? (win ? 'Victoire' : B.how === 'lost' ? 'Défaite' : 'Repli') : B.def === 'me' ? (win ? 'Défaite' : 'Défense réussie') : (win ? 'Les assaillants l’emportent' : 'Les assaillants échouent'), 'Les survivants se regroupent', (meA ? win : !win) ? 'ok' : 'ko']; }
  if (B.phase === 'approach') return [prog < .45 ? 'Arrivée de la flotte' : prog < .75 ? 'Mise en orbite' : 'Premiers tirs', `Charge dans ${next} s`, ''];
  if (B.phase === 'fight') return [!B.round ? 'La charge' : `Manche ${B.round}`, `Manche suivante dans ${next} s`, ''];
  if (B.phase === 'bomb') return [B.kind === 's' ? 'Les derniers modules cèdent' : 'Bombardement', `Fin dans ${next} s`, ''];
  if (B.phase === 'loot') return [`Fouille ${Math.min(4, (B.lootN || 0) + 1)}/4`, `Suite dans ${next} s`, ''];
  return ['', '', ''];
}
function renderBatBan() {
  const el = $('#batban'); if (!el) return; const B = watchedBattle();
  if (!B || UI.modalOpen) { el.hidden = true; el.dataset.b = ''; return; }
  const a = F(B.att), zt = B.kind === 'z' ? ZT[Z(B.zid).tier - 1] : null, d = zt ? {name: 'Gardiens', color: zt.col} : F(B.def) || {name: 'Défenseurs', color: '#9aa7bd'};
  const A = bSide(B, 'A'), D = bSide(B, 'D'), p = B.kind === 'p' || !B.kind ? P(B.pid) : {tur: B.kind === 's' ? Math.round((SY(B.sid).sta || {}).n || 0) : 0, shield: 0};
  const dp = D.pw + (p.tur || 0) * 15 + (p.shield || 0) / 5, ap = A.pw, tot = Math.max(1, ap + dp), [ph, sub, cls] = batPhase(B);
  const first = el.dataset.b !== String(B.id); el.dataset.b = B.id; el.hidden = false; el.className = 'hud ' + cls;
  setHTML(el, `<div class="bb-h"><b>${esc(ph)}</b><span>${B.kind === 'z' ? 'Expédition à' : 'Bataille de'} ${esc(bName(B))} · ${esc(sub)}</span></div>
    ${B.end ? '' : `<div class="bb-f"><span style="color:${a ? a.color : '#fff'}">${A.n}</span><div class="bb-bar"><i style="width:${(ap / tot * 100).toFixed(1)}%;background:${a ? a.color : '#fff'}"></i><i style="width:${(dp / tot * 100).toFixed(1)}%;background:${d.color}"></i></div><span style="color:${d.color}">${D.n}${p.tur ? ` + ${p.tur} ${B.kind === 's' ? 'batt.' : 'tour.'}` : ''}</span></div>
    <div class="bb-n"><span>${a ? esc(a.name) : ''}</span><span>${esc(d.name)}</span></div>`}`);
  // centré dans l'espace laissé libre par le panneau de droite (ordinateur)
  if (innerWidth > 900) { const sd = [$('#side'), $('#pside')].find(x => x && !x.hidden), right = sd ? sd.getBoundingClientRect().left : innerWidth, lab = document.getElementById('lab'), left = lab && !lab.classList.contains('min') ? lab.getBoundingClientRect().right : 0; el.style.left = ((left + right) / 2) + 'px'; } else el.style.left = '';
  if (first) { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }
}
// fil d'Ariane des chantiers (téléphone) : constructions et recherche en cours, sans ouvrir le panneau
// carte galactique : qui mène la galaxie, et où en sont nos liens avec chacun
// minuteur de protection des nouveaux arrivants, en haut à gauche de la carte galactique (en temps réel, à la seconde)
function renderProt() {
  const el = $('#protT'); if (!el) return; const left = G() && F('me') ? protLeft('me') : 0;
  if (!left || UI.view !== 'map' || UI.mode !== 'play') { el.hidden = true; return; }
  const s = Math.max(0, Math.round(left / (G().speed || 1))), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60, p2 = n => String(n).padStart(2, '0');
  const t = h ? `${h} h ${p2(m)}` : `${m} min ${p2(sec)}`;
  const html = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 2.5 4 5v4.6c0 3.6 2.6 6.6 6 7.9 3.4-1.3 6-4.3 6-7.9V5z"/><path d="m7.3 10 1.9 1.9 3.6-3.8"/></svg><span>Protection</span><b>${t}</b>`;
  if (el.innerHTML !== html) el.innerHTML = html; el.hidden = false;
}
setInterval(() => { try { renderProt(); } catch (e) {} }, 1000);
function renderRank() {
  const el = $('#rank'); if (!el) return;
  if (UI.view !== 'map' || UI.mode !== 'play' || !F('me') || F('me').capital == null) { el.hidden = true; return; }
  el.hidden = false; const open = SET.rankOpen ?? innerWidth > 900, list = ranking(), me = list.find(x => x.f.id === 'me');
  const known = list.filter(x => x.f.id === 'me' || metF('me', x.f.id)), unk = list.length - known.length;
  const top = known.slice(0, open ? 6 : 0); if (me && open && !top.includes(me)) top.push(me);
  const max = list.length ? list[0].sc || 1 : 1;
  const relOf = f => f.id === 'me' ? '' : f.vassalOf === 'me' ? 'prot' : F('me').vassalOf === f.id ? 'tut' : rel('me', f.id);
  const RL = {alliance: 'Allié', guerre: 'Guerre', tut: 'Protecteur', prot: 'Protectorat'};
  const h = `<button class="rh" data-act="rktog" aria-expanded="${open}"><span>${ICON.trophy} Galaxie · ${me ? `vous êtes ${me.rank === 1 ? '1er' : me.rank + 'e'} sur ${list.length}` : list.length + ' empires'}</span><span>${open ? '−' : '+'}</span></button>
    <ol>${top.map(x => { const f = x.f, r = relOf(f); return `<li class="${f.id === 'me' ? 'me' : ''}"><button data-act="rkgo" data-v="${f.id}" title="Aller à sa capitale"><span class="n">${x.rank}</span>${embI(f)}<span class="nm"><b style="color:${f.color}">${esc(f.name)}</b><small>${esc(f.pseudo || '')}${f.vassalOf && f.vassalOf !== 'me' && F('me').vassalOf !== f.id ? ' · tutelle de ' + esc(F(f.vassalOf).name) : ''}</small><i class="sb" style="--c:${f.color};width:${Math.max(4, Math.round(100 * x.sc / max))}%"></i></span>${RL[r] ? `<span class="rl ${r}">${RL[r]}</span>` : ''}</button></li>`; }).join('')}</ol>
    ${open && unk ? `<p class="rk-unk">${unk} empire${unk > 1 ? 's' : ''} pas encore rencontré${unk > 1 ? 's' : ''} : explorez la galaxie pour ${unk > 1 ? 'les' : 'le'} découvrir.</p>` : ''}<button class="btn sm more" data-act="empires">Tous les empires et leurs liens</button>`;
  el.className = 'hud' + (open ? '' : ' min'); setHTML(el, h);
}
function renderCrumb() {
  const el = $('#crumb'), me = F('me'); if (!el) return;
  const items = [];
  if (UI.view === 'planet' && PV.pid != null) { const p = P(PV.pid); if (p.owner === 'me') { for (const q of p.q) items.push(`<button data-act="crumb" data-v="b"><span>${ICON.build}${BLD[q.k].n} ${q.lvl}</span><b>${rt(q.t)}</b><i style="width:${Math.round((1 - q.t / q.T) * 100)}%"></i></button>`); if (p.pq) items.push(`<button data-act="crumb" data-v="p"><span>${ICON.build}${PROJ[p.pq.k].n}</span><b>${rt(p.pq.t)}</b><i style="width:${Math.round((1 - p.pq.t / p.pq.T) * 100)}%"></i></button>`); for (const y of p.yard.slice(0, 1)) items.push(`<button data-act="crumb" data-v="y"><span>${y.n} ${SHIP[y.k].n.toLowerCase()}</span><b>${rt(y.t + (y.n - 1) * y.T)}</b><i style="width:${Math.round((1 - y.t / y.T) * 100)}%"></i></button>`); } }
  if (me && me.rq) items.push(`<button data-act="drawer" data-v="tech"><span>${ICON.tech}${TECH[me.rq.k].n} ${me.rq.lvl}</span><b>${rt(me.rq.t)}</b><i style="width:${Math.round((1 - me.rq.t / me.rq.T) * 100)}%"></i></button>`);
  el.hidden = !items.length || !!UI.drawer; setHTML(el, items.join(''));
}

// ================= NAVIGATION =================
// entrée dans une planète : depuis la carte, la caméra plonge vers elle ; puis on arrive de loin jusqu'à la vue d'ensemble
export function goPlanet(pid, emerge) {
  const fromMap = UI.view === 'map' && GX.visible;
  if (UI.view === 'map') saveCam();
  closeSite(); UI.view = 'planet'; UI.comp = zero(); openPlanet(pid, emerge); $('#tip').style.display = 'none'; $('#ghud').hidden = true; $('#ghud').dataset.st = ''; document.body.classList.remove('sheet-full');
  const land = () => { setGalaxyVisible(false); planetIntro(); vignette(false); };
  if (!window.__CR_NOANIM) { sfx('warpIn', 300); tunnel('in', () => (fromMap && planetOnMap(pid)) || planetCenter(), () => planetCenter()); }
  if (fromMap && !window.__CR_NOANIM) diveTo(pid, land); else { setGalaxyVisible(false); if (!window.__CR_NOANIM) { vignette(true); setTimeout(land, 200); } }
  renderAll(true);
}
export function goMap(focusPid) {
  UI.view = 'map'; closePlanet(); setGalaxyVisible(true);
  if (focusPid != null) { GX.sel = {k: 'p', id: focusPid}; focusOn({k: 'p', id: focusPid}, 120); }
  renderAll(true);
}
function startTarget(mis) {
  const p = P(PV.pid), c = UI.comp;
  if (mis === 'col' && !c.col) c.col = 1;
  if (mis === 'scout' && !c.son) c.son = 1;
  GX.target = {from: p.id, mis, ships: {...c}};
  GX.sel = null; goMap(); focusOn({k: 'p', id: p.id}, Math.max(260, range(F('me')) * 3));
}
function aim(tk, tid) {
  const T = GX.target, me = F('me');
  const ok = targetCheck(T, tk, tid); if (ok !== true) { toast(ok); return; }
  const eta = T.mis === 'missile' ? d3(SY(P(T.from).sys), tk === 's' ? SY(tid) : tk === 'z' ? Z(tid) : SY(P(tid).sys)) / fleetSpeed(me, {msl: 1}) * H * .5 + 60 : tEta(T, tk, tid);
  const tn = tk === 'z' ? Z(tid).name : tk === 's' ? SY(tid).name : P(tid).name;
  let warn = '';
  if (T.mis === 'pve') { const z = Z(tid), mine = milPow(T.ships) * atkM(me) * hpM(me), zp = z.sc.me != null ? zonePower(z) : zonePower({guards: ZT[z.tier - 1].g, tier: z.tier}); warn = `<p>Votre puissance : <b>${Math.round(mine)}</b> · Gardiens ${z.sc.me != null ? '' : '(estimation) '}: <b>${Math.round(zp)}</b>${mine < zp * 1.2 ? ' — <span class="warnc">risqué</span>' : ''}</p>`; }
  if (T.mis === 'mine') { const p = P(tid); warn = `<p>Soute : <b>${fleetCargo(T.ships)}</b> · sondes (trouvailles rares) : <b>${T.ships.son || 0}</b></p><p class="mut">Sur place, la flotte extrait seule et vous pouvez miner à la main dans la vue planète. Elle rentre décharger quand la soute est pleine.</p><p>Gisements restants : ${Math.round(p.rsv.M / p.res0.M * 100)} % métal${p.res0.C ? ` · ${Math.round(p.rsv.C / p.res0.C * 100)} % cristaux` : ''}</p>`; }
  if (T.mis === 'col') warn = `<p>Le vaisseau emporte <b>${COLONY.pop} M de colons</b> de ${esc(P(T.from).name)} et des matériaux (${costHTML(me, COLONY.cost)}) : la colonie démarre avec Habitations, Fermes et Camp de récolteurs.</p><p class="mut">S’il ne peut pas se poser, colons et matériaux reviennent.</p>`;
  if (T.mis === 'atk' && tk === 's') { const so = SY(tid).sta; warn = `<p>Cible : la station de supervision de ${esc(F(so.o).name)} (${Math.floor(so.n ?? STATION.guns)} batteries, garnison ${Math.round(milPow(so.ships || {}))}). Votre puissance : <b>${Math.round(milPow(T.ships) * atkM(me) * hpM(me))}</b></p>`; }
  else if (T.mis === 'atk') { const p = P(tid); warn = `<p>Votre puissance : <b>${Math.round(milPow(T.ships) * atkM(me) * hpM(me))}</b>${me.intel[tid] ? ` · Défense observée : <b>${Math.round(defPower(p))}</b>` : ' · défenses inconnues'}</p>`; }
  modal({title: `${missionName(T.mis)} : ${tn}`, html: `<p>Départ de ${esc(tOrig(T).name)} · ${SK.filter(k => T.ships[k]).map(k => T.ships[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ')}</p><p>Durée du trajet : <b>${rt(eta)}</b></p>${warn}`,
    choices: [{l: T.mis === 'missile' ? 'Tirer le missile' : T.fl != null ? 'Donner l’ordre' : 'Lancer la flotte', p: 1, fn: () => { const r = T.mis === 'missile' ? doAction('missile', {from: T.from, tk, tid}) : T.fl != null ? doAction('fgo', {fl: T.fl, tk, tid, mis: T.mis}) : doAction('launch', {from: T.from, tk, tid, ships: T.ships, mis: T.mis}); if (typeof r === 'string') { toast(r); return; } log(`${missionName(T.mis)} : flotte en route vers ${esc(tn)}, arrivée dans ${rt(eta)}.`); GX.target = null; UI.comp = zero(); GX.sel = null; }}, {l: 'Annuler'}]});
}

// ================= ACTIONS =================
function act(b) {
  const a = b.dataset.act, v = b.dataset.v, me = F('me');
  sfx(a === 'drawer' ? (UI.drawer === v ? 'close' : 'open') : 'click', 30);
  if (b.closest('#modal') && UI.modalOpen) { $('#modal').hidden = true; UI.modalOpen = false; setTimeout(showModal, 0); } // un bouton dans une fenêtre la referme avant d'agir
  const P0 = PV.pid != null ? P(PV.pid) : null;
  const err = r => { if (typeof r === 'string') toast(r); };
  switch (a) {
    case 'drawer': UI.drawer = UI.drawer === v ? null : v; break;
    case 'stcolor': $('#st-color').value = v; document.querySelectorAll('#st-sw button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); return;
    case 'stqual': saveSettings({quality: v}); last.drawer = null; break;
    case 'stnotif': {
      if (SET.notif && Notification.permission === 'granted') { saveSettings({notif: false}); last.drawer = null; break; }
      Notification.requestPermission().then(p => { saveSettings({notif: p === 'granted'}); last.drawer = null; renderAll(true); if (p === 'granted') toast('Notifications activées.'); });
      break;
    }
    case 'stsave': {
      const a = {name: $('#st-name').value, color: $('#st-color').value}; if ($('#st-pseudo')) { a.pseudo = $('#st-pseudo').value; try { localStorage.setItem('cr-pseudo', a.pseudo.trim()); } catch (e) {} }
      const r = doAction('profile', a); if (r) { toast(r); return; }
      document.documentElement.style.setProperty('--me', F('me').color); if (!NET.on) save(); last.drawer = null; toast('Profil enregistré.'); break;
    }
    case 'fullscr': if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else goFullscreen(); setTimeout(() => { last.drawer = null; renderAll(true); }, 400); break;
    case 'tutoagain': G().tut = 0; UI.drawer = null; tutoMin(false); break;
    case 'tutmin': tutoMin(true); break;
    case 'site': { const [k, id] = v.split(':'); openSite(k, +id); break; }
    case 'svclose': closeSite(); break;
    case 'bretreat': err(doAction('bretreat', {b: +v})); break;
    case 'bthr': err(doAction('bthr', {b: +v, v: +b.dataset.t})); break;
    case 'retreatdef': err(doAction('retreat', {v: +b.dataset.t})); break;
    case 'tutopen': tutoMin(false); UI.drawer = null; document.body.classList.remove('sheet-full'); UI.msgOpen = false; break;
    case 'map': goMap(); restoreCam(); break;
    case 'bmenu': { const B = document.body.classList, open = !UI.drawer && UI.ptab === 'b' && B.contains('sheet-full'); UI.drawer = null; UI.ptab = 'b'; if (open) B.remove('sheet-full'); else { B.remove('sheet-min'); B.add('sheet-full'); setTimeout(() => { const t = document.querySelector('#pside .tabs'); if (t) t.scrollIntoView({block: 'start', behavior: 'smooth'}); }, 60); } break; }
    case 'gobuild': goBuild(v, b.dataset.p != null ? +b.dataset.p : null); return;
    case 'home': if (me.capital != null) goPlanet(me.capital); break;
    case 'help': if (tutoActive() && (UI.tutMin || (innerWidth <= 900 && (UI.drawer || document.body.classList.contains('sheet-full'))))) { tutoMin(false); UI.drawer = null; document.body.classList.remove('sheet-full'); break; } showHelp(); break;
    case 'msgs': UI.msgOpen = !UI.msgOpen; saveSettings({msgOpen: UI.msgOpen}); last.mlist = null; break;
    case 'mch': UI.mch = v; last.mlist = null; break;
    case 'showall': saveSettings({showAll: !SET.showAll}); for (const k in last) last[k] = null; break;
    case 'acontrib': { const P_ = APROJ[v], j = allyProj('me', b.dataset.f)[v] || {paid: {M: 0, E: 0, C: 0}}, k = +b.dataset.r, me = F('me'), give = {};
      for (const r in P_.cost) give[r] = Math.floor(Math.min(me.res[r], Math.max(0, P_.cost[r] - (j.paid[r] || 0)) * k));
      err(doAction('acontrib', {f: b.dataset.f, k: v, give})); last.drawer = null; break; }
    case 'dm': openMsgs('dm', v); break;
    case 'close': GX.sel = null; break;
    case 'sheet': { const B = document.body.classList; if (B.contains('sheet-min')) B.remove('sheet-min'); else B.toggle('sheet-full'); break; }
    case 'crumb': UI.ptab = v; document.body.classList.add('sheet-full'); break;
    case 'open': UI.drawer = null; goPlanet(+v); break;
    case 'rep': showReport(v); break;
    case 'locsys': UI.drawer = null; if (UI.view !== 'map') goMap(); GX.sel = {k: 's', id: +v}; focusOn({k: 's', id: +v}, 160); break;
    case 'locate': UI.drawer = null; if (UI.view !== 'map') goMap(); GX.sel = {k: 'p', id: +v}; focusOn({k: 'p', id: +v}, 260); break;
    case 'locfl': { const fl = G().fleets.find(f => f.id === +v); if (fl) { UI.drawer = null; if (UI.view !== 'map') goMap(); GX.sel = {k: 'f', id: fl.id}; focusOn(GX.sel, 300); } break; }
    case 'stsend': stationPick(+v); return;
    case 'stgo': { const from = +b.dataset.from, sid = +v, me_ = F('me'), sh = PV.pid === from && UI.view === 'planet' ? {...UI.comp} : {};
      const e = supCheck(me_, sid, true) || (!canPay(me_, STATION.cost) ? 'Ressources insuffisantes pour la station.' : null); if (e) { toast(e); return; }
      modal({title: `Station de supervision : ${SY(sid).name}`, html: `<p>Départ de ${esc(P(from).name)} · trajet <b>${rt(stationETA(me_, from, sid))}</b> (une station spatiale avance lentement).</p><p>Coût : ${costHTML(me_, STATION.cost)}</p><p>Escorte : ${SK.filter(k => sh[k]).map(k => sh[k] + ' ' + SHIP[k].n.toLowerCase()).join(', ') || 'aucune'}. Sur place, elle reste en garnison.</p>`,
        choices: [{l: 'Envoyer la station', p: 1, fn: () => { const r = doAction('launch', {from, tk: 's', tid: sid, ships: sh, mis: 'sup'}); if (typeof r === 'string') toast(r); else { toast('Station en route.'); UI.comp = zero(); } renderAll(true); }}, {l: 'Annuler'}]}); return; }
    case 'sttax': { const r = doAction('strule', {sid: +v, tax: +b.dataset.t}); if (r) toast(r); break; }
    case 'stback': { const r = doAction('stback', {sid: +v}); toast(r || 'La garnison rentre.'); break; }
    case 'statk': { const s = SY(+v), me_ = F('me'); let best = null;
      for (const p of owned('me')) { const ships = {}; for (const k of MIL) if (p.ships[k]) ships[k] = p.ships[k]; if (!shipCount(ships) || !inRange(me_, p.id, 's', s.id)) continue; const pw = milPow(ships) * atkM(me_) * hpM(me_); if (!best || pw > best.pw) best = {p, ships, pw}; }
      if (!best) { toast('Aucune planète à portée avec des vaisseaux de combat.'); return; }
      GX.target = {from: best.p.id, mis: 'atk', ships: best.ships}; aim('s', s.id); return; }
    case 'fgo': { const fl = G().fleets.find(x => x.id === +v); if (!fl) break; GX.target = {fl: fl.id, mis: b.dataset.m, ships: {...fl.ships}}; GX.sel = null; break; }
    case 'fret': { const r = doAction('fgo', {fl: +v, mis: 'ret'}); toast(r || 'La flotte rentre.'); break; }
    case 'vtax': { const r = doAction('vtax', {f: v, tax: +b.dataset.t}); if (r) toast(r); break; }
    case 'empires': modal({title: 'Empires de la galaxie', html: empiresHTML(), choices: [{l: 'Fermer'}], wide: 1}); return;
    case 'mute': setVolume({mute: !vol().mute}); last.drawer = null; break;
    case 'rktog': saveSettings({rankOpen: !(SET.rankOpen ?? innerWidth > 900)}); break;
    case 'rkgo': { const f = F(v); if (!f || f.capital == null) break; GX.sel = {k: 's', id: P(f.capital).sys}; focusOn(GX.sel, 140); if (innerWidth <= 900) saveSettings({rankOpen: false}); break; }
    case 'mslfire': GX.target = {from: +v, mis: 'missile', ships: {msl: 1}}; GX.sel = null; if (UI.view !== 'map') goMap(); break;
    case 'fwarn': { const fl = G().fleets.find(f => f.id === +v); if (!fl) break; const z = zoneAt('me', fleetPos(fl), true); const r = doAction('chat', {to: fl.owner, m: `Votre flotte (${missionName(fl.mis)}) est entrée dans ma zone de supervision${z ? ' près de ' + z.name : ''}. Faites demi-tour.`}); toast(r || 'Avertissement envoyé.'); break; }
    case 'fint': { const fl = G().fleets.find(f => f.id === +v), src = fl && interceptFrom(fl); if (!src) { toast('Aucune flotte disponible pour intercepter.'); break; }
      modal({title: 'Intercepter', html: `<p>${src.n} vaisseaux de combat partent de ${esc(src.p.name)} (puissance ${Math.round(src.pw)}) et attendent la flotte de ${esc(F(fl.owner).name)} (puissance ${Math.round(milPow(fl.ships) * atkM(F(fl.owner)) * hpM(F(fl.owner)))}) à son point d’arrivée.</p><p>En position dans <b>${rt(src.T)}</b> · la cible arrive dans <b>${rt(Math.max(0, fl.T - fl.t))}</b>.</p>`,
        choices: [{l: 'Lancer l’interception', p: 1, fn: () => { const r = doAction('launch', {from: src.p.id, tk: 'f', tid: fl.id, ships: src.ships, mis: 'int'}); if (typeof r === 'string') toast(r); else toast('Interception lancée.'); renderAll(true); }}, {l: 'Annuler'}]}); break; }
    case 'ptab': UI.ptab = v; try { localStorage.setItem('cr-ptab', v); } catch (e) {} break;
    case 'turret': { const r = doAction('turret', {pid: P0.id, n: +v}); if (r) toast(r); break; }
    case 'turup': { const r = doAction('turup', {pid: P0.id}); if (r) toast(r); break; }
    case 'build': err(doAction('build', {pid: P0.id, k: v})); focusBuilding(v); break;
    case 'unqueue': err(doAction('unqueue', {pid: P0.id, i: +v})); break;
    case 'mineup': err(doAction('mineup', {k: v})); last.drawer = null; if (UI.mineUp) setTimeout(showMineUps, 0); break;
    case 'mineups': showMineUps(); return;
    case 'mineups_old': UI.drawer = 'empire'; renderAll(true); setTimeout(() => { const e = document.getElementById('mineups'); if (e) e.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60); break;
    case 'raidcall': err(doAction('raid', {zid: +v})); break;
    case 'raidjoin': { const p = P(+b.dataset.p), k = +b.dataset.r, s = {}; for (const x of MIL) s[x] = Math.floor((p.ships[x] || 0) * k); err(doAction('raidjoin', {rid: +v, from: p.id, ships: s})); break; }
    case 'zview': UI.drawer = null; goMap(); GX.sel = {k: 'z', id: +v}; focusOn({k: 'z', id: +v}, 220); break;
    case 'bcancel': doAction('cancel', {pid: P0.id, i: +v}); break;
    case 'proj': err(doAction('proj', {pid: P0.id, k: v})); focusBuilding(null); break;
    case 'ship': err(doAction('ships', {pid: P0.id, k: v, n: +b.dataset.n})); focusBuilding('cha'); break;
    case 'research': err(doAction('research', {k: v})); break;
    case 'cmp': { const c = UI.comp; c[v] = b.dataset.d === 'all' ? P0.ships[v] : clamp((c[v] || 0) + +b.dataset.d, 0, P0.ships[v] || 0); break; }
    case 'mission': startTarget(v); break;
    case 'aim': aim(b.dataset.k, +v); break;
    case 'untarget': GX.target = null; break;
    case 'dip': { const r = doAction('dip', {v, f: b.dataset.f}); if (r) toast(r); break; }
    case 'tnext': G().tut++; break;
    case 'tskip': if (UI.tskip !== G().tut) { UI.tskip = G().tut; toast('Touchez encore « Passer le tutoriel » pour confirmer. Vous pourrez le revoir depuis les Réglages.'); break; } UI.tskip = null; G().tut = -1; break;
    case 'cview': GX.sel = {k: 's', id: P(+v).sys}; focusOn({k: 'p', id: +v}, 150); break;
    case 'cvisit': goPlanet(+v); break;
    case 'settle': settle(+v); break;
    case 'pview': { const m = planetView(v); if (m) toast(m); break; }
    case 'frecall': { const r = doAction('frecall', {fl: +v}); if (r) toast(r); else toast('La flotte décolle avec sa cargaison.'); break; }
    case 'capmove': { const r = doAction('capmove', {pid: P0.id}); if (r) toast(r); break; }
    case 'wipe': modal({title: 'Recommencer ?', text: 'Votre univers actuel sera définitivement effacé.', choices: [{l: 'Effacer et recommencer', fn: () => { wipeSave(); location.reload(); }}, {l: 'Annuler', p: 1}]}); break;
  }
  renderAll();
}
// cliquer sur la fiche d'une planète (hors bouton) la sélectionne et centre la carte dessus
// feuille du bas (téléphone) : on la tire par la poignée vers le haut (plein écran) ou vers le bas (rangée, la planète en entier)
{
  let D = null;
  document.addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('.grab'); if (!g || e.pointerType === 'mouse') return; const sh = g.parentElement; D = {y: e.clientY, sh, h: sh.getBoundingClientRect().height, moved: false}; sh.classList.add('drag'); }, true);
  document.addEventListener('pointermove', e => { if (!D) return; const dy = e.clientY - D.y; if (Math.abs(dy) > 10) D.moved = true; if (D.moved) { D.sh.style.maxHeight = Math.max(30, D.h - dy) + 'px'; } });
  const end = e => {
    if (!D) return; const dy = e.clientY - D.y, B = document.body.classList; D.sh.classList.remove('drag'); D.sh.style.maxHeight = '';
    if (D.moved) { UI.lastTouch = performance.now(); TAP = null;
      if (dy > 50) { if (B.contains('sheet-full')) B.remove('sheet-full'); else B.add('sheet-min'); }
      else if (dy < -50) { if (B.contains('sheet-min')) B.remove('sheet-min'); else B.add('sheet-full'); } }
    D = null;
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
}
// remet la feuille en avant (après un appui sur un élément de la scène)
function sheetUp() { document.body.classList.remove('sheet-min'); }
// au doigt, on n'agit qu'au relâcher et seulement si le doigt n'a pas bougé : faire défiler un panneau ne déclenche plus rien
let TAP = null;
const mouseLike = e => e.pointerType === 'mouse' || !e.pointerType;
document.addEventListener('pointerdown', e => { TAP = mouseLike(e) ? null : {x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId}; if (mouseLike(e)) press(e); }, true);
document.addEventListener('pointerup', e => { if (mouseLike(e) || !TAP || TAP.id !== e.pointerId) return; const ok = Math.hypot(e.clientX - TAP.x, e.clientY - TAP.y) < 10 && performance.now() - TAP.t < 800; TAP = null; if (ok) press(e); }, true);
document.addEventListener('pointercancel', () => { TAP = null; }, true);
// au doigt, le navigateur ne doit pas transformer l'appui en clic fantôme sur un bouton déjà traité
document.addEventListener('click', e => { if (e.detail !== 0 && e.target.closest && e.target.closest('[data-act]') && UI.lastTouch && performance.now() - UI.lastTouch < 600) { e.preventDefault(); e.stopPropagation(); } }, true);
function press(e) {
  if (e.button !== 0 && mouseLike(e)) return;
  if (!mouseLike(e)) UI.lastTouch = performance.now();
  const b = e.target.closest('[data-act]');
  if (b) { if (!b.disabled && G()) { if (mouseLike(e)) e.preventDefault(); act(b); } return; }
  pressCard(e);
}
function pressCard(e) {
  if (UI.view === 'map') { const r = e.target.closest('[data-pick]'); if (!r) return; GX.sel = {k: 'p', id: +r.dataset.pick}; focusOn(GX.sel, 140); renderAll(); return; }
// cliquer sur la fiche d'un bâtiment (hors bouton) ramène la caméra dessus
  if (UI.view === 'planet') { const r = e.target.closest('[data-b]'); if (r) focusBuilding(r.dataset.b); else if (e.target.closest('.proj, [data-p]')) focusBuilding(null); }
}
document.addEventListener('click', e => { if (e.detail !== 0) return; const b = e.target.closest('[data-act]'); if (b && !b.disabled && G()) act(b); });
addEventListener('keydown', e => {
  if (!G() || e.target.tagName === 'INPUT' || UI.modalOpen) return;
  if (e.key === 'Escape') {
    if (SV.open) { closeSite(); return; }
    if (UI.drawer) UI.drawer = null;
    else if (GX.target) { const from = GX.target.from; GX.target = null; if (from != null) goPlanet(from); return; }
    else if (UI.view === 'planet' && (F('me').joined || UI.mode === 'choose')) { goMap(); restoreCam(); }
    else GX.sel = null;
    renderAll();
  }
});

// ---------- carte : événements ----------
bus.on('pick', o => {
  if (!o) { if (!GX.target && UI.mode !== 'choose') GX.sel = null; renderAll(); return; }
  sheetUp();
  // un premier clic sélectionne (la caméra se centre dessus), un second clic sur la même planète l'ouvre
  const again = o.k === 'p' && GX.sel && GX.sel.k === 'p' && GX.sel.id === o.id;
  if (UI.mode === 'choose') { if (again) { goPlanet(o.id); return; } GX.sel = o; renderAll(); return; }
  if (GX.target) {
    if (o.k === 'z') { aim('z', o.id); GX.sel = o; }
    else if (o.k === 'p') { if (targetCheck(GX.target, 'p', o.id) === true) aim('p', o.id); else GX.sel = o; }
    else if (o.k === 's') { if (targetCheck(GX.target, 's', o.id) === true) aim('s', o.id); else GX.sel = o; }
    else GX.sel = o;
    renderAll(); return;
  }
  GX.sel = o; renderAll(); // recliquer garde la sélection ; le double clic (ou double tap) entre dans la planète
});
bus.on('dpick', o => {
  if (o.k === 'p') { if (GX.target) { bus.emit('pick', o); return; } GX.sel = o; goPlanet(o.id); return; } // double clic sur une planète : on entre dedans
  if (o.k === 's') focusOn(o, 70); else if (o.k === 'z') focusOn(o, 160);
});
bus.on('rclick', () => { if (GX.target) { const f = GX.target.from; GX.target = null; if (f != null) goPlanet(f); } });
// ---------- fiches flottantes (HUD) : empire d'une zone de supervision, planète assez proche pour être détaillée ----------
function empireCard(fid, sid) {
  if (!metF('me', fid)) { const f = F(fid), s = sid != null ? SY(sid) : null; return `<div class="gh-h" style="--c:${f.color}"><span class="gh-em">${embI(f)}</span><div><b>${esc(f.name)}</b><small>Empire inconnu</small></div><span class="chip" style="--c:#8d97b8">Pas rencontré</span></div>${s ? `<p class="gh-sub">Zone de supervision · système ${esc(s.name)}</p>` : ''}<p class="gh-sub">Vous ne savez rien d’autre de cet empire. Envoyez une sonde ou une flotte dans sa zone pour le rencontrer.</p>`; }
  const f = F(fid), me = F('me'), rk = ranking(), r = rk.find(x => x.f.id === fid), pw = powerOf(fid), pmax = Math.max(1, ...rk.map(x => powerOf(x.f.id)));
  const link = fid === 'me' ? 'Vous' : f.vassalOf === 'me' ? 'Votre protectorat' : me.vassalOf === fid ? 'Votre protecteur' : {guerre: 'En guerre', alliance: 'Allié', paix: 'En paix'}[rel('me', fid)] || 'Aucun lien';
  const lc = fid === 'me' ? f.color : {guerre: '#ff5a5f', alliance: '#3ad1ff'}[rel('me', fid)] || '#b9c6d6';
  const s = sid != null ? SY(sid) : null, cap = f.capital != null ? P(f.capital) : null;
  return `<div class="gh-h" style="--c:${f.color}"><span class="gh-em">${embI(f)}</span><div><b>${esc(f.name)}</b><small>${f.pseudo ? esc(f.pseudo) + ' · ' : ''}${r ? `${r.rank}<sup>e</sup> sur ${rk.length}` : ''}</small></div><span class="chip" style="--c:${lc}">${esc(link)}</span></div>
    ${s ? `<p class="gh-sub">${fid === 'me' ? 'Votre zone de supervision' : 'Zone de supervision'} · système ${esc(s.name)}</p>` : ''}
    <div class="gh-g"><span>Score</span><b>${fmt(r ? r.sc : score(fid))}</b><span>Planètes</span><b>${owned(fid).length}</b><span>Stations</span><b>${stationsOf(fid).length}</b>${cap ? `<span>Capitale</span><b>${esc(cap.name)}</b>` : ''}${f.doc && DOCS[f.doc] ? `<span>Doctrine</span><b>${DOCS[f.doc].n}</b>` : ''}</div>
    <div class="gh-pw"><span>Puissance</span>${bar(pw / pmax, f.color)}</div>
    ${f.vassalOf && f.vassalOf !== 'me' && me.vassalOf !== fid ? `<p class="gh-sub">Sous la tutelle de ${fspan(f.vassalOf)}</p>` : ''}`;
}
function planetCard(pid) {
  const p = P(pid), me = F('me'), ty = PT[p.type], mine = p.owner === 'me', known = !p.owner || metF('me', p.owner), seen = mine || (known && me.intel[pid] != null), fe = planetLook(p).feats;
  const st_ = p.owner ? fspan(p.owner) : bioOk(me, p) ? '<span class="okc">Libre · colonisable</span>' : `<span class="warnc">Libre · Biologie ${ty.bio} requise</span>`;
  const t = seen ? turretStats(p) : null;
  return `<div class="gh-h" style="--c:${ty.col[1]}"><span class="gh-dot"></span><div><b>${esc(p.name)}</b><small>${ty.n} · taille ${p.size}/5 · habitabilité ${Math.round(habOf(p) * 100)} %</small></div></div>
    <p class="gh-sub">${st_}${p.owner && known && P(pid).id === F(p.owner).capital ? ' · capitale' : ''}${known ? '' : ' · empire pas encore rencontré'}</p>
    <div class="gh-g">${(p.owner && known) || seen ? `<span>Population</span><b>${seen ? p.pop.toFixed(1) + ' M' : '?'}</b>` : ''}<span>Gisements</span><b>${Math.round(p.rsv.M / p.res0.M * 100)} % · ${Math.round(p.rsv.C / p.res0.C * 100)} %</b>${p.owner && !mine ? `<span>Défenses</span><b>${seen ? `${shipCount(p.ships)} vaisseaux · ${t.n} tourelles` : 'inconnues'}</b>` : ''}${mine ? `<span>Vaisseaux</span><b>${shipCount(p.ships)}</b><span>Tourelles</span><b>${t.n}</b>` : ''}</div>
    ${fe.length ? `<p class="gh-sub" style="color:#ffd36a">✦ ${fe.map(k => FEATS[k].n).join(' · ')}</p>` : ''}`;
}
// fiche d'une bataille : les deux camps, leurs forces restantes et les pertes
const SHN = {chs: 'chasseurs', fre: 'frégates', cro: 'croiseurs', cui: 'cuirassés'};
function bSide(B, side) {
  const g = G(), T = zero(); let n = 0;
  if (side === 'A') { for (const fl of g.fleets) if (fl.bat === B.id) for (const k of MIL) T[k] += fl.ships[k] || 0; }
  else { const ds = B.kind === 'z' ? Z(B.zid).guards : B.kind === 's' ? ((SY(B.sid).sta || {}).ships || zero()) : P(B.pid).ships; for (const k of MIL) T[k] += ds[k] || 0; }
  for (const k of MIL) n += T[k];
  return {T, n, pw: milPow(T)};
}
// encart de bataille (panneau de planète, flotte engagée) : état, et pour l'assaillant la retraite et le repli automatique
function battleBox(B) {
  const me = 'me', att = B.att === me || (B.side || []).includes(me) && G().fleets.some(f => f.bat === B.id && f.owner === me), def = B.def === me;
  let h = `<div class="batbox">${battleCard(B)}`;
  if (att) h += retreatRow(B) + `<div class="acts"><button class="btn red" data-act="bretreat" data-v="${B.id}">Se replier maintenant</button></div>`;
  else if (def) h += `<p class="mut sm">Envoyez des vaisseaux depuis vos planètes voisines (Flotte → Transfert vers cette planète) : ils rejoignent la défense à leur arrivée. Vos alliés peuvent aussi venir en renfort.</p>`;
  return h + '</div>';
}
// repli automatique : verrouillé sans Arsenal niveau 3 ; sinon le joueur choisit son seuil (aucun au départ), qui devient sa valeur par défaut
function retreatRow(B) {
  const me = F('me');
  if (!canAutoRetreat('me')) return `<div class="row"><span>Repli automatique</span><span class="mut sm">${LOCK} Arsenal niveau ${BATTLE.retreatLv}</span></div><p class="mut sm">Sans repli automatique, la flotte se bat jusqu’au bout, sauf si vous ordonnez le repli.</p>`;
  const cur = B && B.thr && B.thr.me != null ? B.thr.me : me.retreat || 0, act = B ? `data-act="bthr" data-v="${B.id}"` : 'data-act="retreatdef"';
  return `<div class="row"><span>Repli automatique</span><span>${[0, .5, .7, .9].map(v => `<button class="btn sm ${Math.abs(cur - v) < .01 ? 'on' : ''}" ${act} data-t="${v}">${v ? Math.round(v * 100) + ' %' : 'Aucun'}</button>`).join('')}</span></div><p class="mut sm">${cur ? `La flotte se replie seule si elle perd plus de ${Math.round(cur * 100)} % de sa puissance.` : 'Aucun repli automatique : la flotte se bat jusqu’au bout.'} Ce choix vaut aussi pour vos prochaines batailles.</p>`;
}
export function battleCard(B) {
  const p = B.kind === 'p' || !B.kind ? P(B.pid) : {tur: B.kind === 's' ? Math.round((SY(B.sid).sta || {}).n || 0) : 0, shield: 0}, a = F(B.att), zt = B.kind === 'z' ? ZT[Z(B.zid).tier - 1] : null, d = zt ? {name: 'Gardiens', color: zt.col} : F(B.def), A = bSide(B, 'A'), D = bSide(B, 'D'), tot = Math.max(1, A.pw + D.pw + (p.tur || 0) * 15 + (p.shield || 0) / 5);
  const ph = B.end ? (B.how === 'won' ? (B.kind === 'z' ? 'Zone nettoyée' : B.kind === 's' ? 'Station détruite' : 'Planète tombée') : B.how === 'lost' ? 'Assaillants anéantis' : 'Assaillants repliés') : B.phase === 'approach' ? 'Approche : les assaillants encerclent leur cible' : B.phase === 'bomb' ? (B.kind === 's' ? 'Les derniers modules cèdent' : 'Bombardement') : B.phase === 'loot' ? 'Fouille des épaves' : `Combat · manche ${B.round}`;
  const comp = T => MIL.filter(k => T[k]).map(k => `${T[k]} ${SHN[k]}`).join(', ') || 'aucun vaisseau';
  const lost = (sd) => { let n = 0; for (const h of B.hist || []) for (const t in h.K[sd]) if (t !== 'tur') n += h.K[sd][t]; return n; };
  return `<div class="gh-h" style="--c:#ff5a5f"><span class="gh-em bat">⚔</span><div><b>${B.kind === 'z' ? 'Expédition à' : 'Bataille de'} ${esc(bName(B))}</b><small>${esc(ph)}</small></div></div>
    <div class="bvs"><i style="width:${Math.round(A.pw / tot * 100)}%;background:${a.color}"></i><i style="width:${Math.round((tot - A.pw) / tot * 100)}%;background:${d.color}"></i></div>
    <div class="bcamp"><b style="color:${a.color}">${embI(a)}${esc(a.name)}</b><small>${comp(A.T)}</small></div>
    <div class="bcamp"><b style="color:${d.color}">${zt ? '' : embI(d)}${esc(d.name)}</b><small>${comp(D.T)}${p.tur ? ` · ${p.tur} ${B.kind === 's' ? 'batterie' : 'tourelle'}${p.tur > 1 ? 's' : ''}` : ''}${p.shield > 1 ? ` · bouclier ${fmt(p.shield)}` : ''}</small></div>
    <p class="gh-sub">Dernières manches : ${lost('A')} pertes chez l’assaillant, ${lost('D')} chez le défenseur.</p>`;
}
// ---- rapports de bataille ----
const SHN1 = {chs: 'Chasseurs', fre: 'Frégates', cro: 'Croiseurs', cui: 'Cuirassés', tur: 'Tourelles'};
function repView(r) {
  const meAtt = r.att === 'me' || (r.side || []).includes('me') && r.def !== 'me', won = r.how === 'won', nm = r.name;
  const good = meAtt ? won : !won;
  const title = meAtt ? (won ? (r.kind === 's' ? `Station détruite : ${nm}` : `Victoire à ${nm}`) : r.how === 'lost' ? `Défaite à ${nm}` : r.how === 'retreat' ? `Repli de ${nm}` : `Combat rompu à ${nm}`)
    : (won ? (r.kind === 's' ? `Votre station est tombée : ${nm}` : `${nm} est tombée`) : `Défense réussie à ${nm}`);
  return {meAtt, good, title};
}
function repSide(r, sd, label, color) {
  const E = (sd === 'A' ? r.A0 : r.D0) || {}, Lo = (sd === 'A' ? r.LA : r.LD) || {}, ks = [...MIL, 'tur'].filter(k => (E[k] || 0) > 0 || (Lo[k] || 0) > 0);
  let e = 0, l = 0; for (const k of ks) { const w = k === 'tur' ? 15 : SHIP[k].atk + SHIP[k].hp / 4; e += (E[k] || 0) * w; l += Math.min(E[k] || 0, Lo[k] || 0) * w; }
  const keep = e ? Math.round((1 - l / e) * 100) : 0;
  const rows = ks.map(k => { const en = E[k] || 0, lo = Math.min(en, Lo[k] || 0); return `<tr><td>${k === 'tur' && r.kind === 's' ? 'Batteries' : SHN1[k]}</td><td>${en}</td><td class="${lo ? 'lo' : ''}">${lo ? '−' + lo : '0'}</td><td>${en - lo}</td></tr>`; }).join('');
  return `<div class="rp-side"><div class="rp-who" style="--c:${color}"><b>${esc(label)}</b><span>${keep} % des forces intactes</span></div><div class="rp-bar"><i style="width:${keep}%;background:${color}"></i></div>
    ${rows ? `<table class="rp-t"><thead><tr><th></th><th>Engagés</th><th>Perdus</th><th>Restants</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="mut sm">Aucune force engagée.</p>'}</div>`;
}
function reportHTML(r) {
  const v = repView(r), a = F(r.att), zt = r.kind === 'z' ? ZT[Z(r.loc.id).tier - 1] : null, d = zt ? {name: 'Gardiens', color: zt.col} : F(r.def) || {name: 'Défenseurs', color: '#9aa7bd'};
  const real = (r.t - r.t0) / (G().speed || 1);
  let h = `<div class="rp ${v.good ? 'ok' : 'ko'}"><p class="rp-sum">${r.kind === 'z' ? 'Expédition' : r.kind === 's' ? 'Assaut de station' : 'Bataille planétaire'} · ${r.rounds} manche${r.rounds > 1 ? 's' : ''} de combat · ${dur(real)} · ${ago(r.t)}</p>
    <div class="rp-sides">${repSide(r, 'A', a ? a.name : 'Assaillants', a ? a.color : '#9aa7bd')}${repSide(r, 'D', d.name, d.color)}</div>`;
  if ((r.D0 || {}).tur) h += `<p class="rp-note">${r.kind === 's' ? 'Les batteries de la station' : 'Les tourelles'} sont blindées : elles encaissent ${BATTLE.turArmor} fois plus de coups qu’un vaisseau de même résistance.</p>`;
  if (r.story && r.story.length) h += `<h3>Fouille</h3><ol class="rp-story">${r.story.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
  const loot = r.loot ? Object.keys(r.loot).filter(k => r.loot[k] > 0) : [];
  if (loot.length || (r.gain || []).length) {
    h += `<h3>${v.meAtt ? 'Ramené' : 'Perdu'}</h3>`;
    if (loot.length) h += `<div class="rp-loot">${loot.map(k => `<span class="r ${k}">${v.meAtt ? '+' : '−'}${fmt(r.loot[k])}</span>`).join('')}</div>`;
    for (const x of r.gain || []) h += `<p class="rp-gain">${esc(x)}</p>`;
  } else if (v.meAtt && !v.good) h += `<p class="mut sm">Aucun butin.</p>`;
  return h + '</div>';
}
export function showReport(id) {
  const me = F('me'), r = (me.reps || []).find(x => x.id === +id); if (!r) { toast('Ce rapport n’est plus disponible.'); return; }
  const v = repView(r);
  modal({title: v.title, wide: true, html: reportHTML(r), choices: [{l: 'Fermer', p: 1}, {l: 'Voir le lieu', fn: () => { if (r.loc.k === 'p') goPlanet(r.loc.id); else { closeSite(); if (UI.view !== 'map') goMap(); GX.sel = {k: r.loc.k, id: r.loc.id}; focusOn(GX.sel, 140); } }}]});
}
const watching = l => (SV.open && SV.kind === l.k && SV.id === l.id) || (l.k === 'p' && UI.view === 'planet' && PV.pid === l.id) || (UI.view === 'map' && GX.sel && GX.sel.k === l.k && GX.sel.id === l.id);
function ghud(o, x, y, sticky) {
  const el = $('#ghud'); if (!el) return;
  if (!sticky && el.dataset.st === '1' && !el.hidden) return; // une fiche ouverte au doigt reste jusqu'au prochain toucher
  el.dataset.st = sticky ? '1' : '';
  if (!o || UI.view !== 'map') { el.hidden = true; el.dataset.k = ''; el.dataset.st = ''; return; }
  const key = o.k + o.id + (o.sys ?? '');
  const BB = o.k === 'bat' ? battleOf(o.id) : o.k === 'p' ? battleAt(o.id) : null, bat = BB && battleVisible('me', BB) ? BB : null;
  { const html = bat ? battleCard(bat) : o.k === 't' ? empireCard(o.id, o.sys) : planetCard(o.id); if (el.dataset.k !== key || sticky || bat) { if (el.innerHTML !== html) el.innerHTML = html; el.dataset.k = key; } }
  el.hidden = false; const w = el.offsetWidth, h = el.offsetHeight, W = innerWidth, Hh = innerHeight;
  let lx = x + 18, ly = y + 16; if (lx + w > W - 8) lx = x - w - 18; if (ly + h > Hh - 70) ly = Math.max(70, y - h - 16); lx = Math.max(8, Math.min(W - w - 8, lx));
  el.style.left = lx + 'px'; el.style.top = ly + 'px'; clearTimeout(el._t); if (sticky) el._t = setTimeout(() => { el.hidden = true; el.dataset.k = ''; el.dataset.st = ''; }, 6000);
}
bus.on('tapinfo', (o, x, y) => ghud(o, x, y, true));
bus.on('hover', (o, x, y) => {
  const tip = $('#tip'); tip.classList.remove('wide');
  if (o && UI.view === 'map' && !GX.target && (o.k === 't' || o.k === 'p' || o.k === 'bat')) { tip.style.display = 'none'; ghud(o, x, y); return; } else ghud(null);
  if (!o || UI.view !== 'map') { tip.style.display = 'none'; return; }
  let h = '';
  if (o.k === 's') { const s = SY(o.id); h = `<b>${esc(s.name)}</b><br>${STARS[s.star].n} · ${s.planets.length} planète${s.planets.length > 1 ? 's' : ''}${s.owner ? '<br>' + fspan(s.owner) : ''}`; }
  else if (o.k === 'z') { const z = Z(o.id); h = `<b>${esc(z.name)}</b> ${'★'.repeat(z.tier)}<br>${z.cd > G().t ? 'Pillée, revient dans ' + rt(z.cd - G().t) : 'Zone PvE'}`; }
  else { const p = P(o.id), fe = planetLook(p).feats; h = `<b>${esc(p.name)}</b><br>${PT[p.type].n} · taille ${p.size}${p.owner ? '<br>' + fspan(p.owner) : ''}${fe.length ? `<br><span style="color:#ffd36a">✦ ${fe.map(k => FEATS[k].n).join(' · ')}</span>` : ''}`; }
  if (GX.target) { const ok = targetCheck(GX.target, o.k === 'z' ? 'z' : 'p', o.k === 's' ? SY(o.id).planets[0] : o.id); if (o.k !== 's') h += `<br><span class="${ok === true ? 'okc' : 'warnc'}">${ok === true ? 'Cible valide · trajet ' + rt(tEta(GX.target, o.k === 'z' ? 'z' : 'p', o.id)) : esc(ok)}</span>`; }
  tip.innerHTML = h; tip.style.display = 'block'; tip.style.left = (x + 16) + 'px'; tip.style.top = (y + 14) + 'px';
});
bus.on('phover', (h, x, y) => {
  const tip = $('#tip'); tip.classList.remove('wide'); if (!h || h.k === 'planet') { tip.style.display = 'none'; return; }
  const p = P(PV.pid);
  if (h.k === 'dep') { const mine = p.owner === 'me', k = h.id, site = depSites(p)[h.s] || {rich: 1}; tip.innerHTML = `<b>${k === 'M' ? 'Filon de métal' : 'Gisement de cristaux'}</b> · richesse ×${site.rich}<br><span class="mut">Réserves de la planète : ${Math.round(p.rsv[k] / p.res0[k] * 100)} %</span><br>${mine ? `Cliquez pour extraire à la main (${Math.floor(stamNow(p))} coups disponibles).<br><span class="mut">Chaque coup vide le gisement et abîme un peu l’écosystème.</span>` : landedAt(p.id) ? `Cliquez pour remplir la soute de votre flotte (${Math.floor(fleetStam(landedAt(p.id)))} coups).` : '<span class="mut">Posez une flotte minière ici pour l’exploiter.</span>'}`; }
  else tip.innerHTML = `<b>${BLD[h.id].n}</b> · niveau ${p.b[h.id] || 0}<br><span class="mut">${BLD[h.id].d}</span>${p.owner === 'me' ? '<br>Cliquez pour l’améliorer.' : ''}`;
  tip.style.display = 'block'; tip.style.left = (x + 16) + 'px'; tip.style.top = (y + 14) + 'px';
});
bus.on('pclick', h => { sheetUp(); if (h.k === 'b' && P(PV.pid).owner === 'me') { UI.drawer = null; UI.ptab = h.id === 'cha' ? 'y' : h.id === 'def' ? 'd' : 'b'; renderAll(true); const el = document.getElementById('bld-' + h.id); if (el) { el.scrollIntoView({block: 'center', behavior: 'smooth'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } } });
// sortie d'une planète par le dézoom : vignette éclair, puis la carte s'ouvre sur la planète et recule
bus.on('galaxyIn', o => { if (UI.view !== 'map' || GX.target || SV.open) return; if (o.k === 'p') { GX.sel = {k: 'p', id: o.id}; goPlanet(o.id); } else { GX.sel = {k: o.k, id: o.id}; openSite(o.k, o.id); renderAll(true); } });
bus.on('planetOut', () => {
  if (UI.view !== 'planet' || UI.outing) return; const pid = PV.pid; UI.outing = true; vignette(true);
  sfx('warpOut', 300); tunnel('out', () => planetCenter(), () => UI.view === 'map' ? planetOnMap(pid) : null);
  setTimeout(() => { UI.outing = false; goMap(); GX.sel = {k: 'p', id: pid}; riseFrom(pid); vignette(false); renderAll(true); }, 200);
});
bus.on('modal', m => modal(m));
bus.on('toast', m => toast(m));
bus.on('mined', () => renderAll());
PV.onMine = (k, si) => { const p = P(PV.pid); if (p.owner === 'me') { const r = doAction('mine', {pid: PV.pid, k, s: si}); if (typeof r !== 'string') UI.mined = (UI.mined || 0) + 1; return r; } const fl = landedAt(p.id); return fl ? doAction('fmine', {fl: fl.id, k, s: si}) : 'Posez une flotte avec une soute (Expédition minière) pour exploiter cette planète.'; };
// curseurs de volume : effet immédiat en glissant, enregistré au lâcher
const volKey = k => k === 'music' ? 'musicVol' : 'sfxVol';
document.addEventListener('input', e => { const r = e.target.closest && e.target.closest('[data-vol]'); if (!r) return; previewVolume({[volKey(r.dataset.vol)]: r.value / 100}); const o = document.getElementById(`vol-${r.dataset.vol}-v`); if (o) o.textContent = r.value + ' %'; if (r.dataset.vol === 'sfx') sfx('click', 90); });
document.addEventListener('change', e => { const r = e.target.closest && e.target.closest('[data-vol]'); if (r) setVolume({[volKey(r.dataset.vol)]: r.value / 100}); });
bus.on('fx', (x, y, z, c) => { fxAt(x, y, z, c); if (G() && F('me') && zoneAt('me', {x, z})) { sfx('boom', 700); combat(60); } }); // seules les batailles qu'on voit font du bruit
bus.on('colony', p => toast(`Nouvelle colonie : ${p.name}`));
bus.on('emerged', () => renderAll(true));

// ================= FENÊTRES =================
export function modal(m) { modalQ.push(m); showModal(); }
function showModal() {
  if (UI.modalOpen || !modalQ.length) return;
  const m = modalQ.shift(); UI.modalOpen = true;
  const el = $('#modal'); el.hidden = false;
  el.innerHTML = `<div class="mbox hud ${m.wide ? 'wide' : ''}" role="dialog" aria-modal="true"><h2>${esc(m.title)}</h2>${m.html || `<p>${esc(m.text)}</p>`}<div class="acts">${m.choices.map((c, i) => `<button class="btn ${c.p ? 'pri' : ''}" data-i="${i}">${esc(c.l)}</button>`).join('')}</div></div>`;
  el.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { el.hidden = true; UI.modalOpen = false; const c = m.choices[+b.dataset.i]; if (c.fn) c.fn(); renderAll(true); showModal(); }));
  const f = el.querySelector('.btn.pri') || el.querySelector('.btn'); f && f.focus();
}
// améliorations de l'extraction manuelle, ouvertes depuis la jauge posée sur le globe
function showMineUps() { UI.mineUp = true; modal({title: 'Extraction manuelle', wide: false, html: `<div class="mineups">${mineUpHTML(F('me')).replace(/<h3[^>]*>[^<]*<\/h3>/, '')}</div>`, choices: [{l: 'Fermer', fn: () => { UI.mineUp = false; }}]}); }
function showHelp() {
  modal({title: 'Comment jouer', html: `<ul class="how">
  <li><b>Un univers persistant</b> : il tourne en temps réel, même page fermée. À votre retour, tout ce qui s’est passé est rattrapé.</li>
  <li><b>Votre planète</b> : bâtiments à niveaux, une file de construction (deux avec le Bureau de planification). La population fait tourner les bâtiments : surveillez la main-d’œuvre.</li>
  <li><b>Recherche</b> : chaque domaine est limité par un bâtiment. Laboratoire de propulsion → Propulsion (portée, vitesse). Arsenal → Armement, Blindage. Centre de recherche → Industrie, Biologie, Administration.</li>
  <li><b>Expansion</b> : Vaisseau colonial + portée suffisante. La Biologie ouvre les mondes hostiles, l’Administration augmente le nombre de colonies.</li>
  <li><b>Projets</b> : grands chantiers uniques par planète (terraformation, ascenseur orbital…).</li>
  <li><b>Zones PvE</b> : cinq niveaux de danger, du bord vers le cœur de la galaxie. Ressources, technologies et artefacts permanents. Elles se reconstituent avec le temps.</li>
  <li><b>Diplomatie</b> : guerre, paix, alliances, tutelle. Vous êtes protégé pendant vos débuts.</li>
  <li><b>Carte</b> : molette = zoom (les planètes apparaissent de près), glisser = tourner, clic droit glissé = déplacer, double-clic = centrer. Échap = retour.</li></ul>`, choices: [{l: 'Compris', p: 1}]});
}

// ================= DÉPART =================
function renderSetup() {
  const u = UI.setup;
  UI.setup.emb = UI.setup.emb || 1 + Math.floor(Math.random() * EMBLEMS);
  if ($('#embs')) $('#embs').innerHTML = Array.from({length: EMBLEMS}, (_, i) => i + 1).map(n => `<button type="button" class="${u.emb === n ? 'on' : ''}" data-e="${n}" aria-label="Emblème ${n}" aria-pressed="${u.emb === n}"><i class="emb" style="--c:${u.color};--u:url(icons/emblem-${n}.png)"></i></button>`).join('');
  $('#sw').innerHTML = PCOLORS.map(c => `<button style="--c:${c}" class="${u.color === c ? 'on' : ''}" data-c="${c}" aria-label="Couleur ${c}"></button>`).join('');
  $('#docs').innerHTML = Object.entries(DOCS).map(([k, d]) => `<button class="${u.doc === k ? 'on' : ''}" data-d="${k}"><b>${d.n}</b><span>${d.d}</span></button>`).join('');
  $('#gsizes').innerHTML = Object.entries(GSIZES).map(([k, s]) => `<button class="${(u.size || 'large') === k ? 'on' : ''}" data-g="${k}"><b>${s.n} galaxie</b><span>${s.d}</span></button>`).join('');
  $('#speeds').innerHTML = SPEEDS.map(s => `<button class="${u.speed === s.v ? 'on' : ''}" data-s="${s.v}"><b>${s.n} · ×${s.v}</b><span>${s.d}</span></button>`).join('');
  document.documentElement.style.setProperty('--me', u.color);
}
function bindSetup() {
  renderSetup();
  $('#sw').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { UI.setup.color = b.dataset.c; renderSetup(); } });
  if ($('#embs')) $('#embs').addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { UI.setup.emb = +b.dataset.e; renderSetup(); } });
  $('#docs').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { UI.setup.doc = b.dataset.d; renderSetup(); } });
  $('#speeds').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { UI.setup.speed = +b.dataset.s; renderSetup(); } });
  $('#gsizes').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { UI.setup.size = b.dataset.g; UI.setup.speed = b.dataset.g === 'small' ? 10 : 3; renderSetup(); } });
}
export function initNetStart(meta, onSetup) {
  bindSetup();
  $('#speeds').closest('.field').hidden = true; $('#gsizes').closest('.field').hidden = true; $('#pseudoField').hidden = false;
  try { $('#pseudo').value = localStorage.getItem('cr-pseudo') || ''; } catch (e) {}
  $('.tag').textContent = `Univers « ${meta.name} » · ${meta.size === 'small' ? 'petite' : meta.size === 'medium' ? 'moyenne' : 'grande'} galaxie (${meta.lvl === 'complet' ? 'complet' : meta.free + ' mondes vierges'}) · vitesse ×${meta.speed} · ${meta.humans} joueur${meta.humans > 1 ? 's' : ''} humain${meta.humans > 1 ? 's' : ''} · ${meta.priv ? 'privé' : 'public'}`;
  $('#go').textContent = 'Entrer dans cet univers';
  $('#go').addEventListener('click', () => {
    const pseudo = $('#pseudo').value.trim().slice(0, 20); if (!pseudo) { $('#pseudo').focus(); toast('Choisissez un pseudo pour le classement.'); return; }
    try { localStorage.setItem('cr-pseudo', pseudo); } catch (e) {}
    onSetup({name: ($('#fname').value.trim() || 'Union Céleste').slice(0, 28), color: UI.setup.color, doc: UI.setup.doc, emb: UI.setup.emb});
    $('#start').hidden = true; UI.mode = 'choose'; UI.cands = startCandidates(); GX.cands = UI.cands; setGalaxyVisible(true);
    if (UI.cands[0]) { GX.sel = {k: 's', id: P(UI.cands[0]).sys}; focusOn({k: 'p', id: UI.cands[0]}, 520); }
    renderAll(true);
    modal({title: 'Choisissez votre monde natal', text: 'Cet univers est partagé avec d’autres joueurs. Les étoiles marquées d’un losange sont des mondes libres et accueillants, loin des frontières. Comparez-les à droite, puis établissez-vous.', choices: [{l: 'Explorer les candidats', p: 1}]});
  });
}
export function initStart(hasSave, onResume) {
  bindSetup();
  if (hasSave) { $('#resume').hidden = false; $('#resume').addEventListener('click', onResume); }
  $('#go').addEventListener('click', () => {
    $('#go').disabled = true; $('#go').textContent = 'L’univers s’éveille…';
    setTimeout(() => {
      const g = generate(UI.setup.speed, UI.setup.size || 'large');
      g.factions.me = newFaction('me', ($('#fname').value.trim() || 'Union Céleste').slice(0, 28), UI.setup.color, false, UI.setup.doc); g.factions.me.emb = UI.setup.emb;
      g.factions.me.joined = false;
      presim();
      $('#start').hidden = true;
      UI.mode = 'choose'; UI.cands = startCandidates(); GX.cands = UI.cands;
      buildGalaxy(); setGalaxyVisible(true);
      if (UI.cands[0]) { GX.sel = {k: 's', id: P(UI.cands[0]).sys}; focusOn({k: 'p', id: UI.cands[0]}, 520); }
      renderAll(true);
      modal({title: 'Choisissez votre monde natal', text: 'L’univers tourne déjà depuis quelques heures : huit empires s’y sont installés. Les étoiles marquées d’un losange sont des mondes libres et accueillants. Comparez-les dans le panneau de droite, puis établissez-vous.', choices: [{l: 'Explorer les candidats', p: 1}]});
    }, 30);
  });
}
async function settle(pid) {
  const me = F('me');
  if (P(pid).owner) { toast('Ce monde vient d’être pris.'); UI.cands = startCandidates(); GX.cands = UI.cands; return; }
  const again = me && me.joinT;
  if (NET.on) { const err = await NET.join(pid); if (err) { toast(err); UI.cands = startCandidates(); GX.cands = UI.cands; renderAll(true); return; } }
  else joinPlayer('me', pid);
  if (again) G().tut = -1;
  UI.mode = 'play'; GX.cands = null; GX.sel = null;
  document.documentElement.style.setProperty('--me', F('me').color);
  G().dirty = true; if (!NET.on) save();
  goPlanet(pid, true);
}
export function catchupSummary(before) {
  const me = F('me'), g = G(); if (!me || !me.joined) return;
  const strip = m => m.replace(/<[^>]+>/g, '');
  const mine = (me.log || []).filter(l => l.t > before.t), gal = g.log.filter(l => l.t > before.t);
  const gain = ['M', 'E', 'C', 'S', 'X'].filter(k => k !== 'X' || me.res.X).map(k => `<span class="r ${k}">${me.res[k] >= (before.res[k] || 0) ? '+' : '−'}${fmt(Math.abs(me.res[k] - (before.res[k] || 0)))}</span>`).join(' ');
  const pop = owned('me').reduce((a, p) => a + p.pop, 0), n = owned('me').length;
  const war = mine.filter(l => l.c === 'war' || l.c === 'crisis'), hits = war.filter(l => /sous les bombes/.test(l.m)).length;
  const built = mine.filter(l => /terminé|achevé|prêts?\.|en place|améliorées/.test(l.m)).length, rs = mine.filter(l => /^Recherche terminée/.test(l.m));
  const goals = mine.filter(l => l.c === 'goal'), raids = [...mine.filter(l => /[Rr]aid/.test(l.m)), ...gal.filter(l => l.c === 'raid')].slice(0, 4);
  const sec = (t, list) => list.length ? `<h3>${t}</h3><ul class="how">${list.map(l => `<li>${typeof l === 'string' ? l : strip(l.m)}</li>`).join('')}</ul>` : '';
  let html = `<p>${rt(g.t - before.t)} se sont écoulées dans l’univers.</p><div class="row"><span>Ressources</span><span>${gain}</span></div>`;
  if (before.n != null) html += `<div class="row"><span>Planètes</span><b>${n}${n !== before.n ? ` (${n > before.n ? '+' : ''}${n - before.n})` : ''}</b></div><div class="row"><span>Habitants</span><b>${pop.toFixed(1)} M${before.pop != null ? ` (${pop >= before.pop ? '+' : ''}${(pop - before.pop).toFixed(1)})` : ''}</b></div>`;
  html += `<div class="row"><span>Chantiers terminés</span><b>${built}</b></div>`;
  if (hits) html += `<div class="hint warn">Vos mondes ont été bombardés ${hits} fois. Pensez aux tourelles.</div>`;
  html += sec('Guerre', war.slice(0, 5)) + sec('Recherches', rs.slice(0, 3)) + sec('Objectifs accomplis', goals) + sec('Raids communs', raids);
  const opens = openRaids().filter(R => !R.members.includes('me') && canJoinRaid('me', R));
  if (opens.length) html += `<div class="hint">${opens.length} raid${opens.length > 1 ? 's' : ''} commun${opens.length > 1 ? 's' : ''} ouvert${opens.length > 1 ? 's' : ''} aux inscriptions : voir Objectifs.</div>`;
  if ((me.offers || []).length) html += `<div class="hint">${me.offers.length} proposition${me.offers.length > 1 ? 's' : ''} diplomatique${me.offers.length > 1 ? 's' : ''} vous attend${me.offers.length > 1 ? 'ent' : ''}.</div>`;
  if (!war.length && !built && !goals.length && !raids.length) html += '<p class="mut">Rien de notable.</p>';
  modal({title: 'Pendant votre absence', html, choices: [{l: 'Reprendre les commandes', p: 1}].concat(opens.length ? [{l: 'Voir les raids', fn: () => { UI.drawer = 'goals'; renderAll(true); }}] : [])});
}

// ================= INFOBULLES =================
const RTIP = {
  M: ['Le métal est la base de toutes les constructions et de la coque des vaisseaux.', 'Mine de métal (niveau), recherche Industrie, projet Forage profond, doctrine Industrielle, artefact Cœur de forge.', 'Les mines vident les gisements de vos planètes : au-dessous de 30 % de réserves, elles ralentissent.'],
  E: ['L’énergie alimente les constructions, la recherche et l’entretien des flottes.', 'Centrale énergétique (niveau), étoiles chaudes (géantes bleues), recherche Industrie, projet Réseau de fusion.', 'Si le stock tombe à zéro alors que la production est négative, vos chantiers s’arrêtent.'],
  C: ['Les cristaux servent à la haute technologie : laboratoires, recherches, vaisseaux lourds.', 'Raffinerie de cristaux, mondes cristallins (glace, toxiques, astéroïdes), projet Lentilles cristallines, zones PvE.', 'Au début, vous pouvez en extraire à la main sur l’affleurement de cristaux de votre planète.'],
  X: ['Les noyaux exotiques sont arrachés aux menaces communes : elles seules en contiennent.', 'Raids communs victorieux contre une menace commune (partagés selon la puissance engagée), quelques objectifs avancés.', 'Ils servent aux mégastructures de fin de partie (onglet Projets) : Nexus quantique, Bastion stellaire, Porte de saut, Arche génétique.'],
  S: ['La science paie les recherches (bouton Recherche).', 'Centre de recherche, laboratoires, population, projet Grande Université, doctrine Savante, artefact Codex oublié.', 'Chaque domaine de recherche est plafonné par le niveau de son bâtiment.']
};
function sources(k) {
  const me = F('me'); let pop = 0, bld = 0;
  for (const p of owned('me')) { if (!p.rate) continue; const base = {M: 30, E: 12, C: 0, S: 3}[k] * p.pop * ECO * resMult(me, k) * vitProd(p); pop += base; bld += p.rate[k] - base; }
  return {pop, bld};
}
function tipHTML(key) {
  const me = F('me'), g = G(); if (!me) return '';
  const [k, a] = key.split(':');
  const P0 = PV.pid != null ? P(PV.pid) : null;
  if (k === 'res') {
    if (a === 'X') return `<b>${RN.X}</b> · stock ${fmt(me.res.X || 0)}<p>${RTIP.X[0]}</p><p class="mut">Source : ${RTIP.X[1]}</p><p class="mut">${RTIP.X[2]}</p>`;
    const t = RTIP[a], s0 = sources(a), r = me.rate[a];
    let h = `<b>${RN[a]}</b> · stock ${fmt(me.res[a])}<p>${t[0]}</p><div class="tr"><span>Bâtiments</span><b>+${fmt(ph(s0.bld))}/h</b></div>`;
    if (s0.pop > 0) h += `<div class="tr"><span>Population</span><b>+${fmt(ph(s0.pop))}/h</b></div>`;
    if (a === 'E' && me.up) h += `<div class="tr"><span>Entretien des flottes</span><b class="warnc">−${fmt(ph(me.up * 2))}/h</b></div>`;
    if (me.vassalOf && a !== 'S') h += `<div class="tr"><span>Tribut versé</span><b class="warnc">−${Math.round(me.trib * 100)} %</b></div>`;
    h += `<div class="tr"><span>Total</span><b>${r >= 0 ? '+' : ''}${fmt(ph(r))}/h</b></div><p class="mut">Améliorer : ${t[1]}</p><p class="mut">${t[2]}</p>`;
    return h;
  }
  if (k === 'pop') return `<b>Population</b><p>Vos habitants travaillent dans les bâtiments. Sans Camp de récolteurs ni mines, ils ne rapportent presque rien : il faut miner à la main.</p><p class="mut">Elle grandit vers un maximum fixé par la taille et l’habitabilité de la planète, les Habitations, la Biologie et les Arcologies. Un écosystème abîmé freine la croissance, puis tue.</p>`;
  if (k === 'cap') return `<b>Colonies gérables : ${owned('me').length} / ${colonyCap(me)}</b><p>Au-delà, impossible de fonder une nouvelle colonie.</p><p class="mut">3 de base, +1 par niveau d’Administration (recherche), +1 par niveau de Centre administratif sur la capitale, + Sceau impérial.</p>`;
  if (k === 'rage') return `<b>${VASSAL.rage}</b><p>Vous venez de vous soulever : l’attaque et la défense de vos flottes sont doublées pendant encore ${rt(me.rebelUntil - g.t)}. Reprenez vos systèmes avant qu’elle retombe.</p>`;
  if (k === 'prot') return `<b>Protection des nouveaux arrivants</b><p>Les autres empires ne peuvent pas vous attaquer pendant encore ${rt(protLeft('me'))}.</p><p>Personne ne peut non plus vous viser sans vous avoir d’abord rencontré : il faut qu’une de ses flottes entre dans votre zone de supervision ou que vos territoires se touchent.</p><p class="mut">Elle s’arrête plus tôt si vous atteignez 6 planètes ou si vous déclarez une guerre.</p>`;
  if (k === 'short') return `<b>Pénurie d’énergie</b><p>Votre stock d’énergie est vide et la production ne couvre pas l’entretien des flottes : les chantiers spatiaux sont à l’arrêt et les ouvriers se mettent en grève.</p><p class="mut">Améliorez vos centrales ou réduisez votre flotte.</p>`;
  if (k === 'rq') return me.rq ? `<b>Recherche : ${TECH[me.rq.k].n} ${me.rq.lvl}</b><p>${TECH[me.rq.k].d}</p><p class="mut">Fin dans ${rt(me.rq.t)}. Une seule recherche à la fois.</p>` : '';
  if (k === 'speed') return `<b>Vitesse de l’univers : ×${g.speed}</b><p>Tout (production, constructions, trajets) va ${g.speed} fois plus vite qu’un univers persistant classique. Les valeurs affichées sont en temps réel.</p>`;
  if (!P0) return '';
  const p = P0;
  if (k === 'ppop') return `<b>Population de ${esc(p.name)}</b><p>${p.pop.toFixed(2)} M sur ${popMax(p).toFixed(1)} M possibles.</p><p class="mut">La population croît doucement tant que la planète est saine, nourrie et alimentée en énergie. +1,5 M possibles par niveau d’Habitations. La croissance ralentit sous 50 % d’écosystème ; sous 30 %, la population dépérit.</p>`;
  if (k === 'food') return `<b>Vivres de ${esc(p.name)}</b><p>${foodOf(p).toFixed(1)} M d’habitants nourris pour ${p.pop.toFixed(2)} M.</p><p class="mut">La biosphère sauvage fournit l’essentiel tant qu’elle est saine. Chaque niveau d’Habitations (jardins hydroponiques) nourrit 1,1 M de plus, chaque Station écologique 1,6 M.</p><p class="mut">Si les vivres ou l’énergie manquent, la moitié des ouvriers se mettent en grève et la croissance s’arrête. Si la faim dure, des habitants meurent.</p>`;
  if (k === 'species') { const S = speciesOf(p); return `<b>${esc(S.name)}</b><p class="mut">Chaque planète a sa propre espèce. Ses habitants portent les nuances de la couleur de leur civilisation.</p>`; }
  if (k === 'work') { const {wk, eff} = planetRates(p); return `<b>Main-d’œuvre</b><p>Les bâtiments demandent ${wk.toFixed(1)} M travailleurs ; vous en avez ${p.pop.toFixed(1)} M, soit ${Math.round(eff * 100)} %.</p><p class="mut">En dessous de 100 %, toute la production de la planète baisse d’autant. Construisez des Habitations.</p>`; }
  if (k === 'eco') { const L = ecoLoad(p), K = ecoCap(p); return `<b>Écosystème : ${Math.round(p.vit)} %</b><div class="tr"><span>Charge des habitants</span><b>${L.pop.toFixed(1)}</b></div><div class="tr"><span>Pollution industrielle</span><b>${L.ind.toFixed(1)}</b></div>${L.scar ? `<div class="tr"><span>Sous-sol éventré</span><b>${L.scar}</b></div>` : ''}<div class="tr"><span>Capacité de la planète</span><b>${K.toFixed(1)}</b></div><p>${L.tot > K ? '<span class="warnc">La charge dépasse la capacité : l’écosystème se dégrade.</span>' : '<span class="okc">La planète se régénère.</span>'}</p><p class="mut">Sous 40 % la production baisse, sous 30 % la population meurt, sous 12 % les bâtiments tombent en ruine. Remèdes : Station écologique, Recyclage industriel, Restauration de la biosphère, Terraformation, moins d’industrie lourde.</p>`; }
  if (k === 'tur') { const t = turretStats(p); return `<b>Tourelles de ${esc(p.name)}</b><div class="tr"><span>En place</span><b>${t.n} / ${TUR.max(p)}</b></div><div class="tr"><span>Puissance de feu</span><b>${Math.round(t.n * t.atk)}</b></div><p class="mut">Chaque assaut, même repoussé, tue une partie de la population et irradie la planète. Les tourelles tirent sur les assaillants et encaissent une partie des coups : plus la défense est solide, moins le bilan est lourd. La Défense orbitale relève le nombre et le niveau maximum des tourelles.</p>`; }
  if (k === 'rsv') return `<b>Gisements de ${esc(p.name)}</b><div class="tr"><span>Métal</span><b>${fmt(p.rsv.M)} / ${fmt(p.res0.M)}</b></div><div class="tr"><span>Cristaux</span><b>${fmt(p.rsv.C)} / ${fmt(p.res0.C)}</b></div><p class="mut">Les mines, les raffineries et l’extraction manuelle puisent dans ces réserves, qui ne se renouvellent pas. Sous 30 %, le rendement chute ; sous 10 %, le sous-sol éventré abîme l’écosystème. Il faudra coloniser ailleurs, voire déménager la capitale.</p>`;
  if (k === 'prod') return `<b>Production de ${esc(p.name)}</b><p>Par heure réelle, après main-d’œuvre (${Math.round(planetRates(p).eff * 100)} %), écosystème (${Math.round(vitProd(p) * 100)} %) et épuisement des gisements (métal ${Math.round(depF(p, 'M') * 100)} %, cristaux ${Math.round(depF(p, 'C') * 100)} %).</p>`;
  if (k === 'cargo') return `<b>Soute</b><p>Capacité de chargement de la flotte : Sonde 15, Chasseur 25, Frégate 120, Vaisseau colonial 300, Croiseur 350, Cuirassé 900.</p><p>Une Expédition minière se pose sur une planète libre, extrait seule et vous laisse miner à la main. Les Sondes repèrent les veines rares (science) et les objets anciens ; les gros vaisseaux ramènent de plus beaux échantillons.</p><p class="mut">La cargaison est créditée quand la flotte revient sur une de vos planètes.</p>`;
  if (k === 'stam') return `<b>Extraction manuelle</b><p>Cliquez sur les filons de métal (dorés) ou les gisements de cristaux (cyan) dans la vue de la planète pour mettre vos équipes au travail. Faites tourner le globe : d’autres filons, parfois bien plus riches, sont dispersés à sa surface.</p><p class="mut">${stamMax(p)} coups au maximum (plus avec la population), 1 coup récupéré toutes les ${fmtS(stamMs(me) / 1000)}. Chaque coup vide le gisement et abîme un peu l’écosystème. Améliorez la cadence, le rendement et la réserve depuis le bouton « Améliorer » ou le menu Empire.</p>`;
  return '';
}
let tipEl = null;
document.addEventListener('mouseover', e => {
  const el = e.target.closest && e.target.closest('[data-tip]'); const tip = $('#tip');
  if (!el) { if (tipEl) { tipEl = null; tip.style.display = 'none'; } return; }
  tipEl = el; const h = tipHTML(el.dataset.tip); if (!h) return;
  tip.innerHTML = h; tip.classList.add('wide'); tip.style.display = 'block';
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
  let x = Math.min(innerWidth - w - 8, Math.max(8, r.left)), y = r.bottom + 8; if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 8);
  if (r.left > innerWidth - 440 && r.top > 60) { x = Math.max(8, r.left - w - 12); y = Math.min(innerHeight - hh - 8, r.top); }
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
});
document.addEventListener('mouseout', e => { if (tipEl && !tipEl.contains(e.relatedTarget)) { tipEl = null; $('#tip').style.display = 'none'; $('#tip').classList.remove('wide'); } });
