import {
  fetchWithRetry,
  mapLimit,
  readJsonCache,
  writeJsonCache,
} from './cache.js';
import {
  flushFpCache,
  verifyLiveCgIsSeasonal,
} from './cgVerifier.js';
import {
  DEFAULT_SERVER_HOST,
  getShipImageUrl,
  getVoiceUrl,
  SEASONAL_VOICE_SLOTS,
} from './kcCrypto.js';
import { loadMetadata } from './metadata.js';
import {
  enrichCharacterVoices,
  flushArchiveCache,
  flushJpWikiCache,
} from './voiceEnricher.js';

const SCAN_RESULT_CACHE = 'last-scan-result-v1.json';
const VOICE_ID3_TOLERANCE = 1024; // Ignore tiny <=1KB ID3 tag differences
const VOICE_MIN_DATE_MS = Date.parse('2023-06-01T00:00:00Z'); // Ignore untouched 2018-2022 server migration baseline

function toIsoDate(lm) {
  if (!lm) return '';
  const d = new Date(lm);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export async function getCachedScanResult() {
  return readJsonCache(SCAN_RESULT_CACHE);
}

/**
 * Full live seasonal CG + seasonal voice scan across all player ships.
 *
 * Anti-false-positive pipeline:
 * 1. CG Stage 1: HEAD all 870 live full CGs -> byte-exact match against any remodel-chain
 *    normal base CG on yksk immediately excludes reverted/normal CGs (~88% eliminated).
 * 2. CG Stage 2: Pixel-level 64x64 RGBA verification on the ~100 remaining candidates
 *    against cached base CG fingerprints -> eliminates 100% of pngquant/re-encode diffs
 *    and remodel-fallback diffs, leaving ONLY genuinely active seasonal CGs!
 * 3. Voice Stage: HEAD Sec1/Sec2/Sec3/Idle/Resupply/SecWed against permanent zh.kcwiki.cn
 *    base voice sizes (with ID3 tolerance + 2023+ recency filter + Intro-date fallback
 *    for brand-new ships not yet on wiki) -> eliminates reverted seasonal voices!
 * 4. Enrich detected limited voices with exact seasonal tags & JA/ZH quotes from
 *    bot.kcwiki.moe/seasonal + zh.kcwiki.cn.
 */
export async function runFullScan({
  serverHost = DEFAULT_SERVER_HOST,
  forceMetadata = false,
  onProgress,
} = {}) {
  const startedAt = Date.now();
  const emit = (payload) => {
    try {
      onProgress?.(payload);
    } catch {
      // ignore SSE write errors
    }
  };

  // Step 1: Load metadata
  const meta = await loadMetadata({
    forceRefresh: forceMetadata,
    onProgress: emit,
  });

  const allForms = meta.groups.flatMap((g) => g.forms.map((f) => ({ form: f, group: g })));

  // Step 2: Stage 1 CG HEAD scan
  emit({
    stage: 'cg-head',
    message: `正在检测全舰队实时立绘状态 (0/${allForms.length})...`,
    current: 0,
    total: allForms.length,
  });

  let cgHeadDone = 0;
  const cgCandidates = [];

  await mapLimit(allForms, 40, async ({ form, group }) => {
    if (!form.graph) {
      cgHeadDone++;
      return;
    }
    const knownBaseSizes = new Set(group.chainBaseCgs.map((b) => b.size));
    const liveUrl = getShipImageUrl(serverHost, form.apiId, form.graph, 'full', false);
    try {
      const res = await fetchWithRetry(liveUrl, { method: 'HEAD', timeoutMs: 12000 }, 1);
      if (res.ok) {
        const liveSize = Number(res.headers.get('content-length') || 0);
        const lm = res.headers.get('last-modified') || '';
        if (liveSize > 0 && !knownBaseSizes.has(liveSize)) {
          cgCandidates.push({
            form,
            group,
            liveUrl,
            liveSize,
            lastModified: lm,
            lastModifiedDate: toIsoDate(lm),
          });
        }
      }
    } catch {
      // skip single network error
    }
    cgHeadDone++;
    if (cgHeadDone % 30 === 0 || cgHeadDone === allForms.length) {
      emit({
        stage: 'cg-head',
        message: `正在检测全舰队实时立绘状态 (${cgHeadDone}/${allForms.length})...`,
        current: cgHeadDone,
        total: allForms.length,
      });
    }
  });

  // Step 3: Stage 2 CG Pixel-level verification on candidates only
  emit({
    stage: 'cg-pixel',
    message: `发现 ${cgCandidates.length} 个立绘体积差异，正在进行像素级精准去重（排除下线回归与PNG重压缩）...`,
    current: 0,
    total: cgCandidates.length,
  });

  let cgPixelDone = 0;
  const confirmedCgByForm = new Map(); // apiId -> seasonalCgInfo
  let rejectedAsNormal = 0;

  await mapLimit(cgCandidates, 12, async (cand) => {
    try {
      // Brand-new ship / remodel with no yksk base CG yet: compare full Last-Modified vs card Last-Modified!
      if (!cand.group.chainBaseCgs || cand.group.chainBaseCgs.length === 0) {
        let isSeasonalNew = false;
        try {
          const cardUrl = getShipImageUrl(serverHost, cand.form.apiId, cand.form.graph, 'card', false);
          const cr = await fetchWithRetry(cardUrl, { method: 'HEAD', timeoutMs: 10000 }, 1);
          const fullMs = cand.lastModified ? Date.parse(cand.lastModified) : 0;
          const cardMs = cr.ok && cr.headers.get('last-modified') ? Date.parse(cr.headers.get('last-modified')) : 0;
          isSeasonalNew = fullMs > 0 && cardMs > 0 && fullMs - cardMs > 48 * 3600 * 1000;
        } catch {
          isSeasonalNew = false;
        }
        if (!isSeasonalNew) {
          rejectedAsNormal++;
          cgPixelDone++;
          return;
        }
      }

      const verify = await verifyLiveCgIsSeasonal(cand.liveUrl, cand.group.chainBaseCgs);
      if (verify.isSeasonal && verify.unverified) {
        // Base CG not in local fingerprint cache and yksk blocked download (e.g. CI 403):
        // fall back to full Last-Modified > card Last-Modified + 48h to avoid false positives.
        let passedFallback = false;
        try {
          const cardUrl = getShipImageUrl(serverHost, cand.form.apiId, cand.form.graph, 'card', false);
          const cr = await fetchWithRetry(cardUrl, { method: 'HEAD', timeoutMs: 10000 }, 1);
          const fullMs = cand.lastModified ? Date.parse(cand.lastModified) : 0;
          const cardMs = cr.ok && cr.headers.get('last-modified') ? Date.parse(cr.headers.get('last-modified')) : 0;
          passedFallback = fullMs > 0 && cardMs > 0 && fullMs - cardMs > 48 * 3600 * 1000;
        } catch {
          passedFallback = false;
        }
        if (!passedFallback) {
          verify.isSeasonal = false;
        }
      }
      if (verify.isSeasonal) {
        // Also check full_dmg HEAD so we know damaged CG exists & its size/LM
        const dmgUrl = getShipImageUrl(serverHost, cand.form.apiId, cand.form.graph, 'full', true);
        let dmgExists = true;
        let dmgSize = 0;
        let dmgLm = '';
        try {
          const dr = await fetchWithRetry(dmgUrl, { method: 'HEAD', timeoutMs: 10000 }, 1);
          dmgExists = dr.ok;
          dmgSize = Number(dr.headers.get('content-length') || 0);
          dmgLm = dr.headers.get('last-modified') || '';
        } catch {
          dmgExists = false;
        }

        confirmedCgByForm.set(cand.form.apiId, {
          liveSize: cand.liveSize,
          baseSize: cand.form.baseCg?.size || 0,
          baseFile: cand.form.baseCg?.fname || '',
          baseUrl: cand.form.baseCg?.url || '',
          baseDmgFile: cand.form.baseCgDmg?.fname || '',
          baseDmgUrl: cand.form.baseCgDmg?.url || '',
          diffRatio: verify.diffRatio,
          maxPatchCount: verify.maxPatchCount,
          dimChanged: verify.dimChanged,
          lastModified: cand.lastModified,
          lastModifiedDate: cand.lastModifiedDate,
          dmgExists,
          dmgSize,
          dmgLastModifiedDate: toIsoDate(dmgLm),
        });
      } else {
        rejectedAsNormal++;
      }
    } catch (err) {
      console.warn(`CG pixel verify failed for ${cand.form.apiId} ${cand.form.jpName}:`, err.message);
    }
    cgPixelDone++;
    if (cgPixelDone % 5 === 0 || cgPixelDone === cgCandidates.length) {
      emit({
        stage: 'cg-pixel',
        message: `像素级精准校验 (${cgPixelDone}/${cgCandidates.length}) · 已确认 ${confirmedCgByForm.size} 个限定立绘，剔除 ${rejectedAsNormal} 个非限定误报`,
        current: cgPixelDone,
        total: cgCandidates.length,
      });
    }
  });

  await flushFpCache();

  // Step 4: Voice HEAD scan
  // Check primary port slots (Sec1/Sec2/Sec3) across all forms (catches Kai Ni exclusives);
  // check secondary slots (Idle/Resupply/SecWed) on base & final remodel forms per character to keep scans fast.
  const voiceTasks = [];
  for (const g of meta.groups) {
    const repIds = new Set([g.forms[0].apiId, g.forms[g.forms.length - 1].apiId]);
    for (const form of g.forms) {
      if (!form.graph) continue;
      for (const slot of SEASONAL_VOICE_SLOTS) {
        if (!slot.primary && !repIds.has(form.apiId)) continue;
        if (slot.requiresIdleFlag && (form.voiceFlag & 1) === 0) continue;
        const knownNormal = [];
        for (const wid of g.chainWikiIds) {
          const sz = meta.zhVoiceSizes[`${wid}-${slot.key}`];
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
  const activeVoicesByForm = new Map(); // apiId -> Array<voiceHit>
  const introLmCache = new Map(); // apiId -> ms timestamp (lazy fallback when knownNormal is empty)

  async function getIntroLastModifiedMs(form) {
    if (introLmCache.has(form.apiId)) return introLmCache.get(form.apiId);
    let ts = 0;
    try {
      const url = getVoiceUrl(serverHost, form.apiId, form.graph, 1);
      const r = await fetchWithRetry(url, { method: 'HEAD', timeoutMs: 10000 }, 1);
      if (r.ok) {
        const lm = r.headers.get('last-modified');
        ts = lm ? Date.parse(lm) : 0;
      }
    } catch {
      ts = 0;
    }
    introLmCache.set(form.apiId, ts);
    return ts;
  }

  await mapLimit(voiceTasks, 75, async (task) => {
    const { form, slot, knownNormal } = task;
    const url = getVoiceUrl(serverHost, form.apiId, form.graph, slot.id);
    try {
      const res = await fetchWithRetry(url, { method: 'HEAD', timeoutMs: 12000 }, 1);
      if (res.ok) {
        const liveSize = Number(res.headers.get('content-length') || 0);
        const lm = res.headers.get('last-modified') || '';
        const lmMs = lm ? Date.parse(lm) : 0;

        let isSeasonal = false;
        if (liveSize > 0 && lmMs >= VOICE_MIN_DATE_MS) {
          if (knownNormal.length > 0) {
            const minDiff = Math.min(...knownNormal.map((n) => Math.abs(liveSize - n)));
            if (minDiff > VOICE_ID3_TOLERANCE) {
              isSeasonal = true;
            }
          } else if (slot.primary) {
            // Brand-new ship without wiki base voice yet: compare against Intro (voiceId=1) Last-Modified
            const introMs = await getIntroLastModifiedMs(form);
            if (introMs > 0 && lmMs - introMs > 24 * 60 * 60 * 1000) {
              isSeasonal = true;
            }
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
            normalSizes: knownNormal,
            lastModified: lm,
            lastModifiedDate: toIsoDate(lm),
            lastModifiedMs: lmMs,
          });
        }
      }
    } catch {
      // skip transient error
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

  // Post-filter newly-released remodel permanent voices (e.g. 吹雪改三 / 白雪改二):
  // If a remodel form's voice has Last-Modified > 45 days ago AND matches that form's card
  // implementation date (within 72h), it's a permanent remodel voice not yet on zh.kcwiki, NOT seasonal!
  const latestVoiceMs = Math.max(
    0,
    ...[...activeVoicesByForm.values()].flat().map((v) => v.lastModifiedMs || 0),
  );
  const formsNeedingCardCheck = [];
  for (const [apiId, list] of activeVoicesByForm.entries()) {
    if (list.some((v) => latestVoiceMs - (v.lastModifiedMs || 0) > 45 * 24 * 3600 * 1000)) {
      formsNeedingCardCheck.push(apiId);
    }
  }
  if (formsNeedingCardCheck.length > 0) {
    const cardLmByForm = new Map();
    await mapLimit(formsNeedingCardCheck, 25, async (apiId) => {
      const entry = meta.formMap.get(apiId);
      if (!entry?.form?.graph) return;
      try {
        const cUrl = getShipImageUrl(serverHost, apiId, entry.form.graph, 'card', false);
        const r = await fetchWithRetry(cUrl, { method: 'HEAD', timeoutMs: 10000 }, 1);
        if (r.ok) {
          const clm = r.headers.get('last-modified');
          if (clm) cardLmByForm.set(apiId, Date.parse(clm));
        }
      } catch {
        // ignore
      }
    });

    for (const [apiId, list] of activeVoicesByForm.entries()) {
      const cardMs = cardLmByForm.get(apiId);
      if (!cardMs) continue;
      const filtered = list.filter((v) => {
        const isOld = latestVoiceMs - (v.lastModifiedMs || 0) > 45 * 24 * 3600 * 1000;
        const matchesReleaseDate = Math.abs((v.lastModifiedMs || 0) - cardMs) < 72 * 3600 * 1000;
        return !(isOld && matchesReleaseDate);
      });
      if (filtered.length > 0) activeVoicesByForm.set(apiId, filtered);
      else activeVoicesByForm.delete(apiId);
    }
  }

  // Sort voice hits per form by slot order
  const slotOrder = new Map(SEASONAL_VOICE_SLOTS.map((s, i) => [s.id, i]));
  for (const list of activeVoicesByForm.values()) {
    list.sort((a, b) => (slotOrder.get(a.voiceId) ?? 99) - (slotOrder.get(b.voiceId) ?? 99));
  }

  // Step 5: Assemble character-aggregated results + enrich seasonal voice quotes
  const activeGroupsRaw = meta.groups.filter((g) =>
    g.forms.some((f) => confirmedCgByForm.has(f.apiId) || activeVoicesByForm.has(f.apiId)),
  );

  emit({
    stage: 'enrich-quotes',
    message: `正在为 ${activeGroupsRaw.length} 位期间限定舰娘匹配季节标签与中日文台词...`,
    current: 0,
    total: activeGroupsRaw.length,
  });

  let enrichDone = 0;
  const characters = [];

  await mapLimit(activeGroupsRaw, 6, async (g) => {
    const formVoicesInput = {};
    for (const f of g.forms) {
      const hits = activeVoicesByForm.get(f.apiId);
      if (hits && hits.length > 0) {
        formVoicesInput[f.apiId] = hits;
      }
    }

    let enrichedVoices = {};
    if (Object.keys(formVoicesInput).length > 0) {
      try {
        enrichedVoices = await enrichCharacterVoices(g, formVoicesInput);
      } catch (err) {
        console.warn(`Voice enrich warning for ${g.jpName}:`, err.message);
        enrichedVoices = formVoicesInput;
      }
    }

    const formsOut = g.forms.map((f) => {
      const seasonalCg = confirmedCgByForm.get(f.apiId) || null;
      const seasonalVoices = enrichedVoices[f.apiId] || [];
      return {
        apiId: f.apiId,
        sortNo: f.sortNo,
        jpName: f.jpName,
        zhName: f.zhName,
        enName: f.enName,
        wikiId: f.wikiId,
        stype: f.stype,
        stypeName: f.stypeName,
        stypeShort: f.stypeShort,
        stypeGroup: f.stypeGroup,
        voiceFlag: f.voiceFlag,
        graphFilename: f.graph?.api_filename || '',
        graphVersion: f.graph?.api_version || [],
        hasSeasonalCg: Boolean(seasonalCg),
        seasonalCg,
        hasSeasonalVoice: seasonalVoices.length > 0,
        seasonalVoices,
        baseCgFile: f.baseCg?.fname || '',
        baseCgUrl: f.baseCg?.url || '',
        baseCgDmgFile: f.baseCgDmg?.fname || '',
        baseCgDmgUrl: f.baseCgDmg?.url || '',
      };
    });

    const cgForms = formsOut.filter((f) => f.hasSeasonalCg);
    const voiceForms = formsOut.filter((f) => f.hasSeasonalVoice);

    // Compute unique seasonal voice signatures across forms (avoid counting identical Kai/base voices twice in summary)
    const uniqueVoiceKeys = new Set();
    const primaryVoices = [];
    for (const f of formsOut) {
      for (const v of f.seasonalVoices) {
        const sig = `${v.voiceId}:${v.liveSize}`;
        if (!uniqueVoiceKeys.has(sig)) {
          uniqueVoiceKeys.add(sig);
          primaryVoices.push({ ...v, formApiId: f.apiId, formName: f.zhName });
        }
      }
    }

    // Determine best display form for the aggregated card:
    // Prefer latest remodel with seasonal CG -> else latest remodel with seasonal voice -> else latest remodel
    const previewForm =
      cgForms[cgForms.length - 1] ||
      voiceForms[voiceForms.length - 1] ||
      formsOut[formsOut.length - 1];

    // Collect latest update date across CGs and voices
    const allDates = [
      ...cgForms.map((f) => f.seasonalCg.lastModifiedDate),
      ...primaryVoices.map((v) => v.lastModifiedDate),
    ].filter(Boolean);
    allDates.sort().reverse();
    const latestDate = allDates[0] || '';

    const cgDates = cgForms.map((f) => f.seasonalCg.lastModifiedDate).filter(Boolean).sort().reverse();
    const voiceDates = primaryVoices.map((v) => v.lastModifiedDate).filter(Boolean).sort().reverse();

    // Collect distinct season tags from voices
    const seasonTags = [...new Set(primaryVoices.map((v) => v.seasonLabel).filter(Boolean))];

    characters.push({
      rootId: g.rootId,
      sortNo: g.sortNo,
      jpName: g.jpName,
      yomi: g.yomi,
      zhName: g.zhName,
      enName: g.enName,
      wikiId: g.wikiId,
      stype: g.stype,
      stypeName: g.stypeName,
      stypeShort: g.stypeShort,
      stypeGroup: g.stypeGroup,
      hasSeasonalCg: cgForms.length > 0,
      hasSeasonalVoice: voiceForms.length > 0,
      cgFormCount: cgForms.length,
      voiceCount: primaryVoices.length,
      previewFormApiId: previewForm.apiId,
      previewFormName: previewForm.zhName,
      latestDate,
      latestCgDate: cgDates[0] || '',
      latestVoiceDate: voiceDates[0] || '',
      seasonTags,
      primaryVoices,
      forms: formsOut,
    });

    enrichDone++;
    if (enrichDone % 15 === 0 || enrichDone === activeGroupsRaw.length) {
      emit({
        stage: 'enrich-quotes',
        message: `正在匹配季节标签与台词 (${enrichDone}/${activeGroupsRaw.length})...`,
        current: enrichDone,
        total: activeGroupsRaw.length,
      });
    }
  });

  await flushArchiveCache();
  await flushJpWikiCache();

  // Sort characters: latest update date desc, then CG+Voice first, then sortNo asc
  characters.sort((a, b) => {
    if (a.latestDate !== b.latestDate) return b.latestDate.localeCompare(a.latestDate);
    const scoreA = (a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0);
    const scoreB = (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return a.sortNo - b.sortNo;
  });

  // Compute wave date summary for filtering
  const waveCounts = {};
  for (const c of characters) {
    const datesForChar = new Set([c.latestCgDate, c.latestVoiceDate].filter(Boolean));
    for (const d of datesForChar) {
      waveCounts[d] = (waveCounts[d] || 0) + 1;
    }
  }
  const updateWaves = Object.entries(waveCounts)
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const cgChars = characters.filter((c) => c.hasSeasonalCg);
  const voiceChars = characters.filter((c) => c.hasSeasonalVoice);
  const bothChars = characters.filter((c) => c.hasSeasonalCg && c.hasSeasonalVoice);
  const totalCgForms = cgChars.reduce((sum, c) => sum + c.cgFormCount, 0);
  const totalUniqueVoices = voiceChars.reduce((sum, c) => sum + c.voiceCount, 0);

  const result = {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    serverHost,
    stats: {
      totalPlayerForms: allForms.length,
      totalCharacters: meta.groups.length,
      activeCharacters: characters.length,
      cgCharacters: cgChars.length,
      cgForms: totalCgForms,
      voiceCharacters: voiceChars.length,
      uniqueVoices: totalUniqueVoices,
      bothCharacters: bothChars.length,
      rejectedCgFalsePositives: rejectedAsNormal,
      latestWaveDate: updateWaves[0]?.date || '',
    },
    updateWaves,
    characters,
  };

  await writeJsonCache(SCAN_RESULT_CACHE, result);

  emit({
    stage: 'done',
    message: `扫描完成！共发现 ${cgChars.length} 位舰娘的限定立绘、${voiceChars.length} 位舰娘的限定语音（耗时 ${(result.durationMs / 1000).toFixed(1)}s）`,
    current: 1,
    total: 1,
  });

  return result;
}
