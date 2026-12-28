import crypto from 'node:crypto';
import { getCachedScanResult, runFullScan } from './scanner';
import { clearSharedFileLookupCache } from './sharedResources';

const AUTO_SCAN_CONFIG_KEY = 'plugin.poi-plugin-seasonal-album.autoScan';
const STALE_AFTER_MS = 6 * 60 * 60 * 1000; // 6 hours
const START2_MIN_GAP_MS = 3 * 60 * 60 * 1000; // 3 hours if start2 hash unchanged
const STARTUP_DELAY_MS = 6000; // Wait 6s after poi boot so startup stays snappy
const PERIODIC_CHECK_MS = 30 * 60 * 1000; // Re-check every 30 min

export function computeStart2Hash(graphs) {
  if (!Array.isArray(graphs) || graphs.length === 0) return '';
  const playerGraphs = graphs
    .filter((g) => g && g.api_id <= 1500)
    .sort((a, b) => a.api_id - b.api_id);
  const h = crypto.createHash('sha1');
  for (const g of playerGraphs) {
    h.update(`${g.api_id}:${g.api_filename || ''}:${(g.api_version || []).join(',')};`);
  }
  return h.digest('hex').slice(0, 16);
}

export function getLivePoiStart2Hash() {
  try {
    const graphs = typeof window !== 'undefined' ? window.getStore?.()?.const?.$shipgraph : null;
    return computeStart2Hash(graphs);
  } catch {
    return '';
  }
}

export function getAutoScanEnabled() {
  try {
    if (typeof window !== 'undefined' && window.config?.get) {
      const val = window.config.get(AUTO_SCAN_CONFIG_KEY, true);
      return val !== false;
    }
  } catch {
    // ignore
  }
  return true;
}

export function setAutoScanEnabled(enabled) {
  try {
    if (typeof window !== 'undefined' && window.config?.set) {
      window.config.set(AUTO_SCAN_CONFIG_KEY, Boolean(enabled));
    }
  } catch {
    // ignore
  }
  bgState.autoScan = Boolean(enabled);
  notifyListeners();
}

const listeners = new Set();
let activePromise = null;
let startupTimer = null;
let periodicTimer = null;
let start2Timer = null;

const bgState = {
  data: null,
  scanning: false,
  progress: null,
  error: '',
  reason: '',
  autoScan: true,
  initialized: false,
};

function ensureInit() {
  if (bgState.initialized) return;
  bgState.initialized = true;
  bgState.autoScan = getAutoScanEnabled();
  bgState.data = getCachedScanResult();
}

function notifyListeners() {
  const snapshot = getBgState();
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch {
      // ignore
    }
  }
}

export function getBgState() {
  ensureInit();
  return {
    data: bgState.data,
    scanning: bgState.scanning,
    progress: bgState.progress,
    error: bgState.error,
    reason: bgState.reason,
    autoScan: bgState.autoScan,
  };
}

export function subscribeBgState(listener) {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clearBgError() {
  bgState.error = '';
  notifyListeners();
}

export function shouldAutoScan({ fromStart2Event = false } = {}) {
  ensureInit();
  if (!bgState.autoScan) return { needed: false, reason: '' };
  const cached = bgState.data || getCachedScanResult();
  if (!cached || cached.algoVersion !== 2) {
    return {
      needed: true,
      reason: cached ? '立绘精准校验算法升级，后台自动刷新' : '首次初始化后台自动扫描',
    };
  }

  const liveHash = getLivePoiStart2Hash();
  if (liveHash && cached.start2Hash && liveHash !== cached.start2Hash) {
    return { needed: true, reason: '检测到游戏维护更新 (api_start2 变化)' };
  }

  const ageMs = cached.scannedAt ? Date.now() - Date.parse(cached.scannedAt) : Infinity;
  const threshold = fromStart2Event ? START2_MIN_GAP_MS : STALE_AFTER_MS;
  if (!Number.isFinite(ageMs) || ageMs > threshold) {
    return {
      needed: true,
      reason: fromStart2Event ? '登录游戏例行同步' : '定时后台更新 (超过 6 小时)',
    };
  }

  return { needed: false, reason: '' };
}

export function triggerScan({
  serverHostOverride = '',
  forceWiki = false,
  reason = '手动同步',
} = {}) {
  ensureInit();
  if (activePromise) return activePromise;

  bgState.scanning = true;
  bgState.error = '';
  bgState.reason = reason;
  bgState.progress = {
    stage: 'metadata',
    message: `${reason}：正在读取共享主数据与常驻基准库...`,
    current: 0,
    total: 1,
  };
  notifyListeners();

  activePromise = runFullScan({
    serverHostOverride,
    forceWiki,
    onProgress: (p) => {
      bgState.progress = p;
      notifyListeners();
    },
  })
    .then((result) => {
      bgState.data = result;
      bgState.error = '';
      return result;
    })
    .catch((err) => {
      bgState.error = `扫描失败：${err?.message || String(err)}`;
      throw err;
    })
    .finally(() => {
      bgState.scanning = false;
      bgState.progress = null;
      bgState.reason = '';
      activePromise = null;
      notifyListeners();
    });

  return activePromise;
}

export function maybeAutoScan(opts = {}) {
  if (activePromise) return activePromise;
  const check = shouldAutoScan(opts);
  if (!check.needed) return null;
  return triggerScan({
    forceWiki: check.reason.includes('api_start2'),
    reason: check.reason,
  }).catch((err) => {
    console.warn('[SeasonalAlbum] Background auto-scan warning:', err?.message || err);
  });
}

export function notifyStart2Updated() {
  clearSharedFileLookupCache();
  if (start2Timer) clearTimeout(start2Timer);
  // Wait 3s so poi Redux store finishes populating const.$ships & const.$shipgraph
  start2Timer = setTimeout(() => {
    start2Timer = null;
    maybeAutoScan({ fromStart2Event: true });
  }, 3000);
}

export function startBackgroundScheduler() {
  ensureInit();
  stopBackgroundScheduler();
  startupTimer = setTimeout(() => {
    startupTimer = null;
    maybeAutoScan({ fromStart2Event: false });
  }, STARTUP_DELAY_MS);
  periodicTimer = setInterval(() => {
    maybeAutoScan({ fromStart2Event: false });
  }, PERIODIC_CHECK_MS);
}

export function stopBackgroundScheduler() {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (periodicTimer) {
    clearInterval(periodicTimer);
    periodicTimer = null;
  }
  if (start2Timer) {
    clearTimeout(start2Timer);
    start2Timer = null;
  }
}
