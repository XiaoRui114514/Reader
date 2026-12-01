# Ennead 在线目录

Cloudflare Pages Function 请求固定的《Ennead》原站目录地址，并展示当次响应中识别到的章节号。本页提供目录文字查询。目录条目数取决于原站响应。

## Cloudflare Pages

在 Cloudflare 的 **Workers & Pages** 创建 Pages 项目并连接此 GitHub 仓库。生产分支选 `main`，框架选 **None**，构建命令留空，构建输出目录填 `public`，根目录使用仓库根目录。

部署后打开项目首页或 `/manga/ennead`。这两个地址使用同一个 Pages Function。
