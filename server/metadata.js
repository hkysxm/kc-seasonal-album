import {
  fetchJson,
  mapLimit,
  readBaselineJson,
  readJsonCache,
  writeJsonCache,
} from './cache.js';
import {
  SEASONAL_VOICE_SLOTS,
  SHIP_TYPE_NAMES,
} from './kcCrypto.js';

const START2_CACHE = 'start2.json';
const KCDATA_CACHE = 'kcdata-ships.json';
const YKSK_FULL_CACHE = 'yksk-ship-full.json';
const EN_MODULES_CACHE = 'en-ship-modules.json';
const ZH_VOICE_CACHE = 'zh-voice-sizes-v1.json';

const START2_TTL = 20 * 60 * 1000; // 20 min
const KCDATA_TTL = 12 * 60 * 60 * 1000; // 12h
const WIKI_TTL = 24 * 60 * 60 * 1000; // 24h

async function fetchStart2(force = false) {
  if (!force) {
    const cached = await readJsonCache(START2_CACHE, START2_TTL);
    if (cached?.api_mst_ship) return cached;
  }
  // Primary: Tibowl/api_start2 (updated within ~15 min of every KanColle maintenance!)
  // Fallback: api.kcwiki.moe/start2 (in case GitHub is unreachable)
  const sources = [
    'https://raw.githubusercontent.com/Tibowl/api_start2/master/start2.json',
    'https://api.kcwiki.moe/start2',
  ];
  let lastErr;
  for (const url of sources) {
    try {
      const raw = await fetchJson(url, { timeoutMs: 25000 });
      const data = raw?.api_data?.api_mst_ship ? raw.api_data : raw;
      if (data?.api_mst_ship?.length > 100) {
        await writeJsonCache(START2_CACHE, data);
        return data;
      }
    } catch (err) {
      lastErr = err;
      console.warn(`start2 fetch failed from ${url}:`, err.message);
    }
  }
  throw lastErr || new Error('Failed to fetch start2 master data');
}

async function fetchKcdata(force = false) {
  if (!force) {
    const cached = await readJsonCache(KCDATA_CACHE, KCDATA_TTL);
    if (cached) return cached;
  }
  try {
    const data = await fetchJson('https://kcwikizh.github.io/kcdata/ship/all.json', { timeoutMs: 25000 });
    await writeJsonCache(KCDATA_CACHE, data);
    return data;
  } catch (err) {
    console.warn(`kcdata fetch failed (${err.message}), falling back to cached/empty data...`);
    return (await readJsonCache(KCDATA_CACHE)) || [];
  }
}

async function fetchYkskShipFull(force = false) {
  if (!force) {
    const cached = await readJsonCache(YKSK_FULL_CACHE, WIKI_TTL);
    if (cached) return cached;
  }
  try {
    const map = {};
    let cont = '';
    while (true) {
      let url =
        'https://yksk.kancollewiki.net/w/api.php?action=query&list=allimages&aiprefix=Ship_Full_&ailimit=500&aiprop=size|sha1|url&format=json';
      if (cont) url += '&aicontinue=' + encodeURIComponent(cont);
      const data = await fetchJson(url, { timeoutMs: 20000 });
      for (const img of data.query?.allimages || []) {
        map[img.name] = { size: img.size, sha1: img.sha1, url: img.url };
      }
      if (data.continue?.aicontinue) cont = data.continue.aicontinue;
      else break;
    }
    await writeJsonCache(YKSK_FULL_CACHE, map);
    return map;
  } catch (err) {
    console.warn(`yksk fetch failed (${err.message}), falling back to cached/baseline index...`);
    const fallback = (await readJsonCache(YKSK_FULL_CACHE)) || (await readBaselineJson(YKSK_FULL_CACHE));
    if (fallback) return fallback;
    throw err;
  }
}

