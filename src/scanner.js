import crypto from 'node:crypto';
import { flushFpCache, verifyLiveCgIsSeasonal } from './canvasVerifier';
import {
  fetchJpWikiSeasonalVoices,
  flushJpWikiCache,
  pickJpWikiQuoteForDate,
} from './jpWiki';
import {
  getShipImagePathParts,
  getVoicePathParts,
  SEASONAL_VOICE_SLOTS,
  SHIP_TYPE_NAMES,
} from './kcCrypto';
import { fetchJson, fetchText, mapLimit, requestWithRetry } from './net';
import {
  clearSharedFileLookupCache,
  getPoiTranslatedShipName,
  getSharedMasterData,
  getSharedServerHost,
  getSharedSubtitles,
  readPluginCache,
  writePluginCache,
} from './sharedResources';

const SCAN_CACHE_FILE = 'last-scan-result.json';
const YKSK_CACHE_FILE = 'yksk-base-index.json';
const EN_MOD_CACHE_FILE = 'en-ship-index-v2.json';
const ZH_VOICE_CACHE_FILE = 'zh-base-voice-sizes.json';
const KCWIKI_ID_CACHE_FILE = 'wiki-id-map.json'; // Tiny ~20KB { apiId: [wikiId, zhName] } instead of 3MB kcdata!
const SEASONAL_ARCHIVE_FILE = 'kcwiki-seasonal-quotes.json';
const SEASONAL_INDEX_FILE = 'kcwiki-seasonal-index.json';

const WIKI_TTL = 24 * 60 * 60 * 1000;
const VOICE_ID3_TOLERANCE = 1024;
const VOICE_MIN_DATE_MS = Date.parse('2023-06-01T00:00:00Z');

