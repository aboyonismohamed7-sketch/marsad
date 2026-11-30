// Marsad service worker.
// - Pages: network first, fall back to the cached copy when offline.
// - Static assets (/_next/static, icons): cache first (file names are content-hashed).
// - /api/signals: network first, fall back to the last result so the dashboard still opens offline.
const VERSION = 'v1';
const PAGES = `marsad-pages-${VERSION}`;
const STATIC = `marsad-static-${VERSION}`;
const DATA = `marsad-data-${VERSION}`;
const PRECACHE = ['/ar', '/en', '/he', '/ar/dashboard', '/en/dashboard', '/he/dashboard'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGES).then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keep = [PAGES, STATIC, DATA];
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request, { ignoreSearch: cacheName === PAGES });
    if (hit) return hit;
    throw new Error('offline');
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/signals')) {
    event.respondWith(networkFirst(request, DATA));
  } else if (url.pathname.startsWith('/_next/static/') || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, PAGES));
  }
});