async function fetchEnShipModules(force = false) {
  if (!force) {
    const cached = await readJsonCache(EN_MODULES_CACHE, WIKI_TTL);
    if (cached) return cached;
  }
  try {
    const modTitles = [];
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
          modTitles.push(p.title);
        }
      }
      if (data.continue?.apcontinue) apcont = data.continue.apcontinue;
      else break;
    }

    const apiIdToEn = {};
    const batches = [];
    for (let i = 0; i < modTitles.length; i += 50) {
      batches.push(modTitles.slice(i, i + 50));
    }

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
        const blockRe =
          /\["([^"]*)"\]\s*=\s*\{([\s\S]*?)(?=\n\s*\["[^"]*"\]\s*=\s*\{|\n\s*seasonals\s*=|\n\})/g;
        let m;
        while ((m = blockRe.exec(text)) !== null) {
          const key = m[1];
          if (key.includes('*') || /\b(Vita|Arcade|Mist|Fog)\b/i.test(key)) continue;
          const body = m[2];
          if (/_non_player\s*=\s*true/i.test(body)) continue;
          const apiIdM = body.match(/_api_id\s*=\s*(\d+)/);
          if (!apiIdM) continue;
          const apiId = Number(apiIdM[1]);
          const nameM = body.match(/_name\s*=\s*"([^"]+)"/);
          const suffixM = body.match(/_suffix\s*=\s*"([^"]+)"/);
          const cgRefM = body.match(/_cg_reference\s*=\s*"([^"]+)"/);
          const cgDmgRefM = body.match(/_cg_damaged_reference\s*=\s*"([^"]+)"/);
          const name = nameM ? nameM[1] : modShipName;
          const suffix = suffixM ? suffixM[1] : key || '';
          const fullName = suffix ? `${name} ${suffix}` : name;
          apiIdToEn[apiId] = {
            name,
            suffix,
            fullName,
            modShipName,
            cgRef: cgRefM ? cgRefM[1] : null,
            cgDmgRef: cgDmgRefM ? cgDmgRefM[1] : null,
          };
        }
      }
    });

    await writeJsonCache(EN_MODULES_CACHE, apiIdToEn);
    return apiIdToEn;
  } catch (err) {
    console.warn(`en.kancollewiki fetch failed (${err.message}), falling back to cached/baseline index...`);
    const fallback = (await readJsonCache(EN_MODULES_CACHE)) || (await readBaselineJson(EN_MODULES_CACHE));
    if (fallback) return fallback;
    throw err;
  }
}

/**
 * Incrementally fetch permanent base voice file sizes from zh.kcwiki.cn.
 * Permanent base voices never change, so each wiki_id only needs to be queried once.
 */
async function fetchZhBaseVoiceSizes(wikiIds, onProgress) {
  const cached =
    (await readJsonCache(ZH_VOICE_CACHE)) ||
    (await readBaselineJson(ZH_VOICE_CACHE)) || { fetched: {}, sizes: {} };
  const missing = [...new Set(wikiIds.filter((w) => w && !cached.fetched[w]))];

  if (missing.length > 0) {
    const titles = [];
    for (const wid of missing) {
      for (const slot of SEASONAL_VOICE_SLOTS) {
        titles.push(`File:${wid}-${slot.key}.mp3`);
      }
    }
    const batches = [];
    for (let i = 0; i < titles.length; i += 50) {
      batches.push(titles.slice(i, i + 50));
    }

    let done = 0;
    const succeededWids = new Set();
    await mapLimit(batches, 8, async (batch) => {
      const url =
        'https://zh.kcwiki.cn/api.php?action=query&prop=imageinfo&iiprop=size&format=json&titles=' +
        encodeURIComponent(batch.join('|'));
      try {
        const data = await fetchJson(url, { timeoutMs: 20000 });
        for (const p of Object.values(data.query?.pages || {})) {
          if (p.imageinfo?.[0]?.size) {
            const key = p.title.replace(/^File:/, '').replace(/\.mp3$/i, '');
            cached.sizes[key] = p.imageinfo[0].size;
          }
        }
        for (const t of batch) {
          const m = t.match(/^File:([^-]+)-/);
          if (m) succeededWids.add(m[1]);
        }
      } catch (err) {
        console.warn('zh.kcwiki batch voice query warning:', err.message);
      }
      done++;
      if (onProgress && (done % 5 === 0 || done === batches.length)) {
        onProgress({
          stage: 'metadata-voices',
          message: `正在构建常驻语音基准库 (${done}/${batches.length} 批，仅首次需耗时)...`,
          current: done,
          total: batches.length,
        });
      }
    });

    for (const wid of missing) {
      if (succeededWids.has(wid)) {
        cached.fetched[wid] = Date.now();
      }
    }
    await writeJsonCache(ZH_VOICE_CACHE, cached);
  }

  return cached.sizes;
}

