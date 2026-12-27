# 海色限定图鉴 · Web 部署分支 (`web-deploy`)

本分支同时支持三种线上部署形态，前端会自动识别运行环境（在线服务器模式 / 纯静态托管模式）：

- **自建服务器 / VPS / Docker**：完整实时扫描引擎 + 定时后台自动更新 + 可选扫描管理口令保护 + 图片/音频本地代理下载。
- **GitHub Pages**：纯静态托管 + 内置 GitHub Actions 每日定时扫描（维护后也可手动一键触发），立绘与语音浏览器直连舰C资源服务器，零流量成本。
- **Cloudflare（Workers Static Assets / Cloudflare Pages）**：内置 `wrangler.jsonc`，支持一键部署静态站点。

---

## 方式一：自建服务器 / VPS（推荐 Docker）

```bash
git clone -b web-deploy <你的仓库地址> kc-seasonal-album
cd kc-seasonal-album
docker compose up -d --build
```

常用环境变量（在 `docker-compose.yml` 中配置）：
- `PORT`：监听端口（默认 `3842`）
- `HOST`：绑定地址（容器内默认 `0.0.0.0`）
- `AUTO_SCAN_INTERVAL_HOURS`：每隔多少小时后台自动刷新实装数据（如 `12`，设为 `0` 关闭）
- `SCAN_SECRET`：公网部署建议设置口令，设置后点击页面“同步最新实装”需输入口令验证，避免陌生访客反复触发全舰扫描。

也可不使用 Docker 直接运行：
```bash
npm ci
npm run build
HOST=0.0.0.0 PORT=3842 AUTO_SCAN_INTERVAL_HOURS=12 npm start
```

---

## 方式二：GitHub Pages（全自动定时更新）

1. 将本仓库推送到 GitHub，并确保包含 `web-deploy` 分支。
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 内置工作流 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) 将自动：
   - 每天 UTC 12:00（北京时间 20:00 / 东京时间 21:00）自动扫描一次最新实装并重新部署；
   - 每次舰C维护结束后，也可在 **Actions → Scan & Deploy Static Album → Run workflow** 手动触发立即更新；
   - 已自动配置 `actions/cache` 缓存常驻立绘指纹与常驻语音基准库，后续每次刷新仅需约 1~2 分钟。

---

## 方式三：Cloudflare 部署

### A. Cloudflare Workers Static Assets（官方推荐）
```bash
npm ci
VITE_STATIC_MODE=true npm run build:static:scan
npx wrangler deploy
```
配置文件见 `wrangler.jsonc`（已启用 SPA 回退与观测日志）。

### B. Cloudflare Pages（连接 Git 仓库）
在 Cloudflare Dashboard 连接仓库并选择 `web-deploy` 分支：
- **构建命令**：`npm run build:static:scan`（若已提交本地快照也可用 `npm run build:static`）
- **输出目录**：`dist`
- **环境变量**：`VITE_STATIC_MODE=true`、`NODE_VERSION=22`

> 提示：你也可以用 GitHub Actions 定期执行 `npm run build:static:scan` 后调用 `wrangler deploy` / Cloudflare Deploy Hook，实现全自动定时更新！
