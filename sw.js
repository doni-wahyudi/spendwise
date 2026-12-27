const CACHE_NAME = 'spendwise-cache-2026-12-27T00-29-03-799Z';
// Dev registrations pass ?dev=1 and skip caching so Vite HMR stays untouched.
const IS_DEV = new URL(self.location.href).searchParams.has('dev');
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/android-launchericon-192-192.png',
  './icons/android-launchericon-512-512.png',
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  const precache = IS_DEV
    ? Promise.resolve()
    : caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL));

  // On first install (no active SW) or in dev, activate right away.
  // On subsequent updates, wait so the in-app banner can prompt the user to refresh.
  event.waitUntil(
    precache.then(() => {
      if (IS_DEV || !self.registration.active) {
        return self.skipWaiting();
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('spendwise') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (IS_DEV) return;

  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;
  if (url.pathname.endsWith('/version.json')) return;

  // Navigations stay network-first so new deployments are picked up immediately,
  // with the cached shell as the offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('./index.html');
          return cached || Response.error();
        })
    );
    return;
  }

  // Static assets: serve from cache, refresh in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());

      return cached || networkFetch;
    })
  );
});
