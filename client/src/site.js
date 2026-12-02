// ===== Site de présentation : univers ouverts, création, classement =====
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : String(Math.round(n));
const age = s => { const h = s / 3600; return h < 48 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} j`; };
const okColor = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#97a3c9';
const plural = (n, a, b) => `${n} ${n > 1 ? b : a}`;
const SIZE = {large: ['Grande galaxie', '#b48cff'], medium: ['Moyenne galaxie', '#4fe39a'], small: ['Petite galaxie', '#ff9a5a']};
// petite galaxie : on propose la vitesse ×10
addEventListener('change', e => { if (e.target.name === 'size') { const v = e.target.value === 'small' ? '10' : '3'; const r = document.querySelector(`[name=speed][value="${v}"]`); if (r) r.checked = true; } });

// ---------- univers ouverts ----------
async function loadUniverses() {
  const box = $('#unis');
  try {
    const list = await (await fetch('api/universes')).json();
    const players = list.reduce((a, u) => a + u.humans, 0);
    if (list.length) { $('#live-t').textContent = `${plural(list.length, 'univers ouvert', 'univers ouverts')}, ${plural(players, 'joueur', 'joueurs')} en ce moment`; $('#live').hidden = false; }
    if (!list.length) { box.innerHTML = '<div class="empty">Aucun univers public pour l’instant. Créez le premier, ou essayez le jeu en solo.<br><a class="btn pri" href="#creer">Créer un univers</a></div>'; return; }
    box.innerHTML = list.map(u => {
      const [sn, sc] = SIZE[u.size] || SIZE.large, full = u.maxH && u.humans >= u.maxH;
      return `<article class="uni">
      <div class="chips"><span class="chip" style="--c:${sc}">${sn}</span><span class="chip" style="--c:#3ad1ff">Vitesse ×${u.speed}</span>${u.maxH ? `<span class="chip" style="--c:${full ? '#ff7a3d' : '#97a3c9'}">${u.humans}/${u.maxH} places</span>` : ''}</div>
      <h3>${esc(u.name)}</h3>
      <div class="meta"><div><b>${u.humans}</b>${u.humans > 1 ? 'joueurs' : 'joueur'}</div><div><b>${u.civs}</b>civilisations</div><div><b>${age(u.age)}</b>d’histoire</div></div>
      ${u.leader ? `<div class="leader"><span class="dot" style="--c:${okColor(u.leader.color)}"></span>En tête : <b>${esc(u.leader.name)}</b>${u.leader.human && u.leader.pseudo ? ` (${esc(u.leader.pseudo)})` : ''}</div>` : ''}
      ${full ? '<span class="btn" aria-disabled="true">Univers complet</span>' : `<a class="btn pri" href="play.html?u=${encodeURIComponent(u.id)}">Rejoindre</a>`}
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
    const r = await fetch('api/universes', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name, speed, priv, creator, size})});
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
    ? `<tr><td class="pos">${i + 1}</td><td><span class="civ"><span class="dot" style="--c:${okColor(c.color)}"></span>${esc(c.name)}</span></td><td class="hide-s who">${c.human ? esc(c.pseudo || 'Joueur') : 'IA'}</td><td class="hide-s who">${esc(c.universe)}</td><td class="num">${c.planets}</td><td class="num"><b>${fmt(c.score)}</b></td></tr>`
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
