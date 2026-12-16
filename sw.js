// Offline cache: network first (so updates arrive), cache as fallback.
const CACHE = 'symbol-lock-v2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'manifest.webmanifest',
  'art/velvet.webp', 'art/frame.webp', 'art/crest.webp', 'art/padlock.webp',
  'sets.js'];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILES);
  // Every set's icons, so any set works offline (list written by design/sets/make_sets_js.py).
  try { await c.addAll(await (await fetch('icons/list.json', { cache: 'no-store' })).json()); } catch { /* best effort */ }
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
