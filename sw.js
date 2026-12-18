// Service Worker: macht die App offline spielbar.
// Bei jeder Änderung an Dateien VERSION erhöhen, damit iPhones das Update laden.
const CACHE_PREFIX = `woischi-games:${self.registration.scope}:`;
const VERSION = CACHE_PREFIX + 'v6';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/games.js', 'js/core/storage.js', 'js/core/sound.js', 'js/core/ui.js',
  'games/paket-sort/game.js', 'games/paket-sort/logic.js',
  'games/parkplatz/game.js', 'games/parkplatz/logic.js',
  'games/busbahnhof/game.js', 'games/busbahnhof/logic.js',
  'icons/icon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys
      .filter((k) => k.startsWith(CACHE_PREFIX) && k !== VERSION)
      .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst Netz (für Updates), bei Offline aus dem Speicher
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { cacheName: VERSION, ignoreSearch: true }))
  );
});
