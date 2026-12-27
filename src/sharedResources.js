import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_FALLBACK_HOST } from './kcCrypto';
import { fetchJson } from './net';

const PLUGIN_DATA_DIR_NAME = 'poi-plugin-seasonal-album';

function getWindowSafe() {
  return typeof window !== 'undefined' ? window : {};
}

function getAppDataDir() {
  const w = getWindowSafe();
  if (w.APPDATA_PATH) return w.APPDATA_PATH;
  return path.join(os.homedir(), '.poi-seasonal-album');
}

export function getPluginCacheDir() {
  const dir = path.join(getAppDataDir(), PLUGIN_DATA_DIR_NAME);
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // ignore
  }
  return dir;
}

export function readPluginCache(filename, maxAgeMs = Infinity) {
  try {
    const fp = path.join(getPluginCacheDir(), filename);
    const stat = fs.statSync(fp);
    if (Date.now() - stat.mtimeMs > maxAgeMs) return null;
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch {
    return null;
  }
}

export function writePluginCache(filename, data) {
  try {
    const dir = getPluginCacheDir();
    const fp = path.join(dir, filename);
    const tmp = `${fp}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    try {
      fs.renameSync(tmp, fp);
    } catch {
      fs.copyFileSync(tmp, fp);
      try {
        fs.unlinkSync(tmp);
      } catch {
        // ignore
      }
    }
  } catch (err) {
    console.warn('[SeasonalAlbum] Failed to write cache:', filename, err.message);
  }
}

/**
 * Resolve poi's shared game asset cache directory (IDENTICAL to poi-plugin-navy-album!).
 * Supports both legacy electron.remote and newer poi v10/v11 globals.
 */
export function getPoiCacheDir() {
  const w = getWindowSafe();
  let defaultCache = w.DEFAULT_CACHE_PATH || path.join(getAppDataDir(), 'MyCache');
  try {
    // Try @electron/remote or electron.remote lazily (works across poi v10/v11)
    const electron = require('electron');
    if (electron?.remote?.getGlobal) {
      const g = electron.remote.getGlobal('DEFAULT_CACHE_PATH');
      if (g) defaultCache = g;
    }
  } catch {
    // ignore if remote unavailable
  }
  try {
    if (w.config?.get) {
      return w.config.get('poi.misc.cache.path', defaultCache) || defaultCache;
    }
  } catch {
    // ignore
  }
  return defaultCache;
}

const hackFileLookupCache = new Map();

export function clearSharedFileLookupCache() {
  hackFileLookupCache.clear();
}

/**
 * Exact same game asset cache + `.hack.` resource mod lookup as poi-plugin-navy-album!
 * Checks `<poiCacheDir>/KanColle/<relPath>.hack.<ext>` then `<poiCacheDir>/KanColle/<relPath>`.
 * Zero duplicate PNG/MP3 storage!
 */
export function findSharedGameFilePath(relPath) {
  if (!relPath) return null;
  if (hackFileLookupCache.has(relPath)) return hackFileLookupCache.get(relPath);

  const cleanRel = relPath.replace(/^\/+/, '');
  const originPath = path.join(getPoiCacheDir(), 'KanColle', ...cleanRel.split('/'));
  const parts = originPath.split('.');
  const ext = parts.length > 1 ? parts.pop() : '';
  parts.push('hack');
  if (ext) parts.push(ext);
  const hackedPath = parts.join('.');

  let found = null;
  try {
    fs.accessSync(hackedPath, fs.constants.R_OK);
    found = hackedPath;
  } catch {
    try {
      fs.accessSync(originPath, fs.constants.R_OK);
      found = originPath;
    } catch {
      found = null;
    }
  }

  hackFileLookupCache.set(relPath, found);
  return found;
}

export function resolveSharedAsset(relPath, versionQuery, serverHost) {
  const localPath = findSharedGameFilePath(relPath);
  if (localPath) {
    return {
      url: pathToFileURL(localPath).href,
      fromPoiCache: true,
      localPath,
    };
  }
  return {
    url: `${serverHost}${relPath}${versionQuery || ''}`,
    fromPoiCache: false,
    localPath: null,
  };
}

/**
 * Resolve current game server host from poi Redux store (same as navy-album serverIpSelector).
 */
export function getSharedServerHost(overrideHost = '') {
  if (overrideHost) return overrideHost;
  const w = getWindowSafe();
  try {
    const state = w.getStore?.();
    const ip = state?.info?.server?.ip;
    if (ip) {
      if (/^https?:\/\//i.test(ip)) return ip.replace(/\/$/, '');
      // KanColle domain hosts (w01y.kancolle-server.com) use HTTPS; bare IPs use HTTP
      const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(ip);
      return `${isIp ? 'http' : 'https'}://${ip}`;
    }
  } catch {
    // ignore
  }
  return DEFAULT_FALLBACK_HOST;
}

