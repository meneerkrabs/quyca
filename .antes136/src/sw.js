const prefix = 'quyca:' + self.registration.scope + ':';
const version = prefix + 'VERSION';
const assets = new Set(ASSETS.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const page = new URL(req.mode === 'navigate' ? req.url : req.referrer || req.url);
  if (page.searchParams.has('test') && page.searchParams.get('sw') !== '1') return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req, { cache: 'reload' }));
  } else if (assets.has(req.url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(version);
        const hit = await cache.match(req);
        if (hit) return hit;
        const response = await fetch(req);
        // Entregar la respuesta sin esperar a que se escriba en disco. respondWith
        // mantiene activo el evento hasta este punto; waitUntil cubre la escritura.
        if (response.ok) event.waitUntil(cache.put(req, response.clone()).catch(() => {}));
        return response;
      })(),
    );
  }
});
