// ===== Simulation : économie, constructions, recherche, flottes, combats, PvE, IA, diplomatie =====
import {PT, BLD, PROJ, TECH, SHIP, SK, MIL, ZT, ARTS, STARS, CAP_MOVE, AI_LEVELS, TUR, MINE_UP, ATK_CD, APROJ, STATION, MIS_N, COLONY, VASSAL, TRAVEL, MISSILE, PILLAGE, BATTLE, COMBAT} from './data.js';
const LV = f => AI_LEVELS[f.lvl] || AI_LEVELS.normal;
import {st, H, F, P, SY, Z, majors, owned, zero, shipCount, milPow, addShips, setOwner, touchOwnership, planetRates, popMax, qSlots,
  bCost, bTime, bReq, projReq, techCap, techCost, techTime, shipCost, shipReq, canPay, pay, bioOk, range, colonyCap, spdM, atkM, hpM,
  rnd, ri, pick, clamp, d3, esc, dur, log, bus, startEmpire, art, ecoCap, ecoLoad, vitGrow, foodOf, stamNow, stamMax, STAM_MS, depF, depSites, newFaction, worldOpen, startOk, waitCap, aiPseudo, spawnMenaces, stamMs, stamTick, mineYieldK, allyKey, allyProj, allyActive} from './state.js';

const G = () => st.G;
export const fn = id => esc(F(id).name);

// ================= ACTIONS (joueur et IA) =================
export function startBuild(f, p, k) {
  if (p.owner !== f.id) return 'Indisponible';
  const r = bReq(p, k); if (r) return r;
  // chantier occupé : l'ordre rejoint la file d'attente (places données par la recherche Logistique), payé au démarrage
  if (p.q.length >= qSlots(p) || p.q.some(q => q.k === k) || (p.wq && p.wq.length)) {
    p.wq = p.wq || []; const cap = waitCap(f);
    if (!cap) return 'Chantier occupé. La recherche Logistique permet de mettre des constructions en file d’attente.';
    if (p.wq.length >= cap) return `File d’attente pleine (${cap}). Chaque niveau de Logistique ajoute une place.`;
    p.wq.push(k); pumpQueue(f, p); return null;
  }
  const lvl = (p.b[k] || 0) + 1, c = bCost(p, k, lvl);
  if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c); const T = bTime(k, lvl); p.q.push({k, lvl, t: T, T}); return null;
}
// tourelles : construites à l'unité (nombre limité par la Défense orbitale), améliorées par niveau
export const turretStats = p => { const k = TUR.k(p.turL || 0) * (p.proj && p.proj.bastion ? 1.5 : 1); return {n: p.tur || 0, atk: TUR.atk * k, hp: TUR.hp * k}; };
export function buildTurrets(f, p, n = 1) {
  if (p.owner !== f.id) return 'Indisponible';
  const room = TUR.max(p) - (p.tur || 0) - (p.tq ? p.tq.n : 0); if (room <= 0) return `Maximum atteint : ${TUR.max(p)} tourelles. La Défense orbitale en autorise davantage.`;
  n = clamp(n | 0 || 1, 1, room); const c = {}; for (const k in TUR.cost) c[k] = TUR.cost[k] * n;
  if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c); if (p.tq) p.tq.n += n; else p.tq = {n, t: TUR.t, T: TUR.t}; return null;
}
export function upgradeTurrets(f, p) {
  if (p.owner !== f.id) return 'Indisponible'; const L = p.turL || 0;
  if (p.tup) return 'Amélioration déjà en cours';
  if (L + 1 > TUR.lvlMax(p)) return `Requiert Défense orbitale ${L + 1}`;
  const c = TUR.up(L); if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c); p.tup = {lvl: L + 1, t: TUR.upT(L), T: TUR.upT(L)}; return null;
}
// file d'attente : dès qu'un chantier se libère, le premier ordre démarre s'il est payable
export function pumpQueue(f, p) {
  p.wq = p.wq || []; p.wqStall = false;
  while (p.wq.length && p.q.length < qSlots(p)) {
    const k = p.wq[0]; if (p.q.some(q => q.k === k)) break;
    const r = bReq(p, k); if (r) { p.wq.shift(); if (!f.ai) log(`${esc(p.name)} : ${BLD[k].n} retiré de la file (${r}).`, 'info', f.id); continue; }
    const lvl = (p.b[k] || 0) + 1, c = bCost(p, k, lvl); if (!canPay(f, c)) { p.wqStall = true; break; }
    pay(f, c); const T = bTime(k, lvl); p.q.push({k, lvl, t: T, T}); p.wq.shift();
  }
}
export function unqueue(f, p, i) { if (p.owner !== f.id || !p.wq || !p.wq[i]) return 'Indisponible'; p.wq.splice(i, 1); return null; }
export function cancelBuild(f, p, i) {
  const q = p.q[i]; if (!q) return; const c = bCost(p, q.k, q.lvl);
  for (const r in c) f.res[r] += c[r] * .7; p.q.splice(i, 1);
}
export function startProj(f, p, k) {
  if (p.owner !== f.id || p.pq || p.proj[k]) return 'Indisponible';
  const r = projReq(p, k); if (r) return r;
  const c = PROJ[k].base; if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c); p.pq = {k, t: PROJ[k].t, T: PROJ[k].t}; return null;
}
export function startResearch(f, k) {
  if (f.rq) return 'Recherche déjà en cours';
  const lvl = f.tech[k] + 1;
  if (techCap(f, k) < lvl) return `Requiert ${BLD[TECH[k].bld].n} ${lvl}`;
  const c = techCost(k, lvl); if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c); const T = techTime(k, lvl); f.rq = {k, lvl, t: T, T}; return null;
}
export function queueShips(f, p, k, n) {
  if (p.owner !== f.id) return 'Indisponible';
  const r = shipReq(f, p, k); if (r) return r;
  const c = shipCost(f, p, k), tot = {}; for (const x in c) tot[x] = c[x] * n;
  if (!canPay(f, tot)) return 'Ressources insuffisantes';
  pay(f, tot); const T = SHIP[k].t; p.yard.push({k, n, t: T, T}); return null;
}

// ================= ÉCONOMIE =================
function econ(dt) {
  const g = G(), hrs = dt / H;
  for (const f of majors()) { f._r = {M: 0, E: 0, C: 0, S: 0}; f.up = 0; }
  for (const p of g.planets) {
    if (!p.owner) { if (p.vit < 100) p.vit = Math.min(100, p.vit + 1.2 * hrs); continue; } // un monde dévasté se régénère lentement
    const f = F(p.owner); if (f.npc) continue;
    const {r, draw} = planetRates(p); p.rate = r;
    p.rsv.M = Math.max(0, p.rsv.M - draw.M * hrs); p.rsv.C = Math.max(0, p.rsv.C - draw.C * hrs);
    ecology(p, f, hrs);
    const suz = f.vassalOf ? F(f.vassalOf) : null;
    const sta = SY(p.sys).sta, taxer = sta && sta.o !== f.id && F(sta.o) && !(sta.ally && rel(f.id, sta.o) === 'alliance') ? F(sta.o) : null; p.tax = taxer ? sta.tax : 0;
    for (const k in r) { let v = r[k]; if (suz && k !== 'S') { const x = v * f.trib; suz._r[k] += x; v -= x; } if (taxer && k !== 'S' && v > 0) { const x = v * sta.tax; taxer._r[k] += x; v -= x; } f._r[k] += v; }
    // population : elle croît doucement tant que la planète est saine, nourrie et alimentée en énergie ;
    // la faim provoque grèves puis décès, une biosphère mourante la fait dépérir
    const pm = popMax(p), hab = PT[p.type].hab + (p.proj.terra ? .15 : 0), food = foodOf(p), fed = food / Math.max(.05, p.pop);
    const wasStrike = p.strike, wasHungry = p.fed != null && p.fed < 1.02;
    p.fed = fed; p.strike = f.short || fed < (wasStrike ? 1.02 : .95); // seuils décalés : pas de grève qui clignote
    if (!f.ai) {
      if (p.strike && !wasStrike) log(`${esc(p.name)} : grève ! ${fed < .95 ? 'Les vivres manquent' : 'L’énergie manque'}, la moitié des ouvriers cessent le travail.`, 'war', f.id);
      if (!p.strike && wasStrike) log(`${esc(p.name)} : fin de la grève, le travail reprend.`, 'good', f.id);
      if (fed < .97 && !wasHungry) log(`${esc(p.name)} : famine. Les vivres ne suffisent plus : des habitants meurent et les autres travaillent moins. Agrandissez les Fermes.`, 'war', f.id);
    }
    // avec de la place et des vivres, la population fait vite des enfants
    const gr = 1.1 * (.4 + hab) * (1 + art(f, 'grow')) * vitGrow(p) * (p.strike ? 0 : 1), cap = Math.min(pm, food);
    if (fed < 1) p.pop = Math.max(.05, p.pop - (p.pop - food) * .15 * hrs - p.pop * .01 * hrs);
    else if (p.vit < 30) p.pop = Math.max(.05, p.pop - p.pop * (30 - p.vit) / 30 * .06 * hrs);
    else if (p.pop < cap) p.pop = Math.min(cap, p.pop + (gr * p.pop * (1 - p.pop / cap) + .04 * vitGrow(p) * (p.strike ? 0 : 1)) * hrs);
    else if (p.pop > pm) p.pop = Math.max(pm, p.pop - (p.pop - pm) * .1 * hrs);
    for (const k of SK) f.up += (p.ships[k] || 0) * SHIP[k].up;
    // bouclier
    const ms = maxShield(p); if (p.shield < ms) p.shield = Math.min(ms, p.shield + ms * .25 * hrs);
    // constructions
    for (let i = p.q.length - 1; i >= 0; i--) {
      const q = p.q[i]; q.t -= dt;
      if (q.t <= 0) { p.b[q.k] = q.lvl; p.q.splice(i, 1); if (!f.ai) log(`${esc(p.name)} : ${BLD[q.k].n} niveau ${q.lvl} terminé.`, 'good', f.id); g.dirty = true; bus.emit('built', p, q.k); }
    }
    if (p.wq && p.wq.length) pumpQueue(f, p);
    if (p.tq) { p.tq.t -= dt; while (p.tq && p.tq.t <= 0) { p.tur = (p.tur || 0) + 1; p.tq.n--; if (p.tq.n > 0) p.tq.t += p.tq.T; else { p.tq = null; if (!f.ai) log(`${esc(p.name)} : tourelles en place (${p.tur}).`, 'good', f.id); } } }
    if (p.tup) { p.tup.t -= dt; if (p.tup.t <= 0) { p.turL = p.tup.lvl; p.tup = null; if (!f.ai) log(`${esc(p.name)} : tourelles améliorées au niveau ${p.turL}.`, 'good', f.id); } }
    if (p.pq) { p.pq.t -= dt; if (p.pq.t <= 0) { p.proj[p.pq.k] = 1; if (!f.ai) log(`${esc(p.name)} : projet « ${PROJ[p.pq.k].n} » achevé.`, 'good', f.id); p.pq = null; } }
  }
  for (const fl of g.fleets) { const f = F(fl.owner); if (!f.npc) for (const k of SK) f.up += (fl.ships[k] || 0) * SHIP[k].up; }
  for (const s of g.systems) if (s.sta && s.sta.ships && F(s.sta.o)) for (const k of SK) F(s.sta.o).up += (s.sta.ships[k] || 0) * SHIP[k].up;
  for (const f of majors()) {
    if (!f.joined) continue;
    f._r.E -= f.up * 2;
    for (const r of ['M', 'E', 'C', 'S']) f.res[r] = Math.max(0, f.res[r] + f._r[r] * hrs);
    f.short = f.res.E <= .5 && f._r.E < 0; f.rate = f._r;
    if (f.rq) { f.rq.t -= dt; if (f.rq.t <= 0) { f.tech[f.rq.k] = f.rq.lvl; if (!f.ai) log(`Recherche terminée : ${TECH[f.rq.k].n} niveau ${f.rq.lvl}.`, 'good', f.id); f.rq = null; } }
  }
  // chantiers
  for (const p of g.planets) {
    if (!p.owner || !p.yard.length) continue;
    const f = F(p.owner); if (f.short) continue;
    const y = p.yard[0]; y.t -= dt * (1 + .25 * ((p.b.cha || 1) - 1)) * (1 + art(f, 'yard'));
    while (y.t <= 0 && y.n > 0) {
      p.ships[y.k] = (p.ships[y.k] || 0) + 1; y.n--; y.t += y.T;
      if (y.n <= 0) { p.yard.shift(); if (!f.ai) log(`${esc(p.name)} : ${SHIP[y.k].n}${y.k === 'col' ? '' : 's'} prêt${y.k === 'col' ? '' : 's'}.`, 'good', f.id); break; }
    }
  }
}
// ---------- écologie ----------
function ecology(p, f, hrs) {
  const K = ecoCap(p), L = ecoLoad(p).tot, before = p.vit;
  const dv = L > K ? -(L - K) / K * 4 : (K - L) / K * 2 + (p.b.eco || 0) * .3;
  p.vit = clamp(p.vit + dv * hrs, 0, 100);
  const me = !f.ai, L_ = (m, c) => log(m, c, f.id);
  if (me && before >= 40 && p.vit < 40) L_(`${esc(p.name)} : l’écosystème s’effondre (${Math.round(p.vit)} %). La production baisse.`, 'war');
  if (me && before >= 30 && p.vit < 30) L_(`${esc(p.name)} : la population commence à dépérir. Réduisez la pollution ou bâtissez une Station écologique.`, 'war');
  if (p.vit < 12) { // les bâtiments se dégradent
    if (Math.random() < (12 - p.vit) / 12 * .3 * hrs) {
      const ks = Object.keys(p.b).filter(k => p.b[k] > 0 && k !== 'eco'); if (ks.length) { const k = pick(ks); p.b[k]--; if (!p.b[k]) delete p.b[k]; st.G.dirty = true; if (me) L_(`${esc(p.name)} : ${BLD[k].n} se délabre (niveau perdu).`, 'war'); }
    }
  }
}
export function mineClick(f, p, k, si) {
  const site = depSites(p)[si | 0]; if (site && site.k !== k) return 'Filon inconnu.';
  const richS = site ? site.rich : 1;
  if (p.owner !== f.id) return null;
  const now = Date.now(); if (p.lastClick && now - p.lastClick < 110) return null; p.lastClick = now;
  const s = stamNow(p); if (s < 1) return 'Vos équipes sont épuisées : elles reprennent des forces.';
  p.stam = s - 1; p.stamAt = G().t;
  const ty = PT[p.type], L = k === 'M' ? (p.b.mine || 0) : (p.b.raf || 0);
  const base = k === 'M' ? (6 + 1.5 * L) * ty.rich.M : (1.8 + .6 * L) * ty.rich.C; // de quoi avancer vite au début quand on a besoin de matériaux
  const y = Math.max(k === 'M' ? 1 : 0, Math.round(base * richS * depF(p, k) * mineYieldK(f) * (.8 + Math.random() * .5)));
  if (p.rsv[k] <= 0) return 'Ce gisement est épuisé.';
  p.rsv[k] = Math.max(0, p.rsv[k] - y * 2); f.res[k] += y;
  p.vit = Math.max(0, p.vit - (k === 'M' ? .03 : .05));
  return y;
}
// ================= EXPÉDITIONS MINIÈRES =================
// une flotte posée sur une planète libre remplit sa soute ; ce qu'elle trouve dépend de sa composition
export const fleetCargo = ships => SK.reduce((a, k) => a + (ships[k] || 0) * (SHIP[k].cargo || 0), 0);
const cargoUsed = fl => fl.cargo ? fl.cargo.M + fl.cargo.C + fl.cargo.S + (fl.cargo.E || 0) : 0;
export const fleetStamMax = fl => Math.round(Math.min(60, 6 + 2 * shipCount(fl.ships)) + 2 * ((F(fl.owner).mu || {}).cap || 0));
export function fleetStam(fl) { return stamTick(fl, fleetStamMax(fl), F(fl.owner)); }
// trouvailles : plus il y a de sondes (scanners), plus on repère de veines rares et d'objets anciens
function rareRoll(fl, f, units, p) {
  const scan = 1 + (fl.ships.son || 0) * .6, rich = PT[p.type].rich.C + .3;
  fl.rareAcc = (fl.rareAcc || 0) + units;
  while (fl.rareAcc >= 100) {
    fl.rareAcc -= 100;
    if (Math.random() < .04 * scan * rich) { const x = Math.round(rnd(25, 90) * (1 + (fl.ships.cro || 0) * .1 + (fl.ships.cui || 0) * .25)); fl.cargo.S += x; fl.finds = (fl.finds || 0) + 1; plog(fl.owner, `Veine rare repérée sur ${esc(p.name)} : échantillons pour ${x} points de science.`, 'gold'); }
    if (Math.random() < .005 * scan) { const free = Object.keys(ARTS).filter(a => !f.arts.includes(a) && !(fl.arts || []).includes(a)); if (free.length) { const a = pick(free); (fl.arts = fl.arts || []).push(a); plog(fl.owner, `Votre flotte a déterré un objet ancien sur ${esc(p.name)} : ${ARTS[a].n}. Ramenez-le pour en profiter !`, 'art'); } }
  }
}
function extract(fl, p, want, k) {
  const room = fleetCargo(fl.ships) - cargoUsed(fl), y = Math.max(0, Math.min(want, room, p.rsv[k] / 2));
  if (y <= 0) return 0; p.rsv[k] -= y * 2; fl.cargo[k] += y; return y;
}
function mineFleets(dt) {
  if (!SIMF.ai) return; // le serveur fait foi (tirages aléatoires)
  for (const fl of [...G().fleets]) {
    if (!fl.land || fl.mis !== 'mine') continue;
    const p = P(fl.tid), f = F(fl.owner), cap = fleetCargo(fl.ships), ty = PT[p.type];
    if (p.owner) { plog(fl.owner, `${esc(p.name)} vient d'être colonisée : votre flotte minière décolle.`, 'war'); fl.land = false; sendHome(fl); continue; }
    const rate = cap * .12 / H * dt, hasC = p.res0.C > 0;
    let y;
    if (p.type === 'gaz') { // plongée dans les nuages : on récolte des gaz (énergie), et parfois quelque chose de plus rare
      const room = cap - cargoUsed(fl); y = Math.max(0, Math.min(rate * 1.4, room)); fl.cargo.E = (fl.cargo.E || 0) + y;
    } else y = extract(fl, p, rate * (hasC ? .7 : 1) * ty.rich.M, 'M') + (hasC ? extract(fl, p, rate * .3 * ty.rich.C, 'C') : 0);
    if (y > 0) rareRoll(fl, f, y, p);
    if (cargoUsed(fl) >= cap - .5 || (p.type !== 'gaz' && p.rsv.M < 2 && p.rsv.C < 2)) { plog(fl.owner, `Soute pleine sur ${esc(p.name)} : la flotte rentre décharger.`, 'good'); fl.land = false; sendHome(fl); }
  }
}
export function fleetMineClick(f, fl, k, si) {
  if (!fl || fl.owner !== f.id || !fl.land) return 'Aucune flotte posée ici.';
  const p = P(fl.tid), site = depSites(p)[si | 0]; if (site && site.k !== k) return 'Filon inconnu.';
  const now = Date.now(); if (fl.lastClick && now - fl.lastClick < 110) return null; fl.lastClick = now;
  const s = fleetStam(fl); if (s < 1) return 'Vos équipages sont épuisés : ils reprennent des forces.';
  if (cargoUsed(fl) >= fleetCargo(fl.ships) - .5) return 'La soute est pleine : rentrez décharger.';
  if (p.rsv[k] <= 0) return 'Ce gisement est épuisé.';
  fl.stam = s - 1; fl.stamAt = G().t;
  const ty = PT[p.type], base = (k === 'M' ? 5 * ty.rich.M : 1.6 * ty.rich.C) * (1 + Math.sqrt(fleetCargo(fl.ships)) / 25);
  const y = Math.round(extract(fl, p, base * (site ? site.rich : 1) * mineYieldK(f) * (.8 + Math.random() * .5), k));
  if (y > 0 && SIMF.ai) rareRoll(fl, f, y * 3, p);
  return y;
}
// améliorations de l'extraction manuelle (empire entier, achat immédiat)
export function mineUpgrade(f, k) {
  const U = MINE_UP[k]; if (!U) return 'Amélioration inconnue';
  f.mu = f.mu || {cd: 0, yld: 0, cap: 0}; const L = f.mu[k] || 0; if (L >= U.max) return 'Niveau maximum atteint.';
  const c = U.cost(L); if (!canPay(f, c)) return 'Ressources insuffisantes'; pay(f, c); f.mu[k] = L + 1; return null;
}
// projets d'alliance : chacun verse ce qu'il veut ; le projet s'achève quand tout est payé
export function allyContrib(f, oid, k, give) {
  const X = F(oid), P_ = APROJ[k]; if (!X || !P_) return 'Projet inconnu';
  if (P_.req && !allyActive(f.id, oid, P_.req)) return `Achevez d’abord « ${APROJ[P_.req].n} ».`;
  if (rel(f.id, oid) !== 'alliance') return 'Il faut être allié pour bâtir un projet commun.';
  const g = G(); g.apj = g.apj || {}; const key = allyKey(f.id, oid), pr = (g.apj[key] = g.apj[key] || {}), j = (pr[k] = pr[k] || {paid: {M: 0, E: 0, C: 0}, by: {}, done: false});
  if (j.done) return 'Projet déjà achevé.';
  const c = {}; let any = false;
  for (const r in P_.cost) { const v = Math.max(0, Math.min(Math.floor(+(give || {})[r] || 0), P_.cost[r] - j.paid[r], Math.floor(f.res[r]))); if (v > 0) { c[r] = v; any = true; } }
  if (!any) return 'Rien à verser (ressources insuffisantes ou poste déjà financé).';
  pay(f, c); for (const r in c) j.paid[r] += c[r]; j.by[f.id] = (j.by[f.id] || 0) + Object.values(c).reduce((a, b) => a + b, 0);
  if (Object.keys(P_.cost).every(r => j.paid[r] >= P_.cost[r])) { j.done = true; j.t = g.t; const m = `${P_.n} achevé entre ${fn(f.id)} et ${fn(oid)} !`; log(m, 'good'); }
  else plog(oid, `${fn(f.id)} finance votre projet commun « ${P_.n} » (${Object.entries(c).map(([r, v]) => v + ' ' + ({M: 'métal', E: 'énergie', C: 'cristaux'})[r]).join(', ')}).`, 'good');
  X.att[f.id] = Math.min(100, (X.att[f.id] || 0) + 3);
  return null;
}
// ================= MESSAGES =================
// canal général (to = null), alliance (to = 'ally', destinataires figés à l'envoi), privé (to = empire)
const AI_REPLY = {
  ally: ['Salut l’allié ! On tient bon de notre côté.', 'Bien reçu. Si tu lances un raid, compte sur moi.', 'Ok ça marche 👍', 'On avance sur nos colonies, je te tiens au courant.', 'Merci pour le message, bon jeu !'],
  peace: ['Salut ! Pas d’embrouille de mon côté.', 'Hello, on reste en paix ?', 'Je découvre encore la carte, tu es où toi ?', 'Bien vu. On verra pour une alliance plus tard peut-être.', 'Yo, je joue pas beaucoup en ce moment mais je passe.'],
  war: ['Tu l’as cherché.', 'On en reparlera quand tes flottes seront en miettes.', 'Propose la paix si tu veux que ça s’arrête.', 'Pas de négociation pour l’instant.', 'gg mais c’est pas fini'],
  gen: ['Salut tout le monde !', 'Quelqu’un pour un raid sur le Dévoreur ?', 'Bonne chance à tous', 'Les pirates du centre sont costauds…', 'Hello !']
};
export function sendMsg(f, to, text) {
  const g = G(), m = String(text || '').replace(/[<>]/g, '').trim().slice(0, 300); if (!m) return 'Message vide.';
  const now = Date.now(); if (f.msgAt && now - f.msgAt < 800) return 'Doucement : un message à la fois.'; f.msgAt = now;
  const e = {id: g.nid++, t: g.t, at: now, from: f.id, m};
  if (to === 'ally') { e.to = 'ally'; e.tos = majors().filter(o => o.id !== f.id && rel(o.id, f.id) === 'alliance').map(o => o.id); if (!e.tos.length) return 'Vous n’avez aucun allié.'; }
  else if (to) { if (!F(to) || F(to).npc || to === f.id) return 'Destinataire inconnu.'; e.to = to; }
  g.msgs = g.msgs || []; g.msgs.push(e); if (g.msgs.length > 400) g.msgs.splice(0, g.msgs.length - 400);
  // les IA (qui se font passer pour des joueurs) répondent à leur prochaine session
  const ais = e.to === 'ally' ? e.tos.map(F).filter(o => o.ai) : e.to ? [F(e.to)].filter(o => o.ai) : (Math.random() < .25 ? [pick(majors().filter(o => o.ai && o.joined) || [])].filter(Boolean) : []);
  for (const A of ais) if (Math.random() < (e.to ? .85 : 1)) (A.inbox = A.inbox || []).push({from: f.id, ch: e.to === 'ally' ? 'ally' : e.to ? 'dm' : 'gen'});
  return null;
}
function aiAnswer(f) {
  if (!f.inbox || !f.inbox.length) return; const q = f.inbox.shift(), r = rel(f.id, q.from);
  const pool = q.ch === 'gen' ? AI_REPLY.gen : r === 'alliance' ? AI_REPLY.ally : r === 'guerre' ? AI_REPLY.war : AI_REPLY.peace;
  const g = G(), e = {id: g.nid++, t: g.t, at: Date.now(), from: f.id, m: pick(pool)};
  if (q.ch === 'dm') e.to = q.from; else if (q.ch === 'ally') { e.to = 'ally'; e.tos = majors().filter(o => o.id !== f.id && rel(o.id, f.id) === 'alliance').map(o => o.id); }
  (g.msgs = g.msgs || []).push(e);
}
export function recallFleet(f, fl) { if (!fl || fl.owner !== f.id || !fl.land) return 'Aucune flotte posée.'; fl.land = false; sendHome(fl); return null; }
function unload(fl, f, p) {
  if (!fl.cargo) return;
  const c = fl.cargo, parts = [];
  for (const k of ['M', 'C', 'E', 'S']) if (c[k] >= 1) { f.res[k] += Math.floor(c[k]); parts.push(`+${Math.floor(c[k])} ${({M: 'métal', C: 'cristaux', E: 'énergie', S: 'science'})[k]}`); }
  for (const a of fl.arts || []) if (!f.arts.includes(a)) { f.arts.push(a); plog(f.id, `Artefact rapporté : ${ARTS[a].n}. ${ARTS[a].d}, pour tout votre empire.`, 'art'); }
  if (parts.length) plog(f.id, `Cargaison déchargée sur ${esc(p.name)} : ${parts.join(', ')}.`, 'good');
  fl.cargo = null; fl.arts = [];
}
export function capCost(f) { const n = f.capMoves || 0, o = {}; for (const r in CAP_MOVE) o[r] = Math.round(CAP_MOVE[r] * (1 + n * .5)); return o; }
export const CAP_CD = 12 * H;
export function moveCapital(f, pid) {
  const p = P(pid), g = st.G;
  if (p.owner !== f.id || f.capital === pid) return 'Indisponible';
  if (g.t - f.capMoveT < CAP_CD) return `Le gouvernement vient de déménager : attendez ${dur((CAP_CD - (g.t - f.capMoveT)) / g.speed)}.`;
  const c = capCost(f); if (!canPay(f, c)) return 'Ressources insuffisantes';
  pay(f, c);
  const old = f.capital != null ? P(f.capital) : null;
  if (old && old.b.gov) { p.b.gov = old.b.gov; delete old.b.gov; }
  if (old) old.q = old.q.filter(q => q.k !== 'gov');
  f.capital = pid; f.capMoveT = g.t; f.capMoves = (f.capMoves || 0) + 1; g.dirty = true;
  if (!f.ai) log(`Le gouvernement s’installe sur ${esc(p.name)}, nouvelle capitale de l’empire.`, 'good', f.id);
  return null;
}
export function maxShield(p) { if (!p.owner || !p.b.def) return 0; return 400 * p.b.def * hpM(F(p.owner)) * (p.proj.aegis ? 1.5 : 1); }

