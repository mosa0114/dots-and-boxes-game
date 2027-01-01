const CACHE_NAME = 'dots-and-boxes-v40';
// Automatically populated at build time by offlinePrecacheSwPlugin with ALL dist/ HTML, JS, CSS, AI Worker, and icons!
const PRECACHE_ASSETS = /*__PRECACHE_ASSETS__*/[];

const FALLBACK_CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
];

function absUrl(relPath) {
  return new URL(relPath, self.location.href).href;
}

self.addEventListener('install', (event) => {
  const toCache = PRECACHE_ASSETS.length > 0 ? PRECACHE_ASSETS : FALLBACK_CORE_ASSETS;
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        toCache.map((assetPath) => {
          const fullUrl = absUrl(assetPath);
          return fetch(fullUrl, { cache: 'no-cache' })
            .then((res) => {
              if (res && res.ok) return cache.put(fullUrl, res);
              return undefined;
            })
            .catch(() => undefined);
        }),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // NEVER intercept cross-origin requests (Firebase RTDB, Google Fonts, etc.) or API/Socket endpoints
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/api')) {
    return;
  }

  const cleanUrl = `${url.origin}${url.pathname}`;

  // 1. HTML Navigation: Network-First (cache: 'no-store' to never serve stale deploys) + bulletproof Offline App Shell fallback!
  const isNavigation =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html');

  if (isNavigation) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(absUrl('./index.html'), clone.clone());
              cache.put(absUrl('./'), clone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const match =
            (await cache.match(cleanUrl, { ignoreVary: true })) ||
            (await cache.match(absUrl('./index.html'), { ignoreVary: true })) ||
            (await cache.match(absUrl('./'), { ignoreVary: true }));
          return match || new Response('Offline', { status: 503, statusText: 'Offline' });
        }),
    );
    return;
  }

  // 2. Content-hashed build assets (assets/*.js, assets/*.css, ai.worker-*.js):
  // Cache-First by clean URL + ignoreVary so Vite crossorigin module scripts ALWAYS hit cache offline!
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(cleanUrl, { ignoreVary: true })) ||
          (await cache.match(event.request, { ignoreVary: true, ignoreSearch: true }));
        if (cached) return cached;
        try {
          const response = await fetch(event.request);
          if (response.ok) {
            cache.put(cleanUrl, response.clone());
          }
          return response;
        } catch {
          return new Response('', { status: 503, statusText: 'Offline Asset' });
        }
      }),
    );
    return;
  }

  // 3. Icons / Manifest / Other same-origin static files: Cache-First with Network update fallback
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached =
        (await cache.match(cleanUrl, { ignoreVary: true })) ||
        (await cache.match(event.request, { ignoreVary: true, ignoreSearch: true }));
      if (cached) return cached;
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          cache.put(cleanUrl, response.clone());
        }
        return response;
      } catch {
        return new Response('', { status: 503, statusText: 'Offline' });
      }
    }),
  );
});
