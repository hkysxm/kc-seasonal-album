import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearBgError,
  getBgState,
  maybeAutoScan,
  setAutoScanEnabled,
  subscribeBgState,
  triggerScan,
} from './bgScanner';
import { fetchJpWikiSeasonalVoices, flushJpWikiCache } from './jpWiki';
import {
  GAME_SERVERS,
  getShipImagePathParts,
  getVoicePathParts,
  SHIP_GROUP_FILTERS,
  STANDARD_VOICE_SLOTS,
} from './kcCrypto';
import {
  getPoiVolume,
  getResourceSharingSummary,
  getSharedServerHost,
  getSharedSubtitles,
  isNavyAlbumAvailable,
  openExternalUrl,
  openInNavyAlbum,
  resolveSharedAsset,
} from './sharedResources';
import { SCOPED_CSS } from './styles';

function resolveServerHostChoice(serverId) {
  const found = GAME_SERVERS.find((s) => s.id === serverId);
  if (found && found.host) return found.host;
  return getSharedServerHost('');
}

function getFormCgAsset(form, type, damaged, serverId) {
  const { relPath, versionQuery } = getShipImagePathParts(
    form.apiId,
    form.graphFilename,
    form.graphVersion,
    type,
    damaged,
  );
  return resolveSharedAsset(relPath, versionQuery, resolveServerHostChoice(serverId));
}

function getFormVoiceAsset(form, voiceId, serverId) {
  const { relPath, versionQuery } = getVoicePathParts(
    form.apiId,
    form.graphFilename,
    form.graphVersion,
    voiceId,
  );
  return resolveSharedAsset(relPath, versionQuery, resolveServerHostChoice(serverId));
}