/**
 * Respect poi's built-in volume setting (identical to poi-plugin-navy-album!).
 */
export function getPoiVolume() {
  const w = getWindowSafe();
  try {
    const state = w.getStore?.();
    const vol = state?.config?.poi?.misc?.volume ?? w.config?.get?.('poi.misc.volume', 0.8);
    if (typeof vol === 'number' && vol >= 0 && vol <= 1) return vol;
  } catch {
    // ignore
  }
  return 0.8;
}

/**
 * Share master data (start2) with ZERO duplicate 2.4MB disk copy:
 *  1) Live poi Redux store (`const.$ships` + `const.$shipgraph`) — 0-second real-time!
 *  2) 海色相簿's existing `<APPDATA_PATH>/navy-album/master.json`
 *  3) In-memory fallback from Tibowl/api_start2 (never writes a duplicate 2.4MB file to disk!)
 */
export async function getSharedMasterData() {
  const w = getWindowSafe();

  // Priority 1: Live poi Redux store
  try {
    const state = w.getStore?.();
    const shipsObj = state?.const?.$ships;
    const graphsArr = state?.const?.$shipgraph;
    if (shipsObj && Object.keys(shipsObj).length > 100 && Array.isArray(graphsArr) && graphsArr.length > 100) {
      return {
        source: 'poi-live-store',
        sourceLabel: 'poi 实时游戏主数据 (零磁盘占用)',
        api_mst_ship: Object.values(shipsObj),
        api_mst_shipgraph: graphsArr,
      };
    }
  } catch {
    // ignore
  }

  // Priority 2: Share 海色相簿's master.json directly!
  try {
    const navyMasterPath = path.join(getAppDataDir(), 'navy-album', 'master.json');
    if (fs.existsSync(navyMasterPath)) {
      const parsed = JSON.parse(fs.readFileSync(navyMasterPath, 'utf8'));
      const data = parsed?.api_data?.api_mst_ship ? parsed.api_data : parsed;
      if (data?.api_mst_ship?.length > 100 && data?.api_mst_shipgraph?.length > 100) {
        return {
          source: 'navy-album-master',
          sourceLabel: '共用海色相簿 master.json (零重复存储)',
          api_mst_ship: data.api_mst_ship,
          api_mst_shipgraph: data.api_mst_shipgraph,
        };
      }
    }
  } catch {
    // ignore
  }

  // Priority 3: Fetch live Tibowl/api_start2 into RAM only (no duplicate disk cache)
  const sources = [
    'https://raw.githubusercontent.com/Tibowl/api_start2/master/start2.json',
    'https://api.kcwiki.moe/start2',
  ];
  let lastErr;
  for (const url of sources) {
    try {
      const raw = await fetchJson(url, { timeoutMs: 25000 });
      const data = raw?.api_data?.api_mst_ship ? raw.api_data : raw;
      if (data?.api_mst_ship?.length > 100) {
        return {
          source: 'tibowl-memory',
          sourceLabel: 'Tibowl 实时 start2 (仅内存加载)',
          api_mst_ship: data.api_mst_ship,
          api_mst_shipgraph: data.api_mst_shipgraph,
        };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('无法获取 start2 主数据');
}

/**
 * Translate ship name using poi's built-in i18n resources or wctf store when available!
 */
export function getPoiTranslatedShipName(jpName, apiId) {
  const w = getWindowSafe();
  try {
    // Check poi's i18next resources namespace
    const t = w.i18next?.getFixedT?.('zh-CN', 'resources') || w.i18n?.resources?.__;
    if (typeof t === 'function') {
      const translated = t(jpName);
      if (translated && translated !== jpName) return translated;
    }
  } catch {
    // ignore
  }
  try {
    const wctfShip = w.getStore?.()?.wctf?.ships?.[apiId];
    if (wctfShip?.name?.zh_cn) {
      const suffix = wctfShip.name.suffix ? wctfShip.name.suffix : '';
      return `${wctfShip.name.zh_cn}${suffix}`;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Share subtitle JSON directly with poi-plugin-subtitle (IDENTICAL paths to navy-album!).
 * Zero duplicate 12MB subtitle files on disk!
 */
let sharedSubsMem = null;

export function findSharedSubtitlePaths() {
  const w = getWindowSafe();
  const appData = getAppDataDir();
  const pluginPath = w.PLUGIN_PATH || path.join(appData, 'plugins');

  const candidates = [
    {
      label: 'poi-plugin-subtitle (用户最新字幕缓存)',
      zh: path.join(appData, 'poi-plugin-subtitle', 'i18n', 'zh-CN.json'),
      jp: path.join(appData, 'poi-plugin-subtitle', 'i18n', 'ja-JP.json'),
    },
    {
      label: 'poi-plugin-subtitle (插件内置字幕库)',
      zh: path.join(pluginPath, 'node_modules', 'poi-plugin-subtitle', 'data', 'zh-CN.json'),
      jp: path.join(pluginPath, 'node_modules', 'poi-plugin-subtitle', 'data', 'ja-JP.json'),
    },
  ];

  for (const c of candidates) {
    if (fs.existsSync(c.zh) || fs.existsSync(c.jp)) return c;
  }
  return null;
}

export async function getSharedSubtitles() {
  if (sharedSubsMem) return sharedSubsMem;

  const local = findSharedSubtitlePaths();
  if (local) {
    try {
      const zh = fs.existsSync(local.zh) ? JSON.parse(fs.readFileSync(local.zh, 'utf8')) : {};
      const jp = fs.existsSync(local.jp) ? JSON.parse(fs.readFileSync(local.jp, 'utf8')) : {};
      sharedSubsMem = {
        source: 'poi-plugin-subtitle',
        sourceLabel: local.label,
        version: String(zh.version || jp.version || ''),
        zh,
        jp,
      };
      return sharedSubsMem;
    } catch {
      // fall through
    }
  }

  // Fallback: fetch into RAM only (never write duplicate 12MB JSON to disk!)
  try {
    const [verRes, zh, jp] = await Promise.all([
      fetchJson('https://api.kcwiki.moe/subtitles/version', { timeoutMs: 10000 }),
      fetchJson('https://api.kcwiki.moe/subtitles/zh-cn', { timeoutMs: 25000 }),
      fetchJson('https://api.kcwiki.moe/subtitles/jp', { timeoutMs: 25000 }),
    ]);
    sharedSubsMem = {
      source: 'remote-memory',
      sourceLabel: '在线字幕 (仅内存，未安装 poi-plugin-subtitle)',
      version: String(verRes?.version || ''),
      zh: zh || {},
      jp: jp || {},
    };
    return sharedSubsMem;
  } catch {
    return { source: 'none', sourceLabel: '无字幕数据', version: '', zh: {}, jp: {} };
  }
}

/**
 * Direct IPC bridge to 海色相簿 (poi-plugin-navy-album/ipc.es)!
 */
export function isNavyAlbumAvailable() {
  const w = getWindowSafe();
  try {
    return typeof w.ipc?.access?.('NavyAlbum')?.showShip === 'function';
  } catch {
    return false;
  }
}

export function openInNavyAlbum(apiId) {
  const w = getWindowSafe();
  try {
    const svc = w.ipc?.access?.('NavyAlbum');
    if (typeof svc?.showShip === 'function') {
      svc.showShip(Number(apiId));
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Open external URL cleanly in system browser from Electron/poi.
 */
export function openExternalUrl(url) {
  try {
    const electron = require('electron');
    if (electron?.shell?.openExternal) {
      electron.shell.openExternal(url);
      return;
    }
  } catch {
    // fallback
  }
  if (typeof window !== 'undefined' && window.open) {
    window.open(url, '_blank', 'noreferrer');
  }
}

/**
 * Inspect live resource-sharing status & exact disk footprint of this plugin's own cache!
 */
export function getResourceSharingSummary() {
  const w = getWindowSafe();
  const state = w.getStore?.();
  const hasLiveStore = Boolean(
    state?.const?.$ships && Object.keys(state.const.$ships).length > 100,
  );
  const navyMasterExists = fs.existsSync(path.join(getAppDataDir(), 'navy-album', 'master.json'));
  const poiCacheDir = getPoiCacheDir();
  const kancolleCacheExists = fs.existsSync(path.join(poiCacheDir, 'KanColle'));
  const sharedSubs = findSharedSubtitlePaths();
  const navyIpc = isNavyAlbumAvailable();

  let ownDiskBytes = 0;
  const ownDir = getPluginCacheDir();
  try {
    for (const f of fs.readdirSync(ownDir)) {
      const st = fs.statSync(path.join(ownDir, f));
      if (st.isFile()) ownDiskBytes += st.size;
    }
  } catch {
    // ignore
  }

  return {
    poiCacheDir: path.join(poiCacheDir, 'KanColle'),
    kancolleCacheExists,
    masterSource: hasLiveStore
      ? 'poi 实时游戏主数据 (内存零占用)'
      : navyMasterExists
        ? '共用海色相簿 master.json'
        : 'Tibowl 实时 start2 (仅内存)',
    subtitleSource: sharedSubs ? sharedSubs.label : '未检测到 poi-plugin-subtitle（按需在线加载）',
    subtitleShared: Boolean(sharedSubs),
    navyAlbumIpc: navyIpc,
    ownCacheDir: ownDir,
    ownDiskKB: Number((ownDiskBytes / 1024).toFixed(1)),
  };
}
