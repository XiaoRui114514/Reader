import {
  chapterLabel, loadCatalog, offlineSupported, readProgress, readerURL,
  registerOffline, saveOffline,
} from "./library.js";

const elements = Object.fromEntries([
  "chapters", "empty", "empty-title", "empty-detail", "filters", "jump",
  "offline-status", "resume", "save-library", "search", "search-count", "status", "summary",
].map((id) => [id, document.getElementById(id)]));

const states = { unread: "未读", reading: "阅读中", read: "已读" };

function showEmpty(title, detail) {
  elements.empty.hidden = false;
  elements["empty-title"].textContent = title;
  elements["empty-detail"].textContent = detail;
}

function makeRow(chapter, state) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "chapter-link";
  link.href = readerURL(chapter.id);
  const number = document.createElement("span");
  number.className = "chapter-number";
  number.textContent = chapterLabel(chapter);
  const name = document.createElement("span");
  name.className = "chapter-name";
  name.textContent = chapter.title;
  const status = document.createElement("span");
  status.className = "chapter-state";
  status.dataset.state = state;
  status.textContent = states[state];
  link.append(number, name, status);
  li.append(link);
  return li;
}

const normalize = (value) => value.normalize("NFKC").toLocaleLowerCase().trim();

async function start() {
  if (offlineSupported) registerOffline().catch(() => {});
  const catalog = await loadCatalog();
  elements.summary.textContent = `${catalog.length} 话`;

  if (!catalog.length) {
    showEmpty("暂无章节", "添加本地章节后，目录会显示在这里。");
    return;
  }

  function populate() {
    const query = normalize(elements.search.value);
    const stateFilter = elements.status.value;
    let mostRecent = null;
    let updated = 0;
    const rows = [];

    for (const chapter of catalog) {
      const progress = readProgress(chapter.id);
      const state = progress.read ? "read" : progress.updated ? "reading" : "unread";
      if (progress.updated > updated) {
        mostRecent = chapter;
        updated = progress.updated;
      }
      const matches = [chapter.number, chapter.title, chapterLabel(chapter)]
        .some((value) => normalize(value).includes(query));
      if (matches && (stateFilter === "all" || stateFilter === state)) {
        rows.push(makeRow(chapter, state));
      }
    }

    elements.resume.hidden = !mostRecent;
    if (mostRecent) {
      elements.resume.href = readerURL(mostRecent.id);
      elements.resume.textContent = `继续阅读 · ${chapterLabel(mostRecent)}`;
    }
    elements.chapters.replaceChildren(...rows);
    elements.chapters.hidden = !rows.length;
    elements.empty.hidden = !!rows.length;
    if (!rows.length) showEmpty("没有匹配的章节", "试试其他章节号、标题或阅读状态。");
    elements["search-count"].textContent = `找到 ${rows.length} 话`;
  }

  for (const chapter of catalog) {
    const label = chapter.title ? `${chapterLabel(chapter)} · ${chapter.title}` : chapterLabel(chapter);
    elements.jump.add(new Option(label, chapter.id));
  }
  elements.jump.addEventListener("change", () => {
    if (elements.jump.value) location.href = readerURL(elements.jump.value);
  });
  elements.search.addEventListener("input", populate);
  elements.status.addEventListener("change", populate);
  window.addEventListener("storage", populate);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      elements.jump.value = "";
      populate();
    }
  });

  const save = elements["save-library"];
  const status = elements["offline-status"];
  save.hidden = !offlineSupported;
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.hidden = false;
    status.textContent = "正在准备离线保存…";
    try {
      await saveOffline(catalog, (saved, total) => {
        status.textContent = `正在离线保存 · 已保存 ${saved} / ${total} 话`;
      });
      status.textContent = `已为这台设备离线保存 ${catalog.length} 话。`;
    } catch {
      status.textContent = "离线保存中断。请检查网络和设备存储空间，再试一次。";
    } finally {
      save.disabled = false;
    }
  });

  elements.filters.hidden = false;
  populate();
}

start().catch(() => showEmpty("目录加载失败", "请连接网络后刷新页面。"));
