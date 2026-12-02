// Simulation de parties complètes de Cosmic Reign avec des joueurs humains simulés.
// Chaque joueur a un style (persona) et un emploi du temps de connexion en temps réel ; entre deux sessions,
// l'univers continue de tourner comme sur le serveur (production, constructions, IA, flottes).
// Usage : node harness.mjs <scenario> <graine> > sortie.json
import * as S from '../../client/src/state.js';
import * as M from '../../client/src/sim.js';
import {BLD, BORDER, TECH, SHIP, PROJ, ZT, PT} from '../../client/src/data.js';
import {depositSites} from '../../client/src/terrain.js';

const {st, F, P, SY, Z, H, owned, majors} = S;
const scen = process.argv[2] || 'small', seedArg = +(process.argv[3] || 1);
// aléa reproductible
let rs = seedArg * 9301 + 49297; Math.random = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
// horloge simulée (les clics manuels et l'endurance utilisent Date.now)
let fakeNow = 1.7e12; Date.now = () => fakeNow;

const SCEN = {
  // grande galaxie persistante, vitesse ×1, 14 jours réels, arrivées échelonnées
  large: {size: 'large', speed: 1, days: 14, players: [
    ['hardcore', 'Bâtisseur assidu', 0], ['military', 'Conquérant', 0], ['casual', 'Joueur du soir', 0.5], ['idle', 'Idle (1 visite/jour)', 1],
    ['explorer', 'Explorateur', 2], ['newbie', 'Débutant hésitant', 3], ['clicker', 'Cliqueur', 5]]},
  // galaxie moyenne entre amis, ×3, 7 jours réels
  medium: {size: 'medium', speed: 3, days: 7, players: [
    ['hardcore', 'Bâtisseur assidu', 0], ['military', 'Conquérant', 0], ['casual', 'Joueur du soir', 0], ['idle', 'Idle (1 visite/jour)', 0], ['explorer', 'Explorateur', 1]]},
  // petite galaxie, ×10, une soirée de 4 h où tout le monde joue en continu
  small: {size: 'small', speed: 10, days: 4 / 24, players: [
    ['hardcore', 'Bâtisseur assidu', 0], ['military', 'Conquérant', 0], ['clicker', 'Cliqueur', 0], ['newbie', 'Débutant hésitant', 0]], evening: true}
};
const SC = SCEN[scen];

// emplois du temps : [heure de début, durée en minutes] chaque jour (heure réelle)
const SCHED = {
  hardcore: [[8, 20], [12.5, 30], [17, 20], [20, 90], [23.5, 15]],
  military: [[9, 15], [13, 20], [19, 60], [22.5, 30]],
  clicker: [[10, 45], [14, 30], [21, 60]],
  explorer: [[11, 20], [18, 40], [22, 20]],
  casual: [[21, 40]],
  idle: [[20.5, 6]],
  newbie: [[12, 15], [21, 25]]
};
const sessionsOf = (persona, day) => SC.evening ? [[0, 240]] : (SCHED[persona] || [[20, 20]]).map(([h, m]) => [day * 24 + h, m]);

// ---------- univers ----------
S.generate(SC.speed, SC.size);
const G = st.G; M.presim();
const realH = () => G.t / H / SC.speed; // heures réelles écoulées depuis l'ouverture de l'univers aux joueurs
const T0 = G.t;
const rH = () => (G.t - T0) / H / SC.speed;

const players = SC.players.map(([persona, label, joinDay], i) => ({id: 'h' + i, persona, label, joinDay, joined: false,
  stats: {sessions: 0, decisions: 0, actions: 0, clicks: 0, idleSessions: 0, queueEmptyH: 0, onlineH: 0, waitBuild: 0}, series: [], events: [], firsts: {}, lastLog: 0}));

