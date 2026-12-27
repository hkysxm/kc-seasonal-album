# 海色限定图鉴 · poi 浏览器插件版 (`poi-plugin` 分支)

直接在 `poi` 舰娘浏览器内以独立窗口运行的期间限定立绘 & 语音监测插件。

## 与 poi / 海色相簿的零浪费资源共享机制

本插件专为**最小磁盘占用**与**深度复用现有资源**设计，**运行时零 `node_modules` 依赖**，整个插件本体仅约 **133 KB**：

1. **与海色相簿 100% 共用游戏缓存（零重复 PNG / MP3）**
   - 直接读取 `poi` 设置的缓存目录 `<poi.misc.cache.path>/KanColle/`（同样支持 `.hack.` 魔改立绘与语音文件），已缓存的立绘和语音直接从本地 `file://` 秒开，绝不单独复制或保存第二份图片/音频缓存。
2. **与 poi / 海色相簿共用游戏主数据（零重复 `start2.json`）**
   - 优先直读 `poi` 内存中的实时 `const.$ships` / `const.$shipgraph`（维护后登录游戏即 0 延迟同步「時津風改二」等最新改造，永不滞后）；
   - 未登录游戏时自动复用海色相簿已保存的 `<APPDATA_PATH>/navy-album/master.json`；
   - 两者均无时才从 `Tibowl/api_start2` 仅拉取到内存，不在磁盘落盘冗余副本。
3. **与 `poi-plugin-subtitle` 共用字幕库（零重复 12MB 字幕 JSON）**
   - 直接读取 `<APPDATA_PATH>/poi-plugin-subtitle/i18n/` 或 `poi-plugin-subtitle/data/` 内的中日文字幕文件。
4. **原生 Chromium `<canvas>` 像素级去重（零 `pngjs` 依赖）**
   - 使用 Electron 内置 `<canvas>` 完成 64×64 RGBA 视觉比对，自动剔除下线回归常驻与 PNG 重压缩误报，无需安装任何第三方图像处理依赖。
5. **联动海色相簿 IPC & 遵循 poi 设置**
   - 自动检测 `window.ipc.access('NavyAlbum')`，已安装海色相簿时，详情页支持一键**“在海色相簿中查看”**；
   - 自动跟随 `poi` 当前服务器地址与音量设置；
   - 监听 `api_start2/getData`，游戏维护登录后自动提示同步最新限定实装，并支持按需从日Wiki（`wikiwiki.jp/kancolle/`）拉取最新季节台词。
6. **自身仅存轻量元数据索引**
   - 仅在 `<APPDATA_PATH>/poi-plugin-seasonal-album/` 保存紧凑 JSON 指纹索引（约百 KB 级），不存储任何媒体文件。

---

## 安装方法

### 方式一：在 poi 界面拖入 `.tgz` 安装包（推荐，免 npm 账号）
1. 在本分支运行 `npm run pack` 生成 `poi-plugin-seasonal-album-1.0.0.tgz`（约 35 KB，仅含 `package.json`、`index.js`、`README.md`，零冗余依赖）。
2. 打开 `poi` → 设置 → **扩展程序** → **高级设置** → 将 `.tgz` 文件直接拖入**「从文件安装插件」**区域（或点击选择文件），等待安装完成后重启/启用即可。

### 方式二：Windows 一键脚本安装
直接双击本目录下的 `安装到poi.bat`，脚本会将 `package.json`、`index.js`、`README.md`（无需 `node_modules`）复制到 `%APPDATA%\poi\plugins\node_modules\poi-plugin-seasonal-album`，重启 `poi` 即可使用。

### 方式三：手动复制安装
1. 将本分支的 `package.json`、`index.js`、`README.md` 复制到 `%APPDATA%\poi\plugins\node_modules\poi-plugin-seasonal-album\`（macOS/Linux 为 `~/.config/poi/plugins/node_modules/poi-plugin-seasonal-album/`）。
2. 重启 `poi`，在顶部/侧边插件菜单点击 **海色限定图鉴** 打开窗口。

### 后续迭代完成后发布到 npm（支持「直接从 npm 服务器安装」）
`package.json` 已配置好 `files` 白名单、`author` 与 `poiPlugin` 元信息，后续需要发布到 npm 时只需：
```bash
npm run build
npm login
npm publish
```
发布后即可在 `poi` → 扩展程序 →「直接从 npm 服务器安装」输入 `poi-plugin-seasonal-album` 一键安装并接收自动更新。

### 从源码重新构建（开发用）
```bash
npm install
npm run build
npm run test:smoke
npm run pack
```
