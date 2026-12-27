import {
  fetchJson,
  mapLimit,
  readJsonCache,
  writeJsonCache,
} from './cache.js';
import {
  fetchJpWikiSeasonalVoices,
  flushJpWikiCache,
  pickJpWikiQuoteForDate,
} from './jpWiki.js';

const SEASONAL_ARCHIVE_CACHE = 'kcwiki-seasonal-archive-v1.json';
const SEASONAL_INDEX_CACHE = 'kcwiki-seasonal-index-v1.json';
const SUBTITLES_CACHE = 'kcwiki-subtitles-v1.json';
const ARCHIVE_TTL = 24 * 60 * 60 * 1000; // 24h
const SUBTITLES_TTL = 12 * 60 * 60 * 1000; // 12h

let archiveMem = null;
let seasonalIndexMem = null;
let subtitlesMem = null;

async function getSeasonalIndexSet() {
  if (seasonalIndexMem) return seasonalIndexMem;
  const cached = await readJsonCache(SEASONAL_INDEX_CACHE, ARCHIVE_TTL);
  if (cached?.wids) {
    seasonalIndexMem = new Set(cached.wids);
    return seasonalIndexMem;
  }
  try {
    const res = await fetch('https://bot.kcwiki.moe/seasonal/index.html', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (res.ok) {
      const html = await res.text();
      const wids = [];
      const re = /href="([0-9a-zA-Z]+)\.json"/g;
      let m;
      while ((m = re.exec(html)) !== null) wids.push(m[1]);
      if (wids.length > 0) {
        seasonalIndexMem = new Set(wids);
        await writeJsonCache(SEASONAL_INDEX_CACHE, { wids });
        return seasonalIndexMem;
      }
    }
  } catch {
    // fallback to attempting fetch
  }
  return null;
}

async function getArchiveCache() {
  if (!archiveMem) {
    archiveMem = (await readJsonCache(SEASONAL_ARCHIVE_CACHE)) || {};
  }
  return archiveMem;
}

export async function flushArchiveCache() {
  if (archiveMem) {
    await writeJsonCache(SEASONAL_ARCHIVE_CACHE, archiveMem);
  }
}

/**
 * Load api.kcwiki.moe/subtitles (zh-cn & jp + version) for standard voice quotes
 * and fallback seasonal quotes if subtitle version is fresh enough.
 */
export async function loadSubtitles(force = false) {
  if (!force && subtitlesMem) return subtitlesMem;
  if (!force) {
    const cached = await readJsonCache(SUBTITLES_CACHE, SUBTITLES_TTL);
    if (cached) {
      subtitlesMem = cached;
      return cached;
    }
  }
  try {
    const [verRes, zh, jp] = await Promise.all([
      fetchJson('https://api.kcwiki.moe/subtitles/version', { timeoutMs: 12000 }),
      fetchJson('https://api.kcwiki.moe/subtitles/zh-cn', { timeoutMs: 25000 }),
      fetchJson('https://api.kcwiki.moe/subtitles/jp', { timeoutMs: 25000 }),
    ]);
    subtitlesMem = {
      version: verRes?.version || '',
      zh: zh || {},
      jp: jp || {},
    };
    await writeJsonCache(SUBTITLES_CACHE, subtitlesMem);
    return subtitlesMem;
  } catch (err) {
    console.warn('Subtitles load failed (continuing without):', err.message);
    return subtitlesMem || { version: '', zh: {}, jp: {} };
  }
}

/**
 * Fetch & cache a wiki_id's seasonal quote list from bot.kcwiki.moe/seasonal/{wid}.json
 * plus the exact file sizes of {wid}-*.mp3 from zh.kcwiki.cn.
 */
async function getWikiSeasonalArchive(wikiId) {
  if (!wikiId) return null;
  const cache = await getArchiveCache();
  const existing = cache[wikiId];
  if (existing && Date.now() - existing.fetchedAt < ARCHIVE_TTL) {
    return existing;
  }

  const idxSet = await getSeasonalIndexSet();
  const hasSeasonalJson = !idxSet || idxSet.has(wikiId);

  const [seasonalJson, imagesData] = await Promise.all([
    hasSeasonalJson
      ? fetchJson(`https://bot.kcwiki.moe/seasonal/${wikiId}.json`, { timeoutMs: 12000 }).catch(() => ({}))
      : Promise.resolve({}),
    fetchJson(
      `https://zh.kcwiki.cn/api.php?action=query&list=allimages&aiprefix=${encodeURIComponent(wikiId + '-')}&ailimit=500&aiprop=size&format=json`,
      { timeoutMs: 15000 },
    ).catch(() => ({ query: { allimages: [] } })),
  ]);

  const fileSizes = {};
  for (const img of imagesData?.query?.allimages || []) {
    if (img.name?.toLowerCase().endsWith('.mp3')) {
      fileSizes[img.name.replace(/\.mp3$/i, '')] = img.size;
    }
  }

  // Flatten bot.kcwiki.moe/seasonal/{wid}.json into lookup by file stem
  // If a voice line appeared in multiple years, keep the list of seasons (latest first)
  const quotesByStem = {};
  for (const [seasonTitle, entries] of Object.entries(seasonalJson || {})) {
    const cleanSeason = seasonTitle.replace(/^季节性\//, '');
    for (const [stem, info] of Object.entries(entries || {})) {
      if (!quotesByStem[stem]) {
        quotesByStem[stem] = {
          stem,
          seasons: [cleanSeason],
          vname: info.vname || '',
          ja: info.ja || '',
          zh: info.zh || '',
          size: fileSizes[stem] || null,
        };
      } else {
        quotesByStem[stem].seasons.push(cleanSeason);
        if (!quotesByStem[stem].ja && info.ja) quotesByStem[stem].ja = info.ja;
        if (!quotesByStem[stem].zh && info.zh) quotesByStem[stem].zh = info.zh;
      }
    }
  }

  // Also include mp3 files from zh.kcwiki.cn that may not be in bot.kcwiki.moe yet (e.g. newly uploaded!)
  for (const [stem, size] of Object.entries(fileSizes)) {
    if (!quotesByStem[stem]) {
      quotesByStem[stem] = {
        stem,
        seasons: [],
        vname: '',
        ja: '',
        zh: '',
        size,
      };
    }
  }

  const record = {
    fetchedAt: Date.now(),
    wikiId,
    quotesByStem,
  };
  cache[wikiId] = record;
  return record;
}

function parseSeasonFromStem(stem, wikiId, slotKey) {
  const suffix = stem
    .replace(new RegExp(`^${wikiId}-`, 'i'), '')
    .replace(/^(Sec1|Sec2|Sec3|Idle|Resupply|SecWed|Intro|Return|Sortie|Battle|MVP|Equip[123]|Dock[A-Za-z]+)/i, '');
  if (!suffix) return '';
  const map = [
    [/Nenmatsu(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}年末`],
    [/Shinnen(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}新年`],
    [/Christmas(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}圣诞节`],
    [/Halloween(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}万圣节`],
    [/Sanma(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}秋刀鱼祭典`],
    [/Setubunn?(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}节分`],
    [/Valentine(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}情人节`],
    [/WhiteDay(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}白色情人节`],
    [/Hinamaturi(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}女儿节`],
    [/Tsuyu(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}梅雨`],
    [/Shoka(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}初夏`],
    [/Manatsu(\d{4})?|Summer(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? (y1 || y2) + '年' : ''}盛夏`],
    [/Shoshuu(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}初秋`],
    [/Autumn(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}秋季`],
    [/Spring(\d{4})?|Haru(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? (y1 || y2) + '年' : ''}春季`],
    [/Winter(\d{4})?/i, (_, y) => `${y ? y + '年' : ''}冬季`],
    [/Anniv/i, () => `周年纪念 (${suffix})`],
  ];
  for (const [re, fn] of map) {
    const m = suffix.match(re);
    if (m) return fn(...m);
  }
  return suffix;
}

/**
 * Enrich a ship character's detected limited voices with exact seasonal tags + JA/ZH transcripts.
 */
export async function enrichCharacterVoices(group, activeVoicesByForm) {
  const uniqueWids = group.chainWikiIds || [];
  const archives = (
    await mapLimit(uniqueWids, 4, async (wid) => getWikiSeasonalArchive(wid))
  ).filter(Boolean);

  const subtitles = await loadSubtitles();
  const subVerDate = subtitles.version ? subtitles.version.slice(0, 8) : '';

  const enrichedByForm = {};

  // Pre-fetch 日Wiki (wikiwiki.jp/kancolle/) ONLY if this character has brand-new / unmatched
  // seasonal voices from the latest wave (respecting wikiwiki.jp rate limits!).
  let jpWikiRecord = null;
  async function ensureJpWiki() {
    if (jpWikiRecord !== null) return jpWikiRecord;
    jpWikiRecord = await fetchJpWikiSeasonalVoices(group.jpName);
    return jpWikiRecord;
  }

  for (const [apiIdStr, voices] of Object.entries(activeVoicesByForm)) {
    const apiId = Number(apiIdStr);
    const outList = [];
    for (let idx = 0; idx < voices.length; idx++) {
      const v = voices[idx];
      // Search archives for an MP3 whose byte size matches v.liveSize!
      // Pass 1: exact slot prefix match (e.g. "068-Sec1...") within ±256 bytes, excluding base normal file
      // Pass 2: any seasonal file of this character within ±256 bytes (handles slot relocation across years)
      let best = null;
      let bestDist = Infinity;

      for (const pass of [1, 2]) {
        for (const arch of archives) {
          for (const entry of Object.values(arch.quotesByStem)) {
            if (!entry.size) continue;
            const stemWithoutWid = entry.stem.replace(new RegExp(`^${arch.wikiId}-`, 'i'), '');
            // Skip plain permanent normal files (exact slot name with no season suffix)
            if (stemWithoutWid.toLowerCase() === v.slotKey.toLowerCase()) continue;
            // Skip hourly voices
            if (/^\d{4}$/.test(stemWithoutWid)) continue;

            if (pass === 1 && !stemWithoutWid.toLowerCase().startsWith(v.slotKey.toLowerCase())) {
              continue;
            }
            const dist = Math.abs(entry.size - v.liveSize);
            if (dist <= 256 && dist < bestDist) {
              best = { entry, wikiId: arch.wikiId };
              bestDist = dist;
            }
          }
        }
        if (best) break;
      }

      if (best) {
        const { entry, wikiId } = best;
        const seasons = entry.seasons || [];
        const stemTag = parseSeasonFromStem(entry.stem, wikiId, v.slotKey);
        let preferredSeason = '';
        if (seasons.length > 0) {
          const stemKeyWord = stemTag.replace(/^\d{4}年/, '');
          preferredSeason =
            (stemKeyWord && seasons.find((s) => s.includes(stemKeyWord))) ||
            (stemTag.includes('年末') ? stemTag : seasons[0]);
        }
        const seasonLabel = preferredSeason || stemTag || '期间限定';
        let ja = entry.ja || '';
        const zh = entry.zh || '';
        let subtitleSource = 'kcwiki-seasonal';

        // If KCWiki archived the MP3 file but hasn't transcribed the Japanese quote yet,
        // supplement from 日Wiki (wikiwiki.jp/kancolle/)!
        if (!ja && !zh) {
          const jpw = await ensureJpWiki();
          const picked = pickJpWikiQuoteForDate(jpw?.entries, v.lastModifiedDate, idx);
          if (picked?.ja) {
            ja = picked.ja;
            subtitleSource = 'jpwiki';
          }
        }

        outList.push({
          ...v,
          matched: Boolean(ja || zh),
          isBrandNew: false,
          seasonLabel,
          allSeasons: seasons,
          matchedFile: `${entry.stem}.mp3`,
          ja,
          zh,
          subtitleSource,
        });
        continue;
      }

      // No historical seasonal MP3 match => brand-new seasonal voice (or unarchived)!
      // 1) Check 日Wiki (wikiwiki.jp/kancolle/<艦名>/季節ボイス) — fastest community wiki after maintenance!
      const voiceDateCompact = v.lastModifiedDate ? v.lastModifiedDate.replace(/-/g, '') : '';
      let ja = '';
      let zh = '';
      let subtitleSource = 'none';
      let seasonLabel = v.lastModifiedDate ? `${v.lastModifiedDate} 新实装` : '新实装限定';

      const jpw = await ensureJpWiki();
      const picked = pickJpWikiQuoteForDate(jpw?.entries, v.lastModifiedDate, idx);
      if (picked?.ja) {
        ja = picked.ja;
        subtitleSource = 'jpwiki';
        if (picked.season) {
          seasonLabel = `${picked.season} (${v.lastModifiedDate || '新实装'})`;
        }
      }

      // 2) Also check api.kcwiki.moe/subtitles if its version date >= voice Last-Modified date
      if (subVerDate && voiceDateCompact && subVerDate >= voiceDateCompact) {
        const rawZh = subtitles.zh?.[String(apiId)]?.[String(v.voiceId)] || '';
        const rawJp = subtitles.jp?.[String(apiId)]?.[String(v.voiceId)] || '';
        const cleanZh = rawZh.includes('本字幕暂时没有翻译') ? '' : rawZh;
        const cleanJp = rawJp.includes('本字幕暂时没有翻译') ? '' : rawJp;
        if (cleanZh) zh = cleanZh;
        if (!ja && cleanJp) {
          ja = cleanJp;
          subtitleSource = 'kcwiki-subtitles';
        }
      }

      outList.push({
        ...v,
        matched: Boolean(ja || zh),
        isBrandNew: true,
        seasonLabel,
        allSeasons: [],
        matchedFile: null,
        ja,
        zh,
        subtitleSource,
      });
    }
    enrichedByForm[apiId] = outList;
  }

  return enrichedByForm;
}

export { flushJpWikiCache };

/**
 * Return standard voice subtitles for a given ship api_id (for "全部常驻语音" browser).
 */
export async function getStandardSubtitlesForShip(apiId) {
  const subtitles = await loadSubtitles();
  return {
    version: subtitles.version,
    zh: subtitles.zh?.[String(apiId)] || {},
    jp: subtitles.jp?.[String(apiId)] || {},
  };
}
