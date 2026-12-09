// Vrindopnishad Scoped Offline Audio Service Worker
// Strictly serves pinned `/audio/music/*` and `/media/music-covers/*` entries from
// `vrind-music-offline-v1` Cache Storage when offline — NEVER caches SSR HTML pages!

const OFFLINE_CACHE = 'vrind-music-offline-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let pathname = '';
  try {
    pathname = new URL(req.url).pathname;
  } catch {
    return;
  }

  const isMusicAsset =
    pathname.startsWith('/audio/music/') || pathname.startsWith('/media/music-covers/');
  if (!isMusicAsset) return;

  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(OFFLINE_CACHE);
        const cached = await cache.match(req.url);
        if (cached) return cached;
      } catch {}
      return fetch(req);
    })()
  );
});
