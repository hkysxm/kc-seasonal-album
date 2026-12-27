import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchWithRetry, readJsonCache } from './cache.js';
import {
  DEFAULT_SERVER_HOST,
  GAME_SERVERS,
  getShipImageUrl,
  getVoiceUrl,
  SHIP_GROUP_FILTERS,
  STANDARD_VOICE_SLOTS,
} from './kcCrypto.js';
import { loadMetadata } from './metadata.js';
import { getCachedScanResult, runFullScan } from './scanner.js';
import {
  fetchJpWikiSeasonalVoices,
  flushJpWikiCache,
} from './jpWiki.js';
import { getStandardSubtitlesForShip } from './voiceEnricher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 3842);
const HOST = process.env.HOST || '127.0.0.1';
const SCAN_SECRET = (process.env.SCAN_SECRET || '').trim();
const AUTO_SCAN_INTERVAL_HOURS = Number(process.env.AUTO_SCAN_INTERVAL_HOURS || 0);

const app = express();
app.use(express.json());

// Block search engines & AI crawlers on all server responses
const NO_INDEX_HEADER = 'noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai';
app.use((_req, res, next) => {
  res.setHeader('X-Robots-Tag', NO_INDEX_HEADER);
  next();
});

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8');
  res.send(
    [
      'User-agent: *',
      'Disallow: /',
      'User-agent: GPTBot',
      'Disallow: /',
      'User-agent: Google-Extended',
      'Disallow: /',
      'User-agent: CCBot',
      'Disallow: /',
      'User-agent: ClaudeBot',
      'Disallow: /',
      'User-agent: anthropic-ai',
      'Disallow: /',
      'User-agent: Bytespider',
      'Disallow: /',
      'User-agent: PerplexityBot',
      'Disallow: /',
      'User-agent: meta-externalagent',
      'Disallow: /',
      '',
    ].join('\n'),
  );
});

let currentServerHost = DEFAULT_SERVER_HOST;
let activeScanPromise = null;
const sseClients = new Set();

// Cached graph lookup for asset proxy
let graphMapMem = null;
let ykskMapMem = null;

async function ensureAssetMaps() {
  if (!graphMapMem) {
    const start2 = await readJsonCache('start2.json');
    if (start2?.api_mst_shipgraph) {
      graphMapMem = new Map(start2.api_mst_shipgraph.map((g) => [g.api_id, g]));
    } else {
      const meta = await loadMetadata();
      graphMapMem = meta.graphMap;
      ykskMapMem = meta.ykskFull;
    }
  }
  if (!ykskMapMem) {
    const yksk = await readJsonCache('yksk-ship-full.json');
    if (yksk) ykskMapMem = yksk;
  }
}

function resolveServerHost(serverId) {
  if (!serverId) return currentServerHost;
  const found = GAME_SERVERS.find((s) => s.id === serverId || s.host === serverId);
  return found ? found.host : currentServerHost;
}

function broadcastSse(event, data) {
  const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(chunk);
    } catch {
      sseClients.delete(res);
    }
  }
}

// 1. Config endpoint
app.get('/api/config', (_req, res) => {
  res.json({
    servers: GAME_SERVERS,
    currentServerHost,
    shipGroupFilters: SHIP_GROUP_FILTERS,
    standardVoiceSlots: STANDARD_VOICE_SLOTS,
    scanProtected: Boolean(SCAN_SECRET),
    autoScanIntervalHours: AUTO_SCAN_INTERVAL_HOURS,
  });
});

