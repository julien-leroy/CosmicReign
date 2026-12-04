// Univers partagés : chaque univers est simulé ici, en continu, avec le même code que le client.
import crypto from 'node:crypto';
import {st, F, P, majors, owned, generate, newFaction, startOk, startWhy, freeWorlds, aiPseudo} from '../client/src/state.js';
import {step, presim, joinPlayer, dispatch, score, fleetVisible, battleVisible} from '../client/src/sim.js';

const U = new Map();
const AI_KEYS = new Set(['ai', 'lvl', 'aiT', 'dipT', 'tgt', 'st', 'home', 'lastOffer', 'inbox', 'allyAsk', 'msgAt']);
const id6 = () => crypto.randomBytes(5).toString('base64url').slice(0, 7);
function withG(u, fn) { const prev = st.G; st.G = u.G; try { return fn(); } finally { st.G = prev; } }
function advance(u, realSec, maxStep) {
  let game = realSec * u.speed;
  withG(u, () => { while (game > 0) { const d = Math.min(maxStep, game); step(d); game -= d; } });
}

export function loadAll(db) {
  for (const row of db.allUniverses()) {
    const u = {id: row.id, name: row.name, speed: row.speed, priv: !!row.private, creator: row.creator, created: row.created_at, G: JSON.parse(row.state), members: new Map(), last: Date.now()};
    for (const m of db.members(u.id)) u.members.set(m.token, {fid: m.fid, pseudo: m.pseudo});
    withG(u, () => { for (const f of majors()) if (f.ai && !f.pseudo) f.pseudo = aiPseudo(); u.G.raids = u.G.raids || []; });
    // rattrapage du temps écoulé serveur arrêté (plafonné à 7 jours d'univers)
    const missed = Math.min((Date.now() - row.updated_at) / 1000, 7 * 86400 / u.speed);
    if (missed > 5) advance(u, missed, 60);
    U.set(u.id, u);
  }
  return U.size;
}
export function create(db, {name, speed, priv, creator, size, ais}) {
  const u = {id: id6(), name, speed, priv, creator, created: Date.now(), members: new Map(), last: Date.now()};
  const prev = st.G;
  u.G = generate(speed, size, ais); presim(); u.G.started = true; u.G.name = name;
  st.G = prev;
  db.insertUniverse({id: u.id, name, speed, priv: priv ? 1 : 0, creator: creator || null, created: u.created, updated: u.created, state: JSON.stringify(u.G)});
  U.set(u.id, u); return u;
}
export const get = id => U.get(id);
export function tick() {
  const now = Date.now();
  for (const u of U.values()) { const dt = (now - u.last) / 1000; u.last = now; if (dt > 0) try { advance(u, dt, 30); } catch (e) { console.error('univers', u.id, e); } }
}
export function persist(db) { db.tx(() => { for (const u of U.values()) db.saveUniverse(u.id, JSON.stringify(u.G)); }); }