/**
 * Group all player ship remodel forms into unique characters using undirected connected
 * components of api_aftershipid, then order each group along its true remodel chain.
 */
function buildCharacterGroups(playerShips, kcMap, enMap, graphMap, ykskFull) {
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

  // Resolve a form's exact normal base CG (and damaged base CG) from yksk.
  // First walk the remodel chain looking for exact/alias form matches; only fall back
  // to bare base ship name if no predecessor form matched.
  function resolveFormBaseCg(shipId, damaged = false) {
    const dmgSuffix = damaged ? '_Damaged' : '';
    const candidateNamesFor = (en) => {
      const names = [];
      const ref = damaged ? en.cgDmgRef || en.cgRef : en.cgRef;
      if (ref) {
        const refName = ref.startsWith('/') ? `${en.modShipName} ${ref.slice(1)}` : ref;
        names.push(refName);
      }
      names.push(en.fullName);
      // Known en.kancollewiki -> yksk naming aliases (e.g. Nevada Kai Mod.2 -> Nevada Mod.2, Souya (ASU) -> Souya (AGS))
      if (/\bKai Mod\./i.test(en.fullName)) {
        names.push(en.fullName.replace(/\bKai Mod\./i, 'Mod.'));
      }
      if (en.fullName.includes('(ASU)')) {
        names.push(en.fullName.replace('(ASU)', '(AGS)'));
      }
      return names;
    };

    // Pass 1: exact/alias match walking backward along remodel chain
    let curId = shipId;
    const visited = new Set();
    let fallbackBaseName = null;
    while (curId && !visited.has(curId)) {
      visited.add(curId);
      const en = enMap[curId];
      if (en) {
        if (!fallbackBaseName) fallbackBaseName = en.name;
        for (const cand of candidateNamesFor(en)) {
          const fname = `Ship_Full_${cand.replace(/ /g, '_')}${dmgSuffix}.png`;
          if (ykskFull[fname]) return { fname, ...ykskFull[fname] };
        }
      }
      curId = prevMap.get(curId);
    }

    // Pass 2: bare base ship name fallback
    if (fallbackBaseName) {
      const baseFname = `Ship_Full_${fallbackBaseName.replace(/ /g, '_')}${dmgSuffix}.png`;
      if (ykskFull[baseFname]) return { fname: baseFname, ...ykskFull[baseFname] };
    }
    return null;
  }

  const visited = new Set();
  const groups = [];

  for (const s of playerShips) {
    if (visited.has(s.api_id)) continue;
    // Collect entire connected component
    const comp = [];
    const queue = [s.api_id];
    visited.add(s.api_id);
    while (queue.length > 0) {
      const cur = queue.shift();
      comp.push(cur);
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    // Choose canonical root: prefer inDeg === 0; break ties by smallest sortno / api_id
    const roots = comp.filter((id) => (inDeg.get(id) || 0) === 0);
    const candidates = roots.length > 0 ? roots : comp;
    candidates.sort((a, b) => {
      const sa = byId.get(a);
      const sb = byId.get(b);
      return (sa.api_sortno || 99999) - (sb.api_sortno || 99999) || a - b;
    });
    const rootId = candidates[0];

    // Order forms in remodel progression via BFS from root along directed api_aftershipid
    const orderedIds = [];
    const seenOrder = new Set();
    let cur = rootId;
    while (cur && byId.has(cur) && !seenOrder.has(cur)) {
      orderedIds.push(cur);
      seenOrder.add(cur);
      const nxt = Number(byId.get(cur).api_aftershipid);
      cur = nxt > 0 && byId.has(nxt) ? nxt : 0;
    }
    // Append any remaining forms in component (e.g. branch remodels)
    const remaining = comp
      .filter((id) => !seenOrder.has(id))
      .sort((a, b) => (byId.get(a).api_sortno || 99999) - (byId.get(b).api_sortno || 99999));
    orderedIds.push(...remaining);

    // Derive Chinese base name from root ship so brand-new remodels missing from kcdata
    // (e.g. 時津風改二 / 五月雨改補 / 嵐改襲 / 萩風改偵 / 伊58改哨) still get clean Chinese names!
    const rootShip = byId.get(rootId);
    const rootKc = kcMap.get(rootId);
    const rootJpName = rootShip?.api_name || '';
    const rootZhName = rootKc?.chinese_name || rootJpName;

    function deriveZhName(ship, kc) {
      if (kc?.chinese_name) return kc.chinese_name;
      const jp = ship.api_name || '';
      if (rootJpName && jp.startsWith(rootJpName)) {
        const suffix = jp
          .slice(rootJpName.length)
          .replace(/補/g, '补')
          .replace(/襲/g, '袭')
          .replace(/偵/g, '侦')
          .replace(/護/g, '护');
        return rootZhName + suffix;
      }
      return jp;
    }

    function deriveWikiId(ship, kc) {
      if (kc?.wiki_id) return kc.wiki_id;
      if (ship.api_sortno && ship.api_sortno > 0 && ship.api_sortno < 1000) {
        return String(ship.api_sortno).padStart(3, '0');
      }
      return '';
    }

    // Collect all unique normal base CGs across the entire remodel chain
    const chainBaseCgMap = new Map();
    const forms = orderedIds.map((id) => {
      const ship = byId.get(id);
      const graph = graphMap.get(id);
      const kc = kcMap.get(id);
      const en = enMap[id];
      const baseCg = resolveFormBaseCg(id, false);
      const baseCgDmg = resolveFormBaseCg(id, true);
      if (baseCg) chainBaseCgMap.set(baseCg.fname, baseCg);
      const stypeInfo = SHIP_TYPE_NAMES[ship.api_stype] || {
        name: '舰船',
        short: 'SHIP',
        group: 'aux',
      };
      return {
        apiId: id,
        sortNo: ship.api_sortno,
        jpName: ship.api_name,
        yomi: ship.api_yomi || '',
        zhName: deriveZhName(ship, kc),
        enName: en?.fullName || ship.api_name,
        wikiId: deriveWikiId(ship, kc),
        stype: ship.api_stype,
        stypeName: stypeInfo.name,
        stypeShort: stypeInfo.short,
        stypeGroup: stypeInfo.group,
        voiceFlag: ship.api_voicef || 0,
        graph,
        baseCg,
        baseCgDmg,
      };
    });

    const chainBaseCgs = [...chainBaseCgMap.values()];
    const chainWikiIds = [...new Set(forms.map((f) => f.wikiId).filter(Boolean))];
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
      chainWikiIds,
      chainBaseCgs,
      forms,
    });
  }

  groups.sort((a, b) => a.sortNo - b.sortNo);
  return groups;
}

