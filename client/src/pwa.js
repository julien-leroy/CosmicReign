// ===== Application installable (téléphone) =====
// - enregistre le service worker (le jeu devient installable : icône sur l'écran d'accueil, lancement en plein écran) ;
// - sur téléphone, propose d'installer l'appli (Android : vraie invite du navigateur ; iPhone : la marche à suivre) ;
// - en jeu, si l'appli n'est pas installée et que le plein écran est possible, le propose de temps en temps.
// Rien de tout cela dans l'aperçu intégré (iframe) ni hors https.

const KEY = 'cr-pwa';
const ok = typeof window !== 'undefined' && window.top === window && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const installed = () => matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canFull = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !ios();
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const pref = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
const setPref = p => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(pref(), p))); } catch (e) {} };

let deferred = null, shown = 0, timer = null, ctx = 'site';

export function goFullscreen() {
  const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!f) return Promise.resolve(false);
  return Promise.resolve(f.call(el, {navigationUI: 'hide'})).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('any').catch(() => {}); } catch (e) {} return true; }).catch(() => false);
}

function css() {
  if (document.getElementById('pwa-css')) return;
  const s = document.createElement('style'); s.id = 'pwa-css';
  s.textContent = `#pwa{position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:60;display:flex;gap:12px;align-items:center;padding:12px 12px 12px 14px;border-radius:16px;
    background:rgba(10,16,38,.96);border:1px solid rgba(120,160,255,.22);box-shadow:0 14px 40px rgba(0,0,0,.55);color:#e9eef7;font:14px/1.35 Inter,system-ui,sans-serif;transform:translateY(140%);transition:transform .35s cubic-bezier(.2,.8,.3,1)}
    #pwa.on{transform:none}
    #pwa img{width:44px;height:44px;border-radius:11px;flex:none}
    #pwa .t{flex:1;min-width:0}#pwa b{display:block;font-size:15px}#pwa small{color:#9aa6c8;font-size:12.5px}
    #pwa .a{display:flex;flex-direction:column;gap:6px;flex:none}
    #pwa button{font:600 13.5px Inter,system-ui,sans-serif;border-radius:10px;padding:8px 12px;border:1px solid rgba(120,160,255,.25);background:transparent;color:#cfd8f0;cursor:pointer;white-space:nowrap}
    #pwa button.p{background:#3ad1ff;border-color:#3ad1ff;color:#04121c}
    #pwa .ios{display:inline-block;width:15px;height:15px;vertical-align:-3px;margin:0 2px}
    body.in-game #pwa{bottom:calc(66px + env(safe-area-inset-bottom))}`;
  document.head.appendChild(s);
}
function banner(kind) {
  css(); let el = document.getElementById('pwa'); if (el) el.remove();
  el = document.createElement('div'); el.id = 'pwa'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', kind === 'full' ? 'Plein écran' : 'Installer l’application');
  const share = '<svg class="ios" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 13V3M6.5 6.5 10 3l3.5 3.5M5 9H4v8h12V9h-1"/></svg>';
  const T = {
    install: ['Installer Cosmic Reign', 'Une icône sur votre écran d’accueil, le jeu en plein écran, sans barre de navigateur.', 'Installer'],
    ios: ['Installer Cosmic Reign', `Touchez ${share} Partager, puis « Sur l’écran d’accueil » : le jeu s’ouvrira en plein écran.`, null],
    full: ['Jouer en plein écran', 'Plus de place pour la galaxie : la barre du navigateur disparaît.', 'Plein écran']
  }[kind];
  el.innerHTML = `<img src="/app/icon-192.png" alt=""><div class="t"><b>${T[0]}</b><small>${T[1]}</small></div><div class="a">${T[2] ? `<button class="p" data-k="go">${T[2]}</button>` : ''}<button data-k="later">${T[2] ? 'Plus tard' : 'Compris'}</button></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); };
  el.addEventListener('click', async e => {
    const k = e.target.closest('button') && e.target.closest('button').dataset.k; if (!k) return;
    if (k === 'later') { close(); setPref(kind === 'full' ? {fullT: Date.now()} : {instT: Date.now(), instN: (pref().instN || 0) + 1}); return; }
    if (kind === 'install' && deferred) { deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; close(); if (!r || r.outcome !== 'accepted') setPref({instT: Date.now(), instN: (pref().instN || 0) + 1}); return; }
    if (kind === 'full') { close(); goFullscreen(); }
  });
  shown++;
}
// que proposer maintenant ? l'installation d'abord (au plus une fois tous les 3 jours, abandon après 3 refus),
// sinon le plein écran (au plus toutes les 20 minutes de jeu, 2 fois par visite)
function offer() {
  if (!phone() || installed() || document.getElementById('pwa') || document.hidden) return;
  const p = pref(), now = Date.now();
  const instOk = (p.instN || 0) < 3 && now - (p.instT || 0) > 3 * 864e5;
  if (instOk && deferred) return banner('install');
  if (instOk && ios() && ctx === 'game') return banner('ios');
  if (ctx === 'game' && canFull() && !isFull() && shown < 2 && now - (p.fullT || 0) > 20 * 6e4) return banner('full');
}

export function initPWA(where = 'site') {
  ctx = where; if (!ok) return;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; setTimeout(offer, where === 'game' ? 25000 : 6000); });
  addEventListener('appinstalled', () => { deferred = null; const el = document.getElementById('pwa'); if (el) el.remove(); setPref({installed: Date.now()}); });
  if (where === 'game') {
    document.body.classList.add('in-game');
    timer = setTimeout(function tick() { offer(); timer = setTimeout(tick, 5 * 6e4); }, 30000); // une première fois après 30 s, puis on revérifie toutes les 5 minutes
  } else if (ios()) setTimeout(() => { const p = pref(); if (phone() && !installed() && (p.instN || 0) < 3 && Date.now() - (p.instT || 0) > 3 * 864e5) banner('ios'); }, 9000);
}
