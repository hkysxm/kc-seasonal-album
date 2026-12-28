import { PNG } from 'pngjs';
import {
  fetchWithRetry,
  readBaselineJson,
  readJsonCache,
  writeJsonCache,
} from './cache.js';

const GRID = 64;
const FP_CACHE_FILE = 'yksk-cg-fingerprints-v1.json';

let fpCacheMem = null;

async function getFpCache() {
  if (!fpCacheMem) {
    const baseline = (await readBaselineJson(FP_CACHE_FILE)) || {};
    const local = (await readJsonCache(FP_CACHE_FILE)) || {};
    fpCacheMem = { ...baseline, ...local };
  }
  return fpCacheMem;
}

export async function flushFpCache() {
  if (fpCacheMem) {
    await writeJsonCache(FP_CACHE_FILE, fpCacheMem);
  }
}

/**
 * Decode a PNG buffer and compute a compact 64x64 RGBA fingerprint (area-averaged).
 */
export function computePngFingerprint(buf) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  const cells = new Uint8Array(GRID * GRID * 4);

  for (let gy = 0; gy < GRID; gy++) {
    const y0 = Math.floor((gy * height) / GRID);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / GRID));
    for (let gx = 0; gx < GRID; gx++) {
      const x0 = Math.floor((gx * width) / GRID);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / GRID));
      let r = 0, g = 0, b = 0, a = 0, cnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * width + x) * 4;
          const pa = data[idx + 3];
          // Premultiply RGB by alpha so transparent pixel garbage doesn't skew comparisons
          r += (data[idx] * pa) / 255;
          g += (data[idx + 1] * pa) / 255;
          b += (data[idx + 2] * pa) / 255;
          a += pa;
          cnt++;
        }
      }
      const out = (gy * GRID + gx) * 4;
      cells[out] = Math.round(r / cnt);
      cells[out + 1] = Math.round(g / cnt);
      cells[out + 2] = Math.round(b / cnt);
      cells[out + 3] = Math.round(a / cnt);
    }
  }

  return {
    w: width,
    h: height,
    b64: Buffer.from(cells).toString('base64'),
  };
}

/**
 * Compare two 64x64 RGBA fingerprints.
 * Returns { isDifferent, diffRatio, maxPatchRatio, dimChanged }.
 *
 * Designed specifically to reject PNG re-compression / pngquant palette quantization
 * while detecting even small seasonal props (scarf, hat, ribbon, gift box, etc.).
 */
export function compareFingerprints(fpA, fpB) {
  const dimChanged = Math.abs(fpA.w - fpB.w) > 4 || Math.abs(fpA.h - fpB.h) > 4;
  if (dimChanged) {
    return { isDifferent: true, diffRatio: 1, maxPatchRatio: 1, dimChanged: true };
  }

  const a = Buffer.from(fpA.b64, 'base64');
  const b = Buffer.from(fpB.b64, 'base64');

  const CHANNEL_THRESH = 22;
  let activeCells = 0;
  let diffCells = 0;
  const diffMask = new Uint8Array(GRID * GRID);

  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    const aa = a[o + 3];
    const ba = b[o + 3];
    if (aa <= 12 && ba <= 12) continue;
    activeCells++;
    const dr = Math.abs(a[o] - b[o]);
    const dg = Math.abs(a[o + 1] - b[o + 1]);
    const db = Math.abs(a[o + 2] - b[o + 2]);
    const da = Math.abs(aa - ba);
    if (dr > CHANNEL_THRESH || dg > CHANNEL_THRESH || db > CHANNEL_THRESH || da > CHANNEL_THRESH) {
      diffCells++;
      diffMask[i] = 1;
    }
  }

  const diffRatio = activeCells > 0 ? diffCells / activeCells : 0;

  // Check 8x8 local patches so a small seasonal prop (e.g. hairpin/ribbon/mikan) is never missed
  let maxPatchCount = 0;
  const PATCH = 8;
  for (let py = 0; py <= GRID - PATCH; py += 4) {
    for (let px = 0; px <= GRID - PATCH; px += 4) {
      let c = 0;
      for (let dy = 0; dy < PATCH; dy++) {
        const row = (py + dy) * GRID + px;
        for (let dx = 0; dx < PATCH; dx++) {
          c += diffMask[row + dx];
        }
      }
      if (c > maxPatchCount) maxPatchCount = c;
    }
  }
  const maxPatchRatio = maxPatchCount / (PATCH * PATCH);

  // Visually different if overall diff >= 1.2% OR a localized 8x8 patch has >= 22% changed cells (>= 14 cells)
  const isDifferent = diffRatio >= 0.012 || maxPatchCount >= 14;
  return {
    isDifferent,
    diffRatio: Number(diffRatio.toFixed(4)),
    maxPatchRatio: Number(maxPatchRatio.toFixed(4)),
    diffCells,
    maxPatchCount,
    dimChanged: false,
  };
}

/**
 * Fetch and cache a base CG's fingerprint from yksk.kancollewiki.net.
 */
export async function getBaseCgFingerprint(baseCg) {
  const cache = await getFpCache();
  const key = `${baseCg.fname}:${baseCg.size}`;
  if (cache[key]) return cache[key];

  const res = await fetchWithRetry(baseCg.url, { timeoutMs: 20000 });
  if (!res.ok) throw new Error(`Failed to fetch base CG ${baseCg.url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const fp = computePngFingerprint(buf);
  cache[key] = fp;
  return fp;
}

/**
 * Verify whether a live CG URL is genuinely visually different from ALL base CGs
 * in the ship's remodel chain.
 */
export async function verifyLiveCgIsSeasonal(liveUrl, chainBaseCgs) {
  const res = await fetchWithRetry(liveUrl, { timeoutMs: 20000 });
  if (!res.ok) throw new Error(`Failed to fetch live CG ${liveUrl}: ${res.status}`);
  const liveBuf = Buffer.from(await res.arrayBuffer());
  const liveFp = computePngFingerprint(liveBuf);

  let bestMatch = null;
  let comparedCount = 0;
  for (const baseCg of chainBaseCgs) {
    try {
      const baseFp = await getBaseCgFingerprint(baseCg);
      comparedCount++;
      const cmp = compareFingerprints(liveFp, baseFp);
      if (!cmp.isDifferent) {
        // Matches one of this character's permanent normal base CGs -> NOT seasonal!
        return { isSeasonal: false, matchedBase: baseCg.fname, cmp };
      }
      if (!bestMatch || cmp.diffRatio < bestMatch.cmp.diffRatio) {
        bestMatch = { baseCg, cmp };
      }
    } catch {
      // Ignore single base fetch failure if another matches
    }
  }

  return {
    isSeasonal: true,
    unverified: chainBaseCgs.length > 0 && comparedCount === 0,
    diffRatio: bestMatch ? bestMatch.cmp.diffRatio : 1,
    maxPatchCount: bestMatch ? bestMatch.cmp.maxPatchCount : 64,
    dimChanged: bestMatch ? bestMatch.cmp.dimChanged : false,
  };
}
