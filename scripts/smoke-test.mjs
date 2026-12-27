import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const assert = (cond, msg) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`PASS: ${msg}`);
};

// Setup temporary simulated poi APPDATA_PATH with shared navy-album, KanColle cache, and subtitle plugin!
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-mock-'));
const appData = path.join(tmpRoot, 'poi');
const cacheDir = path.join(appData, 'MyCache');
const kcFullDir = path.join(cacheDir, 'KanColle', 'kcs2', 'resources', 'ship', 'full');
const navyDir = path.join(appData, 'navy-album');
const subDir = path.join(appData, 'poi-plugin-subtitle', 'i18n');

fs.mkdirSync(kcFullDir, { recursive: true });
fs.mkdirSync(navyDir, { recursive: true });
fs.mkdirSync(subDir, { recursive: true });

// Create dummy shared game cache file (simulating poi/海色相簿 cache!)
const fakePng = path.join(kcFullDir, '0015_5525_fwptxiocqkyd.png');
fs.writeFileSync(fakePng, Buffer.from('PNG_SHARED_CACHE'));
// Create dummy shared subtitle file (simulating poi-plugin-subtitle!)
fs.writeFileSync(path.join(subDir, 'zh-CN.json'), JSON.stringify({ version: '2026122701', 15: { 2: '测试台词' } }));
fs.writeFileSync(path.join(subDir, 'ja-JP.json'), JSON.stringify({ version: '2026122701', 15: { 2: 'テスト' } }));
// Create dummy shared navy-album master.json
fs.writeFileSync(path.join(navyDir, 'master.json'), JSON.stringify({ api_mst_ship: [], api_mst_shipgraph: [] }));

let ipcCalledWith = null;
globalThis.window = {
  APPDATA_PATH: appData,
  PLUGIN_PATH: path.join(appData, 'plugins'),
  DEFAULT_CACHE_PATH: cacheDir,
  config: {
    get: (k, def) => (k === 'poi.misc.cache.path' ? cacheDir : k === 'poi.misc.volume' ? 0.65 : def),
  },
  getStore: () => ({
    const: { $ships: {}, $shipgraph: [] },
    info: { server: { ip: 'w01y.kancolle-server.com' } },
    config: { poi: { misc: { volume: 0.65 } } },
  }),
  ipc: {
    access: (name) =>
      name === 'NavyAlbum' ? { showShip: (id) => { ipcCalledWith = id; } } : null,
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => {},
};

try {
  // 1. Load compiled CommonJS plugin bundle exactly as poi does
  const plugin = require(path.join(rootDir, 'index.js'));
  assert(typeof plugin.reactClass === 'function', 'index.js exports reactClass');
  assert(plugin.windowMode === true, 'index.js sets windowMode = true');
  assert(typeof plugin.pluginDidLoad === 'function', 'index.js exports pluginDidLoad');
  assert(typeof plugin.pluginWillUnload === 'function', 'index.js exports pluginWillUnload');

  // 2. Lifecycle hooks run cleanly
  plugin.pluginDidLoad();
  plugin.pluginWillUnload();
  console.log('PASS: pluginDidLoad / pluginWillUnload executed cleanly');

  // 3. Render plugin React component via react-dom/server (simulating poi host React)
  const html = renderToStaticMarkup(React.createElement(plugin.reactClass));
  assert(html.includes('kcsa-root'), 'Root renders with scoped .kcsa-root wrapper');
  assert(html.includes('海色限定图鉴 (poi 插件版)'), 'Header renders plugin title');
  assert(html.includes('后台自动：开'), 'Header displays background auto-scan enabled by default');
  assert(html.includes('共享状态'), 'Header displays shared-resource status button');
  assert(html.includes('立即同步'), 'Header displays manual sync button');

  // 4. Verify zero runtime dependencies in package.json
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, 'package.json has zero runtime dependencies');
  assert(Boolean(pkg.poiPlugin?.title), 'package.json has valid poiPlugin manifest');

  console.log('\nALL POI-PLUGIN SMOKE TESTS PASSED!');
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
