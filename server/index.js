// Serveur Cosmic Reign : site, jeu compilé, univers partagés et sauvegardes.
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {openDb} from './db.js';
import * as Uni from './universes.js';
import {sanitizeAis} from '../client/src/state.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 9500);
const HOST = process.env.HOST || '0.0.0.0';
const DB_PATH = process.env.DB_PATH || path.join(root, 'data', 'cosmicreign.sqlite');
const MAX_UNIVERSES = Number(process.env.MAX_UNIVERSES || 30);
const DIST = path.join(root, 'dist');
import fs from 'node:fs';
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('\nLe site et le jeu ne sont pas encore compilés (dossier dist/ absent).\nLancez « npm run build » puis « npm start », ou directement « npm run serve ».\n');
  process.exit(1);
}

const db = openDb(DB_PATH);
console.log(`${Uni.loadAll(db)} univers chargé(s).`);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(compression());
const json = express.json({limit: '12mb', type: ['application/json', 'text/plain']});

const CODE = /^[a-z0-9_-]{4,40}$/i;
const bad = (res, msg, code = 400) => res.status(code).json({err: msg});
// petite limitation anti-abus par adresse IP
const hits = new Map();
function limit(key, per, ms) { const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < ms); if (h.length >= per) return false; h.push(now); hits.set(key, h); return true; }

app.get('/api/health', (req, res) => res.json({ok: true, universes: Uni.count()}));

// --- univers partagés ---
app.get('/api/universes', (req, res) => res.json(Uni.list()));
app.post('/api/universes', json, (req, res) => {
  const {name, speed, priv, creator, size, ais} = req.body || {};
  const n = String(name || '').trim().slice(0, 40);
  if (n.length < 3) return bad(res, 'Donnez un nom d’au moins 3 caractères.');
  if (![1, 3, 10].includes(Number(speed))) return bad(res, 'Vitesse invalide.');
  if (size && !['small', 'medium', 'large'].includes(size)) return bad(res, 'Taille invalide.');
  if (Uni.count() >= MAX_UNIVERSES) return bad(res, 'Ce serveur héberge déjà le nombre maximum d’univers.', 429);
  if (!limit('create:' + req.ip, 3, 3600e3)) return bad(res, 'Trop de créations récentes, réessayez plus tard.', 429);
  const u = Uni.create(db, {name: n, speed: Number(speed), size: ['small', 'medium'].includes(size) ? size : 'large', priv: !!priv, creator: String(creator || '').slice(0, 20) || null, ais: sanitizeAis(ais, ['small', 'medium'].includes(size) ? size : 'large')});
  res.json({id: u.id, info: Uni.info(u)});
});
app.get('/api/universes/:id', (req, res) => { const u = Uni.get(req.params.id); if (!u) return bad(res, 'Univers introuvable', 404); res.json(Uni.info(u)); });
app.get('/api/leaderboard', (req, res) => res.json(Uni.leaderboard()));
app.get('/api/u/:id/state', (req, res) => {
  const u = Uni.get(req.params.id); if (!u) return bad(res, 'Univers introuvable', 404);
  res.type('application/json').send(Uni.snapshot(u, String(req.query.token || '')));
});
app.post('/api/u/:id/join', json, (req, res) => {
  const u = Uni.get(req.params.id); if (!u) return bad(res, 'Univers introuvable', 404);
  const {token, pid, name, color, doc, pseudo, emb} = req.body || {};
  if (!CODE.test(token || '')) return bad(res, 'Jeton invalide.');
  const err = Uni.join(db, u, token, {pid: Number(pid), name, color, doc, pseudo, emb});
  if (err) return bad(res, err, 409);
  res.json({ok: true});
});
app.post('/api/u/:id/act', json, (req, res) => {
  const u = Uni.get(req.params.id); if (!u) return bad(res, 'Univers introuvable', 404);
  const {token, type, a} = req.body || {};
  if (!limit('act:' + token, 40, 5000)) return bad(res, 'Trop d’actions, ralentissez.', 429);
  const err = Uni.act(u, token, String(type), a);
  res.json(err ? {err} : {ok: true});
});

// --- sauvegardes des parties solo ---
app.get('/api/save/:code', (req, res) => {
  if (!CODE.test(req.params.code)) return bad(res, 'code invalide');
  const row = db.getSave(req.params.code); if (!row) return bad(res, 'aucune sauvegarde', 404);
  res.json(row);
});
app.post('/api/save/:code', json, (req, res) => {
  if (!CODE.test(req.params.code)) return bad(res, 'code invalide');
  const {savedAt, data} = req.body || {};
  if (typeof data !== 'string' || !Number.isFinite(savedAt)) return bad(res, 'sauvegarde invalide');
  res.json({ok: true, written: db.putSave(req.params.code, savedAt, data)});
});

app.use(express.static(DIST, {maxAge: '1h'}));
app.get('/play', (req, res) => res.sendFile(path.join(DIST, 'play.html')));
app.get('/guide', (req, res) => res.sendFile(path.join(DIST, 'guide.html')));
app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));

// simulation continue (1 fois par seconde) et sauvegarde régulière
setInterval(() => Uni.tick(), 1000);
setInterval(() => Uni.persist(db), 60e3);
const server = app.listen(PORT, HOST, () => {
  const ips = HOST === '0.0.0.0' ? Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address) : [HOST];
  console.log(`\nCosmic Reign est en ligne :\n  http://localhost:${PORT}${ips.map(ip => `\n  http://${ip}:${PORT}`).join('')}\nBase : ${DB_PATH}\nCtrl+C pour arrêter (les univers sont sauvegardés).\n`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('\nSauvegarde des univers…'); try { Uni.persist(db); } catch (e) {} server.close(); db.close(); process.exit(0); });
