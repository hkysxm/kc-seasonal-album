import { PNG } from 'pngjs';
import {
  fetchWithRetry,
  readBaselineJson,
  readJsonCache,
  writeJsonCache,
} from './cache.js';

const GRID = 64;
const FP_CACHE_FILE = 'yksk-cg-fingerprints-v2.json';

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
 * Decode a PNG buffer, crop to its tight non-transparent content bounding box (alpha > 16)
 * so pure transparent canvas padding/trimming changes never cause false positives,
 * and compute a compact 64x64 premultiplied-RGBA fingerprint.
 */
export function computePngFingerprint(buf) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[rowOff + x * 4 + 3] > 16) {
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
  const cells = new Uint8Array(GRID * GRID * 4);

  for (let gy = 0; gy < GRID; gy++) {
    const y0 = minY + Math.floor((gy * bh) / GRID);
    const y1 = Math.max(y0 + 1, minY + Math.floor(((gy + 1) * bh) / GRID));
    for (let gx = 0; gx < GRID; gx++) {
      const x0 = minX + Math.floor((gx * bw) / GRID);
      const x1 = Math.max(x0 + 1, minX + Math.floor(((gx + 1) * bw) / GRID));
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
    v: 2,
    w: width,
    h: height,
    bw,
    bh,
    b64: Buffer.from(cells).toString('base64'),
  };
}

/**
 * Compare two content-cropped 64x64 RGBA fingerprints.
 *
 * Designed specifically to reject:
 * - PNG re-compression / pngquant palette quantization
 * - Pure transparent canvas padding/trimming changes (never short-circuits on w/h!)
 * - Minor 1-2px outline shifts or subtle head/lineart touch-ups (e.g. I-203)
 * While reliably detecting both full seasonal redraws and subtle outfit/prop diffs
 * (e.g. Shigure Kai San winter bolero, Saury/Autumn props).
 */
export function compareFingerprints(fpA, fpB) {
  const aspectA = (fpA.bw || fpA.w) / Math.max(1, fpA.bh || fpA.h);
  const aspectB = (fpB.bw || fpB.w) / Math.max(1, fpB.bh || fpB.h);
  const aspectDiff = Math.abs(aspectA - aspectB) / Math.max(aspectA, aspectB);

  const a = Buffer.from(fpA.b64, 'base64');
  const b = Buffer.from(fpB.b64, 'base64');

  const SOFT_THRESH = 24;
  const STRONG_THRESH = 48;
  let activeCells = 0;
  let diffCells = 0;
  let strongDiffCells = 0;
  const strongMask = new Uint8Array(GRID * GRID);

  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4;
    const aa = a[o + 3];
    const ba = b[o + 3];
    if (aa <= 16 && ba <= 16) continue;
    activeCells++;
    const maxDelta = Math.max(
      Math.abs(a[o] - b[o]),
      Math.abs(a[o + 1] - b[o + 1]),
      Math.abs(a[o + 2] - b[o + 2]),
      Math.abs(aa - ba),
    );
    if (maxDelta > SOFT_THRESH) {
      diffCells++;
    }
    if (maxDelta > STRONG_THRESH) {
      strongDiffCells++;
      strongMask[i] = 1;
    }
  }

  const diffRatio = activeCells > 0 ? diffCells / activeCells : 0;
  const strongDiffRatio = activeCells > 0 ? strongDiffCells / activeCells : 0;

  // Check 8x8 local patches of STRONG color/alpha changes so small seasonal props
  // (bolero, scarf, hairpin, saury, ribbon) are detected while thin outline halos are ignored.
  let maxStrongPatch = 0;
  const PATCH = 8;
  for (let py = 0; py <= GRID - PATCH; py += 4) {
    for (let px = 0; px <= GRID - PATCH; px += 4) {
      let c = 0;
      for (let dy = 0; dy < PATCH; dy++) {
        const row = (py + dy) * GRID + px;
        for (let dx = 0; dx < PATCH; dx++) {
          c += strongMask[row + dx];
        }
      }
      if (c > maxStrongPatch) maxStrongPatch = c;
    }
  }
  const maxPatchRatio = maxStrongPatch / (PATCH * PATCH);

  const isDifferent =
    strongDiffRatio >= 0.035 ||
    maxStrongPatch >= 18 ||
    (aspectDiff >= 0.08 && diffRatio >= 0.12);

  return {
    isDifferent,
    diffRatio: Number(diffRatio.toFixed(4)),
    strongDiffRatio: Number(strongDiffRatio.toFixed(4)),
    maxPatchRatio: Number(maxPatchRatio.toFixed(4)),
    diffCells,
    maxPatchCount: maxStrongPatch,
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
