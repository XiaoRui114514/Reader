# Ennead 静态阅读器

项目使用 HTML、CSS 和 JavaScript。已提供章节目录和阅读器，初始目录为空。所有站点文件位于 `public/`。

[《Ennead》剧情梗概](STORY.md)

## 本地预览

在项目根目录运行：

```sh
python3 -m http.server 3000 --directory public
```

访问 `http://localhost:3000/`。Service Worker 需要 HTTPS 或 localhost，离线功能通过浏览器缓存实现。

## 添加本地章节

仅添加适合读者年龄、且有权发布的图片。目录按 `public/chapters/catalog.json` 中的顺序展示。每一话使用一个唯一且稳定的 `id`，由字母、数字、短横线或下划线组成，以字母或数字开头。章节编号用字符串表示，可以包含小数或卷号。标题可以为空字符串。

在 `public/chapters/catalog.json` 填入章节条目：

```json
[
  { "id": "chapter-001", "number": "1", "title": "首话" }
]
```

将该章节的图片与 `pages.json` 一起放入 `public/chapters/chapter-001/`。按阅读顺序列出文件名和实际像素尺寸：

```json
[
  { "file": "001.webp", "width": 1000, "height": 1600 },
  { "file": "002.webp", "width": 1000, "height": 1600 }
]
```

支持 AVIF、GIF、JPEG、PNG 和 WebP。图片文件名以字母或数字开头，可以包含短横线、下划线和点。图片更新时使用新文件名，并同步修改清单，以便浏览器读取新版本。更新站点的 HTML、CSS 或 JavaScript 时，递增 `public/sw.js` 中的 `shellCache` 版本。

## Cloudflare Pages

在 Cloudflare 的 **Workers & Pages** 中创建 Pages 项目并连接 GitHub 仓库。框架选 **None**，生产分支选 `main`，构建命令留空，构建输出目录填 `public`。部署后用生成的 HTTPS 地址访问。

## 阅读与离线

- 目录支持按章节号和标题搜索、按阅读状态筛选，以及直接跳转。
- 阅读器默认上下滚动。在翻页模式下可使用按钮、键盘左右方向键或横向滑动。
- 本章位置、已读状态、主题与阅读模式保存在当前浏览器。读到末页底部时标记为已读。
- 首次访问后会缓存网页。联网时可在阅读页选择「离线保存」，或在目录中选择「离线保存全部」。等待保存完成，即可在同一浏览器离线打开对应章节。缓存占用本机空间，清除网站数据会删除缓存和阅读进度。
