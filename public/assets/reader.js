import {
  chapterLabel, loadCatalog, loadChapter, offlineSupported, readProgress, readerURL,
  readSetting, registerOffline, saveOffline, writeSetting,
} from "./library.js";

const elements = Object.fromEntries([
  "chapter-nav", "chapter-title", "full-screen", "mode-paged", "mode-scroll", "next-chapter",
  "next-page", "page-count", "page-nav", "previous-chapter", "previous-page", "reader-actions",
  "reader-header", "reader-message", "reader-pages", "reader-progress", "reader-status", "save-chapter",
].map((id) => [id, document.getElementById(id)]));

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const requestedID = new URLSearchParams(location.search).get("chapter");
history.scrollRestoration = "manual";

function setChapterLink(id, chapter) {
  const link = elements[id];
  if (chapter) {
    link.href = readerURL(chapter.id);
    link.title = chapterLabel(chapter);
    link.hidden = false;
  }
}

function makePage(page, index) {
  const figure = document.createElement("figure");
  figure.className = "reader-page";
  figure.style.setProperty("--page-aspect", `${page.width} / ${page.height}`);
  const image = document.createElement("img");
  image.alt = `第 ${index + 1} 页`;
  image.width = page.width;
  image.height = page.height;
  image.loading = "lazy";
  image.decoding = "async";
  const retry = document.createElement("button");
  retry.className = "button quiet";
  retry.type = "button";
  retry.textContent = "图片加载失败 · 重试";
  retry.hidden = true;
  retry.addEventListener("click", () => {
    retry.hidden = true;
    image.removeAttribute("src");
    image.loading = "eager";
    image.src = page.url;
  });
  image.addEventListener("error", () => {
    retry.hidden = false;
    figure.dataset.failed = "";
  });
  image.addEventListener("load", () => {
    retry.hidden = true;
    delete figure.dataset.failed;
  });
  figure.append(image, retry);
  return { figure, image, url: page.url };
}

function bindFullscreen() {
  const button = elements["full-screen"];
  let fallback = false;

  function refresh() {
    const active = !!document.fullscreenElement || fallback;
    document.body.classList.toggle("fullscreen", active);
    button.textContent = active ? "退出全屏" : "全屏";
    button.setAttribute("aria-pressed", active);
  }

  button.addEventListener("click", async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (fallback) {
      fallback = false;
    } else {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        fallback = true;
      }
    }
    refresh();
  });
  document.addEventListener("fullscreenchange", refresh);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && fallback) {
      fallback = false;
      refresh();
    }
  });
}

function bindOffline(chapter) {
  const save = elements["save-chapter"];
  const status = elements["reader-status"];
  save.hidden = !offlineSupported;
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.hidden = false;
    status.textContent = "正在离线保存本章…";
    try {
      await saveOffline([chapter], () => {});
      status.textContent = "本章已保存到这台设备，可离线阅读。";
    } catch {
      status.textContent = "离线保存中断。请检查网络和设备存储空间，再试一次。";
    } finally {
      save.disabled = false;
    }
  });
}