function toIsoDate(lm) {
  if (!lm) return '';
  const d = new Date(lm);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export function getCachedScanResult() {
  return readPluginCache(SCAN_CACHE_FILE);
}

/**
 * Fetch ultra-compact { [apiId]: [wikiId, zhName] } map (~22KB on disk, NOT 3MB kcdata!).
 */
async function loadCompactWikiIdMap(force = false) {
  if (!force) {
    const cached = readPluginCache(KCWIKI_ID_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  try {
    const all = await fetchJson('https://kcwikizh.github.io/kcdata/ship/all.json', { timeoutMs: 25000 });
    const slim = {};
    for (const s of all || []) {
      if (s.id <= 1500) {
        slim[s.id] = [s.wiki_id || '', s.chinese_name || ''];
      }
    }
    writePluginCache(KCWIKI_ID_CACHE_FILE, slim);
    return slim;
  } catch {
    return readPluginCache(KCWIKI_ID_CACHE_FILE) || {};
  }
}

async function loadYkskFullIndex(force = false) {
  if (!force) {
    const cached = readPluginCache(YKSK_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  const map = {};
  let cont = '';
  while (true) {
    let url =
      'https://yksk.kancollewiki.net/w/api.php?action=query&list=allimages&aiprefix=Ship_Full_&ailimit=500&aiprop=size|url&format=json';
    if (cont) url += '&aicontinue=' + encodeURIComponent(cont);
    const data = await fetchJson(url, { timeoutMs: 20000 });
    for (const img of data.query?.allimages || []) {
      map[img.name] = { size: img.size, url: img.url };
    }
    if (data.continue?.aicontinue) cont = data.continue.aicontinue;
    else break;
  }
  writePluginCache(YKSK_CACHE_FILE, map);
  return map;
}

async function loadEnShipIndex(force = false) {
  if (!force) {
    const cached = readPluginCache(EN_MOD_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  const titles = [];
  let apcont = '';
  while (true) {
    let url =
      'https://en.kancollewiki.net/w/api.php?action=query&list=allpages&apnamespace=828&apprefix=Data/Ship/&aplimit=500&format=json';
    if (apcont) url += '&apcontinue=' + encodeURIComponent(apcont);
    const data = await fetchJson(url, { timeoutMs: 20000 });
    for (const p of data.query?.allpages || []) {
      if (
        !p.title.includes('/doc') &&
        !p.title.includes('(fog)') &&
        !p.title.includes('Mist:') &&
        !p.title.includes('Abyssal')
      ) {
        titles.push(p.title);
      }
    }
    if (data.continue?.apcontinue) apcont = data.continue.apcontinue;
    else break;
  }
  const map = {};
  const batches = [];
  for (let i = 0; i < titles.length; i += 50) batches.push(titles.slice(i, i + 50));

  await mapLimit(batches, 5, async (batch) => {
    const url =
      'https://en.kancollewiki.net/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=' +
      encodeURIComponent(batch.join('|'));
    const data = await fetchJson(url, { timeoutMs: 25000 });
    for (const page of Object.values(data.query?.pages || {})) {
      const text = page.revisions?.[0]?.slots?.main?.['*'];
      if (!text) continue;
      const modShipName = page.title.replace(/^Module:Data\/Ship\//, '');
      if (modShipName.includes(':')) continue;
      const re =
        /\["([^"]*)"\]\s*=\s*\{([\s\S]*?)(?=\n\s*\["[^"]*"\]\s*=\s*\{|\n\s*seasonals\s*=|\n\})/g;
      let m;
      while ((m = re.exec(text)) !== null) {
        const key = m[1];
        if (key.includes('*') || /\b(Vita|Arcade|Mist|Fog)\b/i.test(key)) continue;
        const body = m[2];
        if (/_non_player\s*=\s*true/i.test(body)) continue;
        const apiIdM = body.match(/_api_id\s*=\s*(\d+)/);
        if (!apiIdM) continue;
        const apiId = Number(apiIdM[1]);
        const name = body.match(/_name\s*=\s*"([^"]+)"/)?.[1] || modShipName;
        const suffix = body.match(/_suffix\s*=\s*"([^"]+)"/)?.[1] || key || '';
        const cgRef = body.match(/_cg_reference\s*=\s*"([^"]+)"/)?.[1] || null;
        const cgDmgRef = body.match(/_cg_damaged_reference\s*=\s*"([^"]+)"/)?.[1] || null;
        map[apiId] = {
          name,
          fullName: suffix ? `${name} ${suffix}` : name,
          modShipName,
          cgRef,
          cgDmgRef,
        };
      }
    }
  });
  writePluginCache(EN_MOD_CACHE_FILE, map);
  return map;
}

async function loadZhBaseVoiceSizes(wikiIds, onProgress) {
  const cached = readPluginCache(ZH_VOICE_CACHE_FILE) || { fetched: {}, sizes: {} };
  const missing = [...new Set(wikiIds.filter((w) => w && !cached.fetched[w]))];
  if (missing.length > 0) {
    const titles = [];
    for (const wid of missing) {
      for (const slot of SEASONAL_VOICE_SLOTS) titles.push(`File:${wid}-${slot.key}.mp3`);
    }
    const batches = [];
    for (let i = 0; i < titles.length; i += 50) batches.push(titles.slice(i, i + 50));

    let done = 0;
    await mapLimit(batches, 8, async (batch) => {
      const url =
        'https://zh.kcwiki.cn/api.php?action=query&prop=imageinfo&iiprop=size&format=json&titles=' +
        encodeURIComponent(batch.join('|'));
      try {
        const data = await fetchJson(url, { timeoutMs: 20000 });
        for (const p of Object.values(data.query?.pages || {})) {
          if (p.imageinfo?.[0]?.size) {
            cached.sizes[p.title.replace(/^File:/, '').replace(/\.mp3$/i, '')] = p.imageinfo[0].size;
          }
        }
      } catch {
        // ignore single batch warning
      }
      done++;
      if (done % 5 === 0 || done === batches.length) {
        onProgress?.({
          stage: 'metadata-voices',
          message: `构建常驻语音体积基准 (${done}/${batches.length} 批，仅首次需耗时)...`,
          current: done,
          total: batches.length,
        });
      }
    });
    for (const wid of missing) cached.fetched[wid] = Date.now();
    writePluginCache(ZH_VOICE_CACHE_FILE, cached);
  }
  return cached.sizes;
}

function buildCharacterGroups(playerShips, wikiIdMap, enMap, graphMap, ykskFull) {
  const byId = new Map(playerShips.map((s) => [s.api_id, s]));
  const adj = new Map();
  const inDeg = new Map();
  const prevMap = new Map();
  for (const s of playerShips) {
    adj.set(s.api_id, new Set());
    inDeg.set(s.api_id, 0);
  }
  for (const s of playerShips) {
    const afterId = Number(s.api_aftershipid);
    if (afterId > 0 && byId.has(afterId)) {
      adj.get(s.api_id).add(afterId);
      adj.get(afterId).add(s.api_id);
      inDeg.set(afterId, (inDeg.get(afterId) || 0) + 1);
      if (!prevMap.has(afterId)) prevMap.set(afterId, s.api_id);
    }
  }

  function resolveBaseCg(shipId, damaged = false) {
    const dmgSuffix = damaged ? '_Damaged' : '';
    const candidateNamesFor = (en) => {
      const names = [];
      const ref = damaged ? en.cgDmgRef || en.cgRef : en.cgRef;
      if (ref) {
        names.push(ref.startsWith('/') ? `${en.modShipName} ${ref.slice(1)}` : ref);
      }
      names.push(en.fullName);
      if (/\bKai Mod\./i.test(en.fullName)) {
        names.push(en.fullName.replace(/\bKai Mod\./i, 'Mod.'));
      }
      if (en.fullName.includes('(ASU)')) {
        names.push(en.fullName.replace('(ASU)', '(AGS)'));
      }
      return names;
    };

    let cur = shipId;
    const seen = new Set();
    let fallbackBaseName = null;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const en = enMap[cur];
      if (en) {
        if (!fallbackBaseName) fallbackBaseName = en.name;
        for (const cand of candidateNamesFor(en)) {
          const fn = `Ship_Full_${cand.replace(/ /g, '_')}${dmgSuffix}.png`;
          if (ykskFull[fn]) return { fname: fn, ...ykskFull[fn] };
        }
      }
      cur = prevMap.get(cur);
    }
    if (fallbackBaseName) {
      const bfn = `Ship_Full_${fallbackBaseName.replace(/ /g, '_')}${dmgSuffix}.png`;
      if (ykskFull[bfn]) return { fname: bfn, ...ykskFull[bfn] };
    }
    return null;
  }

  const visited = new Set();
  const groups = [];
  for (const s of playerShips) {
    if (visited.has(s.api_id)) continue;
    const comp = [];
    const q = [s.api_id];
    visited.add(s.api_id);
    while (q.length) {
      const cur = q.shift();
      comp.push(cur);
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    const roots = comp.filter((id) => (inDeg.get(id) || 0) === 0);
    const cands = roots.length ? roots : comp;
    cands.sort((a, b) => (byId.get(a).api_sortno || 99999) - (byId.get(b).api_sortno || 99999) || a - b);
    const rootId = cands[0];

    const ordered = [];
    const seenO = new Set();
    let cur = rootId;
    while (cur && byId.has(cur) && !seenO.has(cur)) {
      ordered.push(cur);
      seenO.add(cur);
      const nxt = Number(byId.get(cur).api_aftershipid);
      cur = nxt > 0 && byId.has(nxt) ? nxt : 0;
    }
    ordered.push(
      ...comp
        .filter((id) => !seenO.has(id))
        .sort((a, b) => (byId.get(a).api_sortno || 99999) - (byId.get(b).api_sortno || 99999)),
    );

    const rootShip = byId.get(rootId);
    const rootJp = rootShip?.api_name || '';
    const rootZh =
      getPoiTranslatedShipName(rootJp, rootId) || wikiIdMap[rootId]?.[1] || rootJp;

    const deriveZh = (ship) => {
      const poiZh = getPoiTranslatedShipName(ship.api_name, ship.api_id);
      if (poiZh) return poiZh;
      if (wikiIdMap[ship.api_id]?.[1]) return wikiIdMap[ship.api_id][1];
      if (rootJp && ship.api_name.startsWith(rootJp)) {
        return (
          rootZh +
          ship.api_name
            .slice(rootJp.length)
            .replace(/補/g, '补')
            .replace(/襲/g, '袭')
            .replace(/偵/g, '侦')
            .replace(/護/g, '护')
        );
      }
      return ship.api_name;
    };

    const chainBaseCgMap = new Map();
    const forms = ordered.map((id) => {
      const ship = byId.get(id);
      const graph = graphMap.get(id);
      const en = enMap[id];
      const baseCg = resolveBaseCg(id, false);
      const baseCgDmg = resolveBaseCg(id, true);
      if (baseCg) chainBaseCgMap.set(baseCg.fname, baseCg);
      const stypeInfo = SHIP_TYPE_NAMES[ship.api_stype] || { name: '舰船', short: 'SHIP', group: 'aux' };
      const wikiId =
        wikiIdMap[id]?.[0] ||
        (ship.api_sortno > 0 && ship.api_sortno < 1000 ? String(ship.api_sortno).padStart(3, '0') : '');
      return {
        apiId: id,
        sortNo: ship.api_sortno,
        jpName: ship.api_name,
        yomi: ship.api_yomi || '',
        zhName: deriveZh(ship),
        enName: en?.fullName || ship.api_name,
        wikiId,
        stype: ship.api_stype,
        stypeName: stypeInfo.name,
        stypeShort: stypeInfo.short,
        stypeGroup: stypeInfo.group,
        voiceFlag: ship.api_voicef || 0,
        graphFilename: graph?.api_filename || '',
        graphVersion: graph?.api_version || [],
        baseCg,
        baseCgDmg,
      };
    });

    const rootForm = forms[0];
    groups.push({
      rootId,
      sortNo: rootForm.sortNo,
      jpName: rootForm.jpName,
      yomi: rootForm.yomi,
      zhName: rootForm.zhName,
      enName: enMap[rootId]?.name || rootForm.enName,
      wikiId: rootForm.wikiId,
      stype: rootForm.stype,
      stypeName: rootForm.stypeName,
      stypeShort: rootForm.stypeShort,
      stypeGroup: rootForm.stypeGroup,
      chainWikiIds: [...new Set(forms.map((f) => f.wikiId).filter(Boolean))],
      chainBaseCgs: [...chainBaseCgMap.values()],
      forms,
    });
  }
  groups.sort((a, b) => a.sortNo - b.sortNo);
  return groups;
}

let seasonalIndexSet = null;
async function getSeasonalIndexSet() {
  if (seasonalIndexSet) return seasonalIndexSet;
  const cached = readPluginCache(SEASONAL_INDEX_FILE, WIKI_TTL);
  if (cached?.wids) {
    seasonalIndexSet = new Set(cached.wids);
    return seasonalIndexSet;
  }
  try {
    const res = await fetchText('https://bot.kcwiki.moe/seasonal/index.html', { timeoutMs: 12000 });
    if (res.ok) {
      const wids = [];
      const re = /href="([0-9a-zA-Z]+)\.json"/g;
      let m;
      while ((m = re.exec(res.text)) !== null) wids.push(m[1]);
      if (wids.length) {
        seasonalIndexSet = new Set(wids);
        writePluginCache(SEASONAL_INDEX_FILE, { wids });
        return seasonalIndexSet;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function parseSeasonFromStem(stem, wikiId) {
  const suffix = stem
    .replace(new RegExp(`^${wikiId}-`, 'i'), '')
    .replace(/^(Sec1|Sec2|Sec3|Idle|Resupply|SecWed|Intro|Return|Sortie|Battle|MVP|Equip[123]|Dock[A-Za-z]+)/i, '');
  if (!suffix) return '';
  const rules = [
    [/Nenmatsu(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}年末`],
    [/Shinnen(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}新年`],
    [/Christmas(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}圣诞节`],
    [/Halloween(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}万圣节`],
    [/Sanma(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}秋刀鱼祭典`],
    [/Setubunn?(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}节分`],
    [/Valentine(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}情人节`],
    [/WhiteDay(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}白色情人节`],
    [/Hinamaturi(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}女儿节`],
    [/Tsuyu(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}梅雨`],
    [/Shoka(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}初夏`],
    [/Manatsu(\d{4})?|Summer(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? `${y1 || y2}年` : ''}盛夏`],
    [/Shoshuu(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}初秋`],
    [/Autumn(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}秋季`],
    [/Spring(\d{4})?|Haru(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? `${y1 || y2}年` : ''}春季`],
    [/Winter(\d{4})?/i, (_, y) => `${y ? `${y}年` : ''}冬季`],
    [/Anniv/i, () => `周年纪念 (${suffix})`],
  ];
  for (const [re, fn] of rules) {
    const m = suffix.match(re);
    if (m) return fn(...m);
  }
  return suffix;
}

export async function runFullScan({ serverHostOverride = '', forceWiki = false, onProgress } = {}) {
  const startedAt = Date.now();
  clearSharedFileLookupCache();
  const serverHost = getSharedServerHost(serverHostOverride);
  const emit = (p) => {
    try {
      onProgress?.(p);
    } catch {
      // ignore
    }
  };

  emit({ stage: 'metadata', message: '正在读取 poi 共享主数据与常驻基准库...', current: 0, total: 4 });
  const [master, wikiIdMap, ykskFull, enMap] = await Promise.all([
    getSharedMasterData(),
    loadCompactWikiIdMap(forceWiki),
    loadYkskFullIndex(forceWiki),
    loadEnShipIndex(forceWiki),
  ]);

  const playerShips = (master.api_mst_ship || []).filter((s) => s.api_id <= 1500 && s.api_sortno > 0);
  const graphMap = new Map((master.api_mst_shipgraph || []).map((g) => [g.api_id, g]));
  const groups = buildCharacterGroups(playerShips, wikiIdMap, enMap, graphMap, ykskFull);
  const formMap = new Map(groups.flatMap((g) => g.forms.map((f) => [f.apiId, { form: f, group: g }])));
  const allWikiIds = groups.flatMap((g) => g.chainWikiIds);
  const zhVoiceSizes = await loadZhBaseVoiceSizes(allWikiIds, emit);
  const allForms = groups.flatMap((g) => g.forms.map((f) => ({ form: f, group: g })));

  // Stage 1: CG HEAD scan
  emit({
    stage: 'cg-head',
    message: `正在检测全舰队实时立绘状态 (0/${allForms.length})...`,
    current: 0,
    total: allForms.length,
  });
  let cgDone = 0;
  const cgCandidates = [];

  await mapLimit(allForms, 40, async ({ form, group }) => {
    if (!form.graphFilename) {
      cgDone++;
      return;
    }
    const baseSizes = new Set(group.chainBaseCgs.map((b) => b.size));
    const { relPath, versionQuery } = getShipImagePathParts(
      form.apiId,
      form.graphFilename,
      form.graphVersion,
      'full',
      false,
    );
    const liveUrl = `${serverHost}${relPath}${versionQuery}`;
    try {
      const res = await requestWithRetry(liveUrl, { method: 'HEAD', timeoutMs: 12000 }, 1);
      if (res.ok) {
        const liveSize = Number(res.headers['content-length'] || 0);
        const lm = res.headers['last-modified'] || '';
        if (liveSize > 0 && !baseSizes.has(liveSize)) {
          cgCandidates.push({
            form,
            group,
            liveUrl,
            relPath,
            liveSize,
            lastModified: lm,
            lastModifiedDate: toIsoDate(lm),
          });
        }
      }
    } catch {
      // skip single error
    }
    cgDone++;
    if (cgDone % 30 === 0 || cgDone === allForms.length) {
      emit({
        stage: 'cg-head',
        message: `正在检测全舰队实时立绘状态 (${cgDone}/${allForms.length})...`,
        current: cgDone,
        total: allForms.length,
      });
    }
  });

  // Stage 2: Native Canvas Pixel Verification (zero pngjs!)
  emit({
    stage: 'cg-pixel',
    message: `发现 ${cgCandidates.length} 个立绘体积差异，正在执行 Canvas 像素级精准去重...`,
    current: 0,
    total: cgCandidates.length,
  });

  let pixelDone = 0;
  let rejected = 0;
  const confirmedCgByForm = new Map();

  await mapLimit(cgCandidates, 10, async (cand) => {
    try {
      if (!cand.group.chainBaseCgs.length) {
        const { relPath: cRel, versionQuery: cVq } = getShipImagePathParts(
          cand.form.apiId,
          cand.form.graphFilename,
          cand.form.graphVersion,
          'card',
          false,
        );
        const cr = await requestWithRetry(`${serverHost}${cRel}${cVq}`, { method: 'HEAD', timeoutMs: 10000 }, 1);
        const fullMs = cand.lastModified ? Date.parse(cand.lastModified) : 0;
        const cardMs = cr.ok && cr.headers['last-modified'] ? Date.parse(cr.headers['last-modified']) : 0;
        if (!(fullMs > 0 && cardMs > 0 && fullMs - cardMs > 48 * 3600 * 1000)) {
          rejected++;
          pixelDone++;
          return;
        }
      }
      const verify = await verifyLiveCgIsSeasonal(
        cand.liveUrl,
        cand.relPath,
        cand.liveSize,
        cand.group.chainBaseCgs,
      );
      if (verify.isSeasonal) {
        const { relPath: dRel, versionQuery: dVq } = getShipImagePathParts(
          cand.form.apiId,
          cand.form.graphFilename,
          cand.form.graphVersion,
          'full',
          true,
        );
        let dmgExists = true;
        try {
          const dr = await requestWithRetry(`${serverHost}${dRel}${dVq}`, { method: 'HEAD', timeoutMs: 10000 }, 1);
          dmgExists = dr.ok;
        } catch {
          dmgExists = false;
        }
        confirmedCgByForm.set(cand.form.apiId, {
          liveSize: cand.liveSize,
          baseSize: cand.form.baseCg?.size || 0,
          baseUrl: cand.form.baseCg?.url || '',
          baseDmgUrl: cand.form.baseCgDmg?.url || '',
          diffRatio: verify.diffRatio,
          maxPatchCount: verify.maxPatchCount,
          dimChanged: verify.dimChanged,
          lastModifiedDate: cand.lastModifiedDate,
          dmgExists,
        });
      } else {
        rejected++;
      }
    } catch {
      // ignore single verification error
    }
    pixelDone++;
    if (pixelDone % 5 === 0 || pixelDone === cgCandidates.length) {
      emit({
        stage: 'cg-pixel',
        message: `像素级校验 (${pixelDone}/${cgCandidates.length}) · 已确认 ${confirmedCgByForm.size} 个限定立绘，剔除 ${rejected} 个误报`,
        current: pixelDone,
        total: cgCandidates.length,
      });
    }
  });
  flushFpCache();

  // Stage 3: Voice HEAD scan
  const voiceTasks = [];
  for (const g of groups) {
    const repIds = new Set([g.forms[0].apiId, g.forms[g.forms.length - 1].apiId]);
    for (const form of g.forms) {
      if (!form.graphFilename) continue;
      for (const slot of SEASONAL_VOICE_SLOTS) {
        if (!slot.primary && !repIds.has(form.apiId)) continue;
        if (slot.requiresIdleFlag && (form.voiceFlag & 1) === 0) continue;
        const knownNormal = [];
        for (const wid of g.chainWikiIds) {
          const sz = zhVoiceSizes[`${wid}-${slot.key}`];
          if (sz) knownNormal.push(sz);
        }
        if (!slot.primary && knownNormal.length === 0) continue;
        voiceTasks.push({ form, group: g, slot, knownNormal });
      }
    }
  }

  emit({
    stage: 'voice-head',
    message: `正在扫描全舰队实时语音槽位 (0/${voiceTasks.length})...`,
    current: 0,
    total: voiceTasks.length,
  });

  let voiceDone = 0;
  const activeVoicesByForm = new Map();
  const introLmCache = new Map();

  async function getIntroMs(form) {
    if (introLmCache.has(form.apiId)) return introLmCache.get(form.apiId);
    let ts = 0;
    try {
      const { relPath, versionQuery } = getVoicePathParts(form.apiId, form.graphFilename, form.graphVersion, 1);
      const r = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: 'HEAD', timeoutMs: 10000 }, 1);
      if (r.ok && r.headers['last-modified']) ts = Date.parse(r.headers['last-modified']);
    } catch {
      ts = 0;
    }
    introLmCache.set(form.apiId, ts);
    return ts;
  }

  await mapLimit(voiceTasks, 65, async ({ form, slot, knownNormal }) => {
    const { relPath, versionQuery } = getVoicePathParts(form.apiId, form.graphFilename, form.graphVersion, slot.id);
    try {
      const res = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: 'HEAD', timeoutMs: 12000 }, 1);
      if (res.ok) {
        const liveSize = Number(res.headers['content-length'] || 0);
        const lm = res.headers['last-modified'] || '';
        const lmMs = lm ? Date.parse(lm) : 0;
        let isSeasonal = false;
        if (liveSize > 0 && lmMs >= VOICE_MIN_DATE_MS) {
          if (knownNormal.length > 0) {
            const minDiff = Math.min(...knownNormal.map((n) => Math.abs(liveSize - n)));
            if (minDiff > VOICE_ID3_TOLERANCE) isSeasonal = true;
          } else if (slot.primary) {
            const introMs = await getIntroMs(form);
            if (introMs > 0 && lmMs - introMs > 24 * 3600 * 1000) isSeasonal = true;
          }
        }
        if (isSeasonal) {
          if (!activeVoicesByForm.has(form.apiId)) activeVoicesByForm.set(form.apiId, []);
          activeVoicesByForm.get(form.apiId).push({
            voiceId: slot.id,
            slotKey: slot.key,
            slotLabel: slot.label,
            slotShort: slot.short,
            liveSize,
            lastModifiedDate: toIsoDate(lm),
            lastModifiedMs: lmMs,
          });
        }
      }
    } catch {
      // ignore
    }
    voiceDone++;
    if (voiceDone % 150 === 0 || voiceDone === voiceTasks.length) {
      emit({
        stage: 'voice-head',
        message: `正在扫描全舰队实时语音槽位 (${voiceDone}/${voiceTasks.length})...`,
        current: voiceDone,
        total: voiceTasks.length,
      });
    }
  });

  // Post-filter permanent newly-released remodel voices (matching form's card release date)
  const latestVoiceMs = Math.max(0, ...[...activeVoicesByForm.values()].flat().map((v) => v.lastModifiedMs || 0));
  const checkCardForms = [];
  for (const [apiId, list] of activeVoicesByForm.entries()) {
    if (list.some((v) => latestVoiceMs - (v.lastModifiedMs || 0) > 45 * 24 * 3600 * 1000)) {
      checkCardForms.push(apiId);
    }
  }
  if (checkCardForms.length > 0) {
    const cardLm = new Map();
    await mapLimit(checkCardForms, 25, async (apiId) => {
      const f = formMap.get(apiId)?.form;
      if (!f?.graphFilename) return;
      try {
        const { relPath, versionQuery } = getShipImagePathParts(apiId, f.graphFilename, f.graphVersion, 'card', false);
        const r = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: 'HEAD', timeoutMs: 10000 }, 1);
        if (r.ok && r.headers['last-modified']) cardLm.set(apiId, Date.parse(r.headers['last-modified']));
      } catch {
        // ignore
      }
    });
    for (const [apiId, list] of activeVoicesByForm.entries()) {
      const cMs = cardLm.get(apiId);
      if (!cMs) continue;
      const kept = list.filter((v) => {
        const isOld = latestVoiceMs - (v.lastModifiedMs || 0) > 45 * 24 * 3600 * 1000;
        return !(isOld && Math.abs((v.lastModifiedMs || 0) - cMs) < 72 * 3600 * 1000);
      });
      if (kept.length) activeVoicesByForm.set(apiId, kept);
      else activeVoicesByForm.delete(apiId);
    }
  }

  // Stage 4: Match seasonal quotes (KCWiki seasonal + 日Wiki wikiwiki.jp + shared poi-plugin-subtitle)
  const activeGroups = groups.filter((g) =>
    g.forms.some((f) => confirmedCgByForm.has(f.apiId) || activeVoicesByForm.has(f.apiId)),
  );
  emit({
    stage: 'enrich-quotes',
    message: `正在匹配 ${activeGroups.length} 位限定舰娘的季节台词 (KCWiki + 日Wiki)...`,
    current: 0,
    total: activeGroups.length,
  });

  const archiveCache = readPluginCache(SEASONAL_ARCHIVE_FILE) || {};
  const idxSet = await getSeasonalIndexSet();
  const sharedSubs = await getSharedSubtitles();
  const subVerDate = sharedSubs.version ? sharedSubs.version.slice(0, 8) : '';

  async function getWikiArchive(wid) {
    const ex = archiveCache[wid];
    if (ex && Date.now() - ex.fetchedAt < WIKI_TTL) return ex;
    const hasJson = !idxSet || idxSet.has(wid);
    const [sJson, imgData] = await Promise.all([
      hasJson
        ? fetchJson(`https://bot.kcwiki.moe/seasonal/${wid}.json`, { timeoutMs: 12000 }).catch(() => ({}))
        : Promise.resolve({}),
      fetchJson(
        `https://zh.kcwiki.cn/api.php?action=query&list=allimages&aiprefix=${encodeURIComponent(`${wid}-`)}&ailimit=500&aiprop=size&format=json`,
        { timeoutMs: 15000 },
      ).catch(() => ({ query: { allimages: [] } })),
    ]);
    const sizes = {};
    for (const img of imgData?.query?.allimages || []) {
      if (img.name?.toLowerCase().endsWith('.mp3')) sizes[img.name.replace(/\.mp3$/i, '')] = img.size;
    }
    const quotes = {};
    for (const [seasonTitle, entries] of Object.entries(sJson || {})) {
      const clean = seasonTitle.replace(/^季节性\//, '');
      for (const [stem, info] of Object.entries(entries || {})) {
        if (!quotes[stem]) {
          quotes[stem] = { stem, seasons: [clean], ja: info.ja || '', zh: info.zh || '', size: sizes[stem] || null };
        } else {
          quotes[stem].seasons.push(clean);
          if (!quotes[stem].ja && info.ja) quotes[stem].ja = info.ja;
          if (!quotes[stem].zh && info.zh) quotes[stem].zh = info.zh;
        }
      }
    }
    for (const [stem, size] of Object.entries(sizes)) {
      if (!quotes[stem]) quotes[stem] = { stem, seasons: [], ja: '', zh: '', size };
    }
    const rec = { fetchedAt: Date.now(), wikiId: wid, quotes };
    archiveCache[wid] = rec;
    return rec;
  }

  const slotOrder = new Map(SEASONAL_VOICE_SLOTS.map((s, i) => [s.id, i]));
  let enrichDone = 0;
  const characters = [];

  await mapLimit(activeGroups, 6, async (g) => {
    const hasAnyVoice = g.forms.some((f) => activeVoicesByForm.has(f.apiId));
    const archives = hasAnyVoice
      ? (await mapLimit(g.chainWikiIds, 3, getWikiArchive)).filter(Boolean)
      : [];

    let jpWikiRec = null;
    const ensureJpWiki = async () => {
      if (jpWikiRec !== null) return jpWikiRec;
      jpWikiRec = await fetchJpWikiSeasonalVoices(g.jpName);
      return jpWikiRec;
    };

    const formsOut = [];
    for (const f of g.forms) {
      const seasonalCg = confirmedCgByForm.get(f.apiId) || null;
      const rawVoices = (activeVoicesByForm.get(f.apiId) || []).sort(
        (a, b) => (slotOrder.get(a.voiceId) ?? 99) - (slotOrder.get(b.voiceId) ?? 99),
      );
      const enrichedVoices = [];
      for (let i = 0; i < rawVoices.length; i++) {
        const v = rawVoices[i];
        let best = null;
        let bestDist = Infinity;
        for (const pass of [1, 2]) {
          for (const arch of archives) {
            for (const entry of Object.values(arch.quotes || {})) {
              if (!entry.size) continue;
              const noWid = entry.stem.replace(new RegExp(`^${arch.wikiId}-`, 'i'), '');
              if (noWid.toLowerCase() === v.slotKey.toLowerCase() || /^\d{4}$/.test(noWid)) continue;
              if (pass === 1 && !noWid.toLowerCase().startsWith(v.slotKey.toLowerCase())) continue;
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
          const stemTag = parseSeasonFromStem(entry.stem, wikiId);
          let label = stemTag || '期间限定';
          if (entry.seasons?.length) {
            const kw = stemTag.replace(/^\d{4}年/, '');
            label =
              (kw && entry.seasons.find((s) => s.includes(kw))) ||
              (stemTag.includes('年末') ? stemTag : entry.seasons[0]);
          }
          let ja = entry.ja || '';
          const zh = entry.zh || '';
          let subtitleSource = 'kcwiki-seasonal';
          if (!ja && !zh) {
            const jpw = await ensureJpWiki();
            const picked = pickJpWikiQuoteForDate(jpw?.entries, v.lastModifiedDate, i);
            if (picked?.ja) {
              ja = picked.ja;
              subtitleSource = 'jpwiki';
            }
          }
          enrichedVoices.push({
            ...v,
            isBrandNew: false,
            seasonLabel: label,
            allSeasons: entry.seasons || [],
            ja,
            zh,
            subtitleSource,
          });
        } else {
          let ja = '';
          let zh = '';
          let subtitleSource = 'none';
          let seasonLabel = v.lastModifiedDate ? `${v.lastModifiedDate} 新实装` : '新实装限定';
          const jpw = await ensureJpWiki();
          const picked = pickJpWikiQuoteForDate(jpw?.entries, v.lastModifiedDate, i);
          if (picked?.ja) {
            ja = picked.ja;
            subtitleSource = 'jpwiki';
            if (picked.season) seasonLabel = `${picked.season} (${v.lastModifiedDate || '新实装'})`;
          }
          const vc = v.lastModifiedDate ? v.lastModifiedDate.replace(/-/g, '') : '';
          if (subVerDate && vc && subVerDate >= vc) {
            const rz = sharedSubs.zh?.[String(f.apiId)]?.[String(v.voiceId)] || '';
            const rj = sharedSubs.jp?.[String(f.apiId)]?.[String(v.voiceId)] || '';
            if (rz && !rz.includes('本字幕暂时没有翻译')) zh = rz;
            if (!ja && rj && !rj.includes('本字幕暂时没有翻译')) {
              ja = rj;
              subtitleSource = 'poi-subtitle';
            }
          }
          enrichedVoices.push({
            ...v,
            isBrandNew: true,
            seasonLabel,
            allSeasons: [],
            ja,
            zh,
            subtitleSource,
          });
        }
      }

      formsOut.push({
        apiId: f.apiId,
        sortNo: f.sortNo,
        jpName: f.jpName,
        zhName: f.zhName,
        enName: f.enName,
        wikiId: f.wikiId,
        stypeName: f.stypeName,
        stypeShort: f.stypeShort,
        stypeGroup: f.stypeGroup,
        voiceFlag: f.voiceFlag,
        graphFilename: f.graphFilename,
        graphVersion: f.graphVersion,
        hasSeasonalCg: Boolean(seasonalCg),
        seasonalCg,
        hasSeasonalVoice: enrichedVoices.length > 0,
        seasonalVoices: enrichedVoices,
        baseCgUrl: f.baseCg?.url || '',
        baseCgDmgUrl: f.baseCgDmg?.url || '',
      });
    }

    const cgForms = formsOut.filter((f) => f.hasSeasonalCg);
    const voiceForms = formsOut.filter((f) => f.hasSeasonalVoice);
    const seenSig = new Set();
    const primaryVoices = [];
    for (const f of formsOut) {
      for (const v of f.seasonalVoices) {
        const sig = `${v.voiceId}:${v.liveSize}`;
        if (!seenSig.has(sig)) {
          seenSig.add(sig);
          primaryVoices.push({ ...v, formApiId: f.apiId, formName: f.zhName });
        }
      }
    }
    const previewForm = cgForms[cgForms.length - 1] || voiceForms[voiceForms.length - 1] || formsOut[formsOut.length - 1];
    const allDates = [
      ...cgForms.map((f) => f.seasonalCg.lastModifiedDate),
      ...primaryVoices.map((v) => v.lastModifiedDate),
    ].filter(Boolean).sort().reverse();
    const cgDates = cgForms.map((f) => f.seasonalCg.lastModifiedDate).filter(Boolean).sort().reverse();
    const voiceDates = primaryVoices.map((v) => v.lastModifiedDate).filter(Boolean).sort().reverse();

    characters.push({
      rootId: g.rootId,
      sortNo: g.sortNo,
      jpName: g.jpName,
      yomi: g.yomi,
      zhName: g.zhName,
      enName: g.enName,
      stypeName: g.stypeName,
      stypeShort: g.stypeShort,
      stypeGroup: g.stypeGroup,
      hasSeasonalCg: cgForms.length > 0,
      hasSeasonalVoice: voiceForms.length > 0,
      cgFormCount: cgForms.length,
      voiceCount: primaryVoices.length,
      previewFormApiId: previewForm.apiId,
      latestDate: allDates[0] || '',
      latestCgDate: cgDates[0] || '',
      latestVoiceDate: voiceDates[0] || '',
      seasonTags: [...new Set(primaryVoices.map((v) => v.seasonLabel).filter(Boolean))],
      primaryVoices,
      forms: formsOut,
    });

    enrichDone++;
    if (enrichDone % 15 === 0 || enrichDone === activeGroups.length) {
      emit({
        stage: 'enrich-quotes',
        message: `正在匹配季节台词 (${enrichDone}/${activeGroups.length})...`,
        current: enrichDone,
        total: activeGroups.length,
      });
    }
  });

  writePluginCache(SEASONAL_ARCHIVE_FILE, archiveCache);
  flushJpWikiCache();

  characters.sort((a, b) => {
    if (a.latestDate !== b.latestDate) return b.latestDate.localeCompare(a.latestDate);
    const sA = (a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0);
    const sB = (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0);
    return sB - sA || a.sortNo - b.sortNo;
  });

  const waveCounts = {};
  for (const c of characters) {
    for (const d of new Set([c.latestCgDate, c.latestVoiceDate].filter(Boolean))) {
      waveCounts[d] = (waveCounts[d] || 0) + 1;
    }
  }
  const updateWaves = Object.entries(waveCounts)
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const cgChars = characters.filter((c) => c.hasSeasonalCg);
  const voiceChars = characters.filter((c) => c.hasSeasonalVoice);
  const bothChars = characters.filter((c) => c.hasSeasonalCg && c.hasSeasonalVoice);

  const hashObj = crypto.createHash('sha1');
  for (const g of [...(master.api_mst_shipgraph || [])]
    .filter((x) => x && x.api_id <= 1500)
    .sort((a, b) => a.api_id - b.api_id)) {
    hashObj.update(`${g.api_id}:${g.api_filename || ''}:${(g.api_version || []).join(',')};`);
  }
  const start2Hash = hashObj.digest('hex').slice(0, 16);

  const result = {
    algoVersion: 2,
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    serverHost,
    masterSource: master.sourceLabel,
    start2Hash,
    stats: {
      totalPlayerForms: allForms.length,
      activeCharacters: characters.length,
      cgCharacters: cgChars.length,
      cgForms: cgChars.reduce((s, c) => s + c.cgFormCount, 0),
      voiceCharacters: voiceChars.length,
      uniqueVoices: voiceChars.reduce((s, c) => s + c.voiceCount, 0),
      bothCharacters: bothChars.length,
      rejectedCgFalsePositives: rejected,
      latestWaveDate: updateWaves[0]?.date || '',
    },
    updateWaves,
    characters,
  };

  writePluginCache(SCAN_CACHE_FILE, result);
  emit({
    stage: 'done',
    message: `扫描完成！${cgChars.length} 位限定立绘、${voiceChars.length} 位限定语音（耗时 ${(result.durationMs / 1000).toFixed(1)}s）`,
    current: 1,
    total: 1,
  });
  return result;
}
