import { useEffect, useState } from 'react';
import {
  Columns2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ShipFormData } from '../types';
import {
  resolveBaseCgUrl,
  resolveCgUrl,
  type RuntimeMode,
} from '../lib/assetResolver';

type ViewMode = 'live' | 'live_dmg' | 'compare' | 'compare_dmg' | 'base';
type CanvasBg = 'naval' | 'checker' | 'light';

interface CgViewerProps {
  form: ShipFormData;
  serverId: string;
  runtimeMode: RuntimeMode;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '-';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function CgViewer({ form, serverId, runtimeMode }: CgViewerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('live');
  const [canvasBg, setCanvasBg] = useState<CanvasBg>('naval');
  const [zoom, setZoom] = useState(1);
  const [splitPos, setSplitPos] = useState(50);
  const [compareStyle, setCompareStyle] = useState<'side' | 'slider'>('side');
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setViewMode('live');
    setZoom(1);
    setImgLoaded(false);
  }, [form.apiId]);

  const liveFullUrl = resolveCgUrl(runtimeMode, form, 'full', serverId);
  const liveDmgUrl = resolveCgUrl(runtimeMode, form, 'full_dmg', serverId);
  const baseFullUrl = resolveBaseCgUrl(runtimeMode, form.baseCgFile, form.baseCgUrl);
  const baseDmgUrl = resolveBaseCgUrl(runtimeMode, form.baseCgDmgFile, form.baseCgDmgUrl);

  const currentDownloadUrl =
    viewMode === 'live_dmg'
      ? resolveCgUrl(runtimeMode, form, 'full_dmg', serverId, `${form.zhName}_限定中破.png`)
      : resolveCgUrl(
          runtimeMode,
          form,
          'full',
          serverId,
          `${form.zhName}_${form.hasSeasonalCg ? '限定立绘' : '立绘'}.png`,
        );

  const bgClass =
    canvasBg === 'checker'
      ? 'checker-bg'
      : canvasBg === 'light'
        ? 'bg-slate-200'
        : 'naval-grid-bg';

  const isCompare = viewMode === 'compare' || viewMode === 'compare_dmg';
  const compareLive = viewMode === 'compare_dmg' ? liveDmgUrl : liveFullUrl;
  const compareBase = viewMode === 'compare_dmg' ? (baseDmgUrl || baseFullUrl) : baseFullUrl;

  const singleSrc =
    viewMode === 'live'
      ? liveFullUrl
      : viewMode === 'live_dmg'
        ? liveDmgUrl
        : baseFullUrl || liveFullUrl;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => { setViewMode('live'); setImgLoaded(false); }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              viewMode === 'live'
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {form.hasSeasonalCg ? '限定通常' : '当前通常'}
          </button>

          <button
            onClick={() => { setViewMode('live_dmg'); setImgLoaded(false); }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              viewMode === 'live_dmg'
                ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {form.hasSeasonalCg ? '限定中破' : '当前中破'}
          </button>

          {form.hasSeasonalCg && baseFullUrl && (
            <>
              <button
                onClick={() => setViewMode('compare')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  viewMode === 'compare'
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                    : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                对比常驻
              </button>
              <button
                onClick={() => setViewMode('compare_dmg')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  viewMode === 'compare_dmg'
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                    : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                中破对比
              </button>
              <button
                onClick={() => { setViewMode('base'); setImgLoaded(false); }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  viewMode === 'base'
                    ? 'bg-slate-600/40 text-white ring-1 ring-slate-400/40'
                    : 'bg-slate-800/70 text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                常驻原图
              </button>
            </>
          )}
        </div>

        {/* Right tools: Background & Zoom & Download */}
        <div className="flex items-center gap-1.5">
          {isCompare && (
            <button
              onClick={() => setCompareStyle((s) => (s === 'side' ? 'slider' : 'side'))}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-700 hover:text-white"
              title="切换并排/滑块对比"
            >
              <Layers className="h-3.5 w-3.5" />
              {compareStyle === 'side' ? '切至滑块' : '切至并排'}
            </button>
          )}

          <div className="flex items-center overflow-hidden rounded-lg border border-slate-700/70 bg-slate-900/80">
            {(['naval', 'checker', 'light'] as CanvasBg[]).map((bg) => (
              <button
                key={bg}
                onClick={() => setCanvasBg(bg)}
                title={bg === 'naval' ? '深海底色' : bg === 'checker' ? '透明网格' : '浅色底'}
                className={`h-6 w-6 text-[10px] transition ${
                  canvasBg === bg ? 'bg-sky-500/30 text-sky-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {bg === 'naval' ? '深' : bg === 'checker' ? '格' : '浅'}
              </button>
            ))}
          </div>

          {!isCompare && (
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-700/70 bg-slate-900/80 px-1">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="p-1 text-slate-400 hover:text-white"
                title="缩小"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[38px] text-center text-[11px] tabular-nums text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="p-1 text-slate-400 hover:text-white"
                title="放大"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              {zoom !== 1 && (
                <button
                  onClick={() => setZoom(1)}
                  className="p-1 text-slate-400 hover:text-white"
                  title="重置缩放"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <a
            href={currentDownloadUrl}
            target={runtimeMode === 'static' ? '_blank' : undefined}
            rel={runtimeMode === 'static' ? 'noreferrer' : undefined}
            download={runtimeMode === 'server' ? true : undefined}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/25"
            title={runtimeMode === 'static' ? '打开原图 PNG（可右键保存）' : '下载当前游戏原图 PNG'}
          >
            <Download className="h-3.5 w-3.5" />
            {runtimeMode === 'static' ? '原图' : '下载'}
          </a>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div className={`relative min-h-[300px] flex-1 overflow-auto lg:min-h-0 ${bgClass}`}>
        {!form.hasSeasonalCg && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-slate-900/80 px-3 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700/80 backdrop-blur">
            该形态当前为常驻立绘（实装限定语音）
          </div>
        )}

        {isCompare && compareBase ? (
          compareStyle === 'side' ? (
            <div className="grid h-full min-h-0 grid-cols-2 divide-x divide-slate-700/60">
              <div className="relative flex min-h-0 items-center justify-center overflow-hidden p-4">
                <span className="absolute top-3 left-3 z-10 rounded-md bg-amber-500/90 px-2 py-0.5 text-[11px] font-semibold text-slate-950 shadow">
                  当前实装 · 期间限定
                </span>
                <img
                  src={compareLive}
                  alt={`${form.zhName} 限定立绘`}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.55)]"
                />
              </div>
              <div className="relative flex min-h-0 items-center justify-center overflow-hidden p-4">
                <span className="absolute top-3 right-3 z-10 rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-200 ring-1 ring-slate-600">
                  常驻立绘基准
                </span>
                <img
                  src={compareBase}
                  alt={`${form.zhName} 常驻立绘`}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain opacity-95 drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
                />
              </div>
            </div>
          ) : (
            <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center p-4">
              <div className="relative flex min-h-0 w-full max-w-[520px] flex-1 items-center justify-center overflow-hidden">
                <img
                  src={compareBase}
                  alt={`${form.zhName} 常驻立绘`}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain select-none"
                />
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={compareLive}
                    alt={`${form.zhName} 限定立绘`}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain select-none"
                  />
                </div>
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                  style={{ left: `${splitPos}%` }}
                />
                <span className="absolute top-2 left-2 rounded bg-amber-500/90 px-2 py-0.5 text-[11px] font-semibold text-slate-950">
                  左侧：期间限定
                </span>
                <span className="absolute top-2 right-2 rounded bg-slate-900/85 px-2 py-0.5 text-[11px] text-slate-200 ring-1 ring-slate-700">
                  右侧：常驻立绘
                </span>
              </div>
              <div className="mt-3 flex w-full max-w-[360px] shrink-0 items-center gap-3 rounded-full bg-slate-900/80 px-4 py-1.5 ring-1 ring-slate-700/80">
                <span className="text-[11px] text-amber-300">限定</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  className="flex-1 accent-amber-400"
                />
                <span className="text-[11px] text-slate-300">常驻</span>
              </div>
            </div>
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4">
            {!imgLoaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400/30 border-t-sky-400" />
              </div>
            )}
            <img
              key={singleSrc}
              src={singleSrc}
              alt={`${form.zhName} 立绘`}
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgLoaded(true)}
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className={`max-h-full max-w-full object-contain transition-transform duration-150 drop-shadow-[0_16px_36px_rgba(0,0,0,0.65)] ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        )}
      </div>

      {/* Technical metadata strip */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/95 px-4 py-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>ID #{form.apiId}</span>
          {form.wikiId && <span>图鉴号 No.{form.wikiId}</span>}
          {form.seasonalCg ? (
            <>
              <span className="text-amber-300/90">
                实装更新：{form.seasonalCg.lastModifiedDate || '未知'}
              </span>
              <span>
                体积：{formatBytes(form.seasonalCg.liveSize)} (常驻 {formatBytes(form.seasonalCg.baseSize)})
              </span>
              <span className="text-emerald-300/90">
                视觉差异：
                {form.seasonalCg.dimChanged
                  ? '画布尺寸变化'
                  : `${(form.seasonalCg.diffRatio * 100).toFixed(1)}%`}
              </span>
            </>
          ) : (
            <span>常驻立绘（未替换）</span>
          )}
        </div>
        <a
          href={singleSrc}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
        >
          新窗口看原图
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