// ================= FLOTTES =================
export function tgtPos(tk, tid) { if (tk === 'f') { const t = G().fleets.find(x => x.id === tid); return t ? {x: t.ex, y: t.ey, z: t.ez} : null; } if (tk === 's') { const s = SY(tid); return {x: s.x, y: s.y || 0, z: s.z}; } return tk === 'z' ? Z(tid) : SY(P(tid).sys); }
export function fleetSpeed(f, ships) { let m = 9; for (const k of SK) if (ships[k] > 0) m = Math.min(m, SHIP[k].spd); if (m === 9) m = 1; return 60 * m * spdM(f); }
export function travelTime(f, fromPid, tk, tid, ships) {
  const a = SY(P(fromPid).sys), b = tgtPos(tk, tid), d = d3(a, b);
  return d / fleetSpeed(f, ships) * H / (P(fromPid).proj.gate ? 2 : 1) / (accelTo(f, tk, tid) ? 2.5 : 1) + 300;
}
// accélérateur de particules : trajet d'une de mes planètes vers une planète d'un allié avec qui je l'ai construit (ou l'inverse)
export const accelTo = (f, tk, tid) => tk === 'p' && P(tid).owner && P(tid).owner !== f.id && allyActive(f.id, P(tid).owner, 'accel');
export function inRange(f, fromPid, tk, tid) { const a = SY(P(fromPid).sys), b = tgtPos(tk, tid); if (!b) return false; return d3(a, b) <= range(f, P(fromPid)) * (accelTo(f, tk, tid) ? 1.5 : 1) + .01; }
// délai entre deux assauts contre le même empire (en temps réel) : on peut en attaquer plusieurs à la fois, pas harceler le même
export const atkCd = () => { const g = G(); return (ATK_CD[g.speed] || 1800) * (g.speed || 1); };
export const atkWait = (f, victim) => Math.max(0, ((f.atkT || {})[victim] || -1e12) + atkCd() - G().t);
export function launch(f, fromPid, tk, tid, ships, mis) {
  const p = P(fromPid);
  if (p.owner !== f.id) return 'Planète d’origine perdue';
  for (const k of SK) if ((ships[k] || 0) > (p.ships[k] || 0)) return 'Vaisseaux insuffisants';
  if (!shipCount(ships) && mis !== 'sup') return 'Flotte vide';
  if (mis !== 'move' && mis !== 'sup' && !inRange(f, fromPid, tk, tid)) return 'Hors de portée : améliorez la Propulsion';
  if (mis === 'gar') { const s = SY(tid); if (tk !== 's' || !s || !s.sta || s.sta.o !== f.id) return 'Choisissez un système où vous avez une station.'; }
  if (mis === 'atk' && tk === 's') { const e = staAtkWhy(f, SY(tid)); if (e) return e; }
  if (mis === 'mine' && (tk !== 'p' || P(tid).owner)) return 'Une expédition minière se pose sur une planète libre.';
  if (mis === 'mine' && !fleetCargo(ships)) return 'Aucune soute dans cette flotte.';
  if (ships.msl) return 'Les missiles se tirent depuis l’onglet Flotte, un par un.';
  if (mis === 'sup') { if (tk !== 's') return 'Une station part vers un système.'; const e = supCheck(f, tid, true); if (e) return e; if (!canPay(f, STATION.cost)) return 'Ressources insuffisantes pour la station.'; }
  if (mis === 'int') { const t = G().fleets.find(x => x.id === tid); if (!t) return 'Cette flotte a disparu.'; const e = interceptWhy(f, t); if (e) return e; if (!MIL.some(k => ships[k] > 0)) return 'Il faut des vaisseaux de combat pour intercepter.'; }
  if (mis === 'col') { if (p.pop < COLONY.pop + COLONY.keep) return `Il faut ${Math.round((COLONY.pop + COLONY.keep) * 10) / 10} M d’habitants sur la planète de départ : ${Math.round(COLONY.pop * 10) / 10} M partent avec le vaisseau.`; if (!canPay(f, COLONY.cost)) return 'Matériaux insuffisants pour équiper les colons.'; }
  if (mis === 'pve' && tk === 'z' && ZT[Z(tid).tier - 1].group) return 'Menace commune : lancez ou rejoignez un raid commun.';
  if (mis === 'atk' && tk === 'p' && P(tid).owner) { const w = atkWait(f, P(tid).owner); if (w > 0) return `Vous avez déjà attaqué ${F(P(tid).owner).name} récemment : prochain assaut possible dans ${dur(w / (G().speed || 1))}.`; }
  for (const k of SK) p.ships[k] -= ships[k] || 0;
  if (mis === 'sup') pay(f, STATION.cost);
  let colon = null; if (mis === 'col') { pay(f, COLONY.cost); p.pop -= COLONY.pop; colon = {pop: COLONY.pop, res: {...COLONY.cost}}; }
  const a = SY(p.sys), b = tgtPos(tk, tid), T = mis === 'sup' ? stationETA(f, fromPid, tid) : travelTime(f, fromPid, tk, tid, ships);
  const fl = {id: G().nid++, owner: f.id, ships: Object.assign(zero(), ships), home: fromPid, mis, tk, tid, sx: a.x, sy: a.y, sz: a.z, ex: b.x, ey: b.y, ez: b.z, t: 0, T};
  if (colon) fl.colon = colon;
  G().fleets.push(fl);
  if (mis === 'atk' && tk === 'p' && P(tid).owner) { const V = P(tid).owner; (f.atkT = f.atkT || {})[V] = G().t; } // le défenseur est prévenu quand la flotte entre dans sa zone
  return fl;
}
function sendHome(fl) {
  const f = F(fl.owner); let home = fl.home;
  if (P(home).owner !== f.id) { const mine = owned(f.id); if (!mine.length) { removeFleet(fl); return; } home = mine.sort((a, b) => d3(SY(a.sys), {x: fl.ex, y: fl.ey, z: fl.ez}) - d3(SY(b.sys), {x: fl.ex, y: fl.ey, z: fl.ez}))[0].id; }
  const b = SY(P(home).sys), d = Math.hypot(b.x - fl.ex, b.y - fl.ey, b.z - fl.ez);
  Object.assign(fl, {mis: 'ret', tk: 'p', tid: home, home, sx: fl.ex, sy: fl.ey, sz: fl.ez, ex: b.x, ey: b.y, ez: b.z, t: 0, T: d / fleetSpeed(f, fl.ships) * H + 300});
}
const removeFleet = fl => { const g = G(), i = g.fleets.indexOf(fl); if (i >= 0) g.fleets.splice(i, 1); };
export function fleetPos(fl) { const k = clamp(fl.t / fl.T, 0, 1); return {x: fl.sx + (fl.ex - fl.sx) * k, y: fl.sy + (fl.ey - fl.sy) * k, z: fl.sz + (fl.ez - fl.sz) * k, k}; }
function moveFleets(dt) { for (const fl of [...G().fleets]) { if (fl.land || fl.hold) continue; fl.t += dt; if (SIMF.ai && fl.t < fl.T && fl.mis !== 'missile') { crossFire(fl); if (G().fleets.includes(fl)) travelEvent(fl, dt); } if (!G().fleets.includes(fl)) continue; if (fl.t >= fl.T) { if (SIMF.ai) arrive(fl); else fl.t = fl.T; } } }

// ================= MISSILES =================
// tiré depuis une planète qui en a en stock, vers une planète ennemie, une station ou une zone hostile :
// il file seul, frappe une fois très fort et disparaît. Les tourelles de la cible peuvent l'abattre.
export const missileDmg = f => Math.round(MISSILE.dmg * (1 + MISSILE.perArm * Math.max(0, f.tech.arm - 2)) * (1 + MISSILE.perPro * Math.max(0, f.tech.pro - 2)) * atkM(f) / (1 + .1 * f.tech.arm));
export const missileRange = (f, p) => range(f, p) * MISSILE.rng;
export function missileWhy(f, fromPid, tk, tid) {
  const p = P(fromPid); if (!p || p.owner !== f.id) return 'Planète invalide';
  if (!(f.tech.arm >= 2 && f.tech.pro >= 2)) return 'Recherchez Armement 2 et Propulsion 2.';
  if (!(p.ships.msl > 0)) return 'Aucun missile en stock : construisez-en au Chantier.';
  const b = tgtPos(tk, tid); if (!b) return 'Cible inconnue';
  if (d3(SY(p.sys), b) > missileRange(f, p)) return 'Hors de portée du missile';
  if (tk === 'p') { const q = P(tid); if (!q.owner || q.owner === f.id) return 'Visez une planète ennemie.'; if (!atWar(f.id, q.owner)) return `Vous n’êtes pas en guerre contre ${F(q.owner).name}.`; }
  else if (tk === 's') { const s = SY(tid), gar = G().fleets.some(x => x.mis === 'pos' && x.hold && atWar(f.id, x.owner) && Math.hypot(x.ex - s.x, x.ez - s.z) < PASS_R); if (!(s.sta && s.sta.o !== f.id && !staAtkWhy(f, s)) && !gar) return 'Aucune cible hostile dans ce système.'; }
  else if (tk !== 'z') return 'Cible invalide';
  return null;
}
export function fireMissile(f, fromPid, tk, tid) {
  const e = missileWhy(f, fromPid, tk, tid); if (e) return e;
  const p = P(fromPid), a = SY(p.sys), b = tgtPos(tk, tid); p.ships.msl--;
  const T = d3(a, b) / fleetSpeed(f, {msl: 1}) * H * .5 + 60;
  G().fleets.push({id: G().nid++, owner: f.id, ships: Object.assign(zero(), {msl: 1}), home: fromPid, mis: 'missile', tk, tid, sx: a.x, sy: a.y || 0, sz: a.z, ex: b.x, ey: b.y || 0, ez: b.z, t: 0, T, dmg: missileDmg(f)});
  if (tk === 'p') (f.atkT = f.atkT || {})[P(tid).owner] = G().t;
  // un tir de missile se détecte au lancement : la cible et ses alliés sont prévenus tout de suite et le voient filer
  const fl = G().fleets.at(-1), victims = new Set(), eta = dur(T / (G().speed || 1));
  if (tk === 'p') victims.add(P(tid).owner);
  else if (tk === 's') { const s = SY(tid); if (s.sta) victims.add(s.sta.o); for (const x of G().fleets) if (x.mis === 'pos' && x.hold && x.owner !== f.id && Math.hypot(x.ex - s.x, x.ez - s.z) < PASS_R) victims.add(x.owner); }
  victims.delete(f.id); victims.delete(undefined); victims.delete(null);
  const tn = tk === 'p' ? esc(P(tid).name) : tk === 's' ? esc(SY(tid).name) : esc(Z(tid).name), told = new Set();
  for (const v of victims) { if (!F(v)) continue; told.add(v); plog(v, `Lancement de missile détecté ! ${fn(f.id)} vise ${tn} depuis ${esc(p.name)} : impact dans ${eta}.`, 'alert');
    for (const o of allies(v)) if (o.id !== f.id && !victims.has(o.id) && !told.has(o.id)) { told.add(o.id); plog(o.id, `Lancement de missile détecté : ${fn(f.id)} vise ${tn}, chez votre allié ${fn(v)}. Impact dans ${eta}.`, 'alert'); } }
  fl.seen = [...told];
  plog(f.id, `Missile tiré depuis ${esc(p.name)} : impact dans ${eta}.${told.size ? ' Le lancement a été détecté.' : ''}`, 'info'); return null;
}
function missileHit(fl) {
  const f = F(fl.owner), o = fl.owner, g = G(); let dmg = fl.dmg || missileDmg(f); const pos = {x: fl.ex, y: fl.ey, z: fl.ez};
  bus.emit('fx', pos.x, pos.y, pos.z, '#ffb02e'); bus.emit('fx', pos.x + 2, pos.y + 1, pos.z - 2, '#ff5a5f');
  if (fl.tk === 'p') {
    const p = P(fl.tid), v = p.owner; if (!v || v === o) { plog(o, `Votre missile s’abîme sur ${esc(p.name)} : la cible n’est plus hostile.`, 'info'); return; }
    const t = turretStats(p), stop = Math.min(.6, (t.n || 0) * .07);
    if (Math.random() < stop) { plog(o, `Votre missile a été abattu par les tourelles de ${esc(p.name)}.`, 'war'); plog(v, `Vos tourelles de ${esc(p.name)} ont abattu un missile de ${fn(o)} !`, 'good'); return; }
    const rep = [];
    if (p.tur > 0) { const k = Math.min(p.tur, Math.floor(dmg * .35 / Math.max(1, t.hp))); if (k) { p.tur -= k; rep.push(`${k} tourelle${k > 1 ? 's' : ''}`); } }
    const before = shipCount(p.ships) - (p.ships.msl || 0); kill(p.ships, dmg * .4, hpM(F(v))); const lost = before - (shipCount(p.ships) - (p.ships.msl || 0)); if (lost > 0) rep.push(`${lost} vaisseau${lost > 1 ? 'x' : ''}`);
    const bk = Object.keys(p.b).filter(k => k !== 'gov' && p.b[k] > 0).sort((a, b) => p.b[b] - p.b[a])[0];
    if (bk && dmg > 600) { p.b[bk]--; if (!p.b[bk]) delete p.b[bk]; rep.push(`${BLD[bk] ? BLD[bk].n : bk} −1 niveau`); }
    const pl = Math.min(p.pop * .1, .02 + dmg / 30000); p.pop = Math.max(.05, p.pop - pl); if (pl > .005) rep.push(`${pl.toFixed(2)} M habitants`);
    plog(o, `Impact de missile sur ${esc(p.name)} : ${rep.join(', ') || 'dégâts légers'}.`, 'good');
    plog(v, `Un missile de ${fn(o)} a frappé ${esc(p.name)} : ${rep.join(', ') || 'dégâts légers'} détruits.`, 'war');
  } else if (fl.tk === 's') {
    const s = SY(fl.tid), rep = [];
    for (const x of g.fleets.filter(x => x.mis === 'pos' && x.hold && atWar(o, x.owner) && Math.hypot(x.ex - s.x, x.ez - s.z) < PASS_R)) { const b0 = shipCount(x.ships); kill(x.ships, dmg * .5, hpM(F(x.owner))); const l = b0 - shipCount(x.ships); if (l) { rep.push(`${l} vaisseau${l > 1 ? 'x' : ''} de ${F(x.owner).name}`); plog(x.owner, `Un missile de ${fn(o)} frappe votre garnison de ${esc(s.name)} : ${l} vaisseau${l > 1 ? 'x' : ''} perdu${l > 1 ? 's' : ''}.`, 'war'); } if (!shipCount(x.ships)) removeFleet(x); }
    if (s.sta && s.sta.o !== o && !staAtkWhy(f, s)) { const S_ = s.sta, k = Math.min(S_.n ?? STATION.guns, dmg * .5 / STATION.hp); S_.n = (S_.n ?? STATION.guns) - k; if (S_.ships) kill(S_.ships, dmg * .3, hpM(F(S_.o))); rep.push(`${k.toFixed(1)} batterie${k >= 2 ? 's' : ''} de station`);
      if (S_.n < .5 && !MIL.some(q => (S_.ships || {})[q] > 0)) { plog(S_.o, `Votre station de ${esc(s.name)} a été détruite par un missile de ${fn(o)} !`, 'war'); delete s.sta; touchOwnership(); rep.push('station détruite'); } else plog(S_.o, `Un missile de ${fn(o)} frappe votre station de ${esc(s.name)}.`, 'war'); }
    plog(o, `Impact de missile dans ${esc(s.name)} : ${rep.join(', ') || 'aucune cible touchée'}.`, rep.length ? 'good' : 'info');
  } else if (fl.tk === 'z') {
    const z = Z(fl.tid), b0 = shipCount(z.guards); kill(z.guards, dmg * zoneMult(z) ** -1, 1); const l = b0 - shipCount(z.guards);
    plog(o, `Impact de missile sur ${esc(z.name)} : ${l} gardien${l > 1 ? 's' : ''} détruit${l > 1 ? 's' : ''}.`, 'good');
  }
}

