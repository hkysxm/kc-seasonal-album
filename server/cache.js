import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../data');
export const CACHE_DIR = path.join(DATA_DIR, 'cache');
export const BASELINE_DIR = path.resolve(__dirname, '../baseline');

export async function readBaselineJson(name) {
  try {
    const gzPath = path.join(BASELINE_DIR, `${name}.gz`);
    const buf = await fs.readFile(gzPath);
    return JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
  } catch {
    try {
      const rawPath = path.join(BASELINE_DIR, name);
      return JSON.parse(await fs.readFile(rawPath, 'utf8'));
    } catch {
      return null;
    }
  }
}

export async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

export async function readJsonCache(name, maxAgeMs = Infinity) {
  try {
    const filePath = path.join(CACHE_DIR, name);
    const stat = await fs.stat(filePath);
    if (Date.now() - stat.mtimeMs > maxAgeMs) return null;
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function writeJsonCache(name, data) {
  await ensureCacheDir();
  const filePath = path.join(CACHE_DIR, name);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data), 'utf8');
  try {
    await fs.rename(tmpPath, filePath);
  } catch {
    // Windows NTFS fallback if target is momentarily locked
    await fs.copyFile(tmpPath, filePath);
    await fs.unlink(tmpPath).catch(() => {});
  }
}

export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export const HTTP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), options.timeoutMs || 15000);
      const res = await fetch(url, {
        ...options,
        signal: ctrl.signal,
        headers: { 'User-Agent': HTTP_UA, ...(options.headers || {}) },
      });
      clearTimeout(timeout);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export async function fetchJson(url, options = {}) {
  const res = await fetchWithRetry(url, options);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}