function join(pl) {
  const f = S.newFaction(pl.id, pl.label, ['#3ad1ff', '#ff7ad9', '#f2f4ff', '#c6ff4a', '#7aa7ff', '#8af5d0', '#ff9e8a', '#ffd9f0'][players.indexOf(pl) % 8], false, {military: 'mil', explorer: 'exp', hardcore: 'ind', clicker: 'ind', idle: 'ind', casual: 'sci', newbie: 'sci'}[pl.persona]);
  f.human = true; f.joined = false; G.factions[pl.id] = f;
  // le joueur choisit parmi les suggestions (le débutant prend la première, les autres la meilleure)
  let c = S.startCandidates().map(x => typeof x === 'object' ? x : P(x));
  const valid = G.planets.filter(p => !S.startWhy(p.id)); pl.spotsAtJoin = valid.length; pl.friendlyAtJoin = c.length;
  if (!c.length) c = valid; // plus de monde accueillant suggéré : il cherche lui-même sur la carte (mondes hostiles compris)
  if (!c.length) { pl.failed = 'aucune planète de départ valable'; return; }
  const pick = pl.persona === 'newbie' ? c[0] : c.slice().sort((a, b) => (PT[b.type].hab * b.size) - (PT[a.type].hab * a.size))[0];
  M.joinPlayer(pl.id, pick.id); pl.joined = true; pl.joinH = rH(); pl.f = f;
}

