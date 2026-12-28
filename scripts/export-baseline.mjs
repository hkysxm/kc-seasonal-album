import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, '../data/cache');
const BASELINE_DIR = path.resolve(__dirname, '../baseline');

const FILES = [
  'en-ship-modules.json',
  'yksk-ship-full.json',
  'zh-voice-sizes-v1.json',
  'yksk-cg-fingerprints-v1.json',
];

async function main() {
  await fs.mkdir(BASELINE_DIR, { recursive: true });
  let totalRaw = 0;
  let totalGz = 0;
  for (const name of FILES) {
    const src = path.join(CACHE_DIR, name);
    const dst = path.join(BASELINE_DIR, `${name}.gz`);
    const raw = await fs.readFile(src);
    // Validate JSON before compressing
    JSON.parse(raw.toString('utf8'));
    const gz = zlib.gzipSync(raw, { level: 9 });
    await fs.writeFile(dst, gz);
    totalRaw += raw.length;
    totalGz += gz.length;
    console.log(
      `  ${name}.gz: ${(raw.length / 1024).toFixed(1)} KB -> ${(gz.length / 1024).toFixed(1)} KB`,
    );
  }
  console.log(
    `Exported ${FILES.length} baseline files: ${(totalRaw / 1024).toFixed(1)} KB -> ${(totalGz / 1024).toFixed(1)} KB`,
  );
}

main().catch((err) => {
  console.error('Failed to export baseline:', err);
  process.exit(1);
});
