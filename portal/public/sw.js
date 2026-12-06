// Until Ovaro 0.2.0 the app itself ran on this site, with a service worker that kept it for offline use. The site is
// the plugin portal now: this worker replaces the old one, removes its cache and itself, and reloads the open pages,
// so a visitor who had the app open gets the portal instead.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        client.navigate(client.url);
      }
    })(),
  );
});