// ================= PILLARDS DE L'ESPACE =================
// Équilibrage : quand un empire distance trop les autres au score, des pillards PvE viennent de temps en temps
// attaquer ses colonies et piller ses réserves. Plus l'écart est grand, plus ils sont nombreux, fréquents et forts.
export function leaderGap() {
  const l = majors().filter(f => f.joined && owned(f.id).length).map(f => ({f, sc: score(f.id)})).sort((a, b) => b.sc - a.sc);
  if (l.length < 2 || l[1].sc <= 0) return null;
  return {f: l[0].f, gap: l[0].sc / l[1].sc};
}
const pillI = gap => Math.max(0, Math.min(1, (gap - PILLAGE.gap) / (PILLAGE.max - PILLAGE.gap)));
function pillageCheck() {
  const g = G(), sp = g.speed || 1; if ((g.pillT || 0) > g.t) return; g.pillT = g.t + PILLAGE.check * sp;
  const L = leaderGap(); if (!L || L.gap < PILLAGE.gap) return;
  const f = L.f; if (protectedF(f.id) || (f.pillT || 0) > g.t) return;
  // seulement un empire déjà étendu : plusieurs planètes et un score conséquent
  if (owned(f.id).length < PILLAGE.minPl || score(f.id) < PILLAGE.minScore) return;
  // intensité : 0 à 2× le score du second (raids rares et modérés), 1 à 5× et au-delà (fréquents et violents)
  const over = pillI(L.gap);
  if (Math.random() > .25 + over * .6) return;
  // cible : une colonie riche plutôt que la capitale, sinon la capitale
  const pl = owned(f.id); const cols = pl.filter(p => p.id !== f.capital); const p = (cols.length ? cols : pl).sort((a, b) => b.pop - a.pop)[Math.floor(Math.random() * Math.min(2, cols.length || 1))];
  const s = SY(p.sys), an = Math.random() * 6.283, d = 70 + Math.random() * 40, sx = s.x + Math.cos(an) * d, sz = s.z + Math.sin(an) * d;
  // force : de quoi inquiéter la défense locale, et de plus en plus
  const def = milPow(p.ships) * atkM(f) * hpM(f) + (turretStats(p).n || 0) * 15, k = PILLAGE.base + over * 1.1 + Math.min(10, f.pillN || 0) * .03;
  const want = Math.max(40, def * k + 60 * (1 + 2 * over) * Math.sqrt(1 + Math.min(10, f.pillN || 0))), sh = zero();
  const add = (t, n) => { sh[t] += n; };
  while (milPow(sh) < want) { const r = Math.random(); add(r < .5 ? 'chs' : r < .8 || over < .25 ? 'fre' : r < .95 || over < .6 ? 'cro' : 'cui', 1); if (shipCount(sh) > 400) break; }
  const T = Math.hypot(s.x - sx, s.z - sz) / (60 * .9) * H * .9 + 300;
  g.fleets.push({id: g.nid++, owner: 'P', ships: sh, home: p.id, mis: 'pill', tk: 'p', tid: p.id, sx, sy: s.y || 0, sz, ex: s.x, ey: s.y || 0, ez: s.z, t: 0, T, gap: L.gap});
  f.pillT = g.t + PILLAGE.cd * sp / (1 + 3 * over); f.pillN = (f.pillN || 0) + 1; // délai : 12 h de jeu au seuil, 3 h à 5×
  if (hum(f.id)) plog(f.id, `Votre domination attire les convoitises : des pillards de l’espace (${shipCount(sh)} vaisseaux) se rassemblent aux abords de ${esc(s.name)}.`, 'war');
}
function pillage(fl) {
  const p = P(fl.tid), v = p.owner, g = G(); if (!v || F(v).npc) return;
  const X = F(v), P_ = F('P'), t = turretStats(p);
  const r = battle(fl.ships, P_ ? atkM(P_) : 1, P_ ? hpM(P_) : 1, p.ships, atkM(X), hpM(X), 0, 0, t.n ? {n: t.n, atk: t.atk, hp: t.hp} : null);
  fl.ships = r.A; p.ships = Object.assign(p.ships, r.D); if (t.n && r.tur) p.tur = Math.max(0, Math.round(r.tur.n));
  bus.emit('fx', fl.ex, fl.ey, fl.ez, '#ff5a5f');
  if (!shipCount(fl.ships)) { plog(v, `Les pillards de l’espace se brisent sur les défenses de ${esc(p.name)} !`, 'good'); if (X.stats) X.stats.repel = (X.stats.repel || 0) + 1; return; }
  const I = pillI(fl.gap || PILLAGE.gap), rate = PILLAGE.loot + .17 * I, took = {}; // 8 % → 25 % des réserves
  for (const k of ['M', 'E', 'C']) { took[k] = Math.floor((X.res[k] || 0) * rate); X.res[k] -= took[k]; }
  const bk = I >= .3 || Math.random() < .3 ? Object.keys(p.b).filter(k => k !== 'gov' && p.b[k] > 1).sort(() => Math.random() - .5)[0] : null; if (bk) p.b[bk]--;
  p.pop = Math.max(.05, p.pop * (.97 - .05 * I));
  plog(v, `Pillage de ${esc(p.name)} ! Les pillards emportent ${took.M} métal, ${took.E} énergie, ${took.C} cristaux${bk ? ` et saccagent ${BLD[bk].n} (−1 niveau)` : ''}.`, 'war');
}

// ================= IMPRÉVUS DU VOYAGE =================
// Pendant un trajet, il peut arriver quelque chose : embuscade de pirates, balise abandonnée (souvent utile, parfois piégée),
// épave à récupérer, tempête qui ralentit, couloir gravitationnel qui raccourcit, comète, signal de détresse.
// Le danger suit la région traversée : vers le cœur de la galaxie, les pirates sont plus nombreux et mieux armés.
const dangerAt = pos => { const g = G(), R = g.R || 430; return clamp(1 + Math.floor(4.2 * (1 - Math.hypot(pos.x, pos.z) / R)), 1, 5); };
function travelEvent(fl, dt) {
  if (fl.mis === 'sup' || fl.rid || fl.hold || fl.land) return;
  const f = F(fl.owner); if (!f || f.npc || !shipCount(fl.ships)) return;
  // trajet à peine commencé ou presque fini : rien (le départ et l'arrivée ont leurs propres règles)
  const k = fl.t / fl.T; if (k < .12 || k > .9) return;
  if (Math.random() > 1 - Math.exp(-TRAVEL.rate * dt / H)) return;
  if ((fl.evN || 0) >= 2) return; // deux imprévus au plus par trajet
  fl.evN = (fl.evN || 0) + 1;
  const pos = fleetPos(fl), lvl = dangerAt(pos), mil = milPow(fl.ships) * atkM(f), o = fl.owner;
  // les nouveaux arrivants protégés ne tombent pas dans les embuscades
  const pool = TRAVEL.ev.filter(e => !(e.k === 'ambush' && protectedF(o)));
  let r = Math.random() * pool.reduce((a, e) => a + e.w * (e.k === 'ambush' ? .6 + lvl * .25 : 1), 0), ev = pool[0];
  for (const e of pool) { r -= e.w * (e.k === 'ambush' ? .6 + lvl * .25 : 1); if (r <= 0) { ev = e; break; } }
  const where = (() => { let b = null, bd = 1e9; for (const s of G().systems) { const d = Math.hypot(s.x - pos.x, s.z - pos.z); if (d < bd) { bd = d; b = s; } } return b ? `près de ${esc(b.name)}` : 'en plein vide'; })();
  const gain = (res, txt) => { for (const q in res) f.res[q] = (f.res[q] || 0) + res[q]; plog(o, txt, 'good'); };
  switch (ev.k) {
    case 'ambush': ambush(fl, lvl, where); break;
    case 'beacon': {
      const x = Math.random();
      if (x < .45) { const n = 30 + 25 * lvl; gain({S: n}, `Balise abandonnée ${where} : ses archives livrent ${n} de science.`); }
      else if (x < .7) { const near = G().systems.filter(s => Math.hypot(s.x - pos.x, s.z - pos.z) < 90); for (const s of near) for (const pid of s.planets) f.intel[pid] = G().t; plog(o, `Balise abandonnée ${where} : ses relevés révèlent ${near.length} système${near.length > 1 ? 's' : ''} alentour pour un moment.`, 'good'); }
      else if (x < .85) gain({M: 120 * lvl, C: 40 * lvl}, `Balise abandonnée ${where} : une cache de ravitaillement (${120 * lvl} métal, ${40 * lvl} cristaux).`);
      else { plog(o, `Balise abandonnée ${where} : c’était un leurre !`, 'war'); ambush(fl, Math.min(5, lvl + 1), where); }
      break;
    }
    case 'wreck': gain({M: 80 + 70 * lvl, C: 20 * lvl}, `Épave à la dérive ${where} : vos équipages récupèrent ${80 + 70 * lvl} métal et ${20 * lvl} cristaux.`); break;
    case 'comet': gain({C: 60 + 40 * lvl}, `Comète cristalline ${where} : ${60 + 40 * lvl} cristaux prélevés au passage.`); break;
    case 'storm': {
      const d = (fl.T - fl.t) * .25; fl.T += d;
      const before = shipCount(fl.ships); if (Math.random() < .35) kill(fl.ships, 6 * lvl, hpM(f)); const lost = before - shipCount(fl.ships);
      plog(o, `Tempête ionique ${where} : la flotte est ralentie (${dur(d / (G().speed || 1))} de retard)${lost ? ` et perd ${lost} vaisseau${lost > 1 ? 'x' : ''}` : ''}.`, 'war');
      if (!shipCount(fl.ships)) removeFleet(fl); break;
    }
    case 'worm': { const d = (fl.T - fl.t) * .4; fl.T -= d; plog(o, `Couloir gravitationnel ${where} : la flotte gagne ${dur(d / (G().speed || 1))} sur son trajet.`, 'good'); break; }
    case 'distress': {
      if (Math.random() < .7) { const home = P(fl.home); if (home && home.owner === o) { home.pop += .05; plog(o, `Signal de détresse ${where} : des réfugiés sont recueillis et rejoignent ${esc(home.name)} (+0,05 M habitants).`, 'good'); } else gain({M: 150}, `Signal de détresse ${where} : les rescapés offrent ${150} métal en remerciement.`); }
      else { plog(o, `Signal de détresse ${where} : un piège pirate !`, 'war'); ambush(fl, lvl, where); }
      break;
    }
  }
}
// des pirates surgissent : un court accrochage, puis chacun reprend sa route (ou ce qu'il en reste)
function ambush(fl, lvl, where) {
  const f = F(fl.owner), o = fl.owner, P_ = F('P'), mil = MIL.some(k => fl.ships[k] > 0);
  const n = Math.round((1.5 + lvl * 1.6) * (.6 + Math.random() * .8)), pir = zero();
  pir.chs = n; if (lvl >= 3) pir.fre = Math.round(n * .25); if (lvl >= 5) pir.cro = Math.round(n * .1);
  if (!mil && Math.random() < .5) { plog(o, `Embuscade pirate ${where} : votre flotte sans escorte parvient à s’échapper de justesse.`, 'war'); return; }
  const before = shipCount(fl.ships), pb = shipCount(pir);
  const r = battle(fl.ships, atkM(f), hpM(f), pir, P_ ? atkM(P_) : 1, P_ ? hpM(P_) : 1, 0, 0, null, 2); // accrochage bref : on ne se bat pas jusqu'au bout
  fl.ships = r.A; const lost = before - shipCount(fl.ships), killed = pb - shipCount(r.D);
  const pos = fleetPos(fl); bus.emit('fx', pos.x, pos.y, pos.z, '#ff5a5f'); bus.emit('ambush', pos.x, pos.y, pos.z, n);
  if (!shipCount(fl.ships)) { plog(o, `Embuscade pirate ${where} : votre flotte (${esc(MIS_N[fl.mis] || '')}) a été détruite.`, 'war'); removeFleet(fl); return; }
  const loot = shipCount(r.D) === 0 ? Math.round(60 * lvl * pb / 4) : 0; if (loot) { f.res.M += loot; f.res.C += Math.round(loot / 3); }
  plog(o, `Embuscade pirate ${where} : ${killed} pirate${killed > 1 ? 's' : ''} abattu${killed > 1 ? 's' : ''}${lost ? `, ${lost} vaisseau${lost > 1 ? 'x' : ''} perdu${lost > 1 ? 's' : ''}` : ', aucune perte'}${loot ? ` ; butin : ${loot} métal, ${Math.round(loot / 3)} cristaux` : ''}. La flotte poursuit sa route.`, lost ? 'war' : 'good');
  if (f.stats) f.stats.pve = (f.stats.pve || 0) + (loot ? 1 : 0);
}

// ================= TIRS DE PASSAGE =================
// une flotte qui traverse un système essuie une salve de tout ce qui y est hostile (en guerre contre elle) :
// garnisons en position, station de supervision, tourelles des planètes. Elle riposte sur les garnisons et continue sa route.
// Enchaîner les systèmes ennemis bien défendus use donc une flotte, jusqu'à la perdre.
const PASS_R = 10;
function crossFire(fl) {
  const pos = fleetPos(fl), g = G(); fl.pass = fl.pass || [];
  let s = null; for (const x of g.systems) if (Math.abs(x.x - pos.x) < PASS_R && Math.abs(x.z - pos.z) < PASS_R && Math.hypot(x.x - pos.x, x.z - pos.z) < PASS_R) { s = x; break; }
  if (!s || fl.pass.includes(s.id)) return;
  fl.pass.push(s.id);
  // départ et arrivée ne comptent pas (l'arrivée a son propre combat)
  if (Math.hypot(s.x - fl.sx, s.z - fl.sz) < PASS_R || Math.hypot(s.x - fl.ex, s.z - fl.ez) < PASS_R) return;
  const o = fl.owner, f = F(o), hostile = x => x && x !== o && F(x) && atWar(x, o);
  const gar = g.fleets.filter(x => x.mis === 'pos' && x.hold && hostile(x.owner) && Math.hypot(x.ex - s.x, x.ez - s.z) < PASS_R);
  let dmg = 0; const who = new Set();
  for (const x of gar) { dmg += firepower(x.ships, atkM(F(x.owner))); who.add(x.owner); }
  if (s.sta && hostile(s.sta.o)) { const S_ = s.sta, X = F(S_.o); dmg += (S_.n ?? STATION.guns) * STATION.atk * atkM(X) + firepower(S_.ships || {}, atkM(X)); who.add(S_.o); }
  for (const pid of s.planets) { const p = P(pid); if (hostile(p.owner) && p.tur) { const t = turretStats(p); dmg += t.n * t.atk * atkM(F(p.owner)); who.add(p.owner); } }
  if (!dmg) return;
  const before = shipCount(fl.ships), fire = firepower(fl.ships, atkM(f));
  kill(fl.ships, dmg, hpM(f));
  // riposte au passage, répartie sur les garnisons rencontrées
  const tot = gar.reduce((a, x) => a + milPow(x.ships), 0);
  for (const x of gar) { kill(x.ships, fire * milPow(x.ships) / (tot || 1), hpM(F(x.owner))); if (!shipCount(x.ships)) { plog(x.owner, `Votre garnison de ${esc(s.name)} a été détruite par une flotte de ${fn(o)} de passage.`, 'war'); removeFleet(x); } }
  const lost = before - shipCount(fl.ships);
  bus.emit('fx', pos.x, pos.y, pos.z, f.color);
  for (const w of who) plog(w, `Vos défenses de ${esc(s.name)} tirent sur une flotte de ${fn(o)} qui traverse le système${lost ? ` : ${lost} vaisseau${lost > 1 ? 'x' : ''} abattu${lost > 1 ? 's' : ''}` : ''}.`, 'zone');
  if (!shipCount(fl.ships)) { plog(o, `Votre flotte (${esc(MIS_N[fl.mis] || '')}) a été détruite en traversant ${esc(s.name)}.`, 'war'); removeFleet(fl); return; }
  if (lost) plog(o, `Votre flotte traverse ${esc(s.name)} sous le feu ennemi : ${lost} vaisseau${lost > 1 ? 'x' : ''} perdu${lost > 1 ? 's' : ''}, elle poursuit sa route.`, 'war');
}

