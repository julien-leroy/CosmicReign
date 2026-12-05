// Début de partie, minute par minute : à quel rythme une civilisation démarre-t-elle ?
// Cinq profils rejoignent le même univers à l'ouverture et jouent les premières heures (temps réel).
// On mesure : dates des constructions, temps passé à attendre (chantier occupé, ou ressources insuffisantes),
// gains du minage manuel, population et vivres, jalons (recherche, chantier spatial, premier vaisseau colonial).
// Usage : node early.mjs <vitesse> <minutes> <graine>  > out/early-x1.json
import * as S from '../../client/src/state.js';
import * as M from '../../client/src/sim.js';
import {BLD} from '../../client/src/data.js';

const speed = +(process.argv[2] || 1), MINUTES = +(process.argv[3] || 120), seed = +(process.argv[4] || 1);
let rs = seed * 9301 + 49297; Math.random = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
let fakeNow = 1.7e12; Date.now = () => fakeNow;
const {st, F, P, owned} = S;

S.generate(speed, 'medium'); const G = st.G; M.presim();
const T0 = G.t, realMin = () => (G.t - T0) / speed / 60;

// profils : ordre de construction, clics par minute, intervalle entre deux décisions (min), présence
const TUTO = ['farm', 'hab', 'rec', 'rec', 'mine', 'cen', 'hab', 'farm', 'mine', 'raf', 'lab', 'pro', 'cen', 'mine', 'cha'];
const PERS = {
  tuto: {n: 'Suit le tutoriel', order: TUTO, clicks: 8, every: 1, online: () => true},
  presse: {n: 'Pressé (optimise)', order: ['rec', 'rec', 'farm', 'hab', 'mine', 'cen', 'mine', 'raf', 'hab', 'farm', 'lab', 'mine', 'cen', 'pro', 'cha'], clicks: 12, every: .5, online: () => true},
  cliqueur: {n: 'Cliqueur', order: TUTO, clicks: 30, every: 1, online: () => true},
  tranquille: {n: 'Tranquille (revient toutes les 3 min)', order: TUTO, clicks: 3, every: 3, online: () => true},
  intermittent: {n: 'Intermittent (10 min sur 35)', order: TUTO, clicks: 6, every: 1, online: m => m % 35 < 10}
};
const players = Object.entries(PERS).map(([k, d], i) => {
  const f = S.newFaction('h' + i, d.n, ['#3ad1ff', '#ff7ad9', '#c6ff4a', '#ffd36a', '#8af5d0'][i], false, 'ind'); f.human = true; f.joined = false; G.factions[f.id] = f;
  const c = S.startCandidates().map(x => typeof x === 'object' ? x : P(x)); M.joinPlayer(f.id, c[0].id);
  return {k, d, f, p: P(f.capital), step: 0, lastDec: -9, log: [], series: [], wait: {timer: 0, res: 0, busy: 0}, clickGain: {M: 0, C: 0}, clicks: 0, firsts: {}, lv: {}};
});
const Lv = (p, k) => p.b[k] || 0;
function decide(pl) {
  const {f, p, d} = pl;
  // minage manuel (limité par l'endurance)
  const sites = S.depSites(p), budget = Math.floor(Math.min(S.stamNow(p), d.clicks * d.every));
  for (let i = 0; i < budget && sites.length; i++) {
    fakeNow += 1500; const s = sites[i % sites.length], r = M.dispatch(f.id, 'mine', {pid: p.id, k: s.k, s: sites.indexOf(s)});
    if (r && r.y) { pl.clicks++; pl.clickGain[s.k === 'C' ? 'C' : 'M'] += r.y; } else if (typeof r === 'string') break;
  }
  // construction : le prochain bâtiment de l'ordre (on attend s'il est trop cher)
  if (p.q.length < S.qSlots(p)) {
    while (pl.step < d.order.length && Lv(p, d.order[pl.step]) >= d.order.slice(0, pl.step + 1).filter(x => x === d.order[pl.step]).length) pl.step++;
    const k = pl.step < d.order.length ? d.order[pl.step] : ['hab', 'farm', 'mine', 'cen', 'raf', 'lab'].sort((a, b) => Lv(p, a) - Lv(p, b))[0];
    const r = S.bReq(p, k) ? 'bloqué' : M.dispatch(f.id, 'build', {pid: p.id, k});
    if (r == null) pl.log.push({m: +realMin().toFixed(2), e: `lance ${BLD[k].n} ${Lv(p, k) + 1}`, dur: +(S.bTime(k, Lv(p, k) + 1) / speed / 60).toFixed(2)});
    else pl.pending = k;
  }
  if (!f.rq && Lv(p, 'pro') >= 1) M.dispatch(f.id, 'research', {k: 'pro'});
  if (Lv(p, 'cha') >= 1 && !(p.ships.col) && !p.yard.length) { if (M.dispatch(f.id, 'ships', {pid: p.id, k: 'col', n: 1}) == null && !pl.firsts.col) pl.firsts.col = +realMin().toFixed(1); }
}
const stepS = 5; // pas de 5 s réelles
for (let s = 0; s < MINUTES * 60 / stepS; s++) {
  const m = realMin();
  for (const pl of players) {
    const on = pl.d.online(Math.floor(m));
    if (on && m - pl.lastDec >= pl.d.every - 1e-6) { pl.lastDec = m; decide(pl); }
    if (on) { // à quoi ressemble ce moment pour le joueur ?
      const busy = pl.p.q.length > 0, k = pl.pending, afford = k && S.canPay(pl.f, S.bCost(pl.p, k, Lv(pl.p, k) + 1));
      if (busy) pl.wait.timer += stepS; else if (!afford) pl.wait.res += stepS; else pl.wait.busy += stepS;
    }
  }
  for (let i = 0; i < speed; i++) M.step(stepS);
  fakeNow += stepS * 1000;
  for (const pl of players) {
    const {f, p} = pl;
    for (const k in BLD) if (Lv(p, k) !== (pl.lv[k] || 0)) { pl.lv[k] = Lv(p, k); pl.log.push({m: +realMin().toFixed(2), e: `${BLD[k].n} ${Lv(p, k)} terminé`}); if (!pl.firsts[k]) pl.firsts[k] = +realMin().toFixed(1); }
    if (f.tech.pro >= 1 && !pl.firsts.tpro) pl.firsts.tpro = +realMin().toFixed(1);
    if (s % 12 === 0) pl.series.push({m: Math.round(realMin()), M: Math.round(f.res.M), E: Math.round(f.res.E), C: Math.round(f.res.C), rM: Math.round(S.planetRates(p).r.M), rE: Math.round(S.planetRates(p).r.E), rC: Math.round(S.planetRates(p).r.C),
      pop: +p.pop.toFixed(2), popMax: +S.popMax(p).toFixed(2), food: +S.foodOf(p).toFixed(2), vit: Math.round(p.vit), b: {...p.b}});
  }
}
const out = players.map(pl => ({persona: pl.d.n, wait: {chantierMin: Math.round(pl.wait.timer / 60), ressourcesMin: Math.round(pl.wait.res / 60)}, clicks: pl.clicks, clickGain: {M: Math.round(pl.clickGain.M), C: Math.round(pl.clickGain.C)}, firsts: pl.firsts, log: pl.log, series: pl.series}));
console.log(JSON.stringify({speed, minutes: MINUTES, start: {res: {M: 500, E: 350, C: 120}}, players: out}));
