const catalogURL = "https://www.manganato.gg/manga/ennead";
const chapterPath = /\/manga\/ennead\/chapter-([0-9]+(?:[.-][0-9]+)?)(?=[/?#"'\s<>&]|$)/gi;

function render(status, content) {
  return new Response(`<!doctype html>
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#151311">
  <title>Ennead · 在线目录</title>
  <script src="/assets/theme.js"></script>
  <link rel="stylesheet" href="/assets/styles.css">
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/"><span class="brand-mark" aria-hidden="true"></span>Ennead</a>
      <button class="button" type="button" data-theme-toggle>浅色模式</button>
    </div>
  </header>
  <main class="container catalog-main">
    <div class="section-header">
      <h1>Ennead 在线目录</h1>
      <a class="button" href="/manga/ennead">刷新目录</a>
    </div>
    <p class="notice">此页展示从原站目录识别到的章节号。</p>
    ${content}
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; base-uri 'none'; object-src 'none'",
    },
  });
}

export async function onRequestGet() {
  const unavailable = '<p class="empty" role="status">暂时无法获取在线目录，请稍后刷新。</p>';
  let html;
  try {
    const upstream = await fetch(catalogURL, {
      headers: { Accept: "text/html" },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok || !upstream.headers.get("Content-Type")?.includes("text/html")) {
      await upstream.body?.cancel();
      return render(502, unavailable);
    }
    html = await upstream.text();
  } catch {
    return render(502, unavailable);
  }

  if (!/<title\b[^>]*>\s*Ennead\b/i.test(html)) return render(502, unavailable);

  const chapterNumbers = new Set(
    Array.from(html.matchAll(chapterPath), (entry) => entry[1].replace("-", ".")),
  );
  if (!chapterNumbers.size) {
    return render(200, '<p class="empty" role="status">此次响应中没有识别到章节号。</p>');
  }

  const collator = new Intl.Collator("zh-CN", { numeric: true });
  const rows = [...chapterNumbers].sort(collator.compare).reverse().map((number) => (
    `<li class="chapter-number">第 ${number} 话</li>`
  ));
  return render(200, `<ul class="chapters" aria-label="原站章节号">${rows.join("")}</ul>`);
}
