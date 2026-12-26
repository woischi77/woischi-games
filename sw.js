// Service Worker: macht die App offline spielbar.
// Bei jeder Änderung an Dateien VERSION erhöhen, damit iPhones das Update laden.
const CACHE_PREFIX = `woischi-games:${self.registration.scope}:`;
const VERSION = CACHE_PREFIX + 'v10';
const FILES = [
  'css/sudoku.css', 'games/sudoku/game.js', 'games/sudoku/logic.js',
  'games/tanja/collection.js',
  'games/tanja/art/falter.js', 'games/tanja/art/falter.webp',
  'games/tanja/art/katze.js', 'games/tanja/art/katze.webp',
  'games/tanja/art/bergsee.js', 'games/tanja/art/bergsee.webp',
  'games/tanja/art/rosen.js', 'games/tanja/art/rosen.webp',
  'games/tanja/art/cafe.js', 'games/tanja/art/cafe.webp',
  'games/tanja/photos.js', 'games/tanja/comic.js', 'games/tanja/prepare.js',
  'css/tanja.css', 'games/tanja/game.js', 'games/tanja/shared.js', 'games/tanja/motifs.js', 'games/tanja/paint.js',
  'games/tanja/gravity.js', 'games/tanja/blocks.js', 'games/tanja/levels.js',
  'games/tanja/bites.js', 'games/tanja/beetles.js',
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