// ---------- décisions ----------
const Lv = (p, k) => p.b[k] || 0;
const can = (f, c) => S.canPay(f, c);
function tryBuild(f, p, k) { if (p.q.length >= S.qSlots(p) || S.bReq(p, k)) return false; return M.dispatch(f.id, 'build', {pid: p.id, k}) == null; }
function econPick(pl, f, p) {
  const fed = S.foodOf(p) / Math.max(.05, p.pop), {eff} = S.planetRates(p), pm = S.popMax(p);
  const want = [];
  if (fed < 1.15 && pl.persona !== 'newbie') want.push(S.bCost(p, 'eco', Lv(p, 'eco') + 1).M < S.bCost(p, 'hab', Lv(p, 'hab') + 1).M * 1.6 ? 'eco' : 'hab');
  if (p.vit < 65 && pl.persona !== 'newbie') want.push('eco');
  if (eff < .95 || p.pop > pm * .85) want.push('hab');
  const cap = p.id === f.capital, P_ = {
    hardcore: ['mine', 'cen', 'mine', 'raf', 'lab', 'cen', 'pro', 'cha', 'hab', 'gov', 'mine', 'raf'],
    clicker: ['mine', 'mine', 'cen', 'raf', 'lab', 'pro', 'cha', 'hab', 'cen'],
    military: ['mine', 'cen', 'raf', 'lab', 'pro', 'cha', 'ars', 'mine', 'cha', 'def', 'cen', 'raf'],
    explorer: ['mine', 'cen', 'raf', 'lab', 'pro', 'cha', 'pro', 'raf', 'hab', 'gov'],
    casual: ['mine', 'cen', 'hab', 'lab', 'raf', 'pro', 'cha', 'eco'],
    idle: ['mine', 'cen', 'hab', 'raf', 'lab', 'pro', 'cha', 'eco'],
    newbie: ['lab', 'raf', 'mine', 'def', 'hab', 'cen', 'ars', 'pro', 'cha']
  }[pl.persona];
  // vise un niveau équilibré : on prend le bâtiment de la liste dont le niveau est le plus en retard sur sa cible
  const order = P_.map((k, i) => [k, Lv(p, k) - i * .25]).filter(([k]) => cap || !['lab', 'pro', 'ars', 'gov'].includes(k)).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  if (pl.persona === 'newbie') { const r = order.slice().sort(() => Math.random() - .5); return [...want, ...r]; }
  return [...want, ...order];
}
function researchPick(pl, f) {
  if (f.rq) return;
  const pref = {military: ['pro', 'arm', 'bli', 'adm', 'ind'], explorer: ['pro', 'bio', 'adm', 'pro', 'ind'], newbie: ['ind', 'arm', 'bio', 'pro']}[pl.persona] || ['pro', 'ind', 'adm', 'bio', 'arm', 'bli'];
  for (const k of pref) { if (M.dispatch(f.id, 'research', {k}) == null) { pl.stats.actions++; return; } }
  for (const k in TECH) if (M.dispatch(f.id, 'research', {k}) == null) { pl.stats.actions++; return; }
}
function clickMine(pl, f, minutes) {
  // clics par minute de session (un humain ne clique pas sans arrêt) ; la plupart s'arrêtent quand l'écosystème souffre
  const perMin = {clicker: 20, hardcore: 8, newbie: 6, military: 3, explorer: 4, casual: 5, idle: 0}[pl.persona];
  const ecoAware = !['clicker', 'newbie'].includes(pl.persona);
  if (!perMin) return;
  for (const p of owned(f.id)) {
    const sites = S.depSites(p); if (!sites.length) continue;
    if (ecoAware && p.vit < 55) { pl.stats.clickStopEco = (pl.stats.clickStopEco || 0) + 1; continue; }
    const budget = Math.floor(Math.min(S.stamNow(p) + minutes * 60 / 1.5, perMin * minutes));
    for (let i = 0; i < budget; i++) {
      fakeNow += 1600; const s = sites[i % sites.length];
      const r = M.dispatch(f.id, 'mine', {pid: p.id, k: s.k, s: sites.indexOf(s)});
      if (r && r.y) { pl.stats.clicks++; pl.stats.clickGain = (pl.stats.clickGain || 0) + r.y; } else if (typeof r === 'string') break;
    }
    if (pl.persona !== 'clicker') break; // seule la capitale, sauf pour le cliqueur
  }
}
function fleetActs(pl, f) {
  const mine = owned(f.id); if (!mine.length || f.tech.pro < 1) return;
  const yards = mine.filter(p => p.b.cha);
  // colonisation
  const colsOut = G.fleets.filter(x => x.owner === f.id && x.mis === 'col').length + mine.reduce((a, p) => a + (p.ships.col || 0) + p.yard.filter(y => y.k === 'col').length, 0);
  const capCol = S.colonyCap(f);
  const wantCol = {military: 1, explorer: 2, hardcore: 1, clicker: 1, casual: 1, idle: 1, newbie: rH() - pl.joinH > 72 ? 1 : 0}[pl.persona];
  if (yards.length && mine.length < capCol && colsOut < wantCol && M.colonTargets(f, yards[0].id).length && M.dispatch(f.id, 'ships', {pid: yards[0].id, k: 'col', n: 1}) == null) pl.stats.actions++;
  for (const p of mine) if (p.ships.col > 0) { const t = M.colonTargets(f, p.id)[0]; if (t && M.dispatch(f.id, 'launch', {from: p.id, tk: 'p', tid: t.id, ships: {col: 1}, mis: 'col'}) == null) pl.stats.actions++; }
  // militaire : flotte, zones, guerre
  const base = mine.slice().sort((a, b) => S.milPow(b.ships) - S.milPow(a.ships))[0];
  if (['military', 'explorer', 'hardcore'].includes(pl.persona) && yards.length) {
    const reserve = pl.persona === 'military' ? 600 : 2500;
    for (const y of yards) if (y.yard.length < 2 && f.res.M > reserve) {
      const k = ['cui', 'cro', 'fre', 'chs'].find(k => !S.shipReq(f, y, k)); if (!k) continue;
      const n = Math.max(1, Math.min(15, Math.floor((f.res.M - reserve) * (pl.persona === 'military' ? .6 : .25) / S.shipCost(f, y, k).M)));
      if (M.dispatch(f.id, 'ships', {pid: y.id, k, n}) == null) pl.stats.actions++;
    }
  }
  if (pl.persona === 'explorer' && yards.length && !(yards[0].ships.son) && f.res.M > 200) M.dispatch(f.id, 'ships', {pid: yards[0].id, k: 'son', n: 2});
  const pw = S.milPow(base.ships) * S.atkM(f) * S.hpM(f);
  const pveRisk = {military: 1.25, explorer: 1.5, hardcore: 1.8}[pl.persona];
  if (pveRisk && pw > 30 && !G.fleets.some(x => x.owner === f.id && x.mis === 'pve')) {
    const z = G.zones.filter(z => z.cd <= G.t && M.inRange(f, base.id, 'z', z.id) && M.zonePower(z) * pveRisk < pw).sort((a, b) => b.tier - a.tier)[0];
    if (z) { const s = {}; for (const k of ['chs', 'fre', 'cro', 'cui']) s[k] = Math.floor((base.ships[k] || 0) * .85); if (M.dispatch(f.id, 'launch', {from: base.id, tk: 'z', tid: z.id, ships: s, mis: 'pve'}) == null) { pl.stats.actions++; pl.stats.pve = (pl.stats.pve || 0) + 1; } }
  }
  // explorateur : expéditions minières vers les planètes libres proches
  if (pl.persona === 'explorer' && !G.fleets.some(x => x.owner === f.id && x.mis === 'mine')) {
    const cargo = M.fleetCargo({fre: base.ships.fre || 0, son: base.ships.son || 0});
    if (cargo >= 120) { const t = G.planets.filter(p => !p.owner && p.type !== 'gaz' && M.inRange(f, base.id, 'p', p.id)).sort((a, b) => S.d3(SY(a.sys), SY(base.sys)) - S.d3(SY(b.sys), SY(base.sys)))[0];
      if (t && M.dispatch(f.id, 'launch', {from: base.id, tk: 'p', tid: t.id, ships: {fre: base.ships.fre || 0, son: base.ships.son || 0}, mis: 'mine'}) == null) { pl.stats.actions++; pl.stats.mineExp = (pl.stats.mineExp || 0) + 1; } }
  }
  // conquérant : guerre contre le voisin le plus faible (humain ou IA), puis assaut
  if (pl.persona === 'military') {
    const my = M.milOf(f.id);
    const nb = M.neighbors(f.id, S.range(f) + 20).map(F).filter(o => o.joined && !M.atWar(f.id, o.id) && !M.protectedF(o.id) && o.vassalOf !== f.id).sort((a, b) => M.milOf(a.id) - M.milOf(b.id));
    if (nb[0] && my > 1.4 * M.milOf(nb[0].id) + 60 && !majors().some(o => M.atWar(f.id, o.id))) { if (M.dispatch(f.id, 'dip', {v: 'war', f: nb[0].id}) == null) { pl.stats.wars = (pl.stats.wars || 0) + 1; pl.events.push({h: rH(), e: `déclare la guerre à ${nb[0].name}${nb[0].ai ? ' (IA)' : ' (joueur)'}`}); } }
    const enemies = majors().filter(o => o.joined && M.atWar(f.id, o.id) && !M.protectedF(o.id));
    let best = null, bs = 1e9; for (const e of enemies) for (const p of owned(e.id)) { if (!M.inRange(f, base.id, 'p', p.id)) continue; const sc = M.defPower(p); if (sc < bs) { bs = sc; best = p; } }
    if (best && pw > M.defPower(best) * 1.4 + 20 && !G.fleets.some(x => x.owner === f.id && x.mis === 'atk')) { const s = {}; for (const k of ['chs', 'fre', 'cro', 'cui']) s[k] = Math.floor((base.ships[k] || 0) * .8); if (M.dispatch(f.id, 'launch', {from: base.id, tk: 'p', tid: best.id, ships: s, mis: 'atk'}) == null) { pl.stats.attacks = (pl.stats.attacks || 0) + 1; } }
  }
}
function answerOffers(pl, f) {
  for (const o of [...(f.offers || [])]) {
    const X = F(o.from), mine = M.milOf(f.id), theirs = M.milOf(o.from);
    const ok = o.type === 'peace' ? pl.persona !== 'military' || theirs > mine : o.type === 'ally' ? true : o.type === 'grace' ? true : o.type === 'submit' ? theirs > mine * 2.5 : false;
    M.dispatch(f.id, 'offer', {id: o.id, ok}); pl.events.push({h: rH(), e: `${ok ? 'accepte' : 'refuse'} « ${o.type} » de ${X.name}${X.ai ? ' (IA)' : ' (joueur)'}`});
  }
  // en guerre et nettement plus faible : propose la paix (pas le conquérant)
  if (pl.persona !== 'military') for (const o of majors()) if (o.joined && M.atWar(f.id, o.id) && M.milOf(o.id) > M.milOf(f.id) * 1.2) { if (M.dispatch(f.id, 'dip', {v: 'peace', f: o.id}) == null) pl.events.push({h: rH(), e: `demande la paix à ${o.name}`}); }
}
function decide(pl, minutes) {
  const f = pl.f; if (!f || !f.joined) return;
  const before = pl.stats.actions; pl.stats.decisions = (pl.stats.decisions || 0) + 1;
  answerOffers(pl, f);
  clickMine(pl, f, minutes);
  for (const p of owned(f.id)) {
    let guard = 0;
    while (p.q.length < S.qSlots(p) && guard++ < 6) {
      const list = econPick(pl, f, p);
      // l'idle et le joueur du soir préfèrent ce qui dure longtemps (pour couvrir leur absence)
      const L = pl.persona === 'idle' || pl.persona === 'casual' ? list.slice().sort((a, b) => S.bTime(b, Lv(p, b) + 1) - S.bTime(a, Lv(p, a) + 1)).slice(0, 4).concat(list) : list;
      let done = false; for (const k of L) if (tryBuild(f, p, k)) { pl.stats.actions++; done = true; break; }
      if (!done) { pl.stats.waitBuild++; break; }
    }
    // grands projets quand c'est possible
    if (!p.pq && p.b.lab >= 3) for (const k of Object.keys(PROJ)) if (!p.proj[k] && !S.projReq(p, k) && M.dispatch(f.id, 'proj', {pid: p.id, k}) == null) { pl.stats.actions++; pl.stats.projects = (pl.stats.projects || 0) + 1; break; }
  }
  researchPick(pl, f);
  fleetActs(pl, f);
  if (pl.stats.actions === before) pl.stats.idleSessions++;
}