// ================= RAIDS COMMUNS =================
// un empire appelle à un raid : pendant la fenêtre d'inscription, tous ceux qui ne sont pas en guerre contre lui peuvent y envoyer une flotte.
// au signal, toutes les flottes arrivées combattent ensemble ; le butin est partagé selon la puissance engagée.
export const raidWindow = () => Math.max(4 * H, 7200 * (G().speed || 1));
export const raidOf = id => (G().raids || []).find(R => R.id === id);
export const openRaids = () => (G().raids || []).filter(R => !R.done && G().t < R.t0);
export function canJoinRaid(fid, R) { return R && !R.done && G().t < R.t0 && F(R.by) && (fid === R.by || rel(fid, R.by) === 'alliance'); }
export function callRaid(f, zid) {
  const z = Z(zid), g = G(); if (!z) return 'Zone inconnue';
  if (f.tech.pro < 1) return 'Propulsion 1 requise';
  if (z.cd > g.t) return 'Cette zone a été nettoyée récemment.';
  if ((g.raids || []).some(R => !R.done && R.zid === zid)) return 'Un raid est déjà organisé contre cette zone : rejoignez-le.';
  const R = {id: g.nid++, zid, by: f.id, t0: g.t + raidWindow(), done: false, members: [f.id]};
  (g.raids = g.raids || []).push(R);
  const msg = `${fn(f.id)} appelle ses alliés à un raid commun contre ${esc(z.name)} ${ZT[z.tier - 1].group ? '(menace commune)' : '★'.repeat(z.tier)}. Inscriptions ouvertes pendant ${dur(raidWindow() / (g.speed || 1))}.`;
  plog(f.id, msg, 'raid'); for (const o of majors()) if (o.id !== f.id && rel(o.id, f.id) === 'alliance') plog(o.id, msg, 'raid');
  return null;
}
export function joinRaid(f, rid, from, ships) {
  const R = raidOf(rid), g = G(); if (!canJoinRaid(f.id, R)) return 'Ce raid n’accepte plus d’inscriptions.';
  const p = P(from); if (!p || p.owner !== f.id) return 'Planète d’origine invalide';
  if (!MIL.some(k => (ships[k] || 0) > 0)) return 'Envoyez des vaisseaux de combat.';
  if (!inRange(f, from, 'z', R.zid)) return 'Zone hors de portée depuis cette planète.';
  const s = {}; for (const k of MIL) if (ships[k] > 0) s[k] = ships[k] | 0;
  if (g.t + travelTime(f, from, 'z', R.zid, s) > R.t0) return 'Votre flotte arriverait après le départ du raid.';
  const fl = launch(f, from, 'z', R.zid, s, 'raid'); if (typeof fl === 'string') return fl;
  fl.rid = R.id; if (!R.members.includes(f.id)) { R.members.push(f.id); if (f.id !== R.by) plog(R.by, `${fn(f.id)} rejoint votre raid contre ${esc(Z(R.zid).name)}.`, 'good'); }
  return null;
}
function raidArrive(fl) {
  const R = raidOf(fl.rid);
  if (!R || R.done) { plog(fl.owner, 'Le raid est terminé : votre flotte rentre.', 'info'); sendHome(fl); return; }
  fl.hold = true; fl.t = fl.T; plog(fl.owner, `Votre flotte est en position devant ${esc(Z(R.zid).name)} : assaut au signal.`, 'info');
}
function resolveRaid(R) {
  const g = G(), z = Z(R.zid), zt = ZT[z.tier - 1]; R.done = true;
  const fls = g.fleets.filter(fl => fl.rid === R.id && fl.hold && F(fl.owner));
  if (!fls.length) { log(`Le raid contre ${esc(z.name)} n’a réuni personne.`, 'raid'); return; }
  const A = zero(); let pw = 0, am = 0, ah = 0; const share = new Map();
  for (const fl of fls) { const f = F(fl.owner), w = milPow(fl.ships) || 1; addShips(A, fl.ships); pw += w; am += atkM(f) * w; ah += hpM(f) * w; share.set(fl.owner, (share.get(fl.owner) || 0) + w * atkM(f)); }
  am /= pw; ah /= pw; const m = zoneMult(z), r = battle(A, am, ah, z.guards, m, m, 0, 0);
  z.guards = r.D; bus.emit('fx', z.x, z.y, z.z, '#ff3df0');
  for (const fl of fls) { for (const k of SK) if (fl.ships[k]) { const x = fl.ships[k] * (A[k] ? r.A[k] / A[k] : 0); fl.ships[k] = Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); } fl.hold = false; }
  const who = [...share.keys()], tot = [...share.values()].reduce((a, b) => a + b, 0), names = who.map(fn).join(', ');
  const win = !SK.some(k => z.guards[k] > 0 && SHIP[k].atk > 0);
  if (win) {
    z.cd = g.t + (zt.group ? 48 : 3 * z.tier) * H;
    for (const fid of who) {
      const f = F(fid), k = share.get(fid) / tot, gain = {};
      for (const r_ in zt.loot) { gain[r_] = Math.round(zt.loot[r_] * k * rnd(.9, 1.2)); if (r_ === 'X') gain.X = Math.max(gain.X, 6); f.res[r_] = (f.res[r_] || 0) + gain[r_]; }
      stat(fid, 'raids'); if (zt.group) stat(fid, 'titan');
      let extra = '';
      if (Math.random() < zt.art * Math.min(1, .3 + k)) { const free = Object.keys(ARTS).filter(a => !f.arts.includes(a)); if (free.length) { const a = pick(free); f.arts.push(a); if (REP) REP.gain.push(`Artefact découvert : ${ARTS[a].n}.`); plog(fid, `Artefact découvert : ${ARTS[a].n}. ${ARTS[a].d}, pour tout votre empire.`, 'art'); } }
      if (Math.random() < zt.tech * Math.min(1, .3 + k)) { const t = pick(Object.keys(TECH)); f.tech[t]++; extra = ` Technologie récupérée : ${TECH[t].n} ${f.tech[t]}.`; }
      plog(fid, `Raid victorieux contre ${esc(z.name)} (part ${Math.round(k * 100)} %) : ${['M', 'E', 'C', 'X'].filter(r_ => gain[r_]).map(r_ => `+${gain[r_]} ${RN_[r_]}`).join(', ')}.${extra}`, 'gold');
    }
    log(`${zt.group ? 'Menace abattue' : 'Raid victorieux'} : ${esc(z.name)} tombe sous les coups de ${names}.`, 'raid');
  } else {
    for (const fid of who) plog(fid, `Le raid contre ${esc(z.name)} échoue : la créature tient bon, mais elle est affaiblie. Les survivants rentrent.`, 'war');
    log(`Le raid de ${names} contre ${esc(z.name)} est repoussé.`, 'raid');
  }
  for (const fl of fls) { if (shipCount(fl.ships)) sendHome(fl); else removeFleet(fl); }
}
const RN_ = {M: 'métal', E: 'énergie', C: 'cristaux', X: 'noyaux exotiques'};
// les menaces communes ravagent régulièrement le monde habité le plus proche, tant qu'on ne les abat pas
function menaceTick(g) {
  if (g.t < 24 * H) return;
  const K = (g.R || 430) / 430;
  for (const z of g.zones) {
    if (!ZT[z.tier - 1].group || z.cd > g.t || g.t - (z.hitT || 0) < 14 * H) continue;
    const t = g.planets.filter(p => p.owner && !F(p.owner).npc && !protectedF(p.owner) && d3(SY(p.sys), z) < 110 * K).sort((a, b) => d3(SY(a.sys), z) - d3(SY(b.sys), z))[0];
    z.hitT = g.t; if (!t) continue;
    const X = F(t.owner), guards = {}; for (const k of SK) guards[k] = Math.ceil((z.guards[k] || 0) * .25);
    const pow = milPow(guards) * zoneMult(z) * 2, dp = defPower(t), t0 = t.tur || 0;
    const r = battle(guards, zoneMult(z), zoneMult(z), t.ships, atkM(X), hpM(X), t.shield, 25 * (t.b.def || 0), t.tur ? turretStats(t) : null);
    t.ships = r.D; t.shield = r.sh; if (r.tur) t.tur = r.tur.n;
    warDamage(t, pow, dp, t.owner, t0 - (t.tur || 0));
    log(`${esc(z.name)} ravage ${esc(t.name)} (${fn(t.owner)}). Seul un raid commun peut l’arrêter.`, 'raid');
    if (t.pop < .05) devastate(t, z.name);
  }
}

// ================= OBJECTIFS =================
const totPop = f => owned(f.id).reduce((a, p) => a + p.pop, 0);
const anyB = (f, k) => owned(f.id).some(p => p.b[k]);
export const GOALS = [
  {id: 'farm', n: 'Le pain du peuple', d: 'Construire des Fermes.', t: f => anyB(f, 'farm'), rew: {M: 120, E: 60}},
  {id: 'rec', n: 'Premières récoltes', d: 'Construire un Camp de récolteurs.', t: f => anyB(f, 'rec'), rew: {M: 150, E: 100}},
  {id: 'mine', n: 'Premier chantier', d: 'Construire une Mine de métal.', t: f => anyB(f, 'mine'), rew: {M: 200, E: 150}},
  {id: 'lab', n: 'L’éveil de la science', d: 'Bâtir un Centre de recherche.', t: f => anyB(f, 'lab'), rew: {M: 300, E: 300, C: 80}},
  {id: 'tech', n: 'Première découverte', d: 'Terminer une recherche.', t: f => Object.values(f.tech).some(v => v > 0), rew: {S: 80}},
  {id: 'space', n: 'Partir dans l’espace', d: 'Atteindre Propulsion 1.', t: f => f.tech.pro >= 1, rew: {M: 600, E: 600, C: 150}},
  {id: 'yard', n: 'Le premier chantier spatial', d: 'Construire un Chantier spatial.', t: f => anyB(f, 'cha'), rew: {M: 500, E: 400}},
  {id: 'colony', n: 'Un nouveau monde', d: 'Fonder une colonie.', t: f => owned(f.id).length >= 2, rew: {M: 1000, E: 800, C: 300}},
  {id: 'pve', n: 'Premier raid', d: 'Vaincre une zone dangereuse.', t: f => (f.stats || {}).pve >= 1, rew: {M: 800, E: 500, C: 300}},
  {id: 'art', n: 'Archéologue', d: 'Découvrir un artefact.', t: f => f.arts.length >= 1, rew: {S: 300}},
  {id: 'turret', n: 'Sous bonne garde', d: 'Dresser 5 tourelles sur une même planète.', t: f => owned(f.id).some(p => (p.tur || 0) >= 5), rew: {M: 800, C: 300}},
  {id: 'repel', n: 'Rempart', d: 'Repousser un assaut ennemi.', t: f => (f.stats || {}).repel >= 1, rew: {M: 1500, E: 1000}},
  {id: 'ally', n: 'Main tendue', d: 'Conclure une alliance.', t: f => Object.values(f.rel).includes('alliance'), rew: {M: 1000, E: 1000, C: 400}},
  {id: 'raid', n: 'Frères d’armes', d: 'Participer à un raid commun victorieux.', t: f => (f.stats || {}).raids >= 1, rew: {M: 2000, E: 1500, C: 800}},
  {id: 'empire5', n: 'Un empire', d: 'Posséder 5 planètes.', t: f => owned(f.id).length >= 5, p: f => [owned(f.id).length, 5], rew: {M: 3000, E: 2500, C: 1000}},
  {id: 'fleet', n: 'Armada', d: 'Réunir une puissance militaire de 1 000.', t: f => milOf(f.id) >= 1000, p: f => [Math.round(milOf(f.id)), 1000], rew: {M: 2500, E: 1500}},
  {id: 'conq', n: 'Conquérant', d: 'Prendre une planète à un autre empire.', t: f => (f.stats || {}).conq >= 1, rew: {M: 3000, C: 1000}},
  {id: 'proj', n: 'Grand œuvre', d: 'Achever un grand projet.', t: f => owned(f.id).some(p => Object.keys(p.proj).length), rew: {M: 2000, E: 2000, C: 800}},
  {id: 'pop50', n: 'Cinquante millions', d: 'Atteindre 50 M d’habitants dans tout l’empire.', t: f => totPop(f) >= 50, p: f => [Math.floor(totPop(f)), 50], rew: {M: 5000, E: 4000, C: 2000}},
  {id: 'titan', n: 'Tueur de titans', d: 'Abattre une menace commune lors d’un raid.', t: f => (f.stats || {}).titan >= 1, rew: {M: 8000, E: 6000, C: 4000, X: 10}},
  {id: 'mega', n: 'Mégastructure', d: 'Bâtir une mégastructure (noyaux exotiques requis).', t: f => owned(f.id).some(p => Object.keys(p.proj).some(k => PROJ[k].mega)), rew: {M: 10000, E: 10000, C: 5000}},
  {id: 'empire10', n: 'Hégémonie', d: 'Posséder 10 planètes.', t: f => owned(f.id).length >= 10, p: f => [owned(f.id).length, 10], rew: {M: 12000, E: 10000, C: 6000, X: 15}}
];
export function checkGoals(f) {
  f.goals = f.goals || {};
  for (const G_ of GOALS) {
    if (f.goals[G_.id] || !G_.t(f)) continue;
    f.goals[G_.id] = G().t; for (const r in G_.rew) f.res[r] = (f.res[r] || 0) + G_.rew[r];
    log(`Objectif accompli : ${G_.n}. Récompense : ${Object.keys(G_.rew).map(r => `+${G_.rew[r]} ${RN_[r] || 'science'}`).join(', ')}.`, 'goal', f.id);
  }
}

// ================= COMBAT =================
function kill(sh, dmg, hm) {
  let tot = 0; for (const k of SK) tot += (sh[k] || 0) * SHIP[k].hp * hm;
  if (tot <= 0 || dmg <= 0) return;
  for (const k of SK) {
    if (!sh[k]) continue;
    const x = dmg * sh[k] * SHIP[k].hp * hm / tot / (SHIP[k].hp * hm);
    sh[k] = Math.max(0, sh[k] - Math.floor(x) - (Math.random() < x % 1 ? 1 : 0));
  }
}
const firepower = (sh, m) => SK.reduce((a, k) => a + (sh[k] || 0) * SHIP[k].atk, 0) * m;
export function battle(A0, am, ah, D0, dm, dh, sh0, guns, tur0, rounds = 8) {
  const A = Object.assign(zero(), A0), D = Object.assign(zero(), D0); let sh = sh0; const T = tur0 ? {...tur0} : null;
  for (let r = 0; r < rounds; r++) {
    const aAtk = firepower(A, am), bonus = (A.cui || 0) * SHIP.cui.atk * am * 2;
    const dAtk = firepower(D, dm) + guns * dm + (T ? T.n * T.atk * dm : 0);
    let dmg = aAtk;
    if (sh > 0) { const toSh = aAtk + bonus; if (toSh >= sh) { dmg = (toSh - sh) * (aAtk / (toSh || 1)); sh = 0; } else { sh -= toSh; dmg = 0; } }
    if (T && T.n > 0 && dmg > 0) { // les tourelles prennent leur part des coups
      let tot = 0; for (const k of SK) tot += (D[k] || 0) * SHIP[k].hp * dh;
      const th = T.n * T.hp * dh, dT = dmg * th / (tot + th), lost = dT / (T.hp * dh); dmg -= dT;
      T.n = Math.max(0, T.n - Math.floor(lost) - (Math.random() < lost % 1 ? 1 : 0));
    }
    kill(D, dmg, dh); kill(A, dAtk, ah);
    if (!shipCount(A) || (!SK.some(k => D[k] > 0 && SHIP[k].atk > 0) && sh <= 0 && !guns && !(T && T.n))) break;
  }
  return {A, D, sh, tur: T};
}
export const zoneMult = z => 1 + .18 * (z.tier - 1);
export function defPower(p) { const t = turretStats(p); return milPow(p.ships) * (p.owner ? hpM(F(p.owner)) : 1) + p.shield / 5 + (p.b.def || 0) * 30 + t.n * (t.atk + t.hp / 4); }
export const zonePower = z => milPow(z.guards) * zoneMult(z) * zoneMult(z);

// ================= SUPERVISION =================
// la zone de supervision d'une civilisation, c'est le voisinage de ses colonies et de ses stations : elle y voit toutes les flottes
// et ce qu'elles font, et elle est prévenue de chaque entrée. Ailleurs, elle ne voit que les siennes.
// Pour étendre sa zone, on envoie une station spatiale de supervision (lente, chère) vers un système voisin : une seule par système.
// Son propriétaire y fixe les règles : par défaut, 20 % de la production des colonies des autres empires du système lui revient.
// Elle se défend un peu seule ; une garnison de vaisseaux l'aide. Pour la remplacer, il faut la détruire.
// Entre alliés : le Réseau de veille partagé donne la vue des zones de l'autre, la Liaison tactique intégrée toutes ses flottes.
export const supOf = s => s.owner || (s.sta && s.sta.o) || null; // couleur du système sur la carte
export const stationCap = f => 2 + (f.tech.adm || 0);
export const stationsOf = fid => G().systems.filter(s => s.sta && s.sta.o === fid);
let zc = {v: -1, g: null, m: {}};
function zoneSys(fid) {
  const g = G(); if (zc.v !== g.ov || zc.g !== g) { zc = {v: g.ov, g, m: {}}; for (const s of g.systems) { const os = new Set(); for (const pid of s.planets) { const p = P(pid); if (p.owner) os.add(p.owner); } if (s.sta) os.add(s.sta.o); for (const o of os) (zc.m[o] = zc.m[o] || []).push(s); } }
  return zc.m[fid] || [];
}
const allies = fid => majors().filter(o => o.id !== fid && rel(fid, o.id) === 'alliance');
const near2 = (s, pos) => Math.hypot(s.x - pos.x, s.z - pos.z) < STATION.R;
// système supervisé qui couvre ce point : la zone de fid seule (own), ou aussi ce qu'il voit grâce à ses alliés et à ses sondes
export function zoneAt(fid, pos, own) {
  for (const s of zoneSys(fid)) if (near2(s, pos)) return s;
  if (own) return null;
  for (const o of allies(fid)) if (allyActive(fid, o.id, 'rad1')) for (const s of zoneSys(o.id)) if (near2(s, pos)) return s;
  const f = F(fid), t = G().t; if (f && f.intel) for (const pid in f.intel) if (t - f.intel[pid] < STATION.scout) { const p = P(+pid); if (p && near2(SY(p.sys), pos)) return SY(p.sys); }
  return null;
}
export function fleetVisible(fid, fl) {
  if (fl.owner === fid) return true;
  if (fl.seen && fl.seen.includes(fid)) return true; // missile repéré dès son lancement
  if (rel(fid, fl.owner) === 'alliance' && allyActive(fid, fl.owner, 'rad2')) return true;
  return !!zoneAt(fid, fleetPos(fl));
}
// systèmes atteignables par une nouvelle station : à moins de STATION.reach d'un système de sa zone (colonies et stations)
export const stationReach = (fid, s) => zoneSys(fid).some(z => d3(z, s) <= STATION.reach);
export function supCheck(f, sid, launching) {
  const s = SY(sid); if (!s) return 'Système inconnu';
  if (s.sta) return s.sta.o === f.id ? 'Vous avez déjà une station dans ce système.' : `${F(s.sta.o).name} a déjà une station ici : il faut d’abord la détruire.`;
  if (launching && !stationReach(f.id, s)) return 'Trop loin : une station part vers un système voisin de votre zone.';
  const n = stationsOf(f.id).length + (launching ? G().fleets.filter(x => x.owner === f.id && x.mis === 'sup').length : 0);
  if (n >= stationCap(f)) return `Limite de stations atteinte (${stationCap(f)}). Améliorez l’Administration.`;
  if (launching && G().fleets.some(x => x.owner === f.id && x.mis === 'sup' && x.tid === sid)) return 'Une station est déjà en route vers ce système.';
  return null;
}
export const stationTargets = f => G().systems.filter(s => !s.sta && stationReach(f.id, s)).sort((a, b) => Math.min(...zoneSys(f.id).map(z => d3(z, a))) - Math.min(...zoneSys(f.id).map(z => d3(z, b))));
export const stationETA = (f, fromPid, sid) => d3(SY(P(fromPid).sys), SY(sid)) / (60 * STATION.spd * spdM(f)) * H + 600;
// règles de la station : taux prélevé (0 à 50 %), alliés exemptés ou non
export function stationRule(f, sid, tax, ally) {
  const s = SY(sid); if (!s || !s.sta || s.sta.o !== f.id) return 'Ce n’est pas votre station.';
  if (!STATION.taxLv.includes(+tax)) return 'Taux invalide'; s.sta.tax = +tax;
  for (const p of s.planets.map(P)) if (p.owner && p.owner !== f.id) plog(p.owner, `${fn(f.id)} fixe les règles de ${esc(s.name)} : ${Math.round(s.sta.tax * 100)} % de la production de vos colonies du système lui revient.`, 'zone');
  return null;
}
// rappel de la garnison : elle rentre vers la planète la plus proche
export function stationRecall(f, sid) {
  const s = SY(sid); if (!s || !s.sta || s.sta.o !== f.id) return 'Ce n’est pas votre station.';
  if (!shipCount(s.sta.ships || {})) return 'Aucune garnison.';
  const mine = owned(f.id); if (!mine.length) return 'Aucune planète où rentrer.';
  const home = mine.slice().sort((a, b) => d3(SY(a.sys), s) - d3(SY(b.sys), s))[0], b = SY(home.sys);
  const fl = {id: G().nid++, owner: f.id, ships: Object.assign(zero(), s.sta.ships), home: home.id, mis: 'ret', tk: 'p', tid: home.id, sx: s.x, sy: s.y || 0, sz: s.z, ex: b.x, ey: b.y, ez: b.z, t: 0, T: d3(s, b) / fleetSpeed(f, s.sta.ships) * H + 300};
  G().fleets.push(fl); s.sta.ships = zero(); return null;
}
// une station se prend aux ennemis en guerre, et aux alliés (pour leur imposer ses propres règles)
export function staAtkWhy(f, s) {
  if (!s || !s.sta || s.sta.o === f.id) return 'Aucune station étrangère ici.';
  if (!metF(f.id, s.sta.o)) return unmetWhy(f.id, s.sta.o);
  if (protectedF(s.sta.o)) return `${F(s.sta.o).name} est encore sous protection des nouveaux arrivants.`;
  if (rel(f.id, s.sta.o) === 'alliance') return `${F(s.sta.o).name} est votre allié : quittez l’alliance pour pouvoir détruire sa station.`;
  return null;
}
export function interceptWhy(f, t) {
  if (t.owner === f.id) return 'C’est votre flotte.';
  if (!fleetVisible(f.id, t)) return 'Flotte hors de vue.';
  if (!atWar(f.id, t.owner)) return `Vous n’êtes pas en guerre contre ${F(t.owner).name}.`;
  return null;
}
const misTxt = fl => `${MIS_N[fl.mis] || fl.mis}${fl.tk === 's' ? ' vers ' + esc(SY(fl.tid).name) : fl.tk === 'p' ? ' vers ' + esc(P(fl.tid).name) : fl.tk === 'z' ? ' vers ' + esc(Z(fl.tid).name) : ''}`;
// à chaque pas : qui entre dans la zone de qui (notification une fois par entrée) ; intercepteurs en attente
function watchZones() {
  const g = G(), hs = majors().filter(f => f.joined && hum(f.id));
  for (const fl of [...g.fleets]) {
    if (fl.mis === 'int' && fl.hold) { const t = g.fleets.find(x => x.id === fl.tid); if (!t || g.t > fl.wait) { fl.hold = false; plog(fl.owner, t ? 'Interception : la cible ne s’est pas présentée, votre flotte rentre.' : 'Interception : la cible a disparu, votre flotte rentre.', 'info'); sendHome(fl); } continue; }
    if (!hs.length) continue;
    const pos = fleetPos(fl); fl.sn = fl.sn || {};
    for (const f of hs) {
      if (f.id === fl.owner || rel(f.id, fl.owner) === 'alliance') continue;
      let s = zoneAt(f.id, pos, true), via = null;
      if (!s) for (const o of allies(f.id)) if (o.id !== fl.owner && allyActive(f.id, o.id, 'rad2')) { s = zoneSys(o.id).find(x => near2(x, pos)); if (s) { via = o.id; break; } }
      if (s && !fl.sn[f.id] && fl.seen && fl.seen.includes(f.id)) { fl.sn[f.id] = 1; continue; }
      if (s && !fl.sn[f.id]) {
        fl.sn[f.id] = 1;
        const n = shipCount(fl.ships), pw = Math.round(milPow(fl.ships) * atkM(F(fl.owner))), eta = Math.max(0, fl.T - fl.t) / (g.speed || 1);
        const hostile = (fl.mis === 'atk' || fl.mis === 'missile' || fl.mis === 'pill') && fl.tk === 'p' && (P(fl.tid).owner === f.id || (via && P(fl.tid).owner === via));
        const where = via ? `le territoire de votre allié ${fn(via)}` : 'votre zone de supervision';
        plog(f.id, hostile && fl.mis === 'missile' ? `Missile en approche ! Tiré par ${fn(fl.owner)}, il vise ${esc(P(fl.tid).name)} : impact dans ${dur(eta)}.` : hostile ? `Attaque en approche : une flotte de ${fn(fl.owner)} (${n} vaisseaux, puissance ${pw}) entre dans ${where} près de ${esc(s.name)} et fond sur ${esc(P(fl.tid).name)}, arrivée dans ${dur(eta)}.`
          : `Intrusion : une flotte de ${fn(fl.owner)} (${n} vaisseaux, puissance ${pw}) entre dans ${where} près de ${esc(s.name)}. Mission : ${misTxt(fl)}.`, hostile ? 'alert' : 'zone');
      } else if (!s && fl.sn[f.id]) delete fl.sn[f.id];
    }
  }
}
// ce qu'une flotte étrangère fait à son arrivée, rapporté à ceux qui supervisent le lieu
function witness(fl, what) {
  const pos = {x: fl.ex, z: fl.ez};
  for (const f of majors()) if (f.joined && hum(f.id) && f.id !== fl.owner && rel(f.id, fl.owner) !== 'alliance') {
    const s = zoneAt(f.id, pos, true) || allies(f.id).filter(o => o.id !== fl.owner && allyActive(f.id, o.id, 'rad2')).map(o => zoneSys(o.id).find(x => near2(x, pos))).find(Boolean);
    if (s) plog(f.id, `Dans votre zone (${esc(s.name)}) : ${fn(fl.owner)} ${what}.`, 'zone');
  }
}
// la station se défend comme une batterie de tourelles qui se réarme lentement
function stationFight(fl, s) {
  const f = F(fl.owner), S_ = s.sta, o = S_.o, X = F(o), g = G();
  S_.n = Math.min(STATION.guns, (S_.n ?? STATION.guns) + (g.t - (S_.ht || g.t)) / H); S_.ht = g.t; S_.ships = S_.ships || zero();
  openBattle(fl, 's', s.id); return;
  const r = battle(fl.ships, atkM(f), hpM(f), S_.ships, atkM(X), hpM(X), 0, 0, {n: S_.n, atk: STATION.atk, hp: STATION.hp});
  fl.ships = r.A; S_.ships = r.D; S_.n = r.tur.n; bus.emit('fx', fl.ex, fl.ey, fl.ez, f.color);
  if (S_.n < .5 && !MIL.some(k => S_.ships[k] > 0)) { delete s.sta; touchOwnership(); plog(fl.owner, `Station de supervision de ${fn(o)} détruite dans ${esc(s.name)} : le système est libre, envoyez-y la vôtre.`, 'good'); plog(o, `Votre station de supervision de ${esc(s.name)} a été détruite par ${fn(fl.owner)} !`, 'war'); }
  else plog(o, `Votre station de ${esc(s.name)} repousse un assaut de ${fn(fl.owner)}.`, 'good');
  if (!shipCount(fl.ships)) { plog(fl.owner, `Votre flotte est anéantie devant la station de ${esc(s.name)}.`, 'war'); removeFleet(fl); return; }
  if (s.sta) plog(fl.owner, `La station de ${esc(s.name)} tient bon. Votre flotte se replie.`, 'war');
  sendHome(fl);
}
function interceptFight(I, t, keep) {
  const fi = F(I.owner), ft = F(t.owner);
  const r = battle(I.ships, atkM(fi), hpM(fi), t.ships, atkM(ft), hpM(ft), 0, 0, null);
  I.ships = r.A; t.ships = r.D; bus.emit('fx', I.ex, I.ey, I.ez, fi.color);
  const lost = !shipCount(t.ships);
  plog(I.owner, keep ? (lost ? `Vos vaisseaux en position repoussent et détruisent une flotte de ${fn(t.owner)}.` : `Vos vaisseaux en position accrochent une flotte de ${fn(t.owner)} (${shipCount(t.ships)} vaisseaux passent).`) : lost ? `Interception réussie : la flotte de ${fn(t.owner)} est anéantie.` : `Interception : la flotte de ${fn(t.owner)} est touchée mais passe (${shipCount(t.ships)} vaisseaux restants).`, lost ? 'good' : 'war');
  plog(t.owner, lost ? `Votre flotte (${esc(MIS_N[t.mis] || '')}) a été interceptée et détruite par ${fn(I.owner)}.` : `Votre flotte a été interceptée par ${fn(I.owner)} et a perdu des vaisseaux.`, 'war');
  if (lost) removeFleet(t);
  if (!shipCount(I.ships)) { plog(I.owner, keep ? 'Vos vaisseaux en position ont été détruits.' : 'Votre flotte d’interception a été détruite.', 'war'); removeFleet(I); } else if (!keep) { I.hold = false; sendHome(I); }
  return lost;
}

