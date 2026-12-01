export const root = new URL("../", import.meta.url);
export const catalogURL = new URL("chapters/catalog.json", root);
export const imageCacheName = "ennead-images-v1";
export const dataCacheName = "ennead-data-v1";
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const imagePattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:avif|gif|jpe?g|png|webp)$/i;

export function readSetting(key) {
  try {
    return localStorage.getItem(`ennead:${key}`);
  } catch {
    return null;
  }
}

export function writeSetting(key, value) {
  try {
    localStorage.setItem(`ennead:${key}`, value);
  } catch {
    // Reading still works when storage is blocked or full.
  }
}

export function readProgress(id) {
  try {
    const saved = JSON.parse(readSetting(`chapter:${id}`));
    if (Number.isInteger(saved?.page) && saved.page >= 0 && Number.isFinite(saved.offset)) {
      return saved;
    }
  } catch {
    // Ignore malformed entries.
  }
  return { page: 0, offset: 0, read: false, updated: 0 };
}

export function readerURL(id) {
  const url = new URL("reader.html", root);
  url.searchParams.set("chapter", id);
  return url.href;
}

export function chapterLabel(chapter) {
  return `第 ${chapter.number} 话`;
}

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function loadCatalog() {
  const catalog = await getJSON(catalogURL);
  if (!Array.isArray(catalog)) throw new Error("Invalid catalog");
  const ids = new Set();
  for (const chapter of catalog) {
    if (!chapter || typeof chapter.id !== "string" || !idPattern.test(chapter.id) ||
        ids.has(chapter.id) || typeof chapter.number !== "string" || !chapter.number.trim() ||
        typeof chapter.title !== "string") {
      throw new Error("Invalid chapter metadata");
    }
    ids.add(chapter.id);
  }
  return catalog;
}

export async function loadChapter(id) {
  if (typeof id !== "string" || !idPattern.test(id)) throw new Error("Invalid chapter ID");
  const directory = new URL(`chapters/${id}/`, root);
  const manifestURL = new URL("pages.json", directory);
  const pages = await getJSON(manifestURL);
  if (!Array.isArray(pages) || !pages.length) throw new Error("Empty chapter");
  for (const page of pages) {
    if (!page || typeof page.file !== "string" || !imagePattern.test(page.file) ||
        !Number.isInteger(page.width) || page.width < 1 ||
        !Number.isInteger(page.height) || page.height < 1) {
      throw new Error("Invalid image metadata");
    }
  }
  return {
    manifestURL,
    pages: pages.map((page) => ({ ...page, url: new URL(page.file, directory).href })),
  };
}

export const offlineSupported = window.isSecureContext &&
  "serviceWorker" in navigator && "caches" in window;

let registration;

export function registerOffline() {
  if (!registration) {
    registration = navigator.serviceWorker.register(new URL("sw.js", root));
  }
  return registration;
}

export async function saveOffline(chapters, report) {
  if (!offlineSupported) throw new Error("Offline storage unavailable");
  const worker = await registerOffline();
  if (!worker.active) {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Service worker activation timed out")), 12000);
      navigator.serviceWorker.ready.then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  const [dataCache, imageCache] = await Promise.all([
    caches.open(dataCacheName),
    caches.open(imageCacheName),
  ]);

  // Catalog and manifests are refreshed on online visits.
  await dataCache.add(catalogURL);
  for (const [index, chapter] of chapters.entries()) {
    report(index, chapters.length);
    const { manifestURL, pages } = await loadChapter(chapter.id);
    await dataCache.add(manifestURL);

    for (let start = 0; start < pages.length; start += 4) {
      const batch = pages.slice(start, start + 4);
      await Promise.all(batch.map(async ({ url }) => {
        if (await imageCache.match(url)) return;
        const response = await fetch(url);
        if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/")) {
          throw new Error("Image unavailable");
        }
        await imageCache.put(url, response);
      }));
    }
  }
}
