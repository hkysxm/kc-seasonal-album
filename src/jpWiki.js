import { fetchText } from './net';
import { readPluginCache, writePluginCache } from './sharedResources';

const JPWIKI_CACHE_FILE = 'jpwiki-seasonal-voices.json';
const JPWIKI_TTL = 12 * 60 * 60 * 1000;

let jpWikiMem = null;
let lastReqAt = 0;
let queue = Promise.resolve();

function getCache() {
  if (!jpWikiMem) jpWikiMem = readPluginCache(JPWIKI_CACHE_FILE) || {};
  return jpWikiMem;
}

export function flushJpWikiCache() {
  if (jpWikiMem) writePluginCache(JPWIKI_CACHE_FILE, jpWikiMem);
}

function decodeHtml(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export function normalizeJpWikiShipName(jpName) {
  if (!jpName) return '';
  return jpName
    .replace(
      /(改二?[甲乙丙丁戊特航補襲偵哨護]?(\(.*\))?|改三.*|改|Deux|due|due\s*改|Mod\.\d+|Mk\.II|amélioration|Flight\s*II|zwei|drei|Andere)$/i,
      '',
    )
    .trim();
}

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

function parseJpWikiHtml(html) {
  const entries = [];
  const rows = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  let currentSeason = '';
  const SEASON_HEAD_RE =
    /^(新春|新年|節分|バレンタイン|ホワイトデー|桃の節句|ひな祭り|春|お花見|花見|\d+周年|[一二三四五六七八九十]+周年|梅雨|初夏|夏|盛夏|水着|晩夏|浴衣|秋|初秋|秋刀魚|ハロウィン|晩秋|冬|クリスマス|年末|大掃除|年の瀬|決戦前夜|その他)/;

  for (const row of rows) {
    const cells = [...row.matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) =>
      decodeHtml(
        m[2]
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/\r/g, '')
          .trim(),
      ),
    );
    if (cells.length < 2) continue;
    if (cells[0] === '季節' || cells[0] === 'イベント' || cells[0] === '無印') continue;

    let seasonCell = '';
    let quoteCell = '';
    let noteCell = '';
    const firstShort = cells[0].length > 0 && cells[0].length <= 24 && !/[。！？!?]/.test(cells[0]);
    const secondShort = cells[1].length > 0 && cells[1].length <= 24 && !/[。！？!?]/.test(cells[1]);

    if (firstShort && secondShort && cells.length >= 3 && cells[2].length > 6) {
      seasonCell = cells[1] || cells[0];
      quoteCell = cells[2];
      noteCell = cells[cells.length - 1] || '';
    } else if (firstShort && cells[1].length > 6) {
      seasonCell = cells[0];
      quoteCell = cells[1];
      noteCell = cells[cells.length - 1] || '';
    } else if (cells[0].length > 12 && /[。！？!?、…]/.test(cells[0])) {
      seasonCell = currentSeason;
      quoteCell = cells[0];
      noteCell = cells[cells.length - 1] || '';
    } else {
      if (firstShort && SEASON_HEAD_RE.test(cells[0])) currentSeason = cells[0];
      continue;
    }

    if (seasonCell) currentSeason = seasonCell;
    const cleanQuote = quoteCell.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanQuote || /^[◯〇○×\-ー—\s]+$/.test(cleanQuote)) continue;

    entries.push({
      season: (seasonCell || currentSeason || '期間限定').replace(/\s+/g, ' ').trim(),
      ja: cleanQuote,
      note: noteCell && !/^[◯〇○×\-ー—\s]+$/.test(noteCell) ? noteCell : '',
    });
  }
  return entries;
}

export function fetchJpWikiSeasonalVoices(jpName, { force = false } = {}) {
  const baseName = normalizeJpWikiShipName(jpName);
  if (!baseName) return Promise.resolve({ baseName: '', entries: [], sourceUrl: '' });

  const cache = getCache();
  const cached = cache[baseName];
  if (!force && cached && Date.now() - cached.fetchedAt < JPWIKI_TTL) {
    return Promise.resolve(cached);
  }

  const pageUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(`${baseName}/季節ボイス`)}`;

  const task = queue.then(async () => {
    const waitMs = Math.max(0, 1200 - (Date.now() - lastReqAt));
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    lastReqAt = Date.now();

    try {
      let res = await fetchText(pageUrl, { timeoutMs: 12000, retries: 1 });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 3500));
        lastReqAt = Date.now();
        res = await fetchText(pageUrl, { timeoutMs: 12000, retries: 0 });
      }
      if (res.status === 429) {
        return { baseName, entries: [], sourceUrl: pageUrl, rateLimited: true };
      }
      const entries = res.ok ? parseJpWikiHtml(res.text) : [];
      const rec = { fetchedAt: Date.now(), baseName, entries, sourceUrl: pageUrl };
      cache[baseName] = rec;
      return rec;
    } catch {
      return { baseName, entries: [], sourceUrl: pageUrl };
    }
  });

  queue = task.catch(() => {});
  return task;
}

export function pickJpWikiQuoteForDate(entries, isoDate, slotIndex = 0) {
  if (!entries || entries.length === 0) return null;
  const keywords = expectedJpSeasonKeywords(isoDate);
  if (keywords.length === 0) return null;
  const matched = entries.filter((e) => keywords.some((kw) => e.season.includes(kw)));
  if (matched.length === 0) return null;
  return matched[Math.min(slotIndex, matched.length - 1)] || matched[matched.length - 1];
}
