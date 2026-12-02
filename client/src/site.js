// ===== Site de présentation : galaxie animée, univers actifs, création, classement =====
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : String(Math.round(n));
const age = s => { const h = s / 3600; return h < 48 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} j`; };
const okColor = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#8d97b8';
const SPEED = {1: 'Persistant', 3: 'Soutenu', 10: 'Découverte'};
// petite galaxie : on propose la vitesse Découverte
addEventListener('change', e => { if (e.target.name === 'size') { const v = e.target.value === 'small' ? '10' : '3'; const r = document.querySelector(`[name=speed][value="${v}"]`); if (r) r.checked = true; } });

// ---------- galaxie animée du hero ----------
{
  const cv = $('#sky'), cx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, stars = [], dust = [];
  const resize = () => {
    const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
    stars = Array.from({length: 260}, () => [Math.random() * W, Math.random() * H, Math.random() * 1.4 + .3, Math.random()]);
    dust = Array.from({length: 2600}, (_, i) => { const arm = i % 4, r = Math.pow(Math.random(), .8), a = arm * Math.PI / 2 + r * 4.2 + (Math.random() - .5) * .55 * (1.2 - r); return [r, a, Math.random() < .08 ? 1 : 0, Math.random()]; });
  };
  addEventListener('resize', resize); resize();
  const draw = t => {
    cx.clearRect(0, 0, W, H);
    for (const [x, y, s, p] of stars) { cx.globalAlpha = .35 + .4 * Math.abs(Math.sin(t / 1400 + p * 10)); cx.fillStyle = '#cdd6ff'; cx.fillRect(x, y, s, s); }
    const gx = W * .68, gy = H * .5, R = Math.min(W, H) * .62, rot = reduce ? 0 : t / 90000, tilt = .42;
    const core = cx.createRadialGradient(gx, gy, 0, gx, gy, R * .35); core.addColorStop(0, 'rgba(255,220,170,.85)'); core.addColorStop(.25, 'rgba(255,170,110,.25)'); core.addColorStop(1, 'rgba(0,0,0,0)');
    cx.globalAlpha = 1; cx.fillStyle = core; cx.fillRect(gx - R, gy - R, R * 2, R * 2);
    for (const [r, a, hot, p] of dust) {
      const ang = a + rot, x = gx + Math.cos(ang) * r * R, y = gy + Math.sin(ang) * r * R * tilt;
      cx.globalAlpha = (1 - r) * .7 + .1; cx.fillStyle = hot ? '#ff8ac6' : r < .2 ? '#ffd9a8' : p < .5 ? '#8fb4ff' : '#cfd9ff';
      const s = hot ? 2.2 : 1.2; cx.fillRect(x, y, s, s);
    }
    cx.globalAlpha = 1;
    if (!reduce) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

// ---------- univers actifs ----------
async function loadUniverses() {
  const box = $('#unis');
  try {
    const list = await (await fetch('api/universes')).json();
    $('#s-uni').textContent = list.length;
    $('#s-pl').textContent = list.reduce((a, u) => a + u.humans, 0);
    $('#s-civ').textContent = list.reduce((a, u) => a + u.civs, 0);
    if (!list.length) { box.innerHTML = '<div class="empty">Aucun univers public pour l’instant. Créez le premier !</div>'; return; }
    box.innerHTML = list.map(u => `<article class="uni">
      <div class="chips"><span class="chip" style="--c:#3ad1ff">×${u.speed} ${SPEED[u.speed] || ''}</span><span class="chip" style="--c:${u.size === 'small' ? '#ff9a5a' : u.size === 'medium' ? '#4fe39a' : '#b48cff'}">${{small: 'Petite', medium: 'Moyenne'}[u.size] ? `${{small: 'Petite', medium: 'Moyenne'}[u.size]} galaxie · ${u.humans}/${u.maxH} joueurs` : 'Grande galaxie'}</span><span class="chip" style="--c:#8d97b8">depuis ${age(u.age / u.speed)}</span></div>
      <h3>${esc(u.name)}</h3>
      <div class="meta"><div><b>${u.humans}</b>joueur${u.humans > 1 ? 's' : ''}</div><div><b>${u.civs}</b>civilisations</div><div><b>${age(u.age)}</b>d’histoire</div></div>
      ${u.leader ? `<div class="leader"><span class="dot" style="--c:${okColor(u.leader.color)}"></span>En tête : <b>${esc(u.leader.name)}</b>${u.leader.human ? ` (${esc(u.leader.pseudo)})` : ''}</div>` : ''}
      <a class="btn pri" href="play.html?u=${encodeURIComponent(u.id)}">Rejoindre</a>
    </article>`).join('');
  } catch (e) { box.innerHTML = '<div class="empty">Impossible de joindre le serveur de jeu.</div>'; }
}

// ---------- création ----------
try { $('#cpseudo').value = localStorage.getItem('cr-pseudo') || ''; } catch (e) {}
$('#cform').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#cname').value.trim(), speed = +document.querySelector('[name=speed]:checked').value, size = document.querySelector('[name=size]:checked').value, priv = document.querySelector('[name=vis]:checked').value === 'priv', creator = $('#cpseudo').value.trim();
  $('#cerr').textContent = '';
  if (name.length < 3) { $('#cerr').textContent = 'Donnez un nom d’au moins 3 caractères.'; $('#cname').focus(); return; }
  if (creator) try { localStorage.setItem('cr-pseudo', creator); } catch (e) {}
  $('#cgo').disabled = true; $('#cgo').textContent = 'L’univers s’éveille…';
  try {
    const r = await fetch('api/universes', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name, speed, priv, creator, size})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.err || 'Création impossible.');
    const url = new URL(`play.html?u=${encodeURIComponent(j.id)}`, location.href).href;
    $('#cdname').textContent = name; $('#clink').textContent = url; $('#center').href = url; $('#cdone').hidden = false;
    loadUniverses(); loadBoard();
  } catch (err) { $('#cerr').textContent = err.message; }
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
  if (!rows.length) { $('#bbody').innerHTML = `<tr><td colspan="6" class="empty">${tab === 'civs' ? 'Aucune civilisation pour l’instant.' : 'Aucun joueur classé pour l’instant : rejoignez un univers public.'}</td></tr>`; return; }
  $('#bbody').innerHTML = rows.map((c, i) => tab === 'civs'
    ? `<tr><td class="rank">${i + 1}</td><td><span class="civ"><span class="dot" style="--c:${okColor(c.color)}"></span>${esc(c.name)}</span></td><td class="hide-s who">${c.human ? esc(c.pseudo) : 'IA'}</td><td class="hide-s who">${esc(c.universe)}</td><td class="num">${c.planets}</td><td class="num"><b>${fmt(c.score)}</b></td></tr>`
    : `<tr><td class="rank">${i + 1}</td><td><b>${esc(c.pseudo)}</b></td><td class="hide-s"><span class="civ"><span class="dot" style="--c:${okColor(c.color)}"></span>${esc(c.name)}</span></td><td class="hide-s who">${esc(c.universe)}</td><td class="num">${c.planets}</td><td class="num"><b>${fmt(c.score)}</b></td></tr>`).join('');
}
async function loadBoard() { try { board = await (await fetch('api/leaderboard')).json(); renderBoard(); } catch (e) { $('#bbody').innerHTML = '<tr><td colspan="6" class="empty">Classement indisponible.</td></tr>'; } }
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b) return; tab = b.dataset.b;
  document.querySelectorAll('.tabs button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  renderBoard();
});

loadUniverses(); loadBoard();
setInterval(() => { loadUniverses(); loadBoard(); }, 30000);
