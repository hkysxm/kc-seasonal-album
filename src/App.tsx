import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Calendar,
  Cloud,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { ShipCard } from './components/ShipCard';
import { ShipDetailModal } from './components/ShipDetailModal';
import type { ActiveAudioState } from './components/VoicePanel';
import {
  DEFAULT_GAME_SERVERS,
  DEFAULT_SHIP_GROUP_FILTERS,
  DEFAULT_STANDARD_VOICE_SLOTS,
  resolveVoiceUrl,
  type RuntimeMode,
} from './lib/assetResolver';
import type {
  CharacterData,
  GameServer,
  ScanProgress,
  ScanResult,
  ShipFormData,
  ShipGroupFilter,
  StandardVoiceSlot,
} from './types';

type ContentFilter = 'all' | 'cg' | 'voice' | 'both';
type SortMode = 'latest' | 'sortno' | 'voices';

export default function App() {
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>(
    import.meta.env.VITE_STATIC_MODE === 'true' ? 'static' : 'server',
  );
  const [scanProtected, setScanProtected] = useState(false);
  const [servers, setServers] = useState<GameServer[]>(DEFAULT_GAME_SERVERS);
  const [serverId, setServerId] = useState('w01y');
  const [shipGroupFilters, setShipGroupFilters] = useState<ShipGroupFilter[]>(
    DEFAULT_SHIP_GROUP_FILTERS,
  );
  const [standardSlots, setStandardSlots] = useState<StandardVoiceSlot[]>(
    DEFAULT_STANDARD_VOICE_SLOTS,
  );

  const [scanData, setScanData] = useState<ScanResult | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Filters & view state
  const [contentFilter, setContentFilter] = useState<ContentFilter>('all');
  const [shipGroup, setShipGroup] = useState('all');
  const [waveDate, setWaveDate] = useState('all');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('latest');
  const [viewLayout, setViewLayout] = useState<'grid' | 'compact'>('grid');

  const [selectedRootId, setSelectedRootId] = useState<number | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Shared Audio Player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioState, setAudioState] = useState<ActiveAudioState | null>(null);
  const [audioLabel, setAudioLabel] = useState('');

  const loadStaticSnapshot = useCallback(async (bustCache = false) => {
    const url = bustCache ? `./data/scan-result.json?t=${Date.now()}` : './data/scan-result.json';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: ScanResult = await res.json();
    setScanData(data);
    const matchedServer = DEFAULT_GAME_SERVERS.find((s) => s.host === data.serverHost);
    if (matchedServer) setServerId(matchedServer.id);
    return data;
  }, []);

  // Auto-detect Server Mode vs Static Hosting Mode (GitHub Pages / Cloudflare Pages)
  useEffect(() => {
    let cancelled = false;

    async function init() {
      const forceStatic = import.meta.env.VITE_STATIC_MODE === 'true';
      if (!forceStatic) {
        try {
          const [cfgRes, statusRes] = await Promise.all([
            fetch('/api/config'),
            fetch('/api/scan/status'),
          ]);
          const cfgCt = cfgRes.headers.get('content-type') || '';
          const statusCt = statusRes.headers.get('content-type') || '';
          if (
            cfgRes.ok &&
            statusRes.ok &&
            cfgCt.includes('application/json') &&
            statusCt.includes('application/json')
          ) {
            const [cfg, status] = await Promise.all([cfgRes.json(), statusRes.json()]);
            if (cancelled) return;
            setRuntimeMode('server');
            setServers(cfg.servers || DEFAULT_GAME_SERVERS);
            setShipGroupFilters(cfg.shipGroupFilters || DEFAULT_SHIP_GROUP_FILTERS);
            setStandardSlots(cfg.standardVoiceSlots || DEFAULT_STANDARD_VOICE_SLOTS);
            setScanProtected(Boolean(cfg.scanProtected));
            if (status.data) {
              setScanData(status.data);
              const matchedServer = (cfg.servers || DEFAULT_GAME_SERVERS).find(
                (s: GameServer) => s.host === status.data.serverHost,
              );
              if (matchedServer) setServerId(matchedServer.id);
            }
            if (status.scanning) {
              startScan(false, false);
            }
            return;
          }
        } catch {
          // Fall through to static snapshot mode
        }
      }

      // Static mode (GitHub Pages / Cloudflare Workers Static Assets / Cloudflare Pages)
      if (cancelled) return;
      setRuntimeMode('static');
      try {
        await loadStaticSnapshot(false);
      } catch (err) {
        if (!cancelled) {
          setScanError(
            `未检测到后端服务，且加载静态快照 ./data/scan-result.json 失败 (${err instanceof Error ? err.message : String(err)})。请先运行 npm run build:static 生成静态数据。`,
          );
        }
      }
    }

    init().finally(() => {
      if (!cancelled) setLoadingInit(false);
    });

    return () => {
      cancelled = true;
    };
  }, [loadStaticSnapshot]);

  // Setup shared HTMLAudioElement listeners
  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setAudioState((prev) =>
        prev
          ? {
              ...prev,
              currentTime: audio.currentTime,
              duration: audio.duration || 0,
              progress: audio.duration ? audio.currentTime / audio.duration : 0,
            }
          : null,
      );
    };
    const onEnded = () => {
      setAudioState((prev) => (prev ? { ...prev, isPlaying: false, progress: 1 } : null));
    };
    const onPause = () => {
      setAudioState((prev) => (prev ? { ...prev, isPlaying: false } : null));
    };
    const onPlay = () => {
      setAudioState((prev) => (prev ? { ...prev, isPlaying: true } : null));
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, []);

  const handleTogglePlay = useCallback(
    (form: ShipFormData, voiceId: number, label: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      const key = `${form.apiId}:${voiceId}`;
      if (audioState?.key === key) {
        if (audio.paused) {
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
        return;
      }
      const url = resolveVoiceUrl(runtimeMode, form, voiceId, serverId);
      audio.src = url;
      setAudioLabel(label);
      setAudioState({
        key,
        isPlaying: true,
        progress: 0,
        currentTime: 0,
        duration: 0,
      });
      audio.play().catch((err) => {
        console.warn('Audio play error:', err);
        setAudioState((prev) => (prev ? { ...prev, isPlaying: false } : null));
      });
    },
    [audioState?.key, runtimeMode, serverId],
  );

  const startScan = useCallback(
    (forceMetadata = false, useCurrentServer = true) => {
      if (runtimeMode === 'static') {
        setScanning(true);
        setScanError(null);
        loadStaticSnapshot(true)
          .catch((e) => setScanError(`刷新静态快照失败：${e instanceof Error ? e.message : String(e)}`))
          .finally(() => setScanning(false));
        return;
      }

      let token = '';
      if (scanProtected) {
        const saved = sessionStorage.getItem('kcsa_scan_token') || '';
        const input = window.prompt('此服务器已开启扫描保护，请输入管理口令 (SCAN_SECRET)：', saved);
        if (!input) return;
        token = input.trim();
        sessionStorage.setItem('kcsa_scan_token', token);
      }

      setScanning(true);
      setScanError(null);
      setProgress({
        stage: 'init',
        message: '正在连接舰队资源服务器与百科基准库...',
        current: 0,
        total: 1,
      });

      const params = new URLSearchParams();
      if (useCurrentServer) params.set('server', serverId);
      if (forceMetadata) params.set('force', '1');
      if (token) params.set('token', token);
      const es = new EventSource(`/api/scan/stream?${params.toString()}`);

      es.addEventListener('progress', (e) => {
        try {
          setProgress(JSON.parse((e as MessageEvent).data));
        } catch {
          // ignore
        }
      });

      es.addEventListener('result', (e) => {
        try {
          const res: ScanResult = JSON.parse((e as MessageEvent).data);
          setScanData(res);
          setWaveDate('all');
        } finally {
          setScanning(false);
          setProgress(null);
          es.close();
        }
      });

      es.addEventListener('scan-error', (e) => {
        try {
          const err = JSON.parse((e as MessageEvent).data);
          setScanError(err.message || '扫描失败');
        } catch {
          setScanError('扫描过程中发生错误');
        }
        setScanning(false);
        es.close();
      });

      es.onerror = () => {
        if (scanProtected) {
          setScanError('连接扫描流失败，请检查管理口令 (SCAN_SECRET) 是否正确');
        }
        setScanning(false);
        es.close();
      };
    },
    [loadStaticSnapshot, runtimeMode, scanProtected, serverId],
  );

  // Filtered & sorted character list
  const filteredCharacters = useMemo(() => {
    if (!scanData) return [];
    const q = query.trim().toLowerCase();

    const list = scanData.characters.filter((c) => {
      if (contentFilter === 'cg' && !c.hasSeasonalCg) return false;
      if (contentFilter === 'voice' && !c.hasSeasonalVoice) return false;
      if (contentFilter === 'both' && !(c.hasSeasonalCg && c.hasSeasonalVoice)) return false;

      if (shipGroup !== 'all' && c.stypeGroup !== shipGroup) return false;

      if (waveDate !== 'all') {
        const matchCgWave = c.forms.some((f) => f.seasonalCg?.lastModifiedDate === waveDate);
        const matchVoiceWave = c.primaryVoices.some((v) => v.lastModifiedDate === waveDate);
        if (contentFilter === 'cg' && !matchCgWave) return false;
        else if (contentFilter === 'voice' && !matchVoiceWave) return false;
        else if (!matchCgWave && !matchVoiceWave) return false;
      }

      if (q) {
        const hay = [
          c.zhName,
          c.jpName,
          c.yomi,
          c.enName,
          c.stypeName,
          String(c.rootId),
          ...c.forms.map((f) => `${f.zhName} ${f.jpName} ${f.enName} ${f.apiId}`),
          ...c.seasonTags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    if (sortMode === 'sortno') {
      sorted.sort((a, b) => a.sortNo - b.sortNo);
    } else if (sortMode === 'voices') {
      sorted.sort((a, b) => b.voiceCount - a.voiceCount || a.sortNo - b.sortNo);
    } else {
      sorted.sort((a, b) => {
        const dA =
          contentFilter === 'cg'
            ? a.latestCgDate
            : contentFilter === 'voice'
              ? a.latestVoiceDate
              : a.latestDate;
        const dB =
          contentFilter === 'cg'
            ? b.latestCgDate
            : contentFilter === 'voice'
              ? b.latestVoiceDate
              : b.latestDate;
        if (dA !== dB) return dB.localeCompare(dA);
        const scoreA = (a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0);
        const scoreB = (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0);
        if (scoreA !== scoreB) return scoreB - scoreA;
        return a.sortNo - b.sortNo;
      });
    }
    return sorted;
  }, [scanData, contentFilter, shipGroup, waveDate, query, sortMode]);

  const selectedIndex = useMemo(() => {
    if (selectedRootId === null) return -1;
    return filteredCharacters.findIndex((c) => c.rootId === selectedRootId);
  }, [filteredCharacters, selectedRootId]);

  const selectedCharacter: CharacterData | null =
    selectedIndex >= 0
      ? filteredCharacters[selectedIndex]
      : scanData?.characters.find((c) => c.rootId === selectedRootId) || null;

  const progressPct = useMemo(() => {
    if (!progress) return 0;
    const stageWeights: Record<string, [number, number]> = {
      init: [0, 5],
      metadata: [5, 18],
      'metadata-voices': [10, 28],
      'cg-head': [28, 52],
      'cg-pixel': [52, 68],
      'voice-head': [68, 90],
      'enrich-quotes': [90, 99],
      done: [100, 100],
    };
    const [start, end] = stageWeights[progress.stage] || [10, 90];
    const frac = progress.total > 0 ? Math.min(1, progress.current / progress.total) : 0;
    return Math.round(start + (end - start) * frac);
  }, [progress]);

  const scannedTimeText = scanData?.scannedAt
    ? new Date(scanData.scannedAt).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="min-h-screen pb-24">
      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080f1d]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400/25 via-cyan-500/20 to-amber-400/20 ring-1 ring-sky-400/40 shadow-inner">
              <Anchor className="h-5 w-5 text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  海色限定图鉴
                </h1>
                <span className="hidden rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/30 sm:inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  自动剔除下线立绘
                </span>
                {runtimeMode === 'static' && (
                  <span
                    className="hidden rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30 md:inline-flex items-center gap-1"
                    title="静态托管模式：立绘与语音直连游戏服务器，数据由定时任务预构建"
                  >
                    <Cloud className="h-3 w-3" />
                    静态托管模式
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                独立舰队Collection 期间限定立绘 & 语音实时监测相簿
              </p>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Server Selector */}
            {servers.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-300">
                <Server className="h-3.5 w-3.5 text-slate-500" />
                <select
                  value={serverId}
                  onChange={(e) => setServerId(e.target.value)}
                  disabled={scanning}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  title="选择舰C资源服务器"
                >
                  {servers.map((s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Help button */}
            <button
              onClick={() => setShowHelp(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
              title="检测原理说明"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">原理</span>
            </button>

            {/* Sync Button */}
            <button
              onClick={() => startScan(true, true)}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              title={
                runtimeMode === 'static'
                  ? '重新拉取最新发布的静态快照（如需全舰扫描请触发 GitHub Actions 或在自建服务器运行）'
                  : '重新向舰C游戏服务器执行全舰队实时扫描'
              }
            >
              {scanProtected && runtimeMode === 'server' && <Lock className="h-3 w-3" />}
              <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              {scanning
                ? runtimeMode === 'static'
                  ? '刷新快照中...'
                  : '扫描实装中...'
                : runtimeMode === 'static'
                  ? '刷新快照'
                  : '同步最新实装'}
            </button>
          </div>
        </div>

        {/* Live Scan Progress Bar */}
        {scanning && progress && (
          <div className="border-t border-sky-500/20 bg-sky-950/30 px-4 py-2.5 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-sky-200">{progress.message}</span>
                <span className="tabular-nums font-semibold text-sky-300">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        {scanError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            <span>{scanError}</span>
            <button onClick={() => setScanError(null)} className="text-rose-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* First-time Empty State */}
        {!loadingInit && !scanData && !scanning && (
          <div className="mx-auto my-16 max-w-xl rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 ring-1 ring-sky-400/35">
              <Sparkles className="h-7 w-7 text-sky-300" />
            </div>
            <h2 className="text-xl font-bold text-white">欢迎使用海色限定图鉴</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
              点击下方按钮开始首次全舰队实时扫描。系统会直接比对游戏资源服务器与常驻基准库，
              <strong className="text-slate-200">自动排除已下线回归常驻的立绘与语音</strong>
              ，精准列出当前正在实装中的全部期间限定内容。
            </p>
            <button
              onClick={() => startScan(false, true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:brightness-110"
            >
              <RefreshCw className="h-4 w-4" />
              开始扫描当前限定实装
            </button>
            <p className="mt-3 text-xs text-slate-500">
              首次扫描需构建常驻基准缓存（约 30~60 秒），后续缓存秒开、刷新更快
            </p>
          </div>
        )}

        {scanData && (
          <>
            {/* Stats Overview Row */}
            <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <button
                onClick={() => setContentFilter('all')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  contentFilter === 'all'
                    ? 'border-sky-400/50 bg-sky-950/35 shadow-[0_0_24px_rgba(56,189,248,0.12)]'
                    : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div>
                  <p className="text-xs text-slate-400">当前期间限定舰娘</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                    {scanData.stats.activeCharacters}
                    <span className="ml-1 text-xs font-normal text-slate-400">位</span>
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800/80 text-sky-300">
                  <Sparkles className="h-5 w-5" />
                </div>
              </button>

              <button
                onClick={() => setContentFilter('cg')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  contentFilter === 'cg'
                    ? 'border-amber-400/55 bg-amber-950/25 shadow-[0_0_24px_rgba(245,158,11,0.12)]'
                    : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div>
                  <p className="text-xs text-slate-400">实装期间限定立绘</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
                    {scanData.stats.cgCharacters}
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      位 ({scanData.stats.cgForms}形态)
                    </span>
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                  <ImageIcon className="h-5 w-5" />
                </div>
              </button>

              <button
                onClick={() => setContentFilter('voice')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  contentFilter === 'voice'
                    ? 'border-sky-400/55 bg-sky-950/30 shadow-[0_0_24px_rgba(56,189,248,0.12)]'
                    : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div>
                  <p className="text-xs text-slate-400">实装期间限定语音</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-sky-300">
                    {scanData.stats.voiceCharacters}
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      位 ({scanData.stats.uniqueVoices}条)
                    </span>
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                  <Volume2 className="h-5 w-5" />
                </div>
              </button>

              <button
                onClick={() => setContentFilter('both')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  contentFilter === 'both'
                    ? 'border-rose-400/50 bg-rose-950/25 shadow-[0_0_24px_rgba(244,63,94,0.12)]'
                    : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div>
                  <p className="text-xs text-slate-400">立绘 + 语音双限定</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-rose-300">
                    {scanData.stats.bothCharacters}
                    <span className="ml-1 text-xs font-normal text-slate-400">位</span>
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </button>
            </section>

            {/* Filter & Search Toolbar */}
            <section className="mb-5 space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/55 p-3.5 backdrop-blur">
              {/* Row 1: Search + Wave Date + Sort + Layout */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索舰娘名（中/日/假名/英文）、季节标签或 ID..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-950/75 py-2 pr-8 pl-9 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500/60 focus:outline-none"
                  />
                  {query && (
                    <button
                      onClick={() => setQuery('')}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Wave Date Selector */}
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-amber-400" />
                  <select
                    value={waveDate}
                    onChange={(e) => setWaveDate(e.target.value)}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">
                      全部上线波次 ({scanData.stats.activeCharacters}位)
                    </option>
                    {scanData.updateWaves.slice(0, 12).map((w, idx) => (
                      <option key={w.date} value={w.date} className="bg-slate-900">
                        {w.date} {idx === 0 ? '· 最新维护 ' : ''}({w.count}位)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sort Selector */}
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs text-slate-200 focus:border-sky-500/60 focus:outline-none"
                >
                  <option value="latest" className="bg-slate-900">
                    按最近实装排序
                  </option>
                  <option value="sortno" className="bg-slate-900">
                    按图鉴编号排序
                  </option>
                  <option value="voices" className="bg-slate-900">
                    按限定语音数排序
                  </option>
                </select>

                {/* View Layout Switcher */}
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950/75 p-0.5">
                  <button
                    onClick={() => setViewLayout('grid')}
                    className={`rounded-lg p-1.5 transition ${
                      viewLayout === 'grid'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                    title="相簿卡片视图"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setViewLayout('compact')}
                    className={`rounded-lg p-1.5 transition ${
                      viewLayout === 'compact'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                    title="紧凑列表视图"
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Row 2: Ship Type Filter Pills + Metadata Status */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {shipGroupFilters.map((gf) => (
                    <button
                      key={gf.id}
                      onClick={() => setShipGroup(gf.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        shipGroup === gf.id
                          ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                          : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {gf.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span>
                    当前显示 <strong className="text-slate-200">{filteredCharacters.length}</strong> 位
                  </span>
                  {scannedTimeText && <span>上次同步：{scannedTimeText}</span>}
                </div>
              </div>
            </section>

            {/* Gallery Grid / Compact List */}
            {filteredCharacters.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center">
                <p className="text-sm text-slate-400">当前筛选条件下没有匹配的期间限定舰娘</p>
                <button
                  onClick={() => {
                    setContentFilter('all');
                    setShipGroup('all');
                    setWaveDate('all');
                    setQuery('');
                  }}
                  className="mt-3 rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs text-sky-300 hover:bg-slate-700"
                >
                  重置全部筛选条件
                </button>
              </div>
            ) : viewLayout === 'grid' ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {filteredCharacters.map((c) => (
                  <ShipCard
                    key={c.rootId}
                    character={c}
                    serverId={serverId}
                    runtimeMode={runtimeMode}
                    latestWaveDate={scanData.stats.latestWaveDate}
                    viewLayout="grid"
                    audioState={audioState}
                    onTogglePlay={handleTogglePlay}
                    onOpen={() => setSelectedRootId(c.rootId)}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {filteredCharacters.map((c) => (
                  <ShipCard
                    key={c.rootId}
                    character={c}
                    serverId={serverId}
                    runtimeMode={runtimeMode}
                    latestWaveDate={scanData.stats.latestWaveDate}
                    viewLayout="compact"
                    audioState={audioState}
                    onTogglePlay={handleTogglePlay}
                    onOpen={() => setSelectedRootId(c.rootId)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Floating Mini Audio Player Bar */}
      {audioState && (
        <div className="fixed right-4 bottom-4 z-40 flex items-center gap-3 rounded-2xl border border-sky-500/40 bg-slate-950/92 px-4 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl">
          <button
            onClick={() => {
              const a = audioRef.current;
              if (!a) return;
              if (a.paused) a.play().catch(() => {});
              else a.pause();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-400 text-slate-950 transition hover:brightness-110"
          >
            {audioState.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5 fill-current" />
            )}
          </button>
          <div className="min-w-[140px] max-w-[240px]">
            <div className="flex items-center gap-2">
              {audioState.isPlaying && (
                <div className="flex h-3 items-end gap-0.5">
                  <span className="animate-eq-1 h-full w-0.5 rounded-full bg-sky-400" />
                  <span className="animate-eq-2 h-full w-0.5 rounded-full bg-cyan-300" />
                  <span className="animate-eq-3 h-full w-0.5 rounded-full bg-amber-300" />
                </div>
              )}
              <p className="truncate text-xs font-medium text-white">{audioLabel}</p>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.round(audioState.progress * 100)}%` }}
              />
            </div>
          </div>
          <button
            onClick={() => {
              audioRef.current?.pause();
              setAudioState(null);
            }}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
            title="关闭播放器"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Ship Detail Modal */}
      {selectedCharacter && (
        <ShipDetailModal
          character={selectedCharacter}
          serverId={serverId}
          runtimeMode={runtimeMode}
          standardSlots={standardSlots}
          audioState={audioState}
          onTogglePlay={handleTogglePlay}
          onClose={() => setSelectedRootId(null)}
          onPrev={
            selectedIndex > 0
              ? () => setSelectedRootId(filteredCharacters[selectedIndex - 1].rootId)
              : undefined
          }
          onNext={
            selectedIndex >= 0 && selectedIndex < filteredCharacters.length - 1
              ? () => setSelectedRootId(filteredCharacters[selectedIndex + 1].rootId)
              : undefined
          }
        />
      )}

      {/* Detection Principle Info Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0d1629] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                为什么不会误报“已下线”的限定立绘？
              </h3>
              <button
                onClick={() => setShowHelp(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="font-semibold text-rose-300">传统海色相簿的问题</p>
                <p className="mt-1 text-slate-400">
                  海色相簿仅对比维护前后 <code className="text-slate-200">start2</code> 中的立绘版本号{' '}
                  <code className="text-slate-200">api_version[0]</code>
                  。当某舰娘的限定立绘<strong>下线并恢复常驻</strong>时，版本号同样会递增，导致大量下线舰娘混在更新列表中；同时上一期仍在实装中的限定立绘也不会显示。
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3">
                <p className="font-semibold text-emerald-300">本工具的双阶段精准基准比对</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-300">
                  <li>
                    <strong>限定立绘检测</strong>：直接向游戏资源服务器检测全舰娘实时立绘，先与常驻基准库（yksk）做体积初筛，再对差异项做{' '}
                    <strong>64×64 像素级视觉比对</strong>（自动排除下线回归常驻和 PNG 重压缩误报）。
                  </li>
                  <li>
                    <strong>限定语音检测</strong>：扫描全舰娘的秘书舰 1/2/3、放置、补给、婚后母港等槽位，与常驻语音基准（KCWiki）比对，并自动匹配历史季节台词与中日文翻译；最新实装尚未有翻译的新语音亦可直接点击试听游戏实时原声。
                  </li>
                  <li>
                    <strong>按舰娘聚合展示</strong>：自动解析 <code className="text-slate-200">api_aftershipid</code> 改造链，将无印/改/改二聚合展示，点击卡片即可在详情中切换任意改造形态与“限定 vs 常驻”对比视图。
                  </li>
                </ul>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowHelp(false)}
                className="rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-110"
              >
                知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
