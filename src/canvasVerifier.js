import fs from 'node:fs';
import { fetchBuffer } from './net';
import {
  findSharedGameFilePath,
  readPluginCache,
  writePluginCache,
} from './sharedResources';

const GRID = 64;
const FP_CACHE_FILE = 'base-cg-fingerprints-v1.json';

let fpCacheMem = null;

function getFpCache() {
  if (!fpCacheMem) fpCacheMem = readPluginCache(FP_CACHE_FILE) || {};
  return fpCacheMem;
}

export function flushFpCache() {
  if (fpCacheMem) writePluginCache(FP_CACHE_FILE, fpCacheMem);
}

/**
 * Zero-dependency browser-native PNG -> 64x64 RGBA fingerprint using Electron's native Canvas/libpng!
 * Runs ~5x faster than pure-JS pngjs and adds 0 bytes of node_modules!
 */
export async function computePngFingerprint(buf) {
  const blob = new Blob([buf], { type: 'image/png' });
  let source;
  let width;
  let height;

  if (typeof createImageBitmap === 'function') {
    source = await createImageBitmap(blob);
    width = source.width;
    height = source.height;
  } else {
    const url = URL.createObjectURL(blob);
    try {
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = (e) => reject(new Error(`Image decode failed: ${e}`));
        img.src = url;
      });
      width = source.naturalWidth || source.width;
      height = source.naturalHeight || source.height;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = GRID;
  canvas.height = GRID;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, GRID, GRID);
  ctx.drawImage(source, 0, 0, GRID, GRID);
  if (typeof source.close === 'function') source.close();

  const rgba = ctx.getImageData(0, 0, GRID, GRID).data;
  // Premultiply RGB by alpha so transparent pixel garbage doesn't skew comparisons
  const out = new Uint8Array(GRID * GRID * 4);
  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    const a = rgba[o + 3];
    out[o] = Math.round((rgba[o] * a) / 255);
    out[o + 1] = Math.round((rgba[o + 1] * a) / 255);
    out[o + 2] = Math.round((rgba[o + 2] * a) / 255);
    out[o + 3] = a;
  }

  return {
    w: width,
    h: height,
    b64: Buffer.from(out).toString('base64'),
  };
}

export function compareFingerprints(fpA, fpB) {
  const dimChanged = Math.abs(fpA.w - fpB.w) > 4 || Math.abs(fpA.h - fpB.h) > 4;
  if (dimChanged) {
    return { isDifferent: true, diffRatio: 1, maxPatchCount: 64, dimChanged: true };
  }

  const a = Buffer.from(fpA.b64, 'base64');
  const b = Buffer.from(fpB.b64, 'base64');
  const THRESH = 22;
  let active = 0;
  let diff = 0;
  const mask = new Uint8Array(GRID * GRID);

  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    const aa = a[o + 3];
    const ba = b[o + 3];
    if (aa <= 12 && ba <= 12) continue;
    active++;
    if (
      Math.abs(a[o] - b[o]) > THRESH ||
      Math.abs(a[o + 1] - b[o + 1]) > THRESH ||
      Math.abs(a[o + 2] - b[o + 2]) > THRESH ||
      Math.abs(aa - ba) > THRESH
    ) {
      diff++;
      mask[i] = 1;
    }
  }

  const diffRatio = active > 0 ? diff / active : 0;
  let maxPatchCount = 0;
  const PATCH = 8;
  for (let py = 0; py <= GRID - PATCH; py += 4) {
    for (let px = 0; px <= GRID - PATCH; px += 4) {
      let c = 0;
      for (let dy = 0; dy < PATCH; dy++) {
        const row = (py + dy) * GRID + px;
        for (let dx = 0; dx < PATCH; dx++) c += mask[row + dx];
      }
      if (c > maxPatchCount) maxPatchCount = c;
    }
  }

  return {
    isDifferent: diffRatio >= 0.012 || maxPatchCount >= 14,
    diffRatio: Number(diffRatio.toFixed(4)),
    maxPatchCount,
    dimChanged: false,
  };
}

async function getBaseCgFingerprint(baseCg) {
  const cache = getFpCache();
  const key = `${baseCg.fname}:${baseCg.size}`;
  if (cache[key]) return cache[key];
  const buf = await fetchBuffer(baseCg.url, { timeoutMs: 20000 });
  const fp = await computePngFingerprint(buf);
  cache[key] = fp;
  return fp;
}

/**
 * Verify whether a live CG is visually different from ALL base CGs in the ship's remodel chain.
 * Reads live CG from poi's shared KanColle/ cache if already on disk, saving bandwidth!
 */
export async function verifyLiveCgIsSeasonal(liveUrl, liveRelPath, expectedSize, chainBaseCgs) {
  let liveBuf = null;
  const cachedFile = findSharedGameFilePath(liveRelPath);
  if (cachedFile) {
    try {
      const st = fs.statSync(cachedFile);
      if (!expectedSize || st.size === expectedSize) {
        liveBuf = fs.readFileSync(cachedFile);
      }
    } catch {
      liveBuf = null;
    }
  }
  if (!liveBuf) {
    liveBuf = await fetchBuffer(liveUrl, { timeoutMs: 20000 });
  }

  const liveFp = await computePngFingerprint(liveBuf);
  let best = null;

  for (const baseCg of chainBaseCgs) {
    try {
      const baseFp = await getBaseCgFingerprint(baseCg);
      const cmp = compareFingerprints(liveFp, baseFp);
      if (!cmp.isDifferent) {
        return { isSeasonal: false, matchedBase: baseCg.fname, cmp };
      }
      if (!best || cmp.diffRatio < best.cmp.diffRatio) best = { baseCg, cmp };
    } catch {
      // ignore single fetch failure
    }
  }

  return {
    isSeasonal: true,
    diffRatio: best ? best.cmp.diffRatio : 1,
    maxPatchCount: best ? best.cmp.maxPatchCount : 64,
    dimChanged: best ? best.cmp.dimChanged : false,
  };
}
