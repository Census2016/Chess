const CACHE_NAME = 'chess-trainer-v6';
const CORE_ASSETS = [
  './',
  './index.html',
  './app.js',
  './openings.js',
  './manifest.json'
];
const OPTIONAL_ENGINE_ASSETS = [
  './stockfish-19-lite-single.js',
  './stockfish-19-lite-single.wasm'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      for (const asset of OPTIONAL_ENGINE_ASSETS) {
        try {
          const res = await fetch(asset);
          if (res.ok) await cache.put(asset, res);
        } catch (e) {}
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request).then((networkRes) => {
        if (networkRes && networkRes.status === 200 && event.request.method === 'GET') {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkRes;
      }).catch(() => cached);
    })
  );
});
