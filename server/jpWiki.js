import {
  fetchWithRetry,
  readJsonCache,
  writeJsonCache,
} from './cache.js';

const JPWIKI_CACHE_FILE = 'jpwiki-seasonal-voices-v1.json';
const JPWIKI_TTL = 12 * 60 * 60 * 1000; // 12h

let jpWikiMem = null;
let lastRequestAt = 0;
let rateLimitQueue = Promise.resolve();

async function getCache() {
  if (!jpWikiMem) {
    jpWikiMem = (await readJsonCache(JPWIKI_CACHE_FILE)) || {};
  }
  return jpWikiMem;
}

export async function flushJpWikiCache() {
  if (jpWikiMem) {
    await writeJsonCache(JPWIKI_CACHE_FILE, jpWikiMem);
  }
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/**
 * Strip ship remodel suffixes to get the base wikiwiki.jp page title
 * (e.g. "時津風改二" -> "時津風", "Béarn amélioration" -> "Béarn").
 */
export function normalizeJpWikiShipName(jpName) {
  if (!jpName) return '';
  return jpName
    .replace(/(改二?[甲乙丙丁戊特航補襲偵哨護]?(\(.*\))?|改三.*|改|Deux|due|due\s*改|Mod\.\d+|Mk\.II|amélioration|Flight\s*II|zwei|drei|Andere)$/i, '')
    .trim();
}

/**
 * Map a voice's Last-Modified YYYY-MM-DD date to expected Japanese wikiwiki.jp season labels.
 */
export function expectedJpSeasonKeywords(isoDate) {
  if (!isoDate || isoDate.length < 10) return [];
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  if (month === 12 && day >= 25) return ['年末', '大掃除', '年の瀬'];
  if (month === 12) return ['クリスマス', 'Xmas', '冬', '年末'];
  if (month === 1 && day <= 24) return ['新年', '新春', '晴着', '正月'];
  if ((month === 1 && day >= 25) || (month === 2 && day <= 10)) return ['節分'];
  if (month === 2) return ['バレンタイン', '冬'];
  if (month === 3 && day <= 19) return ['ホワイトデー', '桃の節句', 'ひな祭り', '雛祭り'];
  if (month === 3 || (month === 4 && day <= 20)) return ['春', '花見', 'お花見', '桜'];
  if ((month === 4 && day >= 21) || (month === 5 && day <= 15)) return ['周年'];
  if (month === 5 || month === 6 || (month === 7 && day <= 10)) return ['梅雨', '初夏'];
  if (month === 7 || month === 8 || (month === 9 && day <= 10)) return ['夏', '盛夏', '水着', '浴衣', '晩夏'];
  if (month === 9 || (month === 10 && day <= 20)) return ['秋', '初秋', '秋刀魚', '浴衣'];
  if ((month === 10 && day >= 21) || (month === 11 && day <= 15)) return ['ハロウィン', '秋刀魚', '晩秋', '秋'];
  return ['晩秋', '冬', '秋'];
}

/**
 * Parse seasonal voice table rows from https://wikiwiki.jp/kancolle/<ship>/季節ボイス
 */
function parseJpWikiSeasonalHtml(html) {
  const entries = [];
  const rows = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  let currentSeason = '';

  const SEASON_HEAD_RE =
    /^(新春|新年|節分|バレンタイン|ホワイトデー|桃の節句|ひな祭り|春|お花見|花見|\d+周年|[一二三四五六七八九十]+周年|梅雨|初夏|夏|盛夏|水着|晩夏|浴衣|秋|初秋|秋刀魚|ハロウィン|晩秋|冬|クリスマス|年末|大掃除|年の瀬|決戦前夜|その他)/;

  for (const row of rows) {
    const cells = [...row.matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) =>
      decodeHtmlEntities(
        m[2]
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/\r/g, '')
          .trim(),
      ),
    );
    if (cells.length < 2) continue;
    // Skip table header rows
    if (cells[0] === '季節' || cells[0] === 'イベント' || cells[0] === '無印') continue;

    // Identify season label cell & dialogue quote cell
    let seasonCell = '';
    let quoteCell = '';
    let noteCell = '';

    // Typical layouts:
    // [seasonCategory, eventName, quote, ...forms, note] OR [eventName, quote, ...forms, note]
    const firstIsShortLabel =
      cells[0].length > 0 && cells[0].length <= 24 && !/[。！？!?]/.test(cells[0]);
    const secondIsShortLabel =
      cells[1].length > 0 && cells[1].length <= 24 && !/[。！？!?]/.test(cells[1]);

    if (firstIsShortLabel && secondIsShortLabel && cells.length >= 3 && cells[2].length > 6) {
      seasonCell = cells[1] || cells[0];
      quoteCell = cells[2];
      noteCell = cells[cells.length - 1] || '';
    } else if (firstIsShortLabel && cells[1].length > 6) {
      seasonCell = cells[0];
      quoteCell = cells[1];
      noteCell = cells[cells.length - 1] || '';
    } else if (cells[0].length > 12 && /[。！？!?、…]/.test(cells[0])) {
      // Continuation row (rowspan from previous season)
      seasonCell = currentSeason;
      quoteCell = cells[0];
      noteCell = cells[cells.length - 1] || '';
    } else {
      if (firstIsShortLabel && SEASON_HEAD_RE.test(cells[0])) {
        currentSeason = cells[0];
      }
      continue;
    }

    if (seasonCell) currentSeason = seasonCell;
    const cleanQuote = quoteCell.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanQuote || /^[◯〇○×\-ー—\s]+$/.test(cleanQuote)) continue;

    entries.push({
      season: (seasonCell || currentSeason || '期間限定').replace(/\s+/g, ' ').trim(),
      ja: cleanQuote,
      note: noteCell && !/^[◯〇○×\-ー\s]+$/.test(noteCell) ? noteCell : '',
    });
  }

  return entries;
}

