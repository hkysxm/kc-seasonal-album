import { Image as ImageIcon, Pause, Play, Sparkles, Volume2 } from 'lucide-react';
import type { CharacterData, ShipFormData } from '../types';
import { resolveCgUrl, type RuntimeMode } from '../lib/assetResolver';
import type { ActiveAudioState } from './VoicePanel';

interface ShipCardProps {
  character: CharacterData;
  serverId: string;
  runtimeMode: RuntimeMode;
  latestWaveDate: string;
  viewLayout: 'grid' | 'compact';
  audioState: ActiveAudioState | null;
  onTogglePlay: (form: ShipFormData, voiceId: number, label: string) => void;
  onOpen: () => void;
}

export function ShipCard({
  character,
  serverId,
  runtimeMode,
  latestWaveDate,
  viewLayout,
  audioState,
  onTogglePlay,
  onOpen,
}: ShipCardProps) {
  const isLatest = Boolean(latestWaveDate && character.latestDate === latestWaveDate);
  const previewForm =
    character.forms.find((f) => f.apiId === character.previewFormApiId) || character.forms[0];
  const imgUrl = resolveCgUrl(runtimeMode, previewForm, 'full', serverId);
  const cardUrl = resolveCgUrl(runtimeMode, previewForm, 'card', serverId);

  const firstVoice = character.primaryVoices[0];
  const firstVoiceForm = firstVoice
    ? character.forms.find((f) => f.apiId === firstVoice.formApiId) || previewForm
    : previewForm;
  const firstVoiceKey = firstVoice
    ? `${firstVoiceForm.apiId}:${firstVoice.voiceId}`
    : '';
  const isPlayingFirst = Boolean(
    firstVoice && audioState?.key === firstVoiceKey && audioState.isPlaying,
  );

  if (viewLayout === 'compact') {
    return (
      <div
        onClick={onOpen}
        className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/65 px-3.5 py-2.5 transition hover:border-sky-500/45 hover:bg-slate-900/95"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-700/70 bg-slate-950">
            <img
              src={character.hasSeasonalCg ? imgUrl : cardUrl}
              alt={character.zhName}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold text-white group-hover:text-sky-200">
                {character.zhName}
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                {character.stypeShort}
              </span>
              {isLatest && (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                  最新
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span>{character.jpName}</span>
              {character.seasonTags[0] && (
                <span className="truncate text-amber-300/80">· {character.seasonTags[0]}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {character.hasSeasonalCg && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-300 ring-1 ring-amber-400/25">
              <ImageIcon className="h-3 w-3" />
              立绘{character.cgFormCount > 1 ? `×${character.cgFormCount}` : ''}
            </span>
          )}
          {character.hasSeasonalVoice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-300 ring-1 ring-sky-400/25">
              <Volume2 className="h-3 w-3" />
              语音×{character.voiceCount}
            </span>
          )}
          {firstVoice && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay(
                  firstVoiceForm,
                  firstVoice.voiceId,
                  `${character.zhName} · ${firstVoice.slotLabel}`,
                );
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                isPlayingFirst
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-sky-300 hover:bg-sky-500 hover:text-slate-950'
              }`}
              title={`试听 ${firstVoice.slotLabel}`}
            >
              {isPlayingFirst ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onOpen}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/65 transition duration-200 hover:-translate-y-0.5 hover:border-sky-400/45 hover:bg-slate-900/90 hover:shadow-[0_14px_36px_rgba(2,12,27,0.7)]"
    >
      {/* Portrait Area */}
      <div className="naval-grid-bg relative h-60 w-full overflow-hidden border-b border-slate-800/70">
        {/* Subtle radial glow behind seasonal CG */}
        <div
          className={`pointer-events-none absolute inset-0 ${
            character.hasSeasonalCg
              ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(245,158,11,0.14),transparent_70%)]'
              : 'bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.10),transparent_70%)]'
          }`}
        />

        <img
          src={imgUrl}
          alt={character.zhName}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="relative z-[1] h-full w-full object-contain object-center p-2 transition duration-300 group-hover:scale-[1.04] drop-shadow-[0_8px_20px_rgba(0,0,0,0.65)]"
        />

        {/* Top-left badges */}
        <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5">
          {character.hasSeasonalCg && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow">
              <Sparkles className="h-3 w-3" />
              限定立绘
              {character.cgFormCount > 1 && <span className="opacity-80">×{character.cgFormCount}</span>}
            </span>
          )}
          {character.hasSeasonalVoice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/85 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow">
              <Volume2 className="h-3 w-3" />
              限定语音×{character.voiceCount}
            </span>
          )}
        </div>

        {/* Top-right badges */}
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
          {isLatest && (
            <span className="rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
              最新
            </span>
          )}
          <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 ring-1 ring-slate-700/80 backdrop-blur">
            {character.stypeShort}
          </span>
        </div>

        {/* Bottom quick-play audio button */}
        {firstVoice && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay(
                firstVoiceForm,
                firstVoice.voiceId,
                `${character.zhName} · ${firstVoice.slotLabel}`,
              );
            }}
            className={`absolute right-2.5 bottom-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full shadow-lg backdrop-blur transition ${
              isPlayingFirst
                ? 'bg-sky-400 text-slate-950 ring-2 ring-sky-200/70'
                : 'bg-slate-950/80 text-sky-300 ring-1 ring-sky-400/40 hover:scale-105 hover:bg-sky-400 hover:text-slate-950'
            }`}
            title={`快速试听：${firstVoice.slotLabel}${firstVoice.seasonLabel ? ` (${firstVoice.seasonLabel})` : ''}`}
          >
            {isPlayingFirst ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5 fill-current" />
            )}
          </button>
        )}

        {/* Bottom-left form hint if previewing a Kai/Kai Ni form */}
        {character.forms.length > 1 && (
          <div className="absolute bottom-2.5 left-2.5 z-10 rounded-md bg-slate-950/75 px-2 py-0.5 text-[10px] text-slate-300 ring-1 ring-slate-800 backdrop-blur">
            {character.forms.length} 改造形态
          </div>
        )}
      </div>

      {/* Info Footer */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate text-[15px] font-bold text-white group-hover:text-sky-200">
              {character.zhName}
            </h3>
            <span className="shrink-0 text-[11px] tabular-nums text-slate-500">
              {character.latestDate || '-'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {character.jpName !== character.zhName ? `${character.jpName} · ` : ''}
            {character.stypeName}
          </p>
        </div>

        {/* Tags / Voice preview snippet */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {character.primaryVoices.slice(0, 3).map((v) => (
            <span
              key={`${v.voiceId}-${v.liveSize}`}
              className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300"
            >
              {v.slotShort}
            </span>
          ))}
          {character.seasonTags[0] && (
            <span className="truncate rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300/90">
              {character.seasonTags[0]}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