export async function loadMetadata({ forceRefresh = false, onProgress } = {}) {
  onProgress?.({ stage: 'metadata', message: '正在获取 start2 主数据与百科常驻基准库...', current: 0, total: 4 });

  const [start2, kcdata, ykskFull, enMap] = await Promise.all([
    fetchStart2(forceRefresh),
    fetchKcdata(forceRefresh),
    fetchYkskShipFull(forceRefresh),
    fetchEnShipModules(forceRefresh),
  ]);

  onProgress?.({ stage: 'metadata', message: '主数据与立绘基准库已就绪，正在整理改造链...', current: 2, total: 4 });

  const playerShips = (start2.api_mst_ship || []).filter((s) => s.api_id <= 1500 && s.api_sortno > 0);
  const graphMap = new Map((start2.api_mst_shipgraph || []).map((g) => [g.api_id, g]));
  const kcMap = new Map((kcdata || []).map((x) => [x.id, x]));

  const groups = buildCharacterGroups(playerShips, kcMap, enMap, graphMap, ykskFull);

  const allWikiIds = [];
  for (const g of groups) {
    for (const w of g.chainWikiIds) allWikiIds.push(w);
  }
  const zhVoiceSizes = await fetchZhBaseVoiceSizes(allWikiIds, onProgress);

  onProgress?.({ stage: 'metadata', message: '全部基础元数据加载完成', current: 4, total: 4 });

  return {
    playerShips,
    graphMap,
    kcMap,
    enMap,
    ykskFull,
    zhVoiceSizes,
    groups,
    formMap: new Map(groups.flatMap((g) => g.forms.map((f) => [f.apiId, { form: f, group: g }]))),
  };
}
