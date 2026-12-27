import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonCache } from '../server/cache.js';
import { STANDARD_VOICE_SLOTS } from '../server/kcCrypto.js';
import { getCachedScanResult, runFullScan } from '../server/scanner.js';
import { loadSubtitles } from '../server/voiceEnricher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/data');

async function main() {
  const forceScan = process.argv.includes('--scan');
  let result = forceScan ? null : await getCachedScanResult();

  if (!result) {
    console.log('[build-static] Running full live seasonal scan...');
    result = await runFullScan({
      forceMetadata: forceScan,
      onProgress: (p) => console.log(`  [${p.stage}] ${p.message}`),
    });
  } else {
    console.log(`[build-static] Using cached scan result from ${result.scannedAt}`);
  }

  // Ensure every form includes graphFilename & graphVersion for pure-static client URL computation
  const start2 = await readJsonCache('start2.json');
  const graphMap = new Map((start2?.api_mst_shipgraph || []).map((g) => [g.api_id, g]));

  const activeApiIds = new Set();
  for (const c of result.characters || []) {
    for (const f of c.forms || []) {
      activeApiIds.add(String(f.apiId));
      if (!f.graphFilename && graphMap.has(f.apiId)) {
        const g = graphMap.get(f.apiId);
        f.graphFilename = g.api_filename || '';
        f.graphVersion = g.api_version || [];
      }
    }
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(
    path.join(OUT_DIR, 'scan-result.json'),
    JSON.stringify(result),
    'utf8',
  );

  // Build compact standard subtitles bundle ONLY for active ships & standard slots
  const keepVoiceIds = new Set(STANDARD_VOICE_SLOTS.map((s) => String(s.id)));
  const filterShipSubs = (obj) => {
    if (!obj) return undefined;
    const out = {};
    for (const [vid, text] of Object.entries(obj)) {
      if (keepVoiceIds.has(vid) && text && !text.includes('本字幕暂时没有翻译')) {
        out[vid] = text;
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const subs = await loadSubtitles(false);
  const slimSubs = { version: subs.version || '', zh: {}, jp: {} };
  for (const idStr of activeApiIds) {
    const z = filterShipSubs(subs.zh?.[idStr]);
    const j = filterShipSubs(subs.jp?.[idStr]);
    if (z) slimSubs.zh[idStr] = z;
    if (j) slimSubs.jp[idStr] = j;
  }

  await fs.writeFile(
    path.join(OUT_DIR, 'standard-subtitles.json'),
    JSON.stringify(slimSubs),
    'utf8',
  );

  console.log(
    `[build-static] Exported ${result.characters.length} active ships to public/data/scan-result.json & standard-subtitles.json`,
  );
}

main().catch((err) => {
  console.error('[build-static] Failed:', err);
  process.exit(1);
});