// ordre donné à une flotte déjà dehors (en vol ou en position) : elle repart de là où elle est
export function fleetGo(f, fl, tk, tid, mis) {
  if (!fl || fl.owner !== f.id) return 'Flotte inconnue';
  if (fl.land || fl.rid || fl.mis === 'sup') return 'Cette flotte ne peut pas changer d’ordre maintenant.';
  if (fl.bat) { const B = battleOf(fl.bat); fl.bat = null; if (B && !B.end) { B.fl = B.fl.filter(id => id !== fl.id); plog(f.id, `Votre flotte quitte la bataille de ${esc(P(B.pid).name)}.`, 'war'); } }
  if (mis === 'ret') { fl.hold = false; sendHome(fl); return null; }
  if (!['pos', 'atk', 'pve', 'gar', 'int', 'scout'].includes(mis) || !['p', 'z', 's', 'f'].includes(tk)) return 'Ordre invalide';
  const b = tgtPos(tk, tid); if (!b || (tk === 'p' && !P(tid)) || (tk === 'z' && !Z(tid)) || (tk === 's' && !SY(tid))) return 'Cible inconnue';
  const a = fleetPos(fl), d = Math.hypot(b.x - a.x, (b.y || 0) - a.y, b.z - a.z);
  if (d > range(f) + .01) return 'Hors de portée : améliorez la Propulsion';
  const mil = MIL.some(k => fl.ships[k] > 0);
  if (['atk', 'pve', 'int'].includes(mis) && !mil) return 'Il faut des vaisseaux de combat.';
  if (mis === 'scout' && !fl.ships.son) return 'Il faut une sonde.';
  if ((mis === 'pos' || mis === 'gar') && tk !== 's') return 'Choisissez un système.';
  if (mis === 'gar' && !(SY(tid).sta && SY(tid).sta.o === f.id)) return 'Choisissez un système où vous avez une station.';
  if (mis === 'pve' && (tk !== 'z' || ZT[Z(tid).tier - 1].group)) return tk === 'z' ? 'Menace commune : lancez ou rejoignez un raid commun.' : 'Choisissez une zone.';
  if (mis === 'atk' && tk === 's') { const e = staAtkWhy(f, SY(tid)); if (e) return e; }
  else if (mis === 'atk') { if (tk !== 'p' || !P(tid).owner || !atWar(f.id, P(tid).owner)) return 'Choisissez une planète ennemie (en guerre).'; const w = atkWait(f, P(tid).owner); if (w > 0) return `Vous avez déjà attaqué ${F(P(tid).owner).name} récemment.`; (f.atkT = f.atkT || {})[P(tid).owner] = G().t; }
  if (mis === 'int') { const t = G().fleets.find(x => x.id === tid); if (!t) return 'Cette flotte a disparu.'; const e = interceptWhy(f, t); if (e) return e; }
  Object.assign(fl, {mis, tk, tid, sx: a.x, sy: a.y, sz: a.z, ex: b.x, ey: b.y || 0, ez: b.z, t: 0, T: d / fleetSpeed(f, fl.ships) * H + 120, hold: false});
  return null;
}