function openReader(chapter, pages) {
  const gallery = elements["reader-pages"];
  const header = elements["reader-header"];
  const figures = pages.map(makePage);
  const previous = elements["previous-page"];
  const next = elements["next-page"];
  const last = figures.length - 1;
  const saved = readProgress(chapter.id);
  let index = clamp(saved.page, 0, last);
  let offset = clamp(saved.offset, 0, 1);
  let read = !!saved.read;
  let mode = readSetting("mode") === "paged" ? "paged" : "scroll";
  let restoring = false;
  let scrollFrame = 0;
  let restoreFrame = 0;
  let saveTimer = 0;
  let lastSaved = "";

  gallery.append(...figures.map(({ figure }) => figure));

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const position = { page: index, offset: Math.round(offset * 10000) / 10000, read };
    const signature = JSON.stringify(position);
    if (signature !== lastSaved) {
      writeSetting(`chapter:${chapter.id}`, JSON.stringify({ ...position, updated: Date.now() }));
      lastSaved = signature;
    }
  }

  function loadPage(pageIndex, eager = false) {
    const page = figures[pageIndex];
    if (!page) return;
    if (eager) page.image.loading = "eager";
    if (!page.image.hasAttribute("src")) page.image.src = page.url;
  }

  function refreshUI() {
    const page = figures[index];
    const rect = page.figure.getBoundingClientRect();
    const visibleFraction = clamp((window.innerHeight - rect.top) / rect.height, 0, 1);
    const progressValue = Math.round(100 * (index + visibleFraction) / figures.length);

    elements["page-count"].textContent = `${index + 1} / ${figures.length} 页`;
    elements["reader-progress"].value = progressValue;
    previous.disabled = index === 0;
    next.disabled = index === last;
    elements["chapter-nav"].hidden = mode === "paged" && index !== last;
    if (figures[last].image.naturalWidth &&
        !figures[last].figure.hidden &&
        figures[last].figure.getBoundingClientRect().bottom <= window.innerHeight + 2) {
      read = true;
    }

    loadPage(index + 1, true);
    if (!saveTimer) saveTimer = window.setTimeout(persist, 200);
  }

  function activePage(anchor) {
    let low = 0;
    let high = last;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (figures[middle].figure.getBoundingClientRect().top <= anchor + 2) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  function updatePosition() {
    if (restoring) return;
    const anchor = header.getBoundingClientRect().bottom;
    if (mode === "scroll") index = activePage(anchor);
    const rect = figures[index].figure.getBoundingClientRect();
    offset = clamp((anchor - rect.top) / rect.height, 0, 1);
    refreshUI();
  }

  function scheduleUpdate() {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      updatePosition();
    });
  }

  function show(pageIndex, pageOffset) {
    restoring = true;
    cancelAnimationFrame(restoreFrame);
    index = pageIndex;
    offset = pageOffset;
    gallery.dataset.mode = mode;
    const paged = mode === "paged";
    elements["mode-scroll"].setAttribute("aria-pressed", !paged);
    elements["mode-paged"].setAttribute("aria-pressed", paged);
    elements["page-nav"].hidden = !paged;

    loadPage(index, true);
    loadPage(index + 1, true);
    figures.forEach(({ figure }, itemIndex) => {
      figure.hidden = paged && itemIndex !== index;
      if (!paged) loadPage(itemIndex);
    });
    refreshUI();

    restoreFrame = requestAnimationFrame(() => {
      const windowPosition = window.scrollY;
      const rect = figures[index].figure.getBoundingClientRect();
      const anchor = header.getBoundingClientRect().bottom;
      window.scrollTo(0, windowPosition + rect.top + offset * rect.height - anchor);
      restoreFrame = requestAnimationFrame(() => {
        restoring = false;
        refreshUI();
      });
    });
  }

  function setMode(newMode) {
    if (mode === newMode) return;
    updatePosition();
    mode = newMode;
    writeSetting("mode", newMode);
    show(index, offset);
  }

  function turn(step) {
    if (mode !== "paged") return;
    const target = index + step;
    if (target >= 0 && target <= last) show(target, 0);
  }

  elements["mode-scroll"].addEventListener("click", () => setMode("scroll"));
  elements["mode-paged"].addEventListener("click", () => setMode("paged"));
  previous.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  window.addEventListener("keydown", (event) => {
    if (mode !== "paged" || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      turn(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  let touch;
  gallery.addEventListener("pointerdown", (event) => {
    if (mode === "paged" && event.pointerType === "touch" && event.isPrimary) {
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  gallery.addEventListener("pointercancel", () => { touch = null; });
  gallery.addEventListener("pointerup", (event) => {
    if (!touch || event.pointerId !== touch.id) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  });

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("pagehide", persist);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persist();
  });
  figures[last].image.addEventListener("load", () => {
    if (!restoring) refreshUI();
  });
  show(index, offset);
}

async function start() {
  if (offlineSupported) registerOffline().catch(() => {});
  if (!requestedID) {
    elements["reader-message"].textContent = "请从目录选择章节。";
    return;
  }

  const catalog = await loadCatalog();
  const chapterIndex = catalog.findIndex((chapter) => chapter.id === requestedID);
  if (chapterIndex === -1) {
    elements["reader-message"].textContent = "找不到此章节，请返回目录。";
    return;
  }

  const chapter = catalog[chapterIndex];
  const label = chapter.title ? `${chapterLabel(chapter)} · ${chapter.title}` : chapterLabel(chapter);
  document.title = `${label} · Ennead`;
  elements["chapter-title"].textContent = label;
  const { pages } = await loadChapter(chapter.id);

  elements["reader-message"].hidden = true;
  elements["reader-actions"].hidden = false;
  elements["reader-progress"].hidden = false;
  elements["page-count"].hidden = false;
  setChapterLink("previous-chapter", catalog[chapterIndex - 1]);
  setChapterLink("next-chapter", catalog[chapterIndex + 1]);
  bindFullscreen();
  bindOffline(chapter);
  openReader(chapter, pages);
}

start().catch(() => {
  elements["reader-message"].textContent = "章节加载失败，请连接网络后刷新页面。";
});