/**
 * Politely fetch & cache a ship's seasonal voice quotes from 日Wiki (wikiwiki.jp/kancolle/).
 * Serialized with >= 1100ms spacing so wikiwiki.jp never returns 429 Too Many Requests.
 */
export async function fetchJpWikiSeasonalVoices(jpName, { force = false } = {}) {
  const baseName = normalizeJpWikiShipName(jpName);
  if (!baseName) return { baseName: '', entries: [], sourceUrl: '' };

  const cache = await getCache();
  const cached = cache[baseName];
  if (!force && cached && Date.now() - cached.fetchedAt < JPWIKI_TTL) {
    return cached;
  }

  const pageUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(`${baseName}/季節ボイス`)}`;

  // Serialize requests to respect wikiwiki.jp rate limits
  const task = rateLimitQueue.then(async () => {
    const waitMs = Math.max(0, 1150 - (Date.now() - lastRequestAt));
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    lastRequestAt = Date.now();

    try {
      let res = await fetchWithRetry(pageUrl, { timeoutMs: 12000 }, 1);
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 3500));
        lastRequestAt = Date.now();
        res = await fetchWithRetry(pageUrl, { timeoutMs: 12000 }, 0);
      }
      if (res.status === 429) {
        return { baseName, entries: [], sourceUrl: pageUrl, rateLimited: true };
      }
      if (!res.ok) {
        const rec = { fetchedAt: Date.now(), baseName, entries: [], sourceUrl: pageUrl };
        cache[baseName] = rec;
        return rec;
      }
      const html = await res.text();
      const entries = parseJpWikiSeasonalHtml(html);
      const rec = {
        fetchedAt: Date.now(),
        baseName,
        entries,
        sourceUrl: pageUrl,
      };
      cache[baseName] = rec;
      return rec;
    } catch {
      return { baseName, entries: [], sourceUrl: pageUrl };
    }
  });

  rateLimitQueue = task.catch(() => {});
  return task;
}

/**
 * Find the best matching seasonal quote from 日Wiki entries for a given Last-Modified date.
 */
export function pickJpWikiQuoteForDate(entries, isoDate, slotIndex = 0) {
  if (!entries || entries.length === 0) return null;
  const keywords = expectedJpSeasonKeywords(isoDate);
  if (keywords.length === 0) return null;

  const matched = entries.filter((e) => keywords.some((kw) => e.season.includes(kw)));
  if (matched.length === 0) return null;

  // Prefer the newest/matching slot entry (usually latest row for that season)
  const pick = matched[Math.min(slotIndex, matched.length - 1)] || matched[matched.length - 1];
  return pick;
}