// ================= ARRIVÉES =================
const hum = fid => { const f = F(fid); return !!f && !f.ai && !f.npc; };
const plog = (fid, m, c) => { if (hum(fid)) log(m, c, fid); };
function arrive(fl) {
  const f = F(fl.owner), o = fl.owner;
  if (fl.mis === 'missile') { removeFleet(fl); missileHit(fl); return; }
  if (fl.mis === 'pill') { removeFleet(fl); pillage(fl); return; } // les pillards frappent puis disparaissent
  // des intercepteurs attendent cette flotte à son point d'arrivée : le combat a lieu avant sa mission
  for (const I of G().fleets.filter(x => x.mis === 'int' && x.hold && x.tid === fl.id && Math.hypot(x.ex - fl.ex, x.ez - fl.ez) < 6)) if (interceptFight(I, fl)) return;
  // des vaisseaux en position (en garnison) au point d'arrivée défendent le système contre leurs ennemis
  if (fl.mis !== 'ret') for (const D of G().fleets.filter(x => x.mis === 'pos' && x.hold && x !== fl && atWar(x.owner, fl.owner) && Math.hypot(x.ex - fl.ex, x.ez - fl.ez) < 6)) if (interceptFight(D, fl, true)) return;
  if (fl.mis === 'pos') { fl.hold = true; fl.t = fl.T; plog(o, `Flotte en position${fl.tk === 's' ? ' dans ' + esc(SY(fl.tid).name) : ''} : elle y reste en garnison et défend le système.`, 'info'); return; }
  if (fl.mis === 'int') {
    const t = G().fleets.find(x => x.id === fl.tid);
    if (!t) { plog(o, 'Interception : la cible a disparu. Retour.', 'info'); sendHome(fl); return; }
    if (t.t >= t.T && Math.hypot(t.ex - fl.ex, t.ez - fl.ez) < 6) { interceptFight(fl, t); return; } // déjà sur place (posée, en attente)
    fl.hold = true; fl.t = fl.T; fl.wait = G().t + 6 * H; plog(o, `Interception : votre flotte attend la flotte de ${fn(t.owner)} à son point d’arrivée.`, 'info'); return;
  }
  if (fl.mis === 'sup') {
    const s = SY(fl.tid), e = supCheck(f, s.id, false);
    if (e) { for (const r in STATION.cost) f.res[r] += Math.round(STATION.cost[r] * .8); plog(o, `Station non déployée dans ${esc(s.name)} : ${e} Elle rentre, 80 % du coût est récupéré.`, 'war'); if (shipCount(fl.ships)) sendHome(fl); else removeFleet(fl); return; }
    s.sta = {o, t: G().t, n: STATION.guns, ht: G().t, tax: STATION.tax, ally: false, ships: Object.assign(zero(), fl.ships)}; touchOwnership(); removeFleet(fl);
    plog(o, `Station de supervision déployée dans ${esc(s.name)} : votre zone s’étend. Elle prélève ${Math.round(STATION.tax * 100)} % de la production des colonies étrangères du système${shipCount(s.sta.ships) ? ', et votre escorte y reste en garnison' : ''}.`, 'good');
    for (const pid of s.planets) { const q = P(pid); if (q.owner && q.owner !== o) plog(q.owner, `${fn(o)} a déployé une station de supervision dans ${esc(s.name)} : ${Math.round(STATION.tax * 100)} % de la production de ${esc(q.name)} lui revient désormais.`, 'zone'); }
    witness(fl, `déploie une station de supervision dans ${esc(s.name)}`); return;
  }
  if (fl.mis === 'gar') {
    const s = SY(fl.tid); if (!s.sta || s.sta.o !== o) { plog(o, `Plus de station à renforcer dans ${esc(s.name)}. Retour.`, 'war'); sendHome(fl); return; }
    s.sta.ships = s.sta.ships || zero(); addShips(s.sta.ships, fl.ships); removeFleet(fl); plog(o, `Garnison de la station de ${esc(s.name)} renforcée.`, 'good'); return;
  }
  if (fl.mis === 'atk' && fl.tk === 's') {
    const s = SY(fl.tid); if (staAtkWhy(f, s)) { plog(o, `Assaut annulé sur ${esc(s.name)} : ${staAtkWhy(f, s)}`, 'info'); sendHome(fl); return; }
    stationFight(fl, s); return;
  }
  if (fl.mis === 'mine') witness(fl, `pose une flotte minière sur ${esc(P(fl.tid).name)} pour l’exploiter`);
  else if (fl.mis === 'scout') witness(fl, `sonde ${fl.tk === 'z' ? esc(Z(fl.tid).name) : esc(P(fl.tid).name)}`);
  else if (fl.mis === 'col') witness(fl, `tente de coloniser ${esc(P(fl.tid).name)}`);
  if (fl.mis === 'ret' || fl.mis === 'move') {
    const p = P(fl.tid);
    if (p.owner === f.id) { unload(fl, f, p); if (fl.colon) { p.pop += fl.colon.pop; for (const r in fl.colon.res) f.res[r] += fl.colon.res[r]; } addShips(p.ships, fl.ships); removeFleet(fl); }
    else sendHome(fl);
    return;
  }
  if (fl.mis === 'scout') {
    if (fl.tk === 'z') { Z(fl.tid).sc[f.id] = G().t; plog(o, `Sonde : forces de ${esc(Z(fl.tid).name)} relevées.`, 'info'); }
    else { f.intel[fl.tid] = G().t; plog(o, `Sonde : ${esc(P(fl.tid).name)} observée.`, 'info'); if (P(fl.tid).owner) meet(o, P(fl.tid).owner, 'grâce à votre sonde'); }
    sendHome(fl); return;
  }
  if (fl.mis === 'col') {
    const p = P(fl.tid);
    if (p.owner) { plog(o, `${esc(p.name)} est déjà occupée. Le vaisseau colonial fait demi-tour.`, 'war'); sendHome(fl); return; }
    if (!bioOk(f, p)) { plog(o, `${esc(p.name)} est trop hostile pour vos colons.`, 'war'); sendHome(fl); return; }
    if (owned(f.id).length >= colonyCap(f)) { plog(o, `Limite de colonies atteinte (${colonyCap(f)}). Améliorez l’Administration.`, 'war'); sendHome(fl); return; }
    fl.ships.col--; setOwner(p, f.id); p.pop = fl.colon ? fl.colon.pop : COLONY.pop; p.b = {...COLONY.b}; delete fl.colon; p.q = []; p.wq = []; p.proj = {}; p.pq = null; p.yard = []; p.born = G().t;
    p.ships = Object.assign(zero(), fl.ships); removeFleet(fl);
    if (hum(o)) { log(`Nouvelle colonie fondée : ${esc(p.name)} !`, 'good', o); bus.emit('colony', p, o); }
    return;
  }
  if (fl.mis === 'mine') {
    const p = P(fl.tid);
    if (p.owner) { plog(o, `${esc(p.name)} est occupée : impossible de s'y poser. Retour.`, 'war'); sendHome(fl); return; }
    fl.land = true; fl.t = fl.T; fl.cargo = fl.cargo || {M: 0, C: 0, E: 0, S: 0}; fl.stam = null;
    if (p.type === 'gaz') plog(o, `Flotte en plongée dans les nuages de ${esc(p.name)} : elle récolte des gaz (soute ${fleetCargo(fl.ships)}). Ses sondes fouillent les profondeurs.`, 'good');
    else plog(o, `Flotte posée sur ${esc(p.name)} : l'extraction commence (soute ${fleetCargo(fl.ships)}). Ouvrez la planète pour miner à la main.`, 'good');
    return;
  }
  if (fl.mis === 'pve') { pveFight(fl); return; }
  if (fl.mis === 'raid') { raidArrive(fl); return; }
  if (fl.mis === 'atk') { assault(fl); return; }
  sendHome(fl);
}
function pveFight(fl) {
  const z = Z(fl.tid), f = F(fl.owner), o = fl.owner, g = G();
  if (z.cd > g.t) { plog(o, `${esc(z.name)} a déjà été nettoyé récemment. Retour.`); sendHome(fl); return; }
  if (ZT[z.tier - 1].group) { plog(o, `${esc(z.name)} est une menace commune : il faut un raid à plusieurs.`, 'war'); sendHome(fl); return; }
  z.sc[f.id] = g.t; openBattle(fl, 'z', z.id);
}
// expédition victorieuse : butin de la zone, technologie et artefact éventuels, puis retour
function pveReward(fl, z) {
  const f = F(fl.owner), o = fl.owner, g = G();
  const zt = ZT[z.tier - 1], gain = {};
  for (const k in zt.loot) { gain[k] = Math.round(zt.loot[k] * rnd(.85, 1.25)); f.res[k] += gain[k]; }
  let extra = '';
  if (Math.random() < zt.tech) { const k = pick(Object.keys(TECH)); f.tech[k]++; extra += ` Technologie récupérée : ${TECH[k].n} niveau ${f.tech[k]} !`; }
  if (Math.random() < zt.art) { const free = Object.keys(ARTS).filter(a => !f.arts.includes(a)); if (free.length) { const a = pick(free); f.arts.push(a); if (REP) REP.gain.push(`Artefact découvert : ${ARTS[a].n}.`); plog(o, `Artefact découvert : ${ARTS[a].n}. ${ARTS[a].d}, pour tout votre empire.`, 'art'); } }
  z.cd = g.t + 3 * H * z.tier; f.stats = f.stats || {}; f.stats.pve = (f.stats.pve || 0) + 1;
  if (REP) { REP.loot = gain; if (extra) REP.gain.push(extra.trim()); }
  plog(o, `Victoire à ${esc(z.name)} : +${gain.M} métal, +${gain.E} énergie, +${gain.C} cristaux.${extra}`, extra ? 'gold' : 'good');
  sendHome(fl);
}
// ================= BATAILLES DANS LA DURÉE =================
// Une attaque de planète ouvre une bataille qui se joue manche après manche (BATTLE.round secondes d'univers).
// Le calcul se fait par groupes de vaisseaux (jamais par vaisseau : léger pour le serveur) avec un tirage aléatoire à graine :
// chaque type tire selon sa cadence et sa précision, sur ses cibles préférées, contre l'esquive de la cible ; les dégâts
// s'accumulent sur les vaisseaux entamés. Chaque manche garde le détail des tirs (qui tire sur quoi, touches, pertes)
// pour que les navigateurs la rejouent à l'écran. Les flottes qui arrivent pendant la bataille la rejoignent.
const brng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const battleAt = pid => (G().battles || []).find(b => b.pid === pid && b.kind !== 's' && b.kind !== 'z' && !b.end);
export const battleFor = (kind, id) => (G().battles || []).find(b => !b.end && (kind === 'p' ? b.pid === id && (!b.kind || b.kind === 'p') : kind === 's' ? b.kind === 's' && b.sid === id : b.kind === 'z' && b.zid === id));
export const battlePos = B => B.kind === 'z' ? Z(B.zid) : SY(B.sys);
// pour les vues : la bataille en cours en ce lieu, sinon la dernière terminée (son épilogue se joue encore à l'écran)
export const battleShown = (kind, id) => battleFor(kind, id) || (G().battles || []).filter(b => b.end && (kind === 'p' ? b.pid === id && (!b.kind || b.kind === 'p') : kind === 's' ? b.kind === 's' && b.sid === id : b.kind === 'z' && b.zid === id)).pop() || null;
export const battleOf = id => (G().battles || []).find(b => b.id === id);
export function battleVisible(fid, B) {
  if (!fid || !B) return false; if (B.att === fid || B.def === fid || (B.side || []).includes(fid)) return true;
  if (rel(fid, B.att) === 'alliance' || rel(fid, B.def) === 'alliance') return true;
  return !!zoneAt(fid, battlePos(B), false);
}
const PASS_GAR = 8;
// ce qui défend, selon la cible : planète (vaisseaux, tourelles, bouclier, Défense orbitale), station (batteries, garnison) ou zone PvE (gardiens)
function bCtx(B) {
  if (B.kind === 'z') { const z = Z(B.zid), m = zoneMult(z); return {name: z.name, own: [{ships: z.guards}], turN: () => 0, setTur() {}, tur: {atk: 0, hp: 1}, shield: () => 0, setShield() {}, guns: 0, dm: m, dh: m}; }
  if (B.kind === 's') { const s = SY(B.sid), S_ = s.sta; if (!S_) return null; S_.ships = S_.ships || zero(); const X = F(S_.o);
    return {name: 'la station de ' + s.name, own: [{ships: S_.ships}], turN: () => S_.n || 0, setTur: v => { S_.n = v; }, tur: {atk: STATION.atk, hp: STATION.hp}, shield: () => 0, setShield() {}, guns: 0, dm: atkM(X), dh: hpM(X)}; }
  const p = P(B.pid), FD = F(p.owner);
  return {name: p.name, own: [{ships: p.ships}], turN: () => p.tur || 0, setTur: v => { p.tur = v; }, tur: turretStats(p), shield: () => p.shield || 0, setShield: v => { p.shield = v; }, guns: p.b.def || 0, dm: FD ? atkM(FD) : 1, dh: FD ? hpM(FD) : 1};
}
function bPools(B) {
  const g = G(), c = bCtx(B), s = battlePos(B);
  const A = B.fl.map(id => g.fleets.find(x => x.id === id)).filter(fl => fl && fl.hold && fl.bat === B.id).map(fl => ({ships: fl.ships, fl}));
  const D = (c ? c.own : []).concat(B.def ? g.fleets.filter(x => x.mis === 'pos' && x.hold && !x.bat && Math.hypot(x.ex - s.x, x.ez - s.z) < PASS_GAR && (x.owner === B.def || (rel(x.owner, B.def) === 'alliance' && atWar(x.owner, B.att)))).map(fl => ({ships: fl.ships, fl})) : []);
  return {A, D, c};
}
const bTot = pools => { const t = zero(); for (const q of pools) for (const k of SK) t[k] += q.ships[k] || 0; return t; };
const armed = T => MIL.some(k => (T[k] || 0) > 0);
export const bName = B => B.kind === 'z' ? Z(B.zid).name : B.kind === 's' ? 'la station de ' + SY(B.sid).name : P(B.pid).name;
function openBattle(fl, kind = 'p', tid = fl.tid) {
  const g = G(); g.battles = g.battles || [];
  const cur = battleFor(kind, tid);
  if (cur) { if (cur.att === fl.owner || (rel(cur.att, fl.owner) === 'alliance' && (!cur.def || atWar(fl.owner, cur.def)))) { joinBattle(cur, fl); return; } plog(fl.owner, `Une autre bataille fait déjà rage à ${esc(bName(cur))}. Votre flotte rentre.`, 'war'); sendHome(fl); return; }
  const p = kind === 'p' ? P(tid) : null, s = kind === 's' ? SY(tid) : null, z = kind === 'z' ? Z(tid) : null;
  const B = {id: g.nid++, kind, pid: p ? p.id : null, sid: s ? s.id : null, zid: z ? z.id : null, sys: p ? p.sys : s ? s.id : null, att: fl.owner, def: p ? p.owner : s ? s.sta.o : null, side: [], fl: [], t0: g.t, next: g.t + BATTLE.round * BATTLE.approach, round: 0, phase: 'approach',
    W: {A: {}, D: {}}, hist: [], kills: {A: 0, D: 0}, pow0: 0, dp0: p ? defPower(p) : 0, tur0: p ? p.tur || 0 : s ? s.sta.n || 0 : 0, sh0: p ? p.shield || 0 : 0, seed: (g.nid * 7919 + tid * 104729 + Math.floor(g.t)) >>> 0, thr: {}};
  { const hp = P(fl.home), hs = hp ? SY(hp.sys) : null; if (hs) { B.hx = hs.x; B.hz = hs.z; } } // d'où arrivent les assaillants (pour le spectacle)
  g.battles.push(B); { const P0 = bPools(B); B.s0 = {A: zero(), D: Object.assign(bTot(P0.D), {tur: Math.round(P0.c ? P0.c.turN() : 0)})}; B.loss = {A: {}, D: {}}; }
  joinBattle(B, fl);
  const nm = esc(bName(B));
  plog(fl.owner, kind === 'z' ? `Expédition à ${nm} : vos vaisseaux approchent des gardiens.` : `Bataille de ${nm} : votre flotte encercle sa cible avant de charger.`, 'war');
  if (B.def) { plog(B.def, `${fn(fl.owner)} attaque ${nm} ! La bataille commence : envoyez des renforts.`, 'war'); for (const o of allies(B.def)) plog(o.id, `Votre allié ${fn(B.def)} est attaqué à ${nm} par ${fn(fl.owner)}.`, 'war'); }
  bus.emit('battle', B);
}
function joinBattle(B, fl) {
  fl.hold = true; fl.t = fl.T; fl.bat = B.id; if (!B.fl.includes(fl.id)) B.fl.push(fl.id); if (fl.owner !== B.att && !B.side.includes(fl.owner)) B.side.push(fl.owner);
  B.pow0 += milPow(fl.ships); if (B.s0) addShips(B.s0.A, fl.ships);
  if (B.round) { plog(fl.owner, `Vos renforts rejoignent la bataille de ${esc(bName(B))}.`, 'war'); if (B.def) plog(B.def, `Des renforts ennemis arrivent à ${esc(bName(B))}.`, 'war'); }
}
// une manche : tirs simultanés des deux camps, puis pertes
function bRound(B) {
  const g = G(), FA = F(B.att);
  const {A, D, c} = bPools(B);
  if (!A.length || !c) return bEnd(B, !c ? 'won' : 'gone');
  if (B.phase === 'approach') { B.phase = 'fight'; plog(B.att, `Bataille de ${esc(bName(B))} : la charge commence.`, 'war'); return; }
  B.round++;
  const rnd = brng(B.seed + B.round * 977), gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return (u - 2) * 1.732; };
  const TA = bTot(A), TD = bTot(D), ts = c.tur, gunsLv = c.guns, turN = c.turN();
  const am = atkM(FA), ah = hpM(FA), dm = c.dm, dh = c.dh, sc = BATTLE.scale;
  const ev = [], dmgTo = {A: {}, D: {}}; let shield = c.shield(), shHit = 0;
  const hits = (n, pr) => { if (n <= 0 || pr <= 0) return 0; if (n < 24) { let h = 0; for (let i = 0; i < n; i++) if (rnd() < pr) h++; return h; } return clamp(Math.round(n * pr + gauss() * Math.sqrt(n * pr * (1 - pr))), 0, n); };
  // side : camp qui tire ; T : forces adverses (avec 'tur' pour les tourelles)
  const fire = (side, k, count, prof, dmgShot, T) => {
    const shots = Math.round(count * prof.rate); if (!shots) return;
    const W = []; let tw = 0;
    for (const t of Object.keys(T)) { if (!(T[t] > 0)) continue; const i = prof.pref.indexOf(t), w = T[t] * (i < 0 ? .6 : [4, 2.6, 1.7, 1.2, 1][i] || 1); W.push([t, w]); tw += w; }
    if (!tw) return; let left = shots;
    W.forEach(([t, w], i) => {
      const n = i === W.length - 1 ? left : Math.min(left, Math.floor(shots * w / tw + rnd())); left -= n; if (!n) return;
      // le bouclier de la planète encaisse d'abord les tirs ennemis (les cuirassés le percent ×3)
      if (side === 'A' && shield > 0) { const h = hits(n, prof.acc), d = h * dmgShot * (prof.pierce || 1); shHit += Math.min(shield, d); const over = Math.max(0, d - shield) / (prof.pierce || 1); shield = Math.max(0, shield - d); ev.push([side, k, 'sh', n, h]); if (over > 0) dmgTo.D[t] = (dmgTo.D[t] || 0) + over; return; }
      const pr = prof.acc * (1 - ((COMBAT[t] || {}).eva || 0)), h = hits(n, pr); ev.push([side, k, t, n, h]);
      if (h) dmgTo[side === 'A' ? 'D' : 'A'][t] = (dmgTo[side === 'A' ? 'D' : 'A'][t] || 0) + h * dmgShot;
    });
  };
  const TDt = Object.assign({}, TD, {tur: turN}), TAt = Object.assign({}, TA);
  for (const k of MIL) { if (TA[k]) fire('A', k, TA[k], COMBAT[k], SHIP[k].atk * am * sc / COMBAT[k].rate, TDt); if (TD[k]) fire('D', k, TD[k], COMBAT[k], SHIP[k].atk * dm * sc / COMBAT[k].rate, TAt); }
  if (turN >= 1) fire('D', 'tur', Math.round(turN), COMBAT.tur, ts.atk * dm * sc / COMBAT.tur.rate, TAt);
  if (gunsLv) fire('D', 'def', 1, Object.assign({}, COMBAT.def, {rate: COMBAT.def.rate * gunsLv}), 12.5 * dm * sc, TAt);
  c.setShield(shield);
  // pertes : les dégâts s'ajoutent aux vaisseaux déjà entamés ; les morts se répartissent entre les flottes de chaque camp
  const K = {A: {}, D: {}};
  const apply = (side, pools, T, hm) => {
    for (const t in dmgTo[side]) {
      const hpE = t === 'tur' ? ts.hp * hm * BATTLE.turArmor : SHIP[t].hp * hm, have = t === 'tur' ? Math.round(c.turN()) : T[t]; if (!have) continue;
      const tot = (B.W[side][t] || 0) + dmgTo[side][t], k = Math.min(have, Math.floor(tot / hpE)); B.W[side][t] = k >= have ? 0 : Math.min(hpE * .99, tot - k * hpE);
      if (!k) continue; K[side][t] = k;
      if (t === 'tur') { c.setTur(Math.max(0, c.turN() - k)); continue; }
      let rest = k; const sorted = pools.filter(q => q.ships[t] > 0).sort((a, b) => b.ships[t] - a.ships[t]);
      for (const q of sorted) { const share = Math.min(q.ships[t], Math.max(1, Math.round(k * q.ships[t] / have))); const d = Math.min(share, rest); q.ships[t] -= d; rest -= d; if (rest <= 0) break; }
      for (const q of sorted) { if (rest <= 0) break; const d = Math.min(q.ships[t], rest); q.ships[t] -= d; rest -= d; }
    }
  };
  apply('D', D, TD, dh); apply('A', A, TA, ah);
  if (B.loss) for (const sd of ['A', 'D']) for (const t in K[sd]) B.loss[sd][t] = (B.loss[sd][t] || 0) + K[sd][t];
  for (const sd of ['A', 'D']) for (const t in K[sd]) B.kills[sd] += K[sd][t] * (t === 'tur' ? 15 : (SHIP[t].atk + SHIP[t].hp / 4));
  B.hist.push({r: B.round, t: g.t, ev, K, sh: Math.round(shHit)}); if (B.hist.length > 4) B.hist.shift();
  if (shHit && shield <= 0 && B.sh0 > 0 && !B.shDown) { B.shDown = 1; plog(B.att, `Bataille de ${esc(c.name)} : le bouclier planétaire est tombé !`, 'war'); plog(B.def, `Le bouclier de ${esc(c.name)} est tombé.`, 'war'); }
  for (const q of A) if (!shipCount(q.ships)) { removeFleet(q.fl); }
  for (const q of D) if (q.fl && !shipCount(q.ships)) removeFleet(q.fl);
  // issue
  const left = bPools(B), RA = bTot(left.A), RD = bTot(left.D);
  if (!shipCount(RA)) return bEnd(B, 'lost');
  if (!armed(RD) && !(c.turN() >= 1) && !(c.shield() > 1) && !(c.guns > 0 && B.round < 3)) { B.phase = B.kind === 'z' ? 'loot' : B.kind === 's' ? 'bomb' : 'bomb'; if (B.kind === 'z') plog(B.att, `${esc(c.name)} : les gardiens sont vaincus. La fouille commence.`, 'good'); return; }
  const thrs = left.A.map(q => autoThr(B, q.fl.owner)).filter(x => x != null);
  if (thrs.length && milPow(RA) < B.pow0 * (1 - Math.min(...thrs))) return bEnd(B, 'retreat');
  if (B.round >= BATTLE.maxRounds) return bEnd(B, 'stall');
}
// rapport de bataille : forces engagées, pertes, butin ; gardé par chaque empire humain concerné (15 derniers)
let REP = null;
// repli automatique : débloqué par l'Arsenal ; aucun seuil par défaut, c'est le joueur qui le choisit (les IA, elles, se replient à 70 %)
export const canAutoRetreat = fid => owned(fid).some(p => (p.b.ars || 0) >= BATTLE.retreatLv);
function autoThr(B, o) {
  const f = F(o); if (!f || !canAutoRetreat(o)) return null;
  const v = B.thr[o] != null ? B.thr[o] : f.retreat; if (v == null) return f.ai ? BATTLE.retreat : null;
  return v > 0 ? v : null;
}
function bEnd(B, how) {
  const g = G(), rep = {id: B.id, t0: B.t0, t: g.t, kind: B.kind || 'p', name: bName(B), loc: B.kind === 'z' ? {k: 'z', id: B.zid} : B.kind === 's' ? {k: 's', id: B.sid} : {k: 'p', id: B.pid},
    att: B.att, def: B.def, side: [...(B.side || [])], how, rounds: B.round, A0: B.s0 ? B.s0.A : null, D0: B.s0 ? B.s0.D : null, LA: B.loss ? B.loss.A : {}, LD: B.loss ? B.loss.D : {},
    sh0: B.sh0 || 0, home: B.kind !== 'z' && B.kind !== 's' && !!B.def, loot: null, gain: [], story: []};
  REP = rep; try { bEnd0(B, how); } finally { REP = null; }
  for (const fid of new Set([B.att, B.def, ...(B.side || [])])) {
    const f = fid && F(fid); if (!f || !hum(fid)) continue;
    (f.reps = f.reps || []).unshift(rep); if (f.reps.length > 15) f.reps.length = 15;
    if (f.log && f.log[0] && g.t - f.log[0].t < 1) f.log[0].rep = rep.id; // la dernière ligne du journal ouvre le rapport
  }
}
function bEnd0(B, how) {
  if (B.kind === 'z' || B.kind === 's') return bEndOther(B, how);
  const g = G(), p = P(B.pid), o = B.att, victim = B.def, {A} = bPools(B);
  B.end = g.t; B.how = how; B.phase = 'end';
  for (const q of A) { q.fl.bat = null; q.fl.hold = false; q.fl.batEnd = g.t; q.fl.lastBat = B.id; }
  if (B.round > 0 && p.owner === victim) warDamage(p, B.pow0 * atkM(F(o)), B.dp0, victim, B.tur0 - (p.tur || 0));
  if (how === 'won') {
    const [lead, ...rest] = A.map(q => q.fl); if (!lead) return;
    for (const fl of rest) { if (fl.owner === lead.owner) { addShips(lead.ships, fl.ships); removeFleet(fl); } else sendHome(fl); }
    plog(o, `Bataille de ${esc(p.name)} gagnée en ${B.round} manches.`, 'good');
    assaultWon(lead, B); return;
  }
  for (const q of A) sendHome(q.fl);
  if (how === 'lost') { plog(o, `Bataille de ${esc(p.name)} perdue : votre flotte est anéantie.`, 'war'); plog(victim, `Victoire à ${esc(p.name)} : la flotte de ${fn(o)} est anéantie.`, 'good'); stat(victim, 'repel'); }
  else if (how === 'retreat') { plog(o, `Bataille de ${esc(p.name)} : trop de pertes, votre flotte se replie.`, 'war'); plog(victim, `${fn(o)} se replie de ${esc(p.name)}.`, 'good'); stat(victim, 'repel'); }
  else if (how === 'stall' || how === 'order') { plog(o, `Bataille de ${esc(p.name)} : votre flotte rompt le combat et rentre.`, 'war'); plog(victim, `${fn(o)} renonce à prendre ${esc(p.name)}.`, 'good'); }
  if (p.pop < .05 && p.owner) devastate(p, o);
}
// fin d'une bataille de station ou d'expédition PvE
const FOUILLE = ['Vos sondes balaient les épaves à la recherche de soutes intactes…', 'Une cargaison scellée est hissée à bord.', 'Des relevés étranges guident l’équipe vers un compartiment caché…', 'Les derniers conteneurs sont chargés : retour vers la base.'];
function bEndOther(B, how) {
  const g = G(), o = B.att, {A} = bPools(B), nm = esc(bName(B));
  B.end = g.t; B.how = how; B.phase = 'end';
  for (const q of A) { q.fl.bat = null; q.fl.hold = false; q.fl.batEnd = g.t; q.fl.lastBat = B.id; }
  if (B.kind === 's') {
    const s = SY(B.sid), X = B.def;
    if (how === 'won' && s.sta) { if (REP) REP.gain.push(`Station détruite : ${s.name} est libre pour la vôtre.`); delete s.sta; touchOwnership(); plog(o, `Station de supervision de ${fn(X)} détruite dans ${esc(s.name)} : le système est libre, envoyez-y la vôtre.`, 'good'); plog(X, `Votre station de supervision de ${esc(s.name)} a été détruite par ${fn(o)} !`, 'war'); }
    else if (how === 'lost') { plog(o, `Votre flotte est anéantie devant ${nm}.`, 'war'); plog(X, `Votre station de ${esc(s.name)} repousse un assaut de ${fn(o)}.`, 'good'); }
    else if (how !== 'won') { plog(o, `${nm} tient bon. Votre flotte se replie.`, 'war'); plog(X, `Votre station de ${esc(s.name)} repousse un assaut de ${fn(o)}.`, 'good'); }
    for (const q of A) sendHome(q.fl); return;
  }
  const z = Z(B.zid);
  if (how === 'won') { if (REP) REP.story = FOUILLE.slice(); const [lead, ...rest] = A.map(q => q.fl); for (const fl of rest) { addShips(lead.ships, fl.ships); removeFleet(fl); } if (lead) pveReward(lead, z); return; }
  if (how === 'lost') plog(o, `Désastre à ${nm} : votre flotte est anéantie.`, 'war');
  else plog(o, `${nm} résiste. Votre flotte se replie avec ses survivants.`, 'war');
  for (const q of A) sendHome(q.fl);
}
// banc d'essai (page labo) : une flotte apparaît directement sur la cible et ouvre la bataille
export function labBattle(owner, kind, tid, ships) {
  const g = G(), b = tgtPos(kind, tid);
  const fl = {id: g.nid++, owner, ships: Object.assign(zero(), ships), home: F(owner).capital, mis: kind === 'z' ? 'pve' : 'atk', tk: kind, tid, sx: b.x, sy: b.y || 0, sz: b.z, ex: b.x, ey: b.y || 0, ez: b.z, t: 1, T: 1, lab: 1};
  g.fleets.push(fl); openBattle(fl, kind, tid);
  const B = battleFor(kind, tid); if (B) B.lab = 1; return B;
}
export function labClear() {
  const g = G(), gone = new Set((g.battles || []).filter(B => B.lab).map(B => B.id));
  g.battles = (g.battles || []).filter(B => !B.lab); g.fleets = g.fleets.filter(fl => !fl.lab);
  for (const fl of g.fleets) if (gone.has(fl.bat)) { fl.bat = null; fl.hold = false; sendHome(fl); }
}
function stepBattles() {
  const g = G(); if (!g.battles || !g.battles.length) return;
  for (const B of g.battles) {
    let n = 0; while (!B.end && g.t >= B.next && n++ < 200) {
      B.next += BATTLE.round;
      if (B.phase === 'bomb') { B.bombN = (B.bombN || 0) + 1; if (B.bombN > BATTLE.bomb) { bEnd(B, 'won'); break; } continue; }
      if (B.phase === 'loot') { B.lootN = (B.lootN || 0) + 1; if (B.lootN <= FOUILLE.length) plog(B.att, `${esc(bName(B))} : ${FOUILLE[B.lootN - 1]}`, 'info'); if (B.lootN >= FOUILLE.length) { bEnd(B, 'won'); break; } continue; }
      bRound(B);
    }
  }
  g.battles = g.battles.filter(B => !B.end || g.t - B.end < 300);
}
function assault(fl) {
  const p = P(fl.tid), f = F(fl.owner), o = fl.owner;
  if (!p.owner || p.owner === f.id || !atWar(f.id, p.owner)) { plog(o, `Assaut annulé sur ${esc(p.name)} : cible non hostile.`); sendHome(fl); return; }
  openBattle(fl);
}
// la bataille est gagnée en orbite : bombardement final, puis pillage de la capitale ou conquête
function assaultWon(fl, B) {
  const p = P(fl.tid), f = F(fl.owner), o = fl.owner, g = G(), X = F(p.owner), victim = p.owner;
  if (p.pop < .05) { devastate(p, o); sendHome(fl); return; }
  if (X.capital === p.id) {
    // une capitale se pille (une fois toutes les 12 h) ; entre deux pillages, on ne fait que la bombarder
    if (!p.raidT || g.t - p.raidT >= 12 * H) {
      p.raidT = g.t; const lt = {}; for (const k of ['M', 'E', 'C']) { const x = X.res[k] * .12; X.res[k] -= x; f.res[k] += x; lt[k] = Math.round(x); } if (REP) { REP.loot = lt; REP.gain.push('Pillage de la capitale : 12 % de ses stocks.'); }
      if (p.b.def) p.b.def--;
      plog(o, `Raid réussi sur la capitale ${esc(p.name)} : 12 % de ses stocks pillés.`, 'good'); plog(victim, `${fn(o)} pille votre capitale ${esc(p.name)} !`, 'war');
    } else {
      const d = p.pop * .1; p.pop -= d; p.vit = Math.max(0, p.vit - 4);
      if (REP) REP.gain.push('Rien à piller : la capitale a été bombardée (−10 % d’habitants).');       plog(o, `${esc(p.name)} n’a plus rien à piller : la capitale est bombardée.`, 'war'); plog(victim, `${fn(o)} bombarde votre capitale ${esc(p.name)}.`, 'war');
      if (p.pop < .05) { devastate(p, o); }
    }
    sendHome(fl); return;
  }
  setOwner(p, f.id); p.pop *= .5; for (const k in p.b) { p.b[k]--; if (p.b[k] <= 0) delete p.b[k]; }
  p.q = []; p.wq = []; p.pq = null; p.yard = []; p.ships = Object.assign(zero(), fl.ships); removeFleet(fl);
  if (REP) REP.gain.push(`${p.name} est conquise : elle rejoint votre empire.`);   plog(o, `${esc(p.name)} est conquise !`, 'good'); plog(victim, `${esc(p.name)} est tombée aux mains de ${fn(f.id)} !`, 'war');
  log(`${fn(f.id)} s’empare de ${esc(p.name)}, prise à ${fn(victim)}.`);
  X.att[f.id] = (X.att[f.id] || 0) - 25; stat(f.id, 'conq');
  if (!owned(victim).length) exile(X);
}
// chaque assaut tue une partie de la population et irradie la planète, quelle qu'en soit l'issue
const stat = (fid, k, n = 1) => { const f = F(fid); if (!f) return; f.stats = f.stats || {}; f.stats[k] = (f.stats[k] || 0) + n; };
function warDamage(p, pow, dp, victim, turLost) {
  const k = clamp(pow / (pow + dp + 80), .08, .92), dead = p.pop * (.02 + .12 * k), rad = 2 + 10 * k;
  p.pop = Math.max(0, p.pop - dead); p.vit = Math.max(0, p.vit - rad); p.warT = G().t;
  plog(victim, `${esc(p.name)} sous les bombes : ${dead >= .1 ? dead.toFixed(1) + ' M' : Math.round(dead * 1000) + ' k'} morts, retombées radioactives (−${Math.round(rad)} % d’écosystème)${turLost > 0 ? `, ${turLost} tourelle${turLost > 1 ? 's' : ''} détruite${turLost > 1 ? 's' : ''}` : ''}.`, 'war');
}
// une planète vidée de ses habitants est dévastée : plus rien n'y vit, elle se régénère lentement
function devastate(p, by) {
  const X = p.owner, name = esc(p.name);
  setOwner(p, null); p.b = {}; p.q = []; p.wq = []; p.pq = null; p.yard = []; p.ships = zero(); p.pop = 0; p.vit = Math.min(p.vit, 8); p.tur = 0; p.turL = 0; p.tq = null; p.tup = null; p.shield = 0; p.devT = G().t;
  log(`${name} est dévastée par ${F(by) ? fn(by) : esc(by)} : plus rien n’y vit.`, 'war');
  plog(X, `${name} est dévastée : votre peuple y a péri.`, 'war');
  const XF = F(X); if (XF.capital === p.id) { const rest = owned(X).sort((a, b) => b.pop - a.pop); XF.capital = rest.length ? rest[0].id : null; if (rest.length) plog(X, `Le gouvernement se replie sur ${esc(rest[0].name)}.`, 'war'); }
  if (!owned(X).length) exile(XF);
}
function exile(X) {
  X.capital = null; X.vassalOf = null;
  // la civilisation s'éteint : elle sort de la partie (on peut en fonder une nouvelle tant qu'il reste un monde vierge)
  if (hum(X.id)) { X.joined = false; X.exile = true; X.dead = true; X.deadT = G().t; log('Votre dernier monde est tombé. Votre civilisation s’est éteinte.', 'crisis', X.id); bus.emit('exile', X.id); }
  else { X.joined = false; X.dead = true; X.st = worldOpen() ? G().t + 12 * H : 1e15; X.home = null; }
  log(`La civilisation de ${fn(X.id)} s’est éteinte.`, 'war');
}