// ---------- journal : événements marquants ----------
const EVT = [[/famine/i, 'famine'], [/grève !/i, 'grève'], [/Nouvelle colonie/i, 'colonie fondée'], [/vous déclare la guerre/i, 'guerre subie'],
  [/^Victoire à/i, 'PvE gagnée'], [/Désastre à|résiste\. Votre flotte se replie/i, 'PvE perdue'], [/Artefact/i, 'artefact'],
  [/est conquise !|Raid réussi/i, 'assaut réussi'], [/Assaut repoussé|tient bon\. Votre flotte/i, 'assaut raté'],
  [/est tombée aux mains/i, 'planète perdue'], [/pille votre capitale/i, 'capitale pillée'], [/se fait anéantir|est repoussé à/i, 'défense réussie'],
  [/délabre/i, 'bâtiment en ruine'], [/écosystème s’effondre/i, 'écosystème effondré'], [/dépérir/i, 'population qui dépérit'], [/vassal/i, 'vassalité'], [/Soute pleine/i, 'expédition pleine'], [/exil/i, 'exil']];
function scanLogs(pl) {
  const f = pl.f; if (!f || !f.log) return;
  const fresh = f.log.filter(e => e.id > pl.lastLog); if (fresh.length) pl.lastLog = Math.max(...fresh.map(e => e.id));
  for (const e of fresh.reverse()) { for (const [re, k] of EVT) if (re.test(e.m)) { pl.events.push({h: +rH().toFixed(2), k, e: e.m.replace(/<[^>]+>/g, '')}); pl.counts = pl.counts || {}; pl.counts[k] = (pl.counts[k] || 0) + 1; break; } }
}
function snap(pl) {
  const f = pl.f; if (!f || !f.joined) return;
  const pl_ = owned(f.id), cap = f.capital != null ? P(f.capital) : null;
  pl.series.push({h: +rH().toFixed(1), score: M.score(f.id), planets: pl_.length, pop: +pl_.reduce((a, p) => a + p.pop, 0).toFixed(2), M: Math.round(f.res.M), E: Math.round(f.res.E), C: Math.round(f.res.C),
    rM: Math.round(f.rate.M || 0), rE: Math.round(f.rate.E || 0), tech: Object.values(f.tech).reduce((a, b) => a + b, 0), mil: Math.round(M.milOf(f.id)), vit: cap ? Math.round(cap.vit) : 0,
    fed: cap ? +(S.foodOf(cap) / Math.max(.05, cap.pop)).toFixed(2) : 0, strike: cap ? !!cap.strike : false, bld: cap ? Object.values(cap.b).reduce((a, b) => a + b, 0) : 0, war: majors().filter(o => o.joined && M.atWar(f.id, o.id)).length});
}

