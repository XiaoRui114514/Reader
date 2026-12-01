const shellCache = "ennead-shell-v2";
const dataCache = "ennead-data-v1";
const imageCache = "ennead-images-v1";
const scope = new URL(self.registration.scope);
const assets = [
  "index.html", "reader.html", "assets/styles.css", "assets/theme.js",
  "assets/library.js", "assets/catalog.js", "assets/reader.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellCache);
    const entries = await Promise.all(assets.map(async (path) => {
      const url = new URL(path, scope);
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error(`Could not cache ${path}`);
      if (!response.redirected) return [url, response];

      // Pages redirects .html URLs. A navigation needs the cached document without the redirect flag.
      const headers = new Headers(response.headers);
      headers.delete("Content-Encoding");
      headers.delete("Content-Length");
      return [url, new Response(response.body, { headers })];
    }));
    await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
    const catalogCache = await caches.open(dataCache);
    await catalogCache.add(new Request(new URL("chapters/catalog.json", scope), { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const cache of await caches.keys()) {
      if (cache.startsWith("ennead-shell-") && cache !== shellCache) await caches.delete(cache);
    }
    await self.clients.claim();
  })());
});

function offlineResponse() {
  return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
}

async function fromNetwork(event, name, key) {
  try {
    const response = await fetch(event.request);
    const cacheable = name === dataCache ||
      (name === imageCache && response.headers.get("Content-Type")?.startsWith("image/"));
    if (response.ok && cacheable) {
      const copy = response.clone();
      event.waitUntil(caches.open(name).then((cache) => cache.put(key, copy)).catch(() => {}));
    }
    return response;
  } catch {
    return offlineResponse();
  }
}

async function cachedResponse(event, name, key, refresh = false) {
  const network = refresh ? await fromNetwork(event, name, key) : null;
  if (network && network.status < 500) return network;
  const cache = await caches.open(name).catch(() => null);
  const stored = await cache?.match(key).catch(() => null);
  return stored || network || fromNetwork(event, name, key);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) {
    return;
  }

  const path = url.pathname.slice(scope.pathname.length);
  if (request.mode === "navigate") {
    const route = path === "" || path === "index" || path === "index.html" ? "index.html" :
      path === "reader" || path === "reader.html" ? "reader.html" : null;
    if (route) event.respondWith(cachedResponse(event, shellCache, new URL(route, scope)));
  } else if (assets.includes(path)) {
    event.respondWith(cachedResponse(event, shellCache, new URL(path, scope)));
  } else if (path.startsWith("chapters/") && path.endsWith(".json")) {
    event.respondWith(cachedResponse(event, dataCache, url, true));
  } else if (path.startsWith("chapters/") && request.destination === "image") {
    event.respondWith(cachedResponse(event, imageCache, url));
  }
});