// ================= DIPLOMATIE =================
export function rel(a, b) { if (a === b) return 'self'; const A = F(a), B = F(b); if (A.npc || B.npc) return 'guerre'; return A.rel[b] || 'paix'; }
export const atWar = (a, b) => a !== b && rel(a, b) === 'guerre';
export function setRel(a, b, v) { F(a).rel[b] = v; F(b).rel[a] = v; const t = G().t; if (v === 'guerre') F(a).warT[b] = F(b).warT[a] = t; else F(a).peaceT[b] = F(b).peaceT[a] = t; }
// protection des nouveaux arrivants : 36 h d'univers, allongée pour qui arrive tard (+1 h par tranche de 24 h déjà écoulées, jusqu'à 7 jours au total).
// Elle s'arrête plus tôt si l'empire attaque quelqu'un ou dépasse 5 planètes.
export const protDur = f => (f && f.protD) || 36 * H;
export const protLeft = fid => { const f = F(fid); return protectedF(fid) ? protDur(f) - (G().t - (f.joinT || 0)) : 0; };
export function protectedF(fid) { const g = G(), f = F(fid); return !!f && hum(fid) && f.joined && !f.aggressor && g.t - (f.joinT || 0) < protDur(f) && owned(fid).length < 6; }
// ---------- rencontres : on ne connaît un empire qu'après l'avoir croisé ----------
// De loin, on ne voit que son nom, son emblème et sa zone de supervision. On le rencontre quand une de nos flottes (une sonde suffit)
// entre dans sa zone, quand une des siennes entre dans la nôtre, ou quand nos territoires se touchent. Les alliés et les liens de tutelle valent rencontre.
export function metF(a, b) {
  if (a === b) return true; const A = F(a), B = F(b); if (!A || !B || A.npc || B.npc) return true;
  return !!(A.met && A.met[b]) || rel(a, b) === 'alliance' || A.vassalOf === b || B.vassalOf === a;
}
export const unmetWhy = (a, b) => metF(a, b) ? null : `Vous n’avez pas encore rencontré ${F(b).name} : envoyez une sonde ou une flotte dans sa zone de supervision.`;
export function meet(a, b, how) {
  const A = F(a), B = F(b); if (a === b || !A || !B || A.npc || B.npc || !A.joined || !B.joined) return;
  A.met = A.met || {}; B.met = B.met || {}; const t = G().t, na = !A.met[b], nb = !B.met[a]; if (!na && !nb) return;
  A.met[b] = A.met[b] || t; B.met[a] = B.met[a] || t;
  if (na) plog(a, `Premier contact : vous rencontrez ${fn(b)}${how ? ' ' + how : ''}. Son empire vous est désormais connu.`, 'zone');
  if (nb) plog(b, `Premier contact : ${fn(a)} croise votre route${how ? ' ' + how.replace('dans sa zone', 'dans votre zone').replace('nos territoires', 'vos territoires') : ''}.`, 'zone');
}
const ZONE_R = 42;
function contactCheck() {
  const g = G(), fs = majors().filter(f => f.joined && owned(f.id).length);
  if (!g.metV) { for (const a of fs) for (const b of fs) if (a !== b) { a.met = a.met || {}; a.met[b.id] = a.met[b.id] || g.t; } g.metV = 1; return; } // anciennes parties : tout le monde se connaît déjà
  if ((g.metT || 0) > g.t) return; g.metT = g.t + 600;
  const sup = g.systems.map(s => supOf(s));
  // une flotte dans la zone d'un autre empire
  for (const fl of g.fleets) { const o = F(fl.owner); if (!o || o.npc) continue; const p = fleetPos(fl); let bs = null, bd = ZONE_R;
    for (let i = 0; i < g.systems.length; i++) { if (!sup[i] || sup[i] === fl.owner) continue; const s = g.systems[i], d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; bs = i; } }
    if (bs != null) meet(fl.owner, sup[bs], fl.mis === 'scout' ? 'grâce à votre sonde, dans sa zone de supervision' : 'dans sa zone de supervision'); }
  // des territoires qui se touchent
  for (let i = 0; i < g.systems.length; i++) if (sup[i]) for (let j = i + 1; j < g.systems.length; j++) if (sup[j] && sup[j] !== sup[i]) { const a = g.systems[i], b = g.systems[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < 2 * ZONE_R + 6) meet(sup[i], sup[j], 'là où nos territoires se touchent'); }
}
export const protectedMe = () => protectedF('me');
export function declareWar(a, b) {
  if (atWar(a, b)) return;
  if (hum(a)) F(a).aggressor = true;
  const A = F(a), B = F(b);
  if (A.vassalOf === b) A.vassalOf = null; if (B.vassalOf === a) B.vassalOf = null;
  setRel(a, b, 'guerre'); B.att[a] = (B.att[a] || 0) - 40;
  log(`${fn(a)} déclare la guerre à ${fn(b)}.`, 'info'); plog(b, `${fn(a)} vous déclare la guerre !`, 'war');
  if (B.vassalOf && B.vassalOf !== a && !atWar(B.vassalOf, a)) { setRel(B.vassalOf, a, 'guerre'); log(`${fn(B.vassalOf)} défend son protectorat ${fn(b)}.`); plog(a, `${fn(B.vassalOf)} entre en guerre pour défendre ${fn(b)}.`, 'war'); }
  for (const c of majors()) {
    if (c.id === a || c.id === b || !c.joined) continue;
    if (c.ai && rel(c.id, b) === 'alliance' && !atWar(c.id, a) && Math.random() < .6) { setRel(c.id, a, 'guerre'); log(`${fn(c.id)} honore son alliance et entre en guerre contre ${fn(a)}.`); plog(a, `${fn(c.id)} vous déclare la guerre pour soutenir son allié.`, 'war'); }
    c.att[a] = (c.att[a] || 0) + (atWar(c.id, b) ? 8 : -5);
  }
}
export function vassalize(v, s) {
  const V = F(v); V.vassalOf = s; V.trib = VASSAL.tax; V.vassT = G().t; setRel(v, s, 'paix');
  // toute attaque du protecteur contre son nouveau protectorat cesse : ses flottes rentrent
  for (const fl of [...G().fleets]) if (fl.owner === s && ['atk', 'int'].includes(fl.mis) && ((fl.tk === 'p' && P(fl.tid).owner === v) || (fl.tk === 's' && SY(fl.tid).sta && SY(fl.tid).sta.o === v) || (fl.tk === 'f' && (G().fleets.find(x => x.id === fl.tid) || {}).owner === v))) { fl.hold = false; sendHome(fl); }
}
export const rebelWait = f => Math.max(0, (f.vassT ?? -1e12) + VASSAL.rebelWait * (G().speed || 1) - G().t);
// le protecteur fixe le tribut de son protectorat (comme les règles d'une station)
export function vassalTax(f, vid, tax) {
  const V = F(vid); if (!V || V.vassalOf !== f.id) return 'Ce n’est pas votre protectorat.';
  if (!STATION.taxLv.includes(+tax)) return 'Taux invalide'; V.trib = +tax;
  plog(vid, `${fn(f.id)} fixe votre tribut à ${Math.round(V.trib * 100)} % de votre production.`, 'zone'); return null;
}
export function powerOf(fid) { const f = F(fid); let m = 0; for (const p of owned(fid)) m += milPow(p.ships); for (const fl of G().fleets) if (fl.owner === fid) m += milPow(fl.ships); const r = f.rate; return m + owned(fid).length * 40 + (r.M + r.E + r.C) / 20; }
export function milOf(fid) { let m = 0; for (const p of owned(fid)) m += milPow(p.ships); for (const fl of G().fleets) if (fl.owner === fid) m += milPow(fl.ships); return m; }
export function score(fid) {
  const f = F(fid), pl = owned(fid), pop = pl.reduce((a, p) => a + p.pop, 0), tech = Object.values(f.tech).reduce((a, b) => a + b, 0);
  return Math.round(pl.length * 120 + pop * 15 + tech * 60 + milOf(fid) / 8 + f.arts.length * 200);
}
export function neighbors(fid, dist = 130) {
  const mine = owned(fid).map(p => SY(p.sys)), out = new Set();
  for (const p of G().planets) if (p.owner && p.owner !== fid && !F(p.owner).npc) { const s = SY(p.sys); if (mine.some(m => d3(m, s) < dist)) out.add(p.owner); }
  return [...out];
}
// ---------- propositions entre empires (acceptées ou refusées par le joueur visé) ----------
export const OFFER = {
  grace: (o, F_) => ({title: `${F_.name} demande grâce`, text: `Acculé, ${F_.name} propose de devenir votre protectorat et de vous verser une part de sa production.`, yes: 'Accepter le protectorat', no: 'Continuer la guerre'}),
  submit: (o, F_) => ({title: `${F_.name} exige votre soumission`, text: `Devenez son protectorat : la guerre cesse, mais vous lui versez ${Math.round(VASSAL.tax * 100)} % de votre production. Vous pourrez vous rebeller plus tard.`, yes: 'Se soumettre', no: 'Refuser'}),
  peace: (o, F_) => ({title: `${F_.name} propose la paix`, text: 'Un traité de paix vous est proposé.', yes: 'Signer la paix', no: 'Refuser'}),
  ally: (o, F_) => ({title: `${F_.name} propose une alliance`, text: 'Une alliance de défense mutuelle vous est proposée : ses alliés entreront en guerre à vos côtés.', yes: 'Conclure l’alliance', no: 'Décliner'})
};
export function addOffer(to, type, from) {
  const T = F(to); T.offers = T.offers || [];
  if (T.offers.some(x => x.type === type && x.from === from)) return;
  T.offers.push({id: G().nid++, t: G().t, type, from});
}
export function answerOffer(fid, id, ok) {
  const f = F(fid), i = (f.offers || []).findIndex(o => o.id === id); if (i < 0) return 'Cette proposition a expiré.';
  const o = f.offers.splice(i, 1)[0], X = F(o.from);
  if (!ok) { X.att[fid] = (X.att[fid] || 0) - 5; plog(o.from, `${fn(fid)} refuse votre proposition.`, 'war'); return null; }
  if (o.type === 'grace') { vassalize(o.from, fid); log(`${fn(o.from)} passe sous la tutelle de ${fn(fid)}.`); }
  else if (o.type === 'submit') { vassalize(fid, o.from); log(`${fn(fid)} passe sous la tutelle de ${fn(o.from)}.`); }
  else if (o.type === 'peace') { setRel(fid, o.from, 'paix'); log(`${fn(fid)} et ${fn(o.from)} signent la paix.`); }
  else if (o.type === 'ally') { setRel(fid, o.from, 'alliance'); log(`${fn(fid)} et ${fn(o.from)} concluent une alliance.`); }
  plog(o.from, `${fn(fid)} accepte votre proposition.`, 'good');
  return null;
}
// a = l'empire qui agit, fid = l'empire visé. Renvoie un message à afficher (ou null).
export const DIPLO = {
  war(a, fid) { if (!metF(a, fid)) return unmetWhy(a, fid); if (protectedF(fid)) return `${F(fid).name} est encore sous protection des nouveaux arrivants.`; declareWar(a, fid); return null; },
  peace(a, fid) {
    const X = F(fid), g = G();
    if (hum(fid)) { addOffer(fid, 'peace', a); return 'Proposition de paix envoyée.'; }
    if ((milOf(fid) < milOf(a) * 1.2 || g.t - (X.warT[a] || 0) > 8 * H) && (X.att[a] || 0) > -70) { setRel(a, fid, 'paix'); X.att[a] += 10; log(`${fn(a)} et ${fn(fid)} signent la paix.`); return null; }
    X.att[a] = (X.att[a] || 0) - 3; return `${X.name} rejette la paix.`;
  },
  ally(a, fid) {
    const X = F(fid);
    if (hum(fid)) { addOffer(fid, 'ally', a); return 'Proposition d’alliance envoyée.'; }
    if ((X.att[a] || 0) >= 40) { setRel(a, fid, 'alliance'); log(`${fn(a)} et ${fn(fid)} concluent une alliance.`); return null; }
    return `${X.name} ne vous fait pas assez confiance (${Math.round(X.att[a] || 0)} / 40).`;
  },
  gift(a, fid) { const A = F(a), c = {M: 500, E: 500}; if (!canPay(A, c)) return 'Ressources insuffisantes'; pay(A, c); const X = F(fid); X.res.M += 500; X.res.E += 500; X.att[a] = Math.min(100, (X.att[a] || 0) + 10); plog(fid, `${fn(a)} vous offre 500 métal et 500 énergie.`, 'good'); return `Cadeau envoyé à ${X.name}.`; },
  unally(a, fid) { setRel(a, fid, 'paix'); F(fid).att[a] = (F(fid).att[a] || 0) - 20; log(`${fn(a)} rompt son alliance avec ${fn(fid)}.`); return null; },
  demand(a, fid) {
    if (hum(fid)) { addOffer(fid, 'submit', a); return 'Ultimatum envoyé.'; }
    if (powerOf(fid) < powerOf(a) * .45) { vassalize(fid, a); log(`${fn(fid)} passe sous la tutelle de ${fn(a)}.`); return null; }
    F(fid).att[a] = (F(fid).att[a] || 0) - 5; return `${F(fid).name} refuse de se soumettre.`;
  },
  free(a, fid) { if (F(fid).vassalOf !== a) return null; F(fid).vassalOf = null; F(fid).att[a] = (F(fid).att[a] || 0) + 25; log(`${fn(fid)} sort de la tutelle de ${fn(a)}.`); return null; },
  rebel(a) { const A = F(a), s = A.vassalOf; if (!s) return null; const w = rebelWait(A); if (w > 0) return `Trop tôt pour se rebeller : encore ${dur(w / (G().speed || 1))}.`; A.vassalOf = null; setRel(a, s, 'guerre'); A.rebelUntil = G().t + VASSAL.boost * (G().speed || 1); plog(a, `${VASSAL.rage} ! Vos flottes ont une attaque et une défense ×${VASSAL.boostK} pendant ${Math.round(VASSAL.boost / 60)} minutes : reprenez vos systèmes.`, 'good'); log(`${fn(a)} se rebelle contre ${fn(s)} !`); plog(s, `${fn(a)} se rebelle contre votre autorité !`, 'war'); return null; }
};