// 2. Scan status & cached result
app.get('/api/scan/status', async (_req, res) => {
  try {
    const cached = await getCachedScanResult();
    res.json({
      scanning: Boolean(activeScanPromise),
      hasData: Boolean(cached),
      data: cached || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. SSE real-time scan endpoint
app.get('/api/scan/stream', async (req, res) => {
  if (SCAN_SECRET && req.query.token !== SCAN_SECRET) {
    return res.status(401).json({ error: 'Unauthorized: invalid or missing scan token' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });

  const serverHost = resolveServerHost(req.query.server);
  const forceMetadata = req.query.force === '1' || req.query.force === 'true';
  currentServerHost = serverHost;

  if (!activeScanPromise) {
    activeScanPromise = runFullScan({
      serverHost,
      forceMetadata,
      onProgress: (prog) => broadcastSse('progress', prog),
    })
      .then((result) => {
        // Refresh in-memory asset maps after scan
        graphMapMem = null;
        ykskMapMem = null;
        broadcastSse('result', result);
      })
      .catch((err) => {
        console.error('Scan failed:', err);
        broadcastSse('scan-error', { message: err.message || '扫描失败，请检查网络连接' });
      })
      .finally(() => {
        activeScanPromise = null;
        for (const client of [...sseClients]) {
          try {
            client.end();
          } catch {
            // ignore
          }
          sseClients.delete(client);
        }
      });
  } else {
    res.write(
      `event: progress\ndata: ${JSON.stringify({
        stage: 'attach',
        message: '扫描正在进行中，已连接实时进度...',
        current: 0,
        total: 1,
      })}\n\n`,
    );
  }
});

// 4. Standard voice subtitles for a ship form
app.get('/api/ship/:apiId/standard-voices', async (req, res) => {
  const apiId = Number(req.params.apiId);
  if (!Number.isInteger(apiId) || apiId <= 0) {
    return res.status(400).json({ error: 'Invalid apiId' });
  }
  try {
    const subs = await getStandardSubtitlesForShip(apiId);
    res.json(subs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4b. On-demand 日Wiki (wikiwiki.jp/kancolle) seasonal voice lookup
app.get('/api/jpwiki/seasonal', async (req, res) => {
  const jpName = String(req.query.jpName || '').trim();
  const force = req.query.force === '1' || req.query.force === 'true';
  if (!jpName) return res.status(400).json({ error: 'Missing jpName' });
  try {
    const data = await fetchJpWikiSeasonalVoices(jpName, { force });
    await flushJpWikiCache();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Proxy live KanColle ship CG image
app.get('/api/asset/cg/:shipId/:type', async (req, res) => {
  const shipId = Number(req.params.shipId);
  const rawType = String(req.params.type || 'full');
  const allowed = new Set(['full', 'full_dmg', 'card', 'card_dmg', 'banner', 'banner_dmg', 'character_full', 'character_up']);
  if (!Number.isInteger(shipId) || shipId <= 0 || !allowed.has(rawType)) {
    return res.status(400).json({ error: 'Invalid CG request' });
  }

  try {
    await ensureAssetMaps();
    const graph = graphMapMem?.get(shipId);
    if (!graph) return res.status(404).json({ error: 'Ship graph not found' });

    const damaged = rawType.endsWith('_dmg');
    const baseType = damaged ? rawType.slice(0, -4) : rawType;
    const serverHost = resolveServerHost(req.query.server);

    // Try primary server, fallback to second server if needed
    const hostsToTry = [serverHost, ...GAME_SERVERS.map((s) => s.host).filter((h) => h !== serverHost)].slice(0, 2);
    let upstream = null;
    for (const host of hostsToTry) {
      const url = getShipImageUrl(host, shipId, graph, baseType, damaged);
      try {
        const r = await fetchWithRetry(url, { timeoutMs: 15000 }, 1);
        if (r.ok) {
          upstream = r;
          break;
        }
      } catch {
        // try next host
      }
    }
    if (!upstream) return res.status(404).json({ error: 'CG image not found on game server' });

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    if (req.query.download === '1') {
      const dlName = encodeURIComponent(String(req.query.name || `ship_${shipId}_${rawType}.png`));
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${dlName}`);
    }
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// 6. Proxy live KanColle ship voice MP3
app.get('/api/asset/voice/:shipId/:voiceId', async (req, res) => {
  const shipId = Number(req.params.shipId);
  const voiceId = Number(req.params.voiceId);
  if (!Number.isInteger(shipId) || shipId <= 0 || !Number.isInteger(voiceId) || voiceId <= 0) {
    return res.status(400).json({ error: 'Invalid voice request' });
  }

  try {
    await ensureAssetMaps();
    const graph = graphMapMem?.get(shipId);
    if (!graph) return res.status(404).json({ error: 'Ship graph not found' });

    const serverHost = resolveServerHost(req.query.server);
    const hostsToTry = [serverHost, ...GAME_SERVERS.map((s) => s.host).filter((h) => h !== serverHost)].slice(0, 2);
    let upstream = null;
    for (const host of hostsToTry) {
      const url = getVoiceUrl(host, shipId, graph, voiceId);
      try {
        const r = await fetchWithRetry(url, { timeoutMs: 15000 }, 1);
        if (r.ok) {
          upstream = r;
          break;
        }
      } catch {
        // try next host
      }
    }
    if (!upstream) return res.status(404).json({ error: 'Voice not found on game server' });

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    if (req.query.download === '1') {
      const dlName = encodeURIComponent(String(req.query.name || `ship_${shipId}_voice_${voiceId}.mp3`));
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${dlName}`);
    }

    // Handle HTTP Range header cleanly for HTML5 audio scrubbing
    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), buf.length - 1) : buf.length - 1;
        if (start < buf.length && start <= end) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
          res.setHeader('Content-Length', end - start + 1);
          return res.send(buf.subarray(start, end + 1));
        }
      }
    }

    res.setHeader('Content-Length', buf.length);
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// 7. Proxy permanent base CG from yksk.kancollewiki.net (whitelisted against yksk index)
app.get('/api/asset/yksk/:filename', async (req, res) => {
  const filename = String(req.params.filename || '');
  try {
    await ensureAssetMaps();
    const entry = ykskMapMem?.[filename];
    if (!entry?.url) return res.status(404).json({ error: 'Base CG not found in index' });

    const upstream = await fetchWithRetry(entry.url, { timeoutMs: 15000 }, 1);
    if (!upstream.ok) return res.status(404).json({ error: 'Upstream base CG unavailable' });

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// Serve built frontend in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

function triggerBackgroundScan(reason) {
  if (activeScanPromise) return;
  console.log(`[AutoScan] Triggered (${reason})...`);
  activeScanPromise = runFullScan({
    serverHost: currentServerHost,
    forceMetadata: true,
    onProgress: (prog) => broadcastSse('progress', prog),
  })
    .then((result) => {
      graphMapMem = null;
      ykskMapMem = null;
      console.log(
        `[AutoScan] Done: ${result.stats.cgCharacters} CG chars, ${result.stats.voiceCharacters} voice chars (${(result.durationMs / 1000).toFixed(1)}s)`,
      );
      broadcastSse('result', result);
    })
    .catch((err) => {
      console.error('[AutoScan] Failed:', err.message);
      broadcastSse('scan-error', { message: err.message });
    })
    .finally(() => {
      activeScanPromise = null;
    });
}

app.listen(PORT, HOST, async () => {
  console.log(`\n  ⚓ 海色限定图鉴 (KC Seasonal Album) 已启动`);
  console.log(`  ➜ 访问地址: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (SCAN_SECRET) {
    console.log(`  ➜ 手动扫描保护: 已启用 (SCAN_SECRET)`);
  }
  if (AUTO_SCAN_INTERVAL_HOURS > 0) {
    console.log(`  ➜ 定时自动扫描: 每 ${AUTO_SCAN_INTERVAL_HOURS} 小时执行一次`);
    const cached = await getCachedScanResult();
    if (!cached) {
      triggerBackgroundScan('startup-no-cache');
    }
    setInterval(
      () => triggerBackgroundScan(`interval-${AUTO_SCAN_INTERVAL_HOURS}h`),
      AUTO_SCAN_INTERVAL_HOURS * 60 * 60 * 1000,
    );
  }
  console.log('');
});
