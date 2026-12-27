import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Music,
  Pause,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  CharacterData,
  ShipFormData,
  StandardVoiceSlot,
} from '../types';

export interface ActiveAudioState {
  key: string; // `${apiId}:${voiceId}`
  isPlaying: boolean;
  progress: number; // 0..1
  currentTime: number;
  duration: number;
}

interface VoicePanelProps {
  character: CharacterData;
  form: ShipFormData;
  serverId: string;
  standardSlots: StandardVoiceSlot[];
  audioState: ActiveAudioState | null;
  onTogglePlay: (apiId: number, voiceId: number, label: string) => void;
  onSelectForm: (apiId: number) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VoicePanel({
  character,
  form,
  serverId,
  standardSlots,
  audioState,
  onTogglePlay,
  onSelectForm,
}: VoicePanelProps) {
  const [tab, setTab] = useState<'seasonal' | 'all'>('seasonal');
  const [stdSubs, setStdSubs] = useState<{ zh: Record<string, string>; jp: Record<string, string> } | null>(null);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setStdSubs(null);
    if (!form.hasSeasonalVoice && tab === 'seasonal') {
      // Keep on seasonal tab so user sees notice & quick jump to forms that have seasonal voice
    }
  }, [form.apiId]);

  useEffect(() => {
    if (tab !== 'all' || stdSubs) return;
    let cancelled = false;
    setLoadingSubs(true);
    fetch(`/api/ship/${form.apiId}/standard-voices`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setStdSubs({ zh: d.zh || {}, jp: d.jp || {} });
      })
      .catch(() => {
        if (!cancelled) setStdSubs({ zh: {}, jp: {} });
      })
      .finally(() => {
        if (!cancelled) setLoadingSubs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, form.apiId, stdSubs]);

  const seasonalVoiceById = new Map(form.seasonalVoices.map((v) => [v.voiceId, v]));
  const otherVoiceForms = character.forms.filter(
    (f) => f.apiId !== form.apiId && f.hasSeasonalVoice,
  );

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="flex h-full flex-col bg-slate-900/40">
      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setTab('seasonal')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === 'seasonal'
                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            期间限定语音
            <span className="rounded-full bg-sky-500/25 px-1.5 py-0.2 text-[10px] font-semibold text-sky-200">
              {form.seasonalVoices.length}
            </span>
          </button>

          <button
            onClick={() => setTab('all')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === 'all'
                ? 'bg-slate-700/70 text-white ring-1 ring-slate-500/40'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            全部常驻语音
          </button>
        </div>

        <span className="text-[11px] text-slate-500">直连游戏原声 MP3</span>
      </div>

      {/* Content */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {tab === 'seasonal' ? (
          form.seasonalVoices.length > 0 ? (
            form.seasonalVoices.map((v) => {
              const key = `${form.apiId}:${v.voiceId}`;
              const isThis = audioState?.key === key;
              const isPlaying = Boolean(isThis && audioState?.isPlaying);
              const dlUrl = `/api/asset/voice/${form.apiId}/${v.voiceId}?server=${encodeURIComponent(serverId)}&download=1&name=${encodeURIComponent(`${form.zhName}_${v.slotLabel}_限定语音.mp3`)}`;

              return (
                <div
                  key={key}
                  className={`rounded-xl border p-3.5 transition ${
                    isThis
                      ? 'border-sky-400/50 bg-sky-950/35 shadow-[0_0_24px_rgba(56,189,248,0.12)]'
                      : 'border-slate-800/90 bg-slate-900/75 hover:border-slate-700'
                  }`}
                >
                  {/* Top row: play button + slot + season badge + download */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() =>
                          onTogglePlay(form.apiId, v.voiceId, `${form.zhName} · ${v.slotLabel}`)
                        }
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                          isPlaying
                            ? 'bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/30'
                            : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40 hover:bg-sky-400 hover:text-slate-950'
                        }`}
                        title={isPlaying ? '暂停' : '播放实时限定语音'}
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                        )}
                      </button>

                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-white">{v.slotLabel}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              v.isBrandNew
                                ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/35'
                                : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30'
                            }`}
                          >
                            {v.seasonLabel || '期间限定'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span>更新：{v.lastModifiedDate || '未知'}</span>
                          <span>·</span>
                          <span>{(v.liveSize / 1024).toFixed(1)} KB</span>
                          {isThis && audioState && audioState.duration > 0 && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums text-sky-300">
                                {formatSec(audioState.currentTime)} / {formatSec(audioState.duration)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {(v.ja || v.zh) && (
                        <button
                          onClick={() =>
                            handleCopy(key, [v.ja, v.zh].filter(Boolean).join('\n'))
                          }
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
                          title="复制台词"
                        >
                          {copiedKey === key ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <a
                        href={dlUrl}
                        download
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-sky-300"
                        title="下载 MP3"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Progress bar when active */}
                  {isThis && (
                    <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-100"
                        style={{ width: `${Math.round((audioState?.progress || 0) * 100)}%` }}
                      />
                    </div>
                  )}

                  {/* Transcripts */}
                  <div className="mt-3 space-y-1.5 rounded-lg bg-slate-950/55 px-3 py-2.5 text-xs leading-relaxed">
                    {v.ja || v.zh ? (
                      <>
                        {v.ja && (
                          <p className="text-slate-200">{v.ja}</p>
                        )}
                        {v.zh && (
                          <p className="text-sky-200/90">{v.zh}</p>
                        )}
                        {v.allSeasons && v.allSeasons.length > 1 && (
                          <p className="pt-1 text-[10px] text-slate-500">
                            历年复刻记录：{v.allSeasons.slice(-4).join(' / ')}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-slate-400 italic">
                        该限定语音为最新实装或 Wiki 暂未收录台词文本，点击左侧播放按钮可直接试听游戏实时原声。
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 px-5 py-10 text-center">
              <Volume2 className="mb-2.5 h-8 w-8 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">
                「{form.zhName}」当前无期间限定语音
              </p>
              <p className="mt-1 text-xs text-slate-500">
                该形态目前仅实装了期间限定立绘，所有母港语音均为常驻版本。
              </p>
              {otherVoiceForms.length > 0 && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <span className="w-full text-[11px] text-slate-400">
                    以下改造形态当前有期间限定语音：
                  </span>
                  {otherVoiceForms.map((of) => (
                    <button
                      key={of.apiId}
                      onClick={() => onSelectForm(of.apiId)}
                      className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-sky-400/30 hover:bg-sky-500/25"
                    >
                      切换至 {of.zhName} ({of.seasonalVoices.length}条)
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        ) : (
          /* All Standard Voices Tab */
          <div className="space-y-2">
            {loadingSubs && (
              <div className="py-2 text-center text-xs text-slate-400">正在加载台词字幕...</div>
            )}
            {standardSlots
              .filter((s) => !s.requiresIdleFlag || (form.voiceFlag & 1) !== 0)
              .map((slot) => {
                const key = `${form.apiId}:${slot.id}`;
                const isThis = audioState?.key === key;
                const isPlaying = Boolean(isThis && audioState?.isPlaying);
                const activeSeasonal = seasonalVoiceById.get(slot.id);
                const ja = activeSeasonal?.ja || stdSubs?.jp?.[String(slot.id)] || '';
                const zh = activeSeasonal?.zh || stdSubs?.zh?.[String(slot.id)] || '';

                return (
                  <div
                    key={slot.id}
                    className={`rounded-lg border px-3 py-2.5 transition ${
                      isThis
                        ? 'border-sky-400/50 bg-sky-950/30'
                        : activeSeasonal
                          ? 'border-amber-500/30 bg-amber-950/10'
                          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() =>
                            onTogglePlay(form.apiId, slot.id, `${form.zhName} · ${slot.label}`)
                          }
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
                            isPlaying
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-800 text-slate-200 hover:bg-sky-500 hover:text-slate-950'
                          }`}
                        >
                          {isPlaying ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                          )}
                        </button>
                        <span className="text-xs font-medium text-slate-200">{slot.label}</span>
                        {activeSeasonal && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                            限定中 · {activeSeasonal.seasonLabel}
                          </span>
                        )}
                      </div>
                      <a
                        href={`/api/asset/voice/${form.apiId}/${slot.id}?server=${encodeURIComponent(serverId)}&download=1&name=${encodeURIComponent(`${form.zhName}_${slot.label}.mp3`)}`}
                        download
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-sky-300"
                        title="下载 MP3"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {(ja || zh) && (
                      <div className="mt-2 space-y-0.5 pl-9 text-[11px] leading-relaxed">
                        {ja && <p className="text-slate-300">{ja}</p>}
                        {zh && <p className="text-slate-400">{zh}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
