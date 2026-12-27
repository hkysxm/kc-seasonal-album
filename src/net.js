import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';

const HTTP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });

/**
 * Low-level Node http/https request (runs in Electron renderer with ZERO CORS issues!).
 */
export function nodeRequest(urlStr, { method = 'GET', timeoutMs = 15000, headers = {}, maxRedirects = 4 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (e) {
      return reject(e);
    }
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;
    const req = lib.request(
      parsed,
      {
        method,
        agent: isHttps ? httpsAgent : httpAgent,
        headers: {
          'User-Agent': HTTP_UA,
          'Accept-Encoding': method === 'HEAD' ? 'identity' : 'gzip, deflate',
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (
          status >= 300 &&
          status < 400 &&
          res.headers.location &&
          maxRedirects > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          return resolve(
            nodeRequest(nextUrl, {
              method,
              timeoutMs,
              headers,
              maxRedirects: maxRedirects - 1,
            }),
          );
        }

        if (method === 'HEAD') {
          res.resume();
          return resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: res.headers,
            body: Buffer.alloc(0),
          });
        }

        let stream = res;
        const enc = (res.headers['content-encoding'] || '').toLowerCase();
        if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());

        const chunks = [];
        stream.on('data', (c) => chunks.push(c));
        stream.on('end', () => {
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
        stream.on('error', reject);
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout (${timeoutMs}ms) for ${urlStr}`));
    });
    req.on('error', reject);
    req.end();
  });
}

export async function requestWithRetry(url, options = {}, retries = 1) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await nodeRequest(url, options);
      if (res.status >= 500 && i < retries) {
        await new Promise((r) => setTimeout(r, 300 * (i + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < retries) await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function fetchJson(url, opts = {}) {
  const res = await requestWithRetry(url, { ...opts, method: 'GET' }, opts.retries ?? 2);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return JSON.parse(res.body.toString('utf8'));
}

export async function fetchText(url, opts = {}) {
  const res = await requestWithRetry(url, { ...opts, method: 'GET' }, opts.retries ?? 1);
  return { ok: res.ok, status: res.status, text: res.body.toString('utf8') };
}

export async function fetchBuffer(url, opts = {}) {
  const res = await requestWithRetry(url, { ...opts, method: 'GET' }, opts.retries ?? 1);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.body;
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