// ---------- boucle ----------
const STEP = 60 * SC.speed; // une minute réelle
const endH = SC.days * 24;
const active = new Map();
let lastSnapH = -1;
while (rH() < endH) {
  M.step(STEP); fakeNow += 60000;
  const h = rH(), day = Math.floor(h / 24);
  for (const pl of players) {
    if (!pl.joined && !pl.failed && h >= pl.joinDay * 24 + (SC.evening ? 0 : 19)) { join(pl); if (pl.joined) { active.set(pl.id, h); pl.stats.sessions++; decide(pl, 30); } }
    if (!pl.joined) continue;
    const ses = sessionsOf(pl.persona, day).find(([s, m]) => h >= s && h < s + m / 60);
    const on = !!ses;
    if (on && !active.has(pl.id)) { active.set(pl.id, h); pl.stats.sessions++; decide(pl, 5); }
    else if (on && Math.round((h - active.get(pl.id)) * 60) % (SC.evening ? 1 : 5) === 0) decide(pl, SC.evening ? 1 : 5);
    else if (!on && active.has(pl.id)) active.delete(pl.id);
    if (on) pl.stats.onlineH += 1 / 60;
    const cap = pl.f.capital != null ? P(pl.f.capital) : null;
    if (cap && !cap.q.length) pl.stats.queueEmptyH += 1 / 60;
    scanLogs(pl);
  }
  const sh = Math.floor(h * (SC.evening ? 4 : 1));
  if (sh !== lastSnapH) { lastSnapH = sh; for (const pl of players) snap(pl); }
}
// résumé
const ai = majors().filter(f => f.ai).map(f => ({name: f.name, lvl: f.lvl, score: M.score(f.id), planets: owned(f.id).length, mil: Math.round(M.milOf(f.id))}));
const out = {scen, seed: seedArg, size: SC.size, speed: SC.speed, days: SC.days, systems: G.systems.length, ai,
  players: players.map(pl => ({id: pl.id, persona: pl.persona, label: pl.label, joinH: pl.joinH, failed: pl.failed, spots: pl.spotsAtJoin, friendly: pl.friendlyAtJoin, stats: pl.stats, counts: pl.counts || {}, final: pl.series.at(-1), series: pl.series, events: pl.events.slice(0, 400)})),
  globalLog: G.log.slice(0, 80).map(e => ({h: +((e.t - T0) / H / SC.speed).toFixed(1), m: e.m.replace(/<[^>]+>/g, '')}))};
process.stdout.write(JSON.stringify(out));
