// ===== Guide du joueur : les tableaux sont tirés des données du jeu, ils restent donc toujours à jour =====
import {BLD, BORDER, PROJ, TECH, SHIP, SK, ZT, ARTS, DOCS, PT} from './data.js';
import {initPWA} from './pwa.js';
initPWA('site');

const $ = s => document.querySelector(s);
const cost = c => Object.entries(c).map(([k, v]) => `<span class="r"><i class="res-${k}"></i>${v.toLocaleString('fr-FR')}</span>`).join(' ');
const time = s => s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toLocaleString('fr-FR', {maximumFractionDigits: 1})} h`;
const table = (id, head, rows) => { $(id).innerHTML = `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${head[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; };
const reqB = req => req ? Object.entries(req).map(([k, l]) => `${BLD[k].n} ${l}`).join(', ') : '';
const reqT = req => Object.entries(req || {}).map(([k, l]) => `${TECH[k].n} ${l}`).join(', ');

table('#t-bld', ['Bâtiment', 'Rôle', 'Coût (niveau 1)', 'Ouvriers / niv.', 'Requis'],
  BORDER.map(k => { const b = BLD[k]; return [b.n, b.d, cost(b.base), b.wk ? `${b.wk.toLocaleString('fr-FR')} M` : '—', [reqB(b.req), b.cap ? 'Capitale' : ''].filter(Boolean).join(', ') || '—']; }));

table('#t-proj', ['Projet', 'Effet', 'Coût', 'Durée', 'Requis'],
  Object.values(PROJ).map(p => [p.n, p.d, cost(p.base), time(p.t), reqB(p.req && p.req.b) || '—']));

table('#t-tech', ['Domaine', 'Effet', 'Plafonné par', 'Coût (niveau 1)'],
  Object.values(TECH).map(t => [t.n, t.d, BLD[t.bld].n, cost(t.base)]));

table('#t-ship', ['Vaisseau', 'Rôle', 'Attaque', 'Coque', 'Soute', 'Coût', 'Requis'],
  SK.map(k => { const s = SHIP[k]; return [s.n, s.d, s.atk || '—', s.hp, s.cargo, cost(s.cost), [`Chantier ${s.cha}`, reqT(s.req)].filter(Boolean).join(', ')]; }));

table('#t-zone', ['Danger', 'Zone', 'Description', 'Butin typique'],
  ZT.map(z => [`<span style="color:${z.col}">${'★'.repeat(z.tier)}</span>`, z.n, z.d, cost(z.loot)]));

table('#t-art', ['Artefact', 'Bonus'], Object.values(ARTS).map(a => [a.n, a.d]));

$('#t-doc').innerHTML = Object.values(DOCS).map(d => `<div class="card"><b>${d.n}</b><p>${d.d}</p></div>`).join('');

const RICH = r => [['M', 'métal'], ['E', 'énergie'], ['C', 'cristaux']].map(([k, n]) => `${n} ×${String(r[k]).replace('.', ',')}`).join(', ');
table('#t-pt', ['Type', 'Habitabilité', 'Richesses', 'Pour coloniser'],
  Object.values(PT).map(p => [p.n, `${Math.round(p.hab * 100)} %`, RICH(p.rich), p.bio ? `Biologie ${p.bio}` : 'dès le départ']));

// sommaire, avec la section en cours surlignée
const secs = [...document.querySelectorAll('.g-sec')];
$('#toc').innerHTML = secs.map(s => `<li><a href="#${s.id}">${s.querySelector('h2').textContent}</a></li>`).join('');
const links = new Map([...document.querySelectorAll('#toc a')].map(a => [a.getAttribute('href').slice(1), a]));
const io = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { links.forEach(a => a.classList.remove('on')); const a = links.get(e.target.id); if (a) a.classList.add('on'); }
}, {rootMargin: '-20% 0px -70% 0px'});
secs.forEach(s => io.observe(s));
