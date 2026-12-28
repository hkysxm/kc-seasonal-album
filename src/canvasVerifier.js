import fs from 'node:fs';
import { fetchBuffer } from './net';
import {
  findSharedGameFilePath,
  readPluginCache,
  writePluginCache,
} from './sharedResources';

const GRID = 64;
const FP_CACHE_FILE = 'base-cg-fingerprints-v2.json';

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

  // Step 1: draw full image onto offscreen canvas to locate tight non-transparent bounding box
  // so pure transparent canvas padding/trimming changes never cause false positives.
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  srcCtx.clearRect(0, 0, width, height);
  srcCtx.drawImage(source, 0, 0);
  if (typeof source.close === 'function') source.close();

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (srcData[rowOff + x * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = width - 1;
    maxY = height - 1;
  }
  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);

  // Step 2: downsample cropped content bbox into 64x64 RGBA fingerprint
  const canvas = document.createElement('canvas');
  canvas.width = GRID;
  canvas.height = GRID;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, GRID, GRID);
  ctx.drawImage(srcCanvas, minX, minY, bw, bh, 0, 0, GRID, GRID);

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
    v: 2,
    w: width,
    h: height,
    bw,
    bh,
    b64: Buffer.from(out).toString('base64'),
  };
}

export function compareFingerprints(fpA, fpB) {
  const aspectA = (fpA.bw || fpA.w) / Math.max(1, fpA.bh || fpA.h);
  const aspectB = (fpB.bw || fpB.w) / Math.max(1, fpB.bh || fpB.h);
  const aspectDiff = Math.abs(aspectA - aspectB) / Math.max(aspectA, aspectB);

  const a = Buffer.from(fpA.b64, 'base64');
  const b = Buffer.from(fpB.b64, 'base64');
  const SOFT_THRESH = 24;
  const STRONG_THRESH = 48;
  let active = 0;
  let diff = 0;
  let strongDiff = 0;
  const strongMask = new Uint8Array(GRID * GRID);

  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    const aa = a[o + 3];
    const ba = b[o + 3];
    if (aa <= 16 && ba <= 16) continue;
    active++;
    const maxDelta = Math.max(
      Math.abs(a[o] - b[o]),
      Math.abs(a[o + 1] - b[o + 1]),
      Math.abs(a[o + 2] - b[o + 2]),
      Math.abs(aa - ba),
    );
    if (maxDelta > SOFT_THRESH) diff++;
    if (maxDelta > STRONG_THRESH) {
      strongDiff++;
      strongMask[i] = 1;
    }
  }

  const diffRatio = active > 0 ? diff / active : 0;
  const strongDiffRatio = active > 0 ? strongDiff / active : 0;
  let maxStrongPatch = 0;
  const PATCH = 8;
  for (let py = 0; py <= GRID - PATCH; py += 4) {
    for (let px = 0; px <= GRID - PATCH; px += 4) {
      let c = 0;
      for (let dy = 0; dy < PATCH; dy++) {
        const row = (py + dy) * GRID + px;
        for (let dx = 0; dx < PATCH; dx++) c += strongMask[row + dx];
      }
      if (c > maxStrongPatch) maxStrongPatch = c;
    }
  }

  const isDifferent =
    strongDiffRatio >= 0.035 ||
    maxStrongPatch >= 18 ||
    (aspectDiff >= 0.08 && diffRatio >= 0.12);

  return {
    isDifferent,
    diffRatio: Number(diffRatio.toFixed(4)),
    strongDiffRatio: Number(strongDiffRatio.toFixed(4)),
    maxPatchCount: maxStrongPatch,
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