// ================= IA =================
function pickBuild(f, p) {
  const Lv = k => p.b[k] || 0, cap = p.id === f.capital, {eff} = planetRates(p), pm = popMax(p), warring = majors().some(o => atWar(f.id, o.id));
  const w = [];
  if (p.pop > pm * .8) w.push(['hab', 9]);
  if ((p.fed ?? 2) < 1.25 || foodOf(p) < pm) w.push(['farm', 9.5]);
  w.push(['rec', 8 - Lv('rec') * .8]);
  if (Lv('farm') >= 2 && (p.fed ?? 2) < 1.1) w.push(['eco', 7]);
  if (ecoLoad(p).tot > ecoCap(p) * .85 || p.vit < 75) w.push(['eco', 9.5 - Lv('eco') * .2]);
  w.push(['mine', 6 - Lv('mine') * .32]);
  w.push(['cen', 5.6 - Lv('cen') * .32 + (f.rate.E < f.rate.M * .6 ? 3 : 0) - (f.res.E > f.res.M * 2.5 + 500 ? 4 : 0)]);
  if (Lv('mine') >= 2) w.push(['raf', 5.2 - Lv('raf') * .36 + (f.res.C < 120 ? 1.5 : 0)]);
  if (cap) {
    w.push(['lab', 4.6 - Lv('lab') * .55 + (f.doc === 'sci' ? 1 : 0)]);
    if (Lv('lab')) w.push(['pro', 4.8 - Lv('pro') * .8 + (f.doc === 'exp' ? 1 : 0)]);
    if (Lv('mine') >= 2) w.push(['cha', (f.tech.pro >= 1 && !Lv('cha') ? 9 : 4.4) - Lv('cha') * .9]);
    if (Lv('lab') >= 2) { w.push(['ars', 3 - Lv('ars') * .7 + (f.doc === 'mil' ? 1.5 : 0)]); w.push(['gov', 3.2 - Lv('gov') * 1.1 + (owned(f.id).length >= colonyCap(f) - 1 ? 1.5 : 0)]); }
    if (Lv('ars')) w.push(['def', 1.4 - Lv('def') * .6 + (warring ? 2 : 0)]);
  } else {
    if (Lv('mine') >= 3 && !Lv('cha') && owned(f.id).length >= 3) w.push(['cha', 2]);
    if (Lv('ars') || Lv('cha')) w.push(['def', 1 - Lv('def') * .6 + (warring ? 1.5 : 0)]);
  }
  w.sort((a, b) => b[1] - a[1]);
  for (const [k] of w.slice(0, 3)) if (!p.q.some(q => q.k === k) && !(p.wq || []).includes(k) && !bReq(p, k) && !startBuild(f, p, k)) return;
}
function pickResearch(f) {
  const cap = owned(f.id).length >= colonyCap(f) - 1;
  const base = {pro: 3.2, ind: 3, bio: 2.4, adm: cap ? 4 : 2, arm: f.doc === 'mil' ? 3 : 1.8, bli: f.doc === 'mil' ? 2.6 : 1.6, log: 3.4};
  if (f.doc === 'exp') base.pro += 1; if (f.doc === 'sci') base.ind += .5;
  const c = Object.keys(TECH).filter(k => techCap(f, k) > f.tech[k]).map(k => [k, (f.tech.pro < 1 && k === 'pro' ? 99 : base[k]) - f.tech[k] * .7]).sort((a, b) => b[1] - a[1]);
  if (c[0]) startResearch(f, c[0][0]);
}
export function colonTargets(f, fromPid) {
  const a = SY(P(fromPid).sys), R = range(f, P(fromPid)), g = G();
  return g.planets.filter(p => !p.owner && bioOk(f, p) && d3(a, SY(p.sys)) <= R && !g.fleets.some(fl => fl.mis === 'col' && fl.tid === p.id))
    .map(p => [p, PT[p.type].hab * p.size + PT[p.type].rich.M + PT[p.type].rich.C - d3(a, SY(p.sys)) / 60]).sort((x, y) => y[1] - x[1]).map(x => x[0]);
}
function aiThink(f) {
  const g = G();
  if (!f.joined) {
    if (g.t < f.st) return;
    let home = f.home != null && startOk(f.home) ? f.home : null;
    if (home == null) { const c = g.planets.filter(p => startOk(p.id) && ['jar', 'ter', 'oce'].includes(p.type) && !SY(p.sys).owner && SY(p.sys).r > 150); if (!c.length) { f.st = g.t + 6 * H; return; } home = pick(c).id; }
    if (f.dead) { const n = newFaction(f.id, f.name, f.color, true, f.doc); for (const k of ['tech', 'arts', 'rq', 'res', 'vassalOf']) f[k] = n[k]; f.dead = false; log(`Une nouvelle civilisation, ${fn(f.id)}, renaît de ses cendres.`, 'info'); }
    startEmpire(f, home); return;
  }
  const mine = owned(f.id); if (!mine.length) return;
  if (f.capital == null || P(f.capital).owner !== f.id) f.capital = mine[0].id;
  let cap = P(f.capital);
  if (cap.vit < 20 && mine.length > 1) { const alt = mine.filter(p => p.vit > 50 && p.pop > 2).sort((a, b) => b.pop - a.pop)[0]; if (alt && !moveCapital(f, alt.id)) cap = alt; }
  const yards0 = mine.filter(p => p.b.cha);
  const colInProg = g.fleets.filter(fl => fl.owner === f.id && fl.mis === 'col').length + mine.reduce((a, p) => a + (p.ships.col || 0) + p.yard.filter(y => y.k === 'col').length, 0);
  const wantCol = f.tech.pro >= 1 && yards0.length && !colInProg && mine.length < colonyCap(f) && colonTargets(f, yards0[0].id).length;
  const saving = wantCol && !canPay(f, shipCost(f, yards0[0], 'col'));
  if (!saving) for (const p of mine) for (let n = 0; n < 3 && p.q.length + (p.wq || []).length < qSlots(p) + waitCap(f); n++) { const c0 = p.q.length + (p.wq || []).length; pickBuild(f, p); if (p.q.length + (p.wq || []).length === c0) break; }
  if (!f.rq && !saving) pickResearch(f);
  if (cap.b.lab >= 4 && !cap.pq && Math.random() < .2) { for (const k of (cap.vit < 80 ? ['recy', 'bios'] : []).concat(['plan', 'recy', 'deep', 'grid', 'univ', 'lens', 'arc', 'nexus', 'bastion', 'ark', 'gate'])) if (!cap.proj[k] && !projReq(cap, k) && !startProj(f, cap, k)) break; }
  const yards = mine.filter(p => p.b.cha);
  // colonisation
  if (f.tech.pro >= 1 && yards.length) {
    if (wantCol) queueShips(f, yards[0], 'col', 1);
    for (const p of mine) if (p.ships.col > 0) { const t = colonTargets(f, p.id)[0]; if (t) launch(f, p.id, 'p', t.id, {col: 1}, 'col'); }
  }
  aiAnswer(f);
  // projets d'alliance : l'IA verse une part de ses surplus
  for (const o of majors()) if (o.id !== f.id && rel(f.id, o.id) === 'alliance' && f.res.M > 4000 && Math.random() < .3) {
    const k = allyProj(f.id, o.id).route && allyProj(f.id, o.id).route.done ? 'accel' : 'route', give = {};
    for (const r of ['M', 'E', 'C']) give[r] = Math.floor(Math.max(0, f.res[r] - 2500) * .25);
    allyContrib(f, o.id, k, give); break;
  }
  // tourelles : l'IA protège ses mondes peuplés quand elle est en guerre ou qu'elle a de quoi faire
  const atWarAny = majors().some(o => o.id !== f.id && atWar(f.id, o.id));
  for (const p of mine) if (!saving && (atWarAny || f.res.M > 2500) && p.pop > 1 && (p.tur || 0) + (p.tq ? p.tq.n : 0) < TUR.max(p) && Math.random() < .5) {
    if (!buildTurrets(f, p, 1) && Math.random() < .3) upgradeTurrets(f, p);
  }
  // raids communs : l'IA se joint aux raids ouverts (si elle n'est pas en guerre contre l'organisateur) et en lance contre les menaces
  { const base0 = mine.slice().sort((a, b) => milPow(b.ships) - milPow(a.ships))[0], pw0 = milPow(base0.ships) * atkM(f) * hpM(f);
    if (pw0 > 80 && f.tech.pro >= 1) {
      for (const R of openRaids()) {
        if (R.members.includes(f.id) || !canJoinRaid(f.id, R) || !inRange(f, base0.id, 'z', R.zid) || Math.random() < .4) continue;
        const s = {}; for (const k of MIL) s[k] = Math.floor((base0.ships[k] || 0) * .6); if (!joinRaid(f, R.id, base0.id, s)) break;
      }
      const mz = g.zones.find(z => ZT[z.tier - 1].group && z.cd <= g.t && inRange(f, base0.id, 'z', z.id) && !(g.raids || []).some(R => !R.done && R.zid === z.id));
      if (mz && pw0 > zonePower(mz) * .1 && Math.random() < .15 && !callRaid(f, mz.id)) { const R = g.raids[g.raids.length - 1], s = {}; for (const k of MIL) s[k] = Math.floor((base0.ships[k] || 0) * .7); joinRaid(f, R.id, base0.id, s); }
    } }
  // armée
  const reserve = 900 + 400 * mine.length;
  for (const y of yards) if (y.yard.length < 2 && f.res.M > reserve && mine.length > 1) {
    const best = ['cui', 'cro', 'fre', 'chs'].find(k => !shipReq(f, y, k));
    const k = Math.random() < .35 && best !== 'chs' ? (best === 'cui' ? 'cro' : 'fre') : best;
    if (k && !shipReq(f, y, k)) { const n = clamp(Math.floor((f.res.M - reserve) * .5 / shipCost(f, y, k).M), 1, 20); queueShips(f, y, k, n); }
  }
  // PvE
  const base = mine.slice().sort((a, b) => milPow(b.ships) - milPow(a.ships))[0];
  const pw = milPow(base.ships) * atkM(f) * hpM(f);
  if (pw > 30 && f.tech.pro >= 1 && !g.fleets.some(fl => fl.owner === f.id && fl.mis === 'pve')) {
    const z = g.zones.filter(z => z.cd <= g.t && inRange(f, base.id, 'z', z.id) && zonePower(z) * 1.7 < pw).sort((a, b) => b.tier - a.tier)[0];
    if (z) { const s = {}; for (const k of MIL) s[k] = Math.floor((base.ships[k] || 0) * .85); launch(f, base.id, 'z', z.id, s, 'pve'); }
  }
  // guerre
  const enemies = majors().filter(o => o.joined && atWar(f.id, o.id) && !(hum(o.id) && protectedF(o.id)));
  if (enemies.length && f.tech.pro >= 1) {
    let best = null, bs = Infinity;
    for (const e of enemies) for (const p of owned(e.id)) { if (!inRange(f, base.id, 'p', p.id)) continue; const s = defPower(p) + d3(SY(base.sys), SY(p.sys)); if (s < bs) { bs = s; best = p; } }
    if (best && pw > defPower(best) * LV(f).war + 20 && !g.fleets.some(fl => fl.owner === f.id && fl.mis === 'atk')) {
      const s = {}; for (const k of MIL) s[k] = Math.floor((base.ships[k] || 0) * .8);
      launch(f, base.id, 'p', best.id, s, 'atk');
    }
  }
}
function aiDiplo(f) {
  const g = G(); if (!f.joined) return;
  const my = milOf(f.id), aggr = ({mil: .45, ind: .15, sci: .1, exp: .25}[f.doc] || .2) * LV(f).aggr;
  const wars = majors().filter(o => o.joined && atWar(f.id, o.id));
  if (!wars.length && !f.vassalOf && Math.random() < aggr) {
    const nb = neighbors(f.id, range(f) + 20).map(F).filter(o => o.joined && metF(f.id, o.id) && rel(f.id, o.id) === 'paix' && g.t - (f.peaceT[o.id] || -1e9) > 6 * H && o.vassalOf !== f.id && !(hum(o.id) && (protectedF(o.id) || o.vassalOf === f.id)));
    const c = nb.sort((a, b) => milOf(a.id) - milOf(b.id))[0];
    if (c && my > LV(f).war * milOf(c.id) + 60 && (f.att[c.id] || 0) < 20) declareWar(f.id, c.id);
  }
  for (const e of wars) {
    const d = g.t - (f.warT[e.id] || 0);
    if (hum(e.id)) {
      if (g.t - f.lastOffer < 3 * H) continue;
      const pf = powerOf(f.id), pm = powerOf(e.id);
      if (pf < pm * .4) { f.lastOffer = g.t; addOffer(e.id, 'grace', f.id); }
      else if (pf > pm * 2.5 && !e.vassalOf) { f.lastOffer = g.t; addOffer(e.id, 'submit', f.id); }
      else if (d > 6 * H && Math.random() < .3) { f.lastOffer = g.t; addOffer(e.id, 'peace', f.id); }
      continue;
    }
    if (d > 4 * H && (my < .7 * milOf(e.id) || Math.random() < .15)) { setRel(f.id, e.id, 'paix'); log(`${fn(f.id)} et ${fn(e.id)} signent la paix.`); }
    else if (powerOf(e.id) < powerOf(f.id) * .35 && Math.random() < .25) { vassalize(e.id, f.id); log(`${fn(e.id)} passe sous la tutelle de ${fn(f.id)}.`); }
  }
  if (f.vassalOf && !hum(f.vassalOf) && !rebelWait(f) && milOf(f.id) > milOf(f.vassalOf) * .8 && Math.random() < .3) { const s = f.vassalOf; f.vassalOf = null; setRel(f.id, s, 'guerre'); f.rebelUntil = G().t + VASSAL.boost * (G().speed || 1); log(`${fn(f.id)} se rebelle contre ${fn(s)} !`); }
  if (f.vassalOf && hum(f.vassalOf) && !rebelWait(f) && milOf(f.id) > milOf(f.vassalOf) * .8 && Math.random() < .3) { const s = f.vassalOf; f.vassalOf = null; setRel(f.id, s, 'guerre'); f.rebelUntil = G().t + VASSAL.boost * (G().speed || 1); log(`${fn(f.id)} se rebelle contre ${fn(s)} !`); plog(s, `${fn(f.id)} se rebelle contre votre autorité !`, 'war'); }
  // alliances : une IA qui apprécie un voisin en paix lui propose de s'allier (joueur : proposition ; IA : accord direct)
  for (const o of majors()) {
    if (o.id === f.id || !o.joined || !metF(f.id, o.id) || rel(f.id, o.id) !== 'paix' || (f.att[o.id] || 0) < 45 || Math.random() > .08) continue;
    if (hum(o.id)) { if (g.t - (f.allyAsk || -1e9) > 24 * H) { f.allyAsk = g.t; addOffer(o.id, 'ally', f.id); } }
    else if ((o.att[f.id] || 0) >= 40 && !majors().some(c => atWar(f.id, c.id) !== atWar(o.id, c.id) && atWar(f.id, c.id))) { setRel(f.id, o.id, 'alliance'); log(`${fn(f.id)} et ${fn(o.id)} concluent une alliance.`); }
    break;
  }
  for (const o of majors()) if (o.id !== f.id && o.ai) f.att[o.id] = clamp((f.att[o.id] || 0) * .98 + (majors().some(c => c !== o && c !== f && atWar(f.id, c.id) && atWar(o.id, c.id)) ? 2 : 0), -100, 100);
  for (const o of majors()) if (!o.ai && f.att[o.id] != null) f.att[o.id] = clamp(f.att[o.id] * .995, -100, 100);
}

// ================= BOUCLE =================
export const SIMF = {ai: true};
// une IA joue par sessions, comme un humain : quelques connexions par jour réel, placées au hasard (reproductible) dans la journée
export function aiOnline(f) {
  const g = G(), n = LV(f).sessions || 4, real = g.t / (g.speed || 1), day = Math.floor(real / 86400), sec = real - day * 86400;
  let h = 7; for (const c of f.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  let s = (h ^ Math.imul(day + 1, 2654435761)) >>> 0; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) { const a = r() * 86400, d = (20 + r() * 40) * 60; /* les joueurs vivent sur tous les fuseaux */ if (sec >= a && sec < a + d) return true; }
  return false;
}
export function step(dt) {
  const g = G(); g.t += dt;
  econ(dt); moveFleets(dt); mineFleets(dt); if (SIMF.ai) { stepBattles(); watchZones(); pillageCheck(); contactCheck(); }
  for (const f of majors()) {
    if (!f.ai || !SIMF.ai) continue;
    const on = aiOnline(f);
    f.aiT -= dt; if (f.aiT <= 0) { f.aiT = LV(f).think * (g.speed || 1) * rnd(.7, 1.3); if (!f.joined || on) aiThink(f); }
    f.dipT -= dt; if (f.dipT <= 0 && on) { f.dipT = 20 * 60; aiDiplo(f); }
  }
  for (const z of g.zones) if (z.cd && z.cd <= g.t) { z.cd = 0; z.guards = Object.assign(zero(), ZT[z.tier - 1].g); }
  if (SIMF.ai) {
    g.raids = g.raids || [];
    for (const R of g.raids) if (!R.done && g.t >= R.t0) resolveRaid(R);
    if (g.raids.length > 30) g.raids = g.raids.filter(R => !R.done || g.t - R.t0 < 48 * H);
    menaceTick(g);
    g.goalT = (g.goalT || 0) - dt; if (g.goalT <= 0) { g.goalT = 60; for (const f of majors()) if (f.joined && !f.ai) checkGoals(f); }
  }
  for (const f of majors()) if (f.offers && f.offers.length) f.offers = f.offers.filter(o => g.t - o.t < 6 * H);
}
export function presim(onProg) {
  const g = G(); while (g.t < g.preT) { step(30); if (onProg) onProg(g.t / g.preT); }
}
export function joinPlayer(fid, pid) {
  const g = G(), f = F(fid);
  if (f.dead) { const n = newFaction(f.id, f.name, f.color, false, f.doc); for (const k of ['tech', 'arts', 'rq', 'res', 'vassalOf', 'capMoves', 'capMoveT', 'offers']) f[k] = n[k]; f.dead = false; f.joinT = 0; }
  const first = !f.joinT;
  f.joinT = g.t; f.exile = false; f.aggressor = false; startEmpire(f, pid);
  if (first && hum(fid)) f.protD = Math.round(36 * H + Math.min(132 * H, g.t / 24)); // arrivé tard : protégé plus longtemps
  if (first) f.res = {M: 500, E: 350, C: 120, S: 0};
  g.started = true; touchOwnership();
  log(`Une civilisation émerge sur ${esc(P(pid).name)}. Votre règne commence.`, 'good', fid);
  log(`${fn(fid)} apparaît sur ${esc(P(pid).name)}.`);
}
// ---------- point d'entrée unique des actions d'un joueur (client local ou serveur) ----------
export function dispatch(fid, type, a = {}) {
  const f = F(fid); if (!f) return 'Empire inconnu';
  const pl = a.pid != null ? P(a.pid) : null;
  if (pl === undefined) return 'Planète inconnue';
  if (['build', 'cancel', 'proj', 'ships', 'mine', 'capmove', 'turret', 'turup', 'unqueue'].includes(type) && (!pl || pl.owner !== fid)) return 'Cette planète ne vous appartient pas.';
  if ((type === 'build' && !BLD[a.k]) || (type === 'proj' && !PROJ[a.k]) || (type === 'research' && !TECH[a.k]) || (type === 'ships' && !SHIP[a.k])) return 'Élément inconnu';
  if (type === 'launch') {
    if (!['col', 'atk', 'pve', 'scout', 'move', 'mine', 'sup', 'int', 'gar', 'pos'].includes(a.mis) || !['p', 'z', 'f', 's'].includes(a.tk) || (a.mis === 'int') !== (a.tk === 'f') || (['sup', 'gar', 'pos'].includes(a.mis) && a.tk !== 's') || !(a.tk === 'f' ? G().fleets.find(x => x.id === +a.tid) : a.tk === 's' ? SY(a.tid) : a.tk === 'z' ? Z(a.tid) : P(a.tid)) || !P(a.from)) return 'Ordre invalide';
    if (a.tk === 'f') a.tid = +a.tid;
    const sh = {}; for (const k of SK) sh[k] = Math.max(0, Math.floor(+((a.ships || {})[k]) || 0)); a.ships = sh;
  }
  switch (type) {
    case 'build': return startBuild(f, pl, a.k);
    case 'cancel': cancelBuild(f, pl, a.i); return null;
    case 'proj': return startProj(f, pl, a.k);
    case 'research': return startResearch(f, a.k);
    case 'ships': return queueShips(f, pl, a.k, clamp(a.n | 0, 1, 50));
    case 'launch': { const r = launch(f, a.from, a.tk, a.tid, a.ships || {}, a.mis); return typeof r === 'string' ? r : null; }
    case 'mine': { const r = mineClick(f, pl, a.k === 'C' ? 'C' : 'M', a.s | 0); return typeof r === 'number' ? {y: r} : r; }
    case 'fmine': { const r = fleetMineClick(f, G().fleets.find(x => x.id === +a.fl), a.k === 'C' ? 'C' : 'M', a.s | 0); return typeof r === 'number' ? {y: r} : r; }
    case 'frecall': return recallFleet(f, G().fleets.find(x => x.id === +a.fl));
    case 'bretreat': { const B = battleOf(+a.b); if (!B || B.end) return 'Plus de bataille ici.'; const mine = bPools(B).A.filter(q => q.fl.owner === fid); if (!mine.length) return 'Aucune de vos flottes dans cette bataille.';
      if (mine.length === bPools(B).A.length) { bEnd(B, 'order'); return null; } for (const q of mine) { q.fl.bat = null; q.fl.hold = false; B.fl = B.fl.filter(id => id !== q.fl.id); sendHome(q.fl); } plog(fid, `Vos flottes quittent la bataille de ${esc(P(B.pid).name)}.`, 'war'); return null; }
    case 'bthr': { if (!canAutoRetreat(fid)) return `Le repli automatique se débloque avec l’Arsenal niveau ${BATTLE.retreatLv}.`; const B = battleOf(+a.b); if (!B || B.end) return 'Plus de bataille ici.'; const v = +a.v > 0 ? clamp(+a.v, .1, 1) : 0; B.thr[fid] = v; f.retreat = v || null; return null; }
    case 'retreat': { if (!canAutoRetreat(fid)) return `Le repli automatique se débloque avec l’Arsenal niveau ${BATTLE.retreatLv}.`; f.retreat = +a.v > 0 ? clamp(+a.v, .1, 1) : null; return null; }
    case 'capmove': return moveCapital(f, a.pid);
    case 'turret': return buildTurrets(f, pl, a.n);
    case 'unqueue': return unqueue(f, pl, a.i | 0);
    case 'mineup': return mineUpgrade(f, a.k);
    case 'acontrib': return allyContrib(f, a.f, a.k, a.give || {});
    case 'chat': return sendMsg(f, a.to || null, a.m);
    case 'strule': return stationRule(f, a.sid, a.tax, a.ally);
    case 'stback': return stationRecall(f, a.sid);
    case 'missile': return fireMissile(f, +a.from, a.tk, a.tk === 'z' ? a.tid : +a.tid);
    case 'fgo': return fleetGo(f, G().fleets.find(x => x.id === +a.fl), a.tk, a.tk === 'z' || a.tk === 'f' || a.tk === 's' || a.tk === 'p' ? +a.tid : null, a.mis);
    case 'vtax': return vassalTax(f, a.f, a.tax);
    case 'raid': return callRaid(f, +a.zid);
    case 'raidjoin': return joinRaid(f, +a.rid, +a.from, a.ships || {});
    case 'turup': return upgradeTurrets(f, pl);
    case 'dip': if (!DIPLO[a.v]) return 'Action inconnue'; if (a.f && F(a.f) && a.v !== 'rebel' && !metF(fid, a.f)) return unmetWhy(fid, a.f); return DIPLO[a.v](fid, a.f);
    case 'offer': return answerOffer(fid, a.id, !!a.ok);
    case 'profile': { // le joueur renomme sa civilisation, change sa couleur ou son pseudo
      const name = String(a.name ?? f.name).replace(/[<>]/g, '').trim().slice(0, 28), color = String(a.color ?? f.color);
      if (name.length < 2) return 'Le nom doit faire au moins 2 caractères.';
      if (!/^#[0-9a-f]{6}$/i.test(color)) return 'Couleur invalide.';
      if (majors().some(o => o !== f && o.name.toLowerCase() === name.toLowerCase())) return 'Une autre civilisation porte déjà ce nom.';
      f.name = name; f.color = color; if (a.pseudo != null) f.pseudo = String(a.pseudo).replace(/[<>]/g, '').trim().slice(0, 20) || f.pseudo;
      G().dirty = true; return null;
    }
  }
  return 'Action inconnue';
}

