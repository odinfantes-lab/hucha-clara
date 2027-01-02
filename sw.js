const CACHE_NAME = 'huchaclara-shell-v42';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './logo-casahorro.png?v=42',
  './icon-192.png?v=42',
  './icon-512.png?v=42',
  './icon.svg'
];

const EXTERNAL_PRECACHE = [
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebase.googleapis.com',
  'firebaseinstallations.googleapis.com'
];

const CDN_CACHE_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'www.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        LOCAL_ASSETS.map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          })
        )
      );
      await Promise.allSettled(
        EXTERNAL_PRECACHE.map((url) =>
          fetch(new Request(url, { mode: 'no-cors' })).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) return cache.put(url, res);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (BYPASS_HOSTS.some((h) => url.hostname.includes(h))) return;

  // Archivos locales y navegación: apertura instantánea desde caché (offline-first) + refresco en segundo plano
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request, { ignoreSearch: true }).then((cached) => {
          const networkPromise = fetch(request)
            .then((res) => {
              if (res && res.ok) {
                cache.put(request, res.clone());
              }
              return res;
            })
            .catch(() => null);

          if (cached) {
            event.waitUntil(networkPromise);
            return cached;
          }
          return networkPromise.then(
            (res) => res || cache.match('./index.html') || cache.match('./')
          );
        })
      )
    );
    return;
  }

  // Librerías externas (Tailwind, Chart.js, Google Fonts, SDK Firebase): caché primero + refresco en segundo plano
  if (CDN_CACHE_HOSTS.some((h) => url.hostname === h)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) {
                cache.put(request, res.clone());
              }
              return res;
            })
            .catch(() => null);

          if (cached) {
            event.waitUntil(networkPromise);
            return cached;
          }
          return networkPromise;
        })
      )
    );
  }
});
