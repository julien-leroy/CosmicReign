// Service worker de Cosmic Reign : rend le jeu installable et garde une copie des pages pour démarrer hors ligne.
// Réseau d'abord (le jeu reste toujours à jour) ; le cache ne sert qu'en secours. L'API et le temps réel ne passent jamais par ici.
const CACHE = 'cr-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/play.html', '/guide.html', '/manifest.webmanifest', '/app/icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok && (r.mode === 'navigate' || /\.(js|css|webp|png|svg|json|webmanifest)$/.test(u.pathname))) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('/play.html') : Response.error()))));
});
