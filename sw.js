// Offline cache: network first (so updates arrive), cache as fallback.
const CACHE = 'symbol-lock-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'manifest.webmanifest',
  'art/velvet.webp', 'art/frame.webp', 'art/crest.webp', 'art/padlock.webp',
  ...['armchair', 'bed', 'whip', 'handcuffs', 'heel', 'mouth'].map(n => `icons/${n}.webp`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
