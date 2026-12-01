// Retire the previous reader's service worker and its caches on existing devices.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => (
      name.startsWith("ennead-shell-") ||
      name === "ennead-data-v1" ||
      name === "ennead-images-v1"
    )).map((name) => caches.delete(name)));
    await self.registration.unregister();
  })());
});
