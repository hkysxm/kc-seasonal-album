import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
  Volume2,
  X,
} from 'lucide-react';
import type { CharacterData, ShipFormData, StandardVoiceSlot } from '../types';
import type { RuntimeMode } from '../lib/assetResolver';
import { CgViewer } from './CgViewer';
import { type ActiveAudioState, VoicePanel } from './VoicePanel';

interface ShipDetailModalProps {
  character: CharacterData;
  serverId: string;
  runtimeMode: RuntimeMode;
  standardSlots: StandardVoiceSlot[];
  audioState: ActiveAudioState | null;
  onTogglePlay: (form: ShipFormData, voiceId: number, label: string) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

export function ShipDetailModal({
  character,
  serverId,
  runtimeMode,
  standardSlots,
  audioState,
  onTogglePlay,
  onClose,
  onPrev,
  onNext,
}: ShipDetailModalProps) {
  const [selectedFormId, setSelectedFormId] = useState<number>(character.previewFormApiId);

  useEffect(() => {
    setSelectedFormId(character.previewFormApiId);
  }, [character.rootId, character.previewFormApiId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && onPrev) onPrev();
      else if (e.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext]);

  const currentForm =
    character.forms.find((f) => f.apiId === selectedFormId) || character.forms[0];

  const jpWikiUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(character.jpName)}`;
  const kcwikiUrl = `https://zh.kcwiki.cn/wiki/${encodeURIComponent(character.zhName)}`;
  const enWikiUrl = `https://en.kancollewiki.net/${encodeURIComponent(character.enName.replace(/ /g, '_'))}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-md sm:p-4 lg:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex h-[90vh] max-h-[840px] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0b1324] shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-bold tracking-wide text-sky-300 ring-1 ring-sky-500/30">
              {currentForm.stypeName}
            </span>
            <div>
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-lg font-bold text-white">{character.zhName}</h2>
                {character.jpName !== character.zhName && (
                  <span className="text-sm text-slate-400">{character.jpName}</span>
                )}
                <span className="hidden text-xs text-slate-500 sm:inline">{character.enName}</span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                {character.hasSeasonalCg && (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <ImageIcon className="h-3 w-3" />
                    {character.cgFormCount} 个形态实装限定立绘
                  </span>
                )}
                {character.hasSeasonalVoice && (
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <Volume2 className="h-3 w-3" />
                    {character.voiceCount} 条期间限定语音
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={jpWikiUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:border-amber-400/60 hover:bg-amber-500/20 sm:inline-flex"
              title="在日Wiki (wikiwiki.jp) 查看最新情报"
            >
              日Wiki
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={kcwikiUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/60 px-2.5 py-1.5 text-xs text-slate-300 hover:border-sky-500/50 hover:text-sky-200 md:inline-flex"
            >
              KCWiki
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={enWikiUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/60 px-2.5 py-1.5 text-xs text-slate-300 hover:border-sky-500/50 hover:text-sky-200 lg:inline-flex"
            >
              EN Wiki
              <ExternalLink className="h-3 w-3" />
            </a>

            <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
              {onPrev && (
                <button
                  onClick={onPrev}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title="上一位舰娘 (←)"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {onNext && (
                <button
                  onClick={onNext}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title="下一位舰娘 (→)"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                title="关闭 (ESC)"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Remodel Form Switcher Strip */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-950/60 px-5 py-2">
          <span className="mr-1 shrink-0 text-[11px] font-medium text-slate-500">改造形态：</span>
          {character.forms.map((f) => {
            const active = f.apiId === currentForm.apiId;
            return (
              <button
                key={f.apiId}
                onClick={() => setSelectedFormId(f.apiId)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-sky-500/20 text-white ring-1 ring-sky-400/50'
                    : 'bg-slate-900/80 text-slate-400 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <span>{f.zhName}</span>
                {f.hasSeasonalCg && (
                  <span
                    className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
                    title="此形态有期间限定立绘"
                  />
                )}
                {f.hasSeasonalVoice && (
                  <span
                    className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]"
                    title={`此形态有 ${f.seasonalVoices.length} 条期间限定语音`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Main 2-column Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
          <div className="flex min-h-0 flex-col border-b border-slate-800/80 lg:col-span-7 lg:overflow-hidden lg:border-r lg:border-b-0">
            <CgViewer form={currentForm} serverId={serverId} runtimeMode={runtimeMode} />
          </div>
          <div className="flex min-h-0 flex-col lg:col-span-5 lg:overflow-hidden">
            <VoicePanel
              character={character}
              form={currentForm}
              serverId={serverId}
              runtimeMode={runtimeMode}
              standardSlots={standardSlots}
              audioState={audioState}
              onTogglePlay={onTogglePlay}
              onSelectForm={setSelectedFormId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
