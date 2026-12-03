// ===== Site de présentation : univers ouverts, création, classement =====
import {AIS, AI_LEVELS, AI_MAX, DOCS, GSIZES} from './data.js';
import {initPWA} from './pwa.js';
initPWA('site');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : String(Math.round(n));
const age = s => { const h = s / 3600; return h < 48 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} j`; };
const okColor = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#97a3c9';
const plural = (n, a, b) => `${n} ${n > 1 ? b : a}`;
const SIZE = {large: ['Grande galaxie', '#b48cff'], medium: ['Moyenne galaxie', '#4fe39a'], small: ['Petite galaxie', '#ff9a5a']};
// petite galaxie : on propose la vitesse ×10 ; la liste des IA suit la taille tant qu'on ne l'a pas modifiée
addEventListener('change', e => { if (e.target.name === 'size') { const v = e.target.value === 'small' ? '10' : '3'; const r = document.querySelector(`[name=speed][value="${v}"]`); if (r) r.checked = true; sizeChanged(); } });

// ---------- empires IA de l'univers ----------
const AI = {list: [], edited: false};
const curSize = () => document.querySelector('[name=size]:checked').value;
const nextDefault = () => { const used = new Set(AI.list.map(a => a.name)); return AIS.find(a => !used.has(a.name)) || AIS[AI.list.length % AIS.length]; };
function aiDefaults() { AI.list = AIS.slice(0, GSIZES[curSize()].ais).map(a => ({name: a.name, color: a.color, doc: '', lvl: 'normal'})); }
function sizeChanged() { if (!AI.edited) aiDefaults(); else AI.list = AI.list.slice(0, AI_MAX[curSize()]); renderAis(); }
function renderAis() {
  const max = AI_MAX[curSize()], box = $('#ais');
  $('#ai-count').textContent = `${AI.list.length} sur ${max} au maximum`;
  { const t = $('#ai-toggle'); if (t && !t._b) { t._b = 1; t.addEventListener('click', () => { const o = t.getAttribute('aria-expanded') !== 'true'; t.setAttribute('aria-expanded', o); $('#ai-box').classList.toggle('open', o); t.textContent = o ? 'Masquer les empires IA' : 'Personnaliser les empires IA'; }); } }
  $('#ai-add').disabled = AI.list.length >= max;
  if (!AI.list.length) { box.innerHTML = '<div class="ai-empty">Aucun empire IA : la galaxie appartiendra aux seuls joueurs et aux pirates.</div>'; return; }
  box.innerHTML = AI.list.map((a, i) => `<div class="ai-row" data-i="${i}">
    <input type="color" value="${a.color}" data-k="color" aria-label="Couleur de ${esc(a.name)}">
    <input type="text" value="${esc(a.name)}" maxlength="28" data-k="name" aria-label="Nom de l’empire IA ${i + 1}">
    <select data-k="doc" aria-label="Doctrine" title="Doctrine"><option value="">Au hasard</option>${Object.entries(DOCS).map(([k, d]) => `<option value="${k}" ${a.doc === k ? 'selected' : ''}>${d.n}</option>`).join('')}</select>
    <select data-k="lvl" class="lvl-${a.lvl}" aria-label="Difficulté" title="${esc(AI_LEVELS[a.lvl].d)}">${Object.entries(AI_LEVELS).map(([k, l]) => `<option value="${k}" ${a.lvl === k ? 'selected' : ''}>${l.n}</option>`).join('')}</select>
    <button type="button" class="ai-del" data-del="${i}" aria-label="Retirer ${esc(a.name)}">×</button></div>`).join('');
}
$('#ais').addEventListener('input', e => { const row = e.target.closest('[data-i]'), k = e.target.dataset.k; if (!row || !k) return; AI.list[+row.dataset.i][k] = e.target.value; AI.edited = true; if (k === 'lvl') { e.target.className = 'lvl-' + e.target.value; e.target.title = AI_LEVELS[e.target.value].d; } });
$('#ais').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; AI.list.splice(+b.dataset.del, 1); AI.edited = true; renderAis(); });
$('#ai-add').addEventListener('click', () => { if (AI.list.length >= AI_MAX[curSize()]) return; const d = nextDefault(); AI.list.push({name: d.name, color: d.color, doc: '', lvl: 'normal'}); AI.edited = true; renderAis(); const rows = $('#ais').querySelectorAll('input[type=text]'); rows[rows.length - 1].focus(); });
$('#ai-all').innerHTML += Object.entries(AI_LEVELS).map(([k, l]) => `<option value="${k}">${l.n}</option>`).join('');
$('#ai-all').addEventListener('change', e => { if (!e.target.value) return; AI.list.forEach(a => a.lvl = e.target.value); AI.edited = true; e.target.value = ''; renderAis(); });
aiDefaults(); renderAis();

function aiSummary(lv) {
  if (!lv.length) return 'Aucun empire IA';
  const c = {}; for (const k of lv) c[k] = (c[k] || 0) + 1;
  const PL = {easy: ['facile', 'faciles'], normal: ['normal', 'normaux'], hard: ['difficile', 'difficiles'], brutal: ['impitoyable', 'impitoyables']};
  return `${lv.length} empire${lv.length > 1 ? 's' : ''} IA : ` + Object.keys(AI_LEVELS).filter(k => c[k]).map(k => `${c[k]} ${PL[k][c[k] > 1 ? 1 : 0]}`).join(', ');
}
// ---------- univers ouverts ----------
const LOAD = {vide: ['Vide', '#5fd38d'], calme: ['Calme', '#3ad1ff'], 'animé': ['Animé', '#ffc94a'], 'chargé': ['Chargé', '#ff7a3d'], complet: ['Complet', '#ff5470']};
async function loadUniverses() {
  const box = $('#unis');
  try {
    const list = await (await fetch('api/universes')).json();
    const players = list.reduce((a, u) => a + u.humans, 0);
    if (list.length) { $('#live-t').textContent = `${plural(list.length, 'univers ouvert', 'univers ouverts')}, ${plural(players, 'joueur', 'joueurs')} en ce moment`; $('#live').hidden = false; }
    if (!list.length) { box.innerHTML = '<div class="empty">Aucun univers public pour l’instant. Créez le premier, ou essayez le jeu en solo.<br><a class="btn pri" href="#creer">Créer un univers</a></div>'; return; }
    box.innerHTML = list.map(u => {
      const [sn, sc] = SIZE[u.size] || SIZE.large, full = u.open === false, [ln, lc] = LOAD[u.lvl] || LOAD.vide;
      return `<article class="uni">
      <div class="chips"><span class="chip" style="--c:${sc}">${sn}</span><span class="chip" style="--c:#3ad1ff">Vitesse ×${u.speed}</span></div>
      <div class="fill" style="--c:${lc}" title="${u.civs} joueurs pour ${u.sys} systèmes · ${u.free} mondes vierges viables"><span class="bar"><i style="width:${Math.max(4, Math.round((u.load || 0) * 100))}%"></i></span><b>${ln}</b><small>${u.civs} pour ${u.sys} systèmes</small></div>
      <h3>${esc(u.name)}</h3>
      <div class="meta"><div><b>${u.humans}</b>${u.humans > 1 ? 'joueurs' : 'joueur'}</div><div><b>${u.free}</b>${u.free > 1 ? 'mondes vierges' : 'monde vierge'}</div><div><b>${age(u.age)}</b>d’histoire</div></div>
      ${u.leader ? `<div class="leader"><span class="dot" style="--c:${okColor(u.leader.color)}"></span>En tête : <b>${esc(u.leader.name)}</b>${u.leader.human && u.leader.pseudo ? ` (${esc(u.leader.pseudo)})` : ''}</div>` : ''}
      ${full ? `<a class="btn" href="play.html?u=${encodeURIComponent(u.id)}">Complet : observer</a>` : `<a class="btn pri" href="play.html?u=${encodeURIComponent(u.id)}">Rejoindre</a>`}
    </article>`; }).join('');
  } catch (e) { box.innerHTML = '<div class="empty">Le serveur de jeu ne répond pas. Réessayez dans un instant, ou jouez en solo en attendant.<br><a class="btn" href="play.html">Jouer en solo</a></div>'; }
}

// ---------- création ----------
try { $('#cpseudo').value = localStorage.getItem('cr-pseudo') || ''; } catch (e) {}
$('#cform').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#cname').value.trim(), speed = +document.querySelector('[name=speed]:checked').value, size = document.querySelector('[name=size]:checked').value, priv = document.querySelector('[name=vis]:checked').value === 'priv', creator = $('#cpseudo').value.trim();
  $('#cerr').textContent = '';
  if (name.length < 3) { $('#cerr').textContent = 'Le nom doit faire au moins 3 caractères.'; $('#cname').focus(); return; }
  if (creator) try { localStorage.setItem('cr-pseudo', creator); } catch (e) {}
  $('#cgo').disabled = true; $('#cgo').textContent = 'Création de l’univers…';
  try {
    const r = await fetch('api/universes', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name, speed, priv, creator, size, ais: AI.list.map(a => ({name: a.name.trim(), color: a.color, doc: a.doc || null, lvl: a.lvl}))})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.err || 'Le serveur a refusé la création.');
    const url = new URL(`play.html?u=${encodeURIComponent(j.id)}`, location.href).href;
    $('#cdname').textContent = name; $('#clink').textContent = url; $('#center').href = url; $('#cdone').hidden = false;
    loadUniverses(); loadBoard();
  } catch (err) { $('#cerr').textContent = err.message === 'Failed to fetch' ? 'Le serveur de jeu ne répond pas.' : err.message; }
  $('#cgo').disabled = false; $('#cgo').textContent = 'Créer l’univers';
});
$('#ccopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#clink').textContent); $('#ccopy').textContent = 'Lien copié'; } catch (e) { $('#ccopy').textContent = 'Copiez le lien ci-dessus'; } });

// ---------- classement ----------
let board = null, tab = 'civs';
function renderBoard() {
  if (!board) return;
  const rows = board[tab];
  $('#bhead').innerHTML = tab === 'civs'
    ? '<tr><th>#</th><th>Civilisation</th><th class="hide-s">Dirigée par</th><th class="hide-s">Univers</th><th class="num">Planètes</th><th class="num">Score</th></tr>'
    : '<tr><th>#</th><th>Joueur</th><th class="hide-s">Civilisation</th><th class="hide-s">Univers</th><th class="num">Planètes</th><th class="num">Score</th></tr>';
  if (!rows.length) { $('#bbody').innerHTML = `<tr><td colspan="6" class="empty">${tab === 'civs' ? 'Aucune civilisation classée pour l’instant.' : 'Aucun joueur classé : rejoignez un univers public pour apparaître ici.'}</td></tr>`; return; }
  $('#bbody').innerHTML = rows.map((c, i) => tab === 'civs'
    ? `<tr><td class="pos">${i + 1}</td><td><span class="civ"><span class="dot" style="--c:${okColor(c.color)}"></span>${esc(c.name)}</span></td><td class="hide-s who">${esc(c.pseudo || 'Joueur')}</td><td class="hide-s who">${esc(c.universe)}</td><td class="num">${c.planets}</td><td class="num"><b>${fmt(c.score)}</b></td></tr>`
    : `<tr><td class="pos">${i + 1}</td><td><b>${esc(c.pseudo || 'Joueur')}</b></td><td class="hide-s"><span class="civ"><span class="dot" style="--c:${okColor(c.color)}"></span>${esc(c.name)}</span></td><td class="hide-s who">${esc(c.universe)}</td><td class="num">${c.planets}</td><td class="num"><b>${fmt(c.score)}</b></td></tr>`).join('');
}
async function loadBoard() { try { board = await (await fetch('api/leaderboard')).json(); renderBoard(); } catch (e) { $('#bbody').innerHTML = '<tr><td colspan="6" class="empty">Le classement n’est pas disponible pour le moment.</td></tr>'; } }
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b) return; tab = b.dataset.b;
  document.querySelectorAll('.tabs button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  renderBoard();
});

loadUniverses(); loadBoard();
setInterval(() => { if (!document.hidden) { loadUniverses(); loadBoard(); } }, 30000);