function ShipDetailModal({
  character,
  serverId,
  audioState,
  onTogglePlay,
  onClose,
  onPrev,
  onNext,
}) {
  const [selectedFormId, setSelectedFormId] = useState(character.previewFormApiId);
  const [cgMode, setCgMode] = useState('live'); // live | live_dmg | compare | compare_dmg | base
  const [compareStyle, setCompareStyle] = useState('side'); // side | slider
  const [splitPos, setSplitPos] = useState(50);
  const [bgStyle, setBgStyle] = useState('naval');
  const [zoom, setZoom] = useState(1);
  const [voiceTab, setVoiceTab] = useState('seasonal'); // seasonal | all
  const [stdSubs, setStdSubs] = useState(null);
  const [jpWikiEntries, setJpWikiEntries] = useState(null);
  const [loadingJpWiki, setLoadingJpWiki] = useState(false);

  const hasNavyAlbumIpc = useMemo(() => isNavyAlbumAvailable(), []);

  useEffect(() => {
    setSelectedFormId(character.previewFormApiId);
    setCgMode('live');
    setZoom(1);
    setJpWikiEntries(null);
  }, [character.rootId, character.previewFormApiId]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && onPrev) onPrev();
      else if (e.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext]);

  const form = character.forms.find((f) => f.apiId === selectedFormId) || character.forms[0];

  useEffect(() => {
    if (voiceTab !== 'all') return;
    let cancelled = false;
    getSharedSubtitles().then((subs) => {
      if (!cancelled) {
        setStdSubs({
          zh: subs.zh?.[String(form.apiId)] || {},
          jp: subs.jp?.[String(form.apiId)] || {},
          sourceLabel: subs.sourceLabel,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [voiceTab, form.apiId]);

  const liveFull = getFormCgAsset(form, 'full', false, serverId);
  const liveDmg = getFormCgAsset(form, 'full', true, serverId);
  const baseFullUrl = form.baseCgUrl || '';
  const baseDmgUrl = form.baseCgDmgUrl || baseFullUrl;

  const isCompare = cgMode === 'compare' || cgMode === 'compare_dmg';
  const singleAsset =
    cgMode === 'live'
      ? liveFull
      : cgMode === 'live_dmg'
        ? liveDmg
        : { url: baseFullUrl || liveFull.url, fromPoiCache: false };

  const seasonalByVoiceId = new Map(form.seasonalVoices.map((v) => [v.voiceId, v]));
  const jpWikiShipUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(character.jpName)}`;
  const jpWikiVoiceUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(`${character.jpName}/季節ボイス`)}`;
  const kcwikiUrl = `https://zh.kcwiki.cn/wiki/${encodeURIComponent(character.zhName)}`;

  const handleFetchJpWiki = async () => {
    setLoadingJpWiki(true);
    try {
      const rec = await fetchJpWikiSeasonalVoices(character.jpName, { force: true });
      flushJpWikiCache();
      setJpWikiEntries(rec.entries || []);
    } finally {
      setLoadingJpWiki(false);
    }
  };

  return (
    <div className="kcsa-modal-backdrop" onClick={onClose}>
      <div className="kcsa-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="kcsa-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="kcsa-tag kcsa-tag-voice">{form.stypeName}</span>
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <strong style={{ fontSize: 16, color: '#fff' }}>{character.zhName}</strong>
                {character.jpName !== character.zhName && (
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>{character.jpName}</span>
                )}
                <span style={{ fontSize: 11, color: '#64748b' }}>ID #{form.apiId}</span>
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>
                {character.hasSeasonalCg && `限定立绘 (${character.cgFormCount}形态) `}
                {character.hasSeasonalVoice && `限定语音 (${character.voiceCount}条)`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {hasNavyAlbumIpc && (
              <button
                className="kcsa-btn kcsa-btn-emerald"
                onClick={() => openInNavyAlbum(form.apiId)}
                title="通过 poi IPC 直接在海色相簿中打开此舰娘"
              >
                在海色相簿中查看
              </button>
            )}
            <button
              className="kcsa-btn kcsa-btn-amber"
              onClick={() => openExternalUrl(jpWikiShipUrl)}
            >
              日Wiki ↗
            </button>
            <button className="kcsa-btn" onClick={() => openExternalUrl(kcwikiUrl)}>
              KCWiki ↗
            </button>
            {onPrev && (
              <button className="kcsa-btn" onClick={onPrev} title="上一位 (←)">
                ◀
              </button>
            )}
            {onNext && (
              <button className="kcsa-btn" onClick={onNext} title="下一位 (→)">
                ▶
              </button>
            )}
            <button className="kcsa-btn" onClick={onClose} title="关闭 (ESC)">
              ✕
            </button>
          </div>
        </div>

        {/* Remodel Form Switcher */}
        <div className="kcsa-remodel-bar">
          <span style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }}>改造形态：</span>
          {character.forms.map((f) => (
            <button
              key={f.apiId}
              className={`kcsa-btn ${f.apiId === form.apiId ? 'kcsa-btn-active' : ''}`}
              style={{ padding: '4px 10px', flexShrink: 0 }}
              onClick={() => {
                setSelectedFormId(f.apiId);
                setCgMode('live');
                setZoom(1);
              }}
            >
              <span>{f.zhName}</span>
              {f.hasSeasonalCg && <span className="kcsa-dot-cg" title="有期间限定立绘" />}
              {f.hasSeasonalVoice && <span className="kcsa-dot-voice" title="有期间限定语音" />}
            </button>
          ))}
        </div>

        {/* Body: Left CG + Right Voices */}
        <div className="kcsa-modal-body">
          <div className="kcsa-cg-pane">
            <div className="kcsa-cg-bar">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <button
                  className={`kcsa-btn ${cgMode === 'live' ? 'kcsa-btn-amber' : ''}`}
                  style={{ padding: '4px 8px' }}
                  onClick={() => setCgMode('live')}
                >
                  {form.hasSeasonalCg ? '限定通常' : '当前通常'}
                </button>
                <button
                  className={`kcsa-btn ${cgMode === 'live_dmg' ? 'kcsa-btn-amber' : ''}`}
                  style={{ padding: '4px 8px' }}
                  onClick={() => setCgMode('live_dmg')}
                >
                  {form.hasSeasonalCg ? '限定中破' : '当前中破'}
                </button>
                {form.hasSeasonalCg && baseFullUrl && (
                  <>
                    <button
                      className={`kcsa-btn ${cgMode === 'compare' ? 'kcsa-btn-active' : ''}`}
                      style={{ padding: '4px 8px' }}
                      onClick={() => setCgMode('compare')}
                    >
                      对比常驻
                    </button>
                    <button
                      className={`kcsa-btn ${cgMode === 'compare_dmg' ? 'kcsa-btn-active' : ''}`}
                      style={{ padding: '4px 8px' }}
                      onClick={() => setCgMode('compare_dmg')}
                    >
                      中破对比
                    </button>
                    <button
                      className={`kcsa-btn ${cgMode === 'base' ? 'kcsa-btn-active' : ''}`}
                      style={{ padding: '4px 8px' }}
                      onClick={() => setCgMode('base')}
                    >
                      常驻原图
                    </button>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {isCompare && (
                  <button
                    className="kcsa-btn"
                    style={{ padding: '4px 8px' }}
                    onClick={() => setCompareStyle((s) => (s === 'side' ? 'slider' : 'side'))}
                  >
                    {compareStyle === 'side' ? '切至滑块' : '切至并排'}
                  </button>
                )}
                {['naval', 'checker', 'light'].map((b) => (
                  <button
                    key={b}
                    className={`kcsa-btn ${bgStyle === b ? 'kcsa-btn-active' : ''}`}
                    style={{ padding: '3px 7px', fontSize: 11 }}
                    onClick={() => setBgStyle(b)}
                  >
                    {b === 'naval' ? '深' : b === 'checker' ? '格' : '浅'}
                  </button>
                ))}
                {!isCompare && (
                  <>
                    <button
                      className="kcsa-btn"
                      style={{ padding: '3px 7px' }}
                      onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    >
                      −
                    </button>
                    <span style={{ fontSize: 11, minWidth: 34, textAlign: 'center', color: '#cbd5e1' }}>
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      className="kcsa-btn"
                      style={{ padding: '3px 7px' }}
                      onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
                    >
                      +
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className={`kcsa-cg-canvas kcsa-bg-${bgStyle}`}>
              {singleAsset.fromPoiCache && !isCompare && (
                <span
                  className="kcsa-tag"
                  style={{
                    position: 'absolute',
                    top: 10,
                    left: 10,
                    background: 'rgba(16, 185, 129, 0.2)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                  }}
                >
                  已复用 poi/海色相簿本地缓存
                </span>
              )}

              {isCompare && baseFullUrl ? (
                compareStyle === 'side' ? (
                  <div className="kcsa-compare-side">
                    <div className="kcsa-compare-box">
                      <span
                        className="kcsa-tag kcsa-tag-cg"
                        style={{ position: 'absolute', top: 4, left: 4 }}
                      >
                        当前限定
                      </span>
                      <img
                        src={cgMode === 'compare_dmg' ? liveDmg.url : liveFull.url}
                        alt="限定立绘"
                      />
                    </div>
                    <div className="kcsa-compare-box">
                      <span
                        className="kcsa-tag kcsa-tag-stype"
                        style={{ position: 'absolute', top: 4, right: 4 }}
                      >
                        常驻基准
                      </span>
                      <img
                        src={cgMode === 'compare_dmg' ? baseDmgUrl : baseFullUrl}
                        alt="常驻立绘"
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ position: 'relative', maxWidth: 460, width: '100%', height: 390 }}>
                      <img
                        src={cgMode === 'compare_dmg' ? baseDmgUrl : baseFullUrl}
                        alt="常驻立绘"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          overflow: 'hidden',
                          clipPath: `inset(0 ${100 - splitPos}% 0 0)`,
                        }}
                      >
                        <img
                          src={cgMode === 'compare_dmg' ? liveDmg.url : liveFull.url}
                          alt="限定立绘"
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: `${splitPos}%`,
                          width: 2,
                          background: '#fbbf24',
                        }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={splitPos}
                      onChange={(e) => setSplitPos(Number(e.target.value))}
                      style={{ width: 280, marginTop: 10 }}
                    />
                  </div>
                )
              ) : (
                <img
                  src={singleAsset.url}
                  alt={form.zhName}
                  style={{
                    maxHeight: 420,
                    maxWidth: '100%',
                    objectFit: 'contain',
                    transform: `scale(${zoom})`,
                    transition: 'transform 0.12s ease',
                  }}
                />
              )}
            </div>

            <div
              style={{
                padding: '6px 12px',
                borderTop: '1px solid rgba(51, 65, 85, 0.7)',
                background: 'rgba(2, 6, 23, 0.75)',
                fontSize: 11,
                color: '#94a3b8',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <span>
                {form.seasonalCg
                  ? `更新：${form.seasonalCg.lastModifiedDate || '未知'} · 视觉差异：${
                      form.seasonalCg.dimChanged
                        ? '画布尺寸变化'
                        : `${(form.seasonalCg.diffRatio * 100).toFixed(1)}%`
                    }`
                  : '该形态当前为常驻立绘'}
              </span>
              <span>体积：{(form.seasonalCg?.liveSize ? form.seasonalCg.liveSize / 1024 : 0).toFixed(1)} KB</span>
            </div>
          </div>

          {/* Right Voice Panel */}
          <div className="kcsa-voice-pane">
            <div className="kcsa-cg-bar">
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`kcsa-btn ${voiceTab === 'seasonal' ? 'kcsa-btn-active' : ''}`}
                  style={{ padding: '4px 9px' }}
                  onClick={() => setVoiceTab('seasonal')}
                >
                  期间限定语音 ({form.seasonalVoices.length})
                </button>
                <button
                  className={`kcsa-btn ${voiceTab === 'all' ? 'kcsa-btn-active' : ''}`}
                  style={{ padding: '4px 9px' }}
                  onClick={() => setVoiceTab('all')}
                >
                  全部常驻语音
                </button>
              </div>
              <button
                className="kcsa-btn kcsa-btn-amber"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => openExternalUrl(jpWikiVoiceUrl)}
              >
                日Wiki 季節ボイス ↗
              </button>
            </div>

            <div className="kcsa-voice-list">
              {voiceTab === 'seasonal' ? (
                form.seasonalVoices.length > 0 ? (
                  <>
                    {form.seasonalVoices.map((v) => {
                      const key = `${form.apiId}:${v.voiceId}`;
                      const isThis = audioState?.key === key;
                      const isPlaying = Boolean(isThis && audioState.isPlaying);
                      const vAsset = getFormVoiceAsset(form, v.voiceId, serverId);
                      return (
                        <div key={key} className={`kcsa-voice-card ${isThis ? 'playing' : ''}`}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <button
                                className={`kcsa-btn ${isPlaying ? 'kcsa-btn-primary' : 'kcsa-btn-active'}`}
                                style={{ borderRadius: '50%', width: 32, height: 32, justifyContent: 'center', padding: 0 }}
                                onClick={() => onTogglePlay(form, v.voiceId, `${form.zhName} · ${v.slotLabel}`)}
                              >
                                {isPlaying ? '❚❚' : '▶'}
                              </button>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <strong style={{ color: '#fff', fontSize: 13 }}>{v.slotLabel}</strong>
                                  <span className={`kcsa-tag ${v.isBrandNew ? 'kcsa-tag-new' : 'kcsa-tag-season'}`}>
                                    {v.seasonLabel || '期间限定'}
                                  </span>
                                  {vAsset.fromPoiCache && (
                                    <span className="kcsa-tag kcsa-tag-soft" style={{ color: '#6ee7b7' }}>
                                      本地缓存
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                                  更新：{v.lastModifiedDate || '未知'} · {(v.liveSize / 1024).toFixed(1)} KB
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="kcsa-quote-box">
                            {v.ja || v.zh ? (
                              <>
                                {v.ja && (
                                  <div style={{ color: '#e2e8f0' }}>
                                    {v.ja}
                                    {v.subtitleSource === 'jpwiki' && (
                                      <span className="kcsa-tag kcsa-tag-season" style={{ marginLeft: 6 }}>
                                        日Wiki
                                      </span>
                                    )}
                                  </div>
                                )}
                                {v.zh && (
                                  <div style={{ color: '#bae6fd', marginTop: 4 }}>{v.zh}</div>
                                )}
                              </>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>
                                  最新实装原声，暂未匹配到台词，可直接点击播放试听。
                                </span>
                                <button
                                  className="kcsa-btn kcsa-btn-amber"
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  disabled={loadingJpWiki}
                                  onClick={handleFetchJpWiki}
                                >
                                  {loadingJpWiki ? '拉取中...' : '从日Wiki拉取台词'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {jpWikiEntries && (
                      <div className="kcsa-voice-card" style={{ borderColor: 'rgba(245,158,11,0.4)' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#fcd34d', marginBottom: 6 }}>
                          日Wiki (wikiwiki.jp) 最新季节台词 ({jpWikiEntries.length} 条)
                        </div>
                        {jpWikiEntries.length === 0 ? (
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>日Wiki 暂未收录台词条目。</div>
                        ) : (
                          jpWikiEntries.slice(-8).reverse().map((e, i) => (
                            <div key={i} className="kcsa-quote-box" style={{ marginTop: 5 }}>
                              <span className="kcsa-tag kcsa-tag-season" style={{ marginRight: 6 }}>
                                {e.season}
                              </span>
                              <span>{e.ja}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ textAlign: 'center', padding: '32px 12px', color: '#94a3b8' }}>
                    <div style={{ fontWeight: 600, color: '#cbd5e1' }}>「{form.zhName}」当前无期间限定语音</div>
                    <div style={{ fontSize: 11, marginTop: 4 }}>该形态目前仅实装期间限定立绘。</div>
                  </div>
                )
              ) : (
                <>
                  {stdSubs?.sourceLabel && (
                    <div style={{ fontSize: 11, color: '#6ee7b7' }}>字幕来源：{stdSubs.sourceLabel}</div>
                  )}
                  {STANDARD_VOICE_SLOTS.filter((s) => !s.requiresIdleFlag || (form.voiceFlag & 1) !== 0).map((slot) => {
                    const key = `${form.apiId}:${slot.id}`;
                    const isThis = audioState?.key === key;
                    const isPlaying = Boolean(isThis && audioState.isPlaying);
                    const active = seasonalByVoiceId.get(slot.id);
                    const ja = active?.ja || stdSubs?.jp?.[String(slot.id)] || '';
                    const zh = active?.zh || stdSubs?.zh?.[String(slot.id)] || '';
                    return (
                      <div key={slot.id} className={`kcsa-voice-card ${isThis ? 'playing' : ''}`} style={{ padding: '7px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button
                            className={`kcsa-btn ${isPlaying ? 'kcsa-btn-primary' : ''}`}
                            style={{ borderRadius: '50%', width: 26, height: 26, justifyContent: 'center', padding: 0, fontSize: 11 }}
                            onClick={() => onTogglePlay(form, slot.id, `${form.zhName} · ${slot.label}`)}
                          >
                            {isPlaying ? '❚❚' : '▶'}
                          </button>
                          <strong style={{ fontSize: 12, color: '#e2e8f0' }}>{slot.label}</strong>
                          {active && (
                            <span className="kcsa-tag kcsa-tag-cg">限定中 · {active.seasonLabel}</span>
                          )}
                        </div>
                        {(ja || zh) && (
                          <div style={{ marginTop: 5, paddingLeft: 34, fontSize: 11, color: '#cbd5e1' }}>
                            {ja && <div>{ja}</div>}
                            {zh && <div style={{ color: '#94a3b8' }}>{zh}</div>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeasonalAlbumView() {
  const [serverId, setServerId] = useState('poi');
  const [bg, setBg] = useState(() => getBgState());
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareInfo, setShareInfo] = useState(() => getResourceSharingSummary());

  const scanData = bg.data;
  const scanning = bg.scanning;
  const progress = bg.progress;
  const error = bg.error;
  const autoScan = bg.autoScan;

  // Filters
  const [contentFilter, setContentFilter] = useState('all');
  const [shipGroup, setShipGroup] = useState('all');
  const [waveDate, setWaveDate] = useState('all');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState('latest');
  const [layout, setLayout] = useState('grid');
  const [selectedRootId, setSelectedRootId] = useState(null);

  // Audio player (respects poi volume!)
  const audioRef = useRef(null);
  const [audioState, setAudioState] = useState(null);
  const [audioLabel, setAudioLabel] = useState('');

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;
    const onUpdate = () => {
      setAudioState((prev) =>
        prev
          ? {
              ...prev,
              progress: audio.duration ? audio.currentTime / audio.duration : 0,
            }
          : null,
      );
    };
    const onPause = () => setAudioState((p) => (p ? { ...p, isPlaying: false } : null));
    const onPlay = () => setAudioState((p) => (p ? { ...p, isPlaying: true } : null));
    const onEnded = () => setAudioState((p) => (p ? { ...p, isPlaying: false, progress: 1 } : null));
    audio.addEventListener('timeupdate', onUpdate);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onUpdate);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  // Subscribe to shared background scanner state & kick off auto-scan immediately if opened before startup timer
  useEffect(() => {
    setBg(getBgState());
    const unsub = subscribeBgState((next) => {
      setBg(next);
      if (!next.scanning && next.data) {
        setShareInfo(getResourceSharingSummary());
      }
    });
    // If no cache yet (or stale) and background scan hasn't started yet, trigger immediately on open!
    maybeAutoScan({ fromStart2Event: false });
    return unsub;
  }, []);

  const handleTogglePlay = useCallback(
    (form, voiceId, label) => {
      const audio = audioRef.current;
      if (!audio) return;
      const key = `${form.apiId}:${voiceId}`;
      if (audioState?.key === key) {
        if (audio.paused) {
          audio.volume = getPoiVolume();
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
        return;
      }
      const asset = getFormVoiceAsset(form, voiceId, serverId);
      audio.src = asset.url;
      audio.volume = getPoiVolume();
      setAudioLabel(`${label}${asset.fromPoiCache ? ' (本地缓存)' : ''}`);
      setAudioState({ key, isPlaying: true, progress: 0 });
      audio.play().catch(() => {
        setAudioState((p) => (p ? { ...p, isPlaying: false } : null));
      });
    },
    [audioState?.key, serverId],
  );

  const handleScan = useCallback(
    (forceWiki = false) => {
      if (scanning) return;
      triggerScan({
        serverHostOverride: GAME_SERVERS.find((s) => s.id === serverId)?.host || '',
        forceWiki,
        reason: '手动同步',
      })
        .then(() => {
          setWaveDate('all');
          setShareInfo(getResourceSharingSummary());
        })
        .catch(() => {});
    },
    [scanning, serverId],
  );

  const filtered = useMemo(() => {
    if (!scanData) return [];
    const q = query.trim().toLowerCase();
    const list = scanData.characters.filter((c) => {
      if (contentFilter === 'cg' && !c.hasSeasonalCg) return false;
      if (contentFilter === 'voice' && !c.hasSeasonalVoice) return false;
      if (contentFilter === 'both' && !(c.hasSeasonalCg && c.hasSeasonalVoice)) return false;
      if (shipGroup !== 'all' && c.stypeGroup !== shipGroup) return false;
      if (waveDate !== 'all') {
        const mCg = c.forms.some((f) => f.seasonalCg?.lastModifiedDate === waveDate);
        const mV = c.primaryVoices.some((v) => v.lastModifiedDate === waveDate);
        if (contentFilter === 'cg' && !mCg) return false;
        else if (contentFilter === 'voice' && !mV) return false;
        else if (!mCg && !mV) return false;
      }
      if (q) {
        const hay = [
          c.zhName,
          c.jpName,
          c.yomi,
          c.enName,
          c.stypeName,
          ...c.forms.map((f) => `${f.zhName} ${f.jpName} ${f.apiId}`),
          ...c.seasonTags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const sorted = [...list];
    if (sortMode === 'sortno') sorted.sort((a, b) => a.sortNo - b.sortNo);
    else if (sortMode === 'voices') sorted.sort((a, b) => b.voiceCount - a.voiceCount || a.sortNo - b.sortNo);
    else {
      sorted.sort((a, b) => {
        const dA = contentFilter === 'cg' ? a.latestCgDate : contentFilter === 'voice' ? a.latestVoiceDate : a.latestDate;
        const dB = contentFilter === 'cg' ? b.latestCgDate : contentFilter === 'voice' ? b.latestVoiceDate : b.latestDate;
        if (dA !== dB) return dB.localeCompare(dA);
        return (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0) - ((a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0)) || a.sortNo - b.sortNo;
      });
    }
    return sorted;
  }, [scanData, contentFilter, shipGroup, waveDate, query, sortMode]);

  const selectedIndex = selectedRootId == null ? -1 : filtered.findIndex((c) => c.rootId === selectedRootId);
  const selectedChar =
    selectedIndex >= 0
      ? filtered[selectedIndex]
      : scanData?.characters.find((c) => c.rootId === selectedRootId) || null;

  const progressPct = useMemo(() => {
    if (!progress) return 0;
    const weights = {
      metadata: [0, 15],
      'metadata-voices': [10, 25],
      'cg-head': [25, 50],
      'cg-pixel': [50, 68],
      'voice-head': [68, 90],
      'enrich-quotes': [90, 99],
      done: [100, 100],
    };
    const [s, e] = weights[progress.stage] || [10, 90];
    const frac = progress.total > 0 ? Math.min(1, progress.current / progress.total) : 0;
    return Math.round(s + (e - s) * frac);
  }, [progress]);

  return (
    <div className="kcsa-root">
      <style id="poi-plugin-seasonal-album-style">{SCOPED_CSS}</style>

      {/* Header */}
      <header className="kcsa-header">
        <div className="kcsa-header-row">
          <div className="kcsa-brand">
            <div className="kcsa-logo">⚓</div>
            <div>
              <h1 className="kcsa-title">海色限定图鉴 (poi 插件版)</h1>
              <p className="kcsa-subtitle">
                自动剔除已下线立绘 · 与 poi / 海色相簿共享本地缓存 · 自身仅占 {shareInfo.ownDiskKB} KB
              </p>
            </div>
          </div>

          <div className="kcsa-actions">
            <select
              className="kcsa-select"
              value={serverId}
              disabled={scanning}
              onChange={(e) => setServerId(e.target.value)}
            >
              {GAME_SERVERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <button
              className={`kcsa-btn ${autoScan ? 'kcsa-btn-active' : ''}`}
              onClick={() => setAutoScanEnabled(!autoScan)}
              title="开启后：poi 启动、游戏维护更新(api_start2)或超过6小时将自动在后台静默扫描，打开窗口即用"
            >
              后台自动：{autoScan ? '开' : '关'}
            </button>

            <button
              className="kcsa-btn kcsa-btn-emerald"
              onClick={() => {
                setShareInfo(getResourceSharingSummary());
                setShowShareModal(true);
              }}
            >
              共享状态 ({shareInfo.ownDiskKB} KB)
            </button>

            <button
              className="kcsa-btn kcsa-btn-primary"
              disabled={scanning}
              onClick={() => handleScan(true)}
            >
              {scanning ? '后台扫描中...' : '立即同步'}
            </button>
          </div>
        </div>

        {scanning && progress && (
          <div className="kcsa-progress-wrap">
            <div className="kcsa-progress-head">
              <span>{progress.message}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="kcsa-progress-track">
              <div className="kcsa-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        )}
      </header>

      <main className="kcsa-main">
        {error && (
          <div className="kcsa-banner kcsa-banner-err">
            <span>{error}</span>
            <button className="kcsa-btn" onClick={() => clearBgError()}>
              ✕
            </button>
          </div>
        )}

        {!scanData && scanning && (
          <div style={{ textAlign: 'center', padding: '56px 20px', maxWidth: 520, margin: '0 auto' }}>
            <h2 style={{ color: '#fff', fontSize: 17, marginBottom: 8 }}>正在后台自动构建首次限定图鉴...</h2>
            <p style={{ color: '#94a3b8', fontSize: 13 }}>
              {progress?.message || '正在连接舰C资源服与常驻基准库...'}
            </p>
            <p style={{ color: '#64748b', fontSize: 11, marginTop: 10 }}>
              你可以先关闭本窗口去玩游戏，扫描会在 poi 后台继续静默完成，之后随时打开即用！
            </p>
          </div>
        )}

        {!scanData && !scanning && (
          <div style={{ textAlign: 'center', padding: '56px 20px', maxWidth: 520, margin: '0 auto' }}>
            <h2 style={{ color: '#fff', fontSize: 18, marginBottom: 8 }}>欢迎使用海色限定图鉴 poi 插件版</h2>
            <p style={{ color: '#94a3b8', fontSize: 13, marginBottom: 18 }}>
              当前已关闭“后台自动扫描”。点击下方可立即手动扫描，或点右上角重新开启「后台自动」实现打开即用：
            </p>
            <button className="kcsa-btn kcsa-btn-primary" style={{ padding: '9px 22px', fontSize: 13 }} onClick={() => handleScan(false)}>
              立即扫描当前期间限定实装
            </button>
          </div>
        )}

        {scanData && (
          <>
            {/* Stat cards */}
            <div className="kcsa-stats">
              <button
                className={`kcsa-stat-card ${contentFilter === 'all' ? 'active' : ''}`}
                onClick={() => setContentFilter('all')}
              >
                <div className="kcsa-stat-label">当前期间限定舰娘</div>
                <div className="kcsa-stat-num">
                  {scanData.stats.activeCharacters}
                  <span className="kcsa-stat-sub">位</span>
                </div>
              </button>
              <button
                className={`kcsa-stat-card ${contentFilter === 'cg' ? 'active-amber' : ''}`}
                onClick={() => setContentFilter('cg')}
              >
                <div className="kcsa-stat-label">实装期间限定立绘</div>
                <div className="kcsa-stat-num" style={{ color: '#fcd34d' }}>
                  {scanData.stats.cgCharacters}
                  <span className="kcsa-stat-sub">位 ({scanData.stats.cgForms}形态)</span>
                </div>
              </button>
              <button
                className={`kcsa-stat-card ${contentFilter === 'voice' ? 'active' : ''}`}
                onClick={() => setContentFilter('voice')}
              >
                <div className="kcsa-stat-label">实装期间限定语音</div>
                <div className="kcsa-stat-num" style={{ color: '#7dd3fc' }}>
                  {scanData.stats.voiceCharacters}
                  <span className="kcsa-stat-sub">位 ({scanData.stats.uniqueVoices}条)</span>
                </div>
              </button>
              <button
                className={`kcsa-stat-card ${contentFilter === 'both' ? 'active' : ''}`}
                onClick={() => setContentFilter('both')}
              >
                <div className="kcsa-stat-label">立绘 + 语音双限定</div>
                <div className="kcsa-stat-num" style={{ color: '#fda4af' }}>
                  {scanData.stats.bothCharacters}
                  <span className="kcsa-stat-sub">位</span>
                </div>
              </button>
            </div>

            {/* Filters */}
            <div className="kcsa-toolbar">
              <div className="kcsa-toolbar-row">
                <input
                  className="kcsa-input kcsa-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索舰名（中/日/假名/英文）、季节标签或 ID..."
                />
                <select className="kcsa-select" value={waveDate} onChange={(e) => setWaveDate(e.target.value)}>
                  <option value="all">全部上线波次 ({scanData.stats.activeCharacters}位)</option>
                  {scanData.updateWaves.slice(0, 12).map((w, i) => (
                    <option key={w.date} value={w.date}>
                      {w.date} {i === 0 ? '· 最新 ' : ''}({w.count}位)
                    </option>
                  ))}
                </select>
                <select className="kcsa-select" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
                  <option value="latest">按最近实装排序</option>
                  <option value="sortno">按图鉴编号排序</option>
                  <option value="voices">按限定语音数排序</option>
                </select>
                <button
                  className={`kcsa-btn ${layout === 'grid' ? 'kcsa-btn-active' : ''}`}
                  onClick={() => setLayout('grid')}
                >
                  相簿
                </button>
                <button
                  className={`kcsa-btn ${layout === 'compact' ? 'kcsa-btn-active' : ''}`}
                  onClick={() => setLayout('compact')}
                >
                  列表
                </button>
              </div>
              <div className="kcsa-toolbar-row" style={{ justifyContent: 'space-between' }}>
                <div className="kcsa-pills">
                  {SHIP_GROUP_FILTERS.map((gf) => (
                    <button
                      key={gf.id}
                      className={`kcsa-pill ${shipGroup === gf.id ? 'active' : ''}`}
                      onClick={() => setShipGroup(gf.id)}
                    >
                      {gf.label}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  显示 {filtered.length} 位 · 主数据：{scanData.masterSource || '已同步'}
                </span>
              </div>
            </div>

            {/* Gallery */}
            {layout === 'grid' ? (
              <div className="kcsa-grid">
                {filtered.map((c) => {
                  const previewForm = c.forms.find((f) => f.apiId === c.previewFormApiId) || c.forms[0];
                  const cgAsset = getFormCgAsset(previewForm, 'full', false, serverId);
                  const firstVoice = c.primaryVoices[0];
                  const firstVoiceForm = firstVoice
                    ? c.forms.find((f) => f.apiId === firstVoice.formApiId) || previewForm
                    : previewForm;
                  const fvKey = firstVoice ? `${firstVoiceForm.apiId}:${firstVoice.voiceId}` : '';
                  const isPlaying = Boolean(firstVoice && audioState?.key === fvKey && audioState.isPlaying);
                  const isLatest = Boolean(scanData.stats.latestWaveDate && c.latestDate === scanData.stats.latestWaveDate);

                  return (
                    <div key={c.rootId} className="kcsa-card" onClick={() => setSelectedRootId(c.rootId)}>
                      <div className="kcsa-portrait">
                        <img src={cgAsset.url} alt={c.zhName} loading="lazy" />
                        <div className="kcsa-badge-tl">
                          {c.hasSeasonalCg && (
                            <span className="kcsa-tag kcsa-tag-cg">
                              限定立绘{c.cgFormCount > 1 ? `×${c.cgFormCount}` : ''}
                            </span>
                          )}
                          {c.hasSeasonalVoice && (
                            <span className="kcsa-tag kcsa-tag-voice">语音×{c.voiceCount}</span>
                          )}
                        </div>
                        <div className="kcsa-badge-tr">
                          {isLatest && <span className="kcsa-tag kcsa-tag-new">最新</span>}
                          <span className="kcsa-tag kcsa-tag-stype">{c.stypeShort}</span>
                        </div>
                        {firstVoice && (
                          <button
                            className={`kcsa-play-fab ${isPlaying ? 'playing' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePlay(firstVoiceForm, firstVoice.voiceId, `${c.zhName} · ${firstVoice.slotLabel}`);
                            }}
                            title={`快速试听：${firstVoice.slotLabel}`}
                          >
                            {isPlaying ? '❚❚' : '▶'}
                          </button>
                        )}
                      </div>
                      <div className="kcsa-card-body">
                        <div className="kcsa-card-name-row">
                          <span className="kcsa-card-name">{c.zhName}</span>
                          <span className="kcsa-card-date">{c.latestDate}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          {c.jpName !== c.zhName ? `${c.jpName} · ` : ''}
                          {c.stypeName}
                          {c.forms.length > 1 ? ` · ${c.forms.length}形态` : ''}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                          {c.primaryVoices.slice(0, 3).map((v) => (
                            <span key={`${v.voiceId}-${v.liveSize}`} className="kcsa-tag kcsa-tag-soft">
                              {v.slotShort}
                            </span>
                          ))}
                          {c.seasonTags[0] && (
                            <span className="kcsa-tag kcsa-tag-season">{c.seasonTags[0]}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="kcsa-compact-grid">
                {filtered.map((c) => {
                  const previewForm = c.forms.find((f) => f.apiId === c.previewFormApiId) || c.forms[0];
                  const thumb = getFormCgAsset(previewForm, c.hasSeasonalCg ? 'full' : 'card', false, serverId);
                  return (
                    <div key={c.rootId} className="kcsa-compact-row" onClick={() => setSelectedRootId(c.rootId)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <img className="kcsa-compact-thumb" src={thumb.url} alt={c.zhName} loading="lazy" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: '#fff' }}>
                            {c.zhName} <span style={{ fontSize: 11, color: '#64748b' }}>{c.stypeShort}</span>
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{c.seasonTags[0] || c.latestDate}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        {c.hasSeasonalCg && <span className="kcsa-tag kcsa-tag-cg">立绘</span>}
                        {c.hasSeasonalVoice && <span className="kcsa-tag kcsa-tag-voice">语音×{c.voiceCount}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mini audio bar */}
      {audioState && (
        <div className="kcsa-mini-player">
          <button
            className="kcsa-btn kcsa-btn-primary"
            style={{ borderRadius: '50%', width: 30, height: 30, justifyContent: 'center', padding: 0 }}
            onClick={() => {
              const a = audioRef.current;
              if (!a) return;
              if (a.paused) a.play().catch(() => {});
              else a.pause();
            }}
          >
            {audioState.isPlaying ? '❚❚' : '▶'}
          </button>
          <div style={{ minWidth: 140, maxWidth: 230 }}>
            <div style={{ fontSize: 12, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {audioLabel}
            </div>
            <div className="kcsa-progress-track" style={{ marginTop: 4 }}>
              <div className="kcsa-progress-fill" style={{ width: `${Math.round(audioState.progress * 100)}%` }} />
            </div>
          </div>
          <button
            className="kcsa-btn"
            style={{ padding: '2px 7px' }}
            onClick={() => {
              audioRef.current?.pause();
              setAudioState(null);
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Detail modal */}
      {selectedChar && (
        <ShipDetailModal
          character={selectedChar}
          serverId={serverId}
          audioState={audioState}
          onTogglePlay={handleTogglePlay}
          onClose={() => setSelectedRootId(null)}
          onPrev={selectedIndex > 0 ? () => setSelectedRootId(filtered[selectedIndex - 1].rootId) : undefined}
          onNext={
            selectedIndex >= 0 && selectedIndex < filtered.length - 1
              ? () => setSelectedRootId(filtered[selectedIndex + 1].rootId)
              : undefined
          }
        />
      )}

      {/* Shared resource status modal */}
      {showShareModal && (
        <div className="kcsa-modal-backdrop" onClick={() => setShowShareModal(false)}>
          <div className="kcsa-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="kcsa-modal-head">
              <strong style={{ color: '#fff' }}>与 poi / 海色相簿资源共享状态（零重复占用）</strong>
              <button className="kcsa-btn" onClick={() => setShowShareModal(false)}>
                ✕
              </button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
              <div className="kcsa-voice-card">
                <strong style={{ color: '#6ee7b7' }}>1. 游戏立绘与语音缓存（与海色相簿 100% 共用）</strong>
                <div style={{ color: '#cbd5e1', marginTop: 4 }}>
                  路径：<code>{shareInfo.poiCacheDir}</code>
                </div>
                <div style={{ color: '#94a3b8', marginTop: 2 }}>
                  状态：{shareInfo.kancolleCacheExists ? '✅ 已检测到缓存目录，优先直读本地 file:// 及 .hack 魔改文件，不重复下载' : '⏳ 未发现本地缓存文件，将按需直连游戏服务器，绝不重复写盘'}
                </div>
              </div>
              <div className="kcsa-voice-card">
                <strong style={{ color: '#7dd3fc' }}>2. 游戏主数据 (start2)</strong>
                <div style={{ color: '#cbd5e1', marginTop: 4 }}>当前来源：{shareInfo.masterSource}</div>
              </div>
              <div className="kcsa-voice-card">
                <strong style={{ color: '#fcd34d' }}>3. 字幕库与海色相簿联动</strong>
                <div style={{ color: '#cbd5e1', marginTop: 4 }}>
                  字幕库：{shareInfo.subtitleShared ? '✅ ' : 'ℹ '}{shareInfo.subtitleSource}
                </div>
                <div style={{ color: '#cbd5e1', marginTop: 4 }}>
                  海色相簿 IPC：{shareInfo.navyAlbumIpc ? '✅ 已检测到海色相簿，详情页支持一键跳转' : '未检测到海色相簿运行（独立可用）'}
                </div>
              </div>
              <div className="kcsa-voice-card">
                <strong style={{ color: '#e2e8f0' }}>4. 本插件自身轻量缓存占用</strong>
                <div style={{ color: '#94a3b8', marginTop: 4 }}>
                  仅保存紧凑 JSON 指纹索引（无任何 PNG/MP3 副本）：<strong style={{ color: '#6ee7b7' }}>{shareInfo.ownDiskKB} KB</strong>
                  <br />
                  目录：<code>{shareInfo.ownCacheDir}</code>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