// instantané envoyé à un joueur : son empire devient « me », les journaux et propositions des autres sont retirés
export function snapshot(u, token) {
  const m = u.members.get(token), fid = m ? m.fid : null;
  // les empires IA se présentent comme des joueurs : rien dans l'instantané ne les distingue
  const txt = withG(u, () => JSON.stringify(u.G, function (k, v) {
    // brouillard : seules les flottes visibles depuis ses zones de supervision (et celles de ses alliés selon leurs projets)
    if (k === 'fleets' && Array.isArray(v) && this === u.G) return fid ? v.filter(fl => fleetVisible(fid, fl)) : [];
    // batailles : seulement celles qu'on peut voir (participants, alliés, zone de supervision)
    if (k === 'battles' && Array.isArray(v) && this === u.G) return fid ? v.filter(B => battleVisible(fid, B)) : [];
    // messages : le joueur ne reçoit que le canal général, ses messages privés et ceux de son alliance
    if (k === 'msgs' && Array.isArray(v)) return v.filter(m => !m.to || m.from === fid || m.to === fid || (m.tos && m.tos.includes(fid))).slice(-150);
    if (this && this.rel && typeof this.rel === 'object' && 'doc' in this) {
      if ((k === 'log' || k === 'offers' || k === 'reps') && this.id !== fid) return undefined;
      if (AI_KEYS.has(k)) return undefined;
      if (k === 'human') return !this.npc;
    }
    return v;
  }));
  const g = fid ? txt.split(`"${fid}"`).join('"me"') : txt;
  const meta = info(u); meta.joined = !!fid;
  return `{"meta":${JSON.stringify(meta)},"G":${g}}`;
}
export function join(db, u, token, {pid, name, color, doc, pseudo, emb}) {
  return withG(u, () => {
    const G = u.G; let m = u.members.get(token), f = m ? F(m.fid) : null;
    if (f && f.joined) return 'Vous faites déjà partie de cet univers.';
    const p = P(pid); if (!p || p.owner) return 'Ce monde vient d’être pris : choisissez-en un autre.';
    if (!freeWorlds()) return 'Cet univers est complet : il ne reste plus aucun monde viable et vierge.';
    const why = startWhy(pid); if (why) return why;
    if (!f) {
      const fid = 'h_' + id6().toLowerCase();
      f = newFaction(fid, String(name || 'Civilisation').slice(0, 28), /^#[0-9a-f]{6}$/i.test(color) ? color : '#3ad1ff', false, ['ind', 'sci', 'mil', 'exp'].includes(doc) ? doc : 'ind');
      f.human = true; f.pseudo = String(pseudo || 'Anonyme').slice(0, 20); if (Number.isInteger(+emb) && +emb >= 1 && +emb <= 16) f.emb = +emb;
      for (const o of majors()) { f.rel[o.id] = o.rel[fid] = 'paix'; f.att[o.id] = 0; o.att[fid] = 0; }
      G.factions[fid] = f; m = {fid, pseudo: f.pseudo}; u.members.set(token, m); db.addMember(u.id, token, fid, f.pseudo);
    }
    joinPlayer(m.fid, pid); return null;
  });
}
export function act(u, token, type, a) {
  const m = u.members.get(token); if (!m) return 'Vous ne faites pas partie de cet univers.';
  return withG(u, () => { try { const r = dispatch(m.fid, type, a || {}); return typeof r === 'string' ? r : null; } catch (e) { console.error('action', type, e); return 'Action impossible.'; } });
}
// fréquentation : nombre de civilisations face à la taille du monde (pas de maximum, le monde se ferme quand plus aucune planète viable n'est vierge)
function load(u, civs) {
  const free = freeWorlds(), sys = u.G.systems.length, r = civs / Math.max(4, sys / 5);
  const lvl = !free ? 'complet' : r < .2 ? 'vide' : r < .45 ? 'calme' : r < .8 ? 'animé' : 'chargé';
  return {free, sys, load: Math.min(1, r), lvl, open: free > 0};
}
export function info(u) {
  return withG(u, () => {
    const civs = majors().filter(f => f.joined).map(f => ({name: f.name, color: f.color, human: true, pseudo: f.pseudo || null, score: score(f.id), planets: owned(f.id).length})).sort((a, b) => b.score - a.score);
    return {id: u.id, name: u.name, speed: u.speed, size: u.G.size || 'large', ...load(u, civs.length), priv: u.priv, created: u.created, age: Math.round(u.G.t), humans: majors().filter(f => f.joined).length, members: u.members.size, civs: civs.length, leader: civs[0] || null, top: civs.slice(0, 10)};
  });
}
export function list() { return [...U.values()].filter(u => !u.priv).map(info).sort((a, b) => b.humans - a.humans || b.created - a.created); }
export function leaderboard() {
  const civs = [], players = [];
  for (const u of U.values()) {
    if (u.priv) continue;
    withG(u, () => { for (const f of majors()) if (f.joined) { const e = {name: f.name, color: f.color, score: score(f.id), planets: owned(f.id).length, universe: u.name, uid: u.id, human: true, pseudo: f.pseudo || null}; civs.push(e); players.push(e); } });
  }
  civs.sort((a, b) => b.score - a.score); players.sort((a, b) => b.score - a.score);
  const best = new Map(); for (const p of players) if (!best.has(p.pseudo)) best.set(p.pseudo, p);
  return {civs: civs.slice(0, 20), players: [...best.values()].slice(0, 20)};
}
export const count = () => U.size;
