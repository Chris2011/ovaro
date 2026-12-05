// Ovaro's service worker: the app opens without a network. Pages come from the network first and fall back to the
// cached app; the app's built files under /assets/ (hashed, so they never change) come from the cache first, other
// files of the app (plugin catalog, manifest, icons) from the network first. Other sites (Asana, AI
// models) are never cached. Data stays in IndexedDB as always – this only keeps the app's code at hand.
const CACHE = 'ovaro-app-v3';
// where the app lives: / normally, /<repository>/ on GitHub Pages – the folder of this file
const BASE = new URL('./', self.location.href).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([BASE, `${BASE}manifest.webmanifest`])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith(`${BASE}api/`)) {
    return;
  }
  const fresh = (key) =>
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(key, copy));
        }
        return response;
      })
      .catch(() => caches.match(key));
  if (request.mode === 'navigate') {
    event.respondWith(fresh(BASE));
    return;
  }
  if (!url.pathname.startsWith(`${BASE}assets/`)) {
    event.respondWith(fresh(request));
    return;
  }
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
