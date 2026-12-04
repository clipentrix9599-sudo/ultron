"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Plus,
  RefreshCw,
  Sunrise,
  Volume2,
  X,
  Video,
} from "lucide-react";
import type { MemoryItem, MorningBriefData } from "@/lib/types";

export function MorningBriefModal({
  open,
  onClose,
  watchlist,
  onUpdateWatchlist,
  memories,
  onSpeak,
}: {
  open: boolean;
  onClose: () => void;
  watchlist: string[];
  onUpdateWatchlist: (next: string[]) => void;
  memories: MemoryItem[];
  onSpeak: (text: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MorningBriefData | null>(null);
  const [tickerInput, setTickerInput] = useState("");

  const fetchBrief = useCallback(
    async (customWatchlist?: string[]) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/morning-brief", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            watchlist: customWatchlist || watchlist,
            memories: memories.slice(0, 10),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });
        const json = (await res.json()) as MorningBriefData & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Failed to generate Morning Brief.");
        }
        setData(json);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Morning Brief unavailable."
        );
      } finally {
        setLoading(false);
      }
    },
    [memories, watchlist]
  );

  useEffect(() => {
    if (open && !data && !loading) {
      const id = setTimeout(() => {
        void fetchBrief();
      }, 0);
      return () => clearTimeout(id);
    }
  }, [open, data, loading, fetchBrief]);

  if (!open) return null;

  const addTicker = () => {
    const clean = tickerInput.trim().toUpperCase();
    if (!clean || watchlist.includes(clean)) {
      setTickerInput("");
      return;
    }
    const next = [...watchlist, clean];
    onUpdateWatchlist(next);
    setTickerInput("");
  };

  const removeTicker = (ticker: string) => {
    onUpdateWatchlist(watchlist.filter((t) => t !== ticker));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6">
      <div className="ultron-panel relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ff3046]/25 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sunrise className="h-5 w-5 text-[#ff3046]" />
            <h2
              className="text-sm font-bold tracking-[0.2em] text-white sm:text-base"
              style={{ fontFamily: "var(--font-orbitron)" }}
            >
              PRE-MARKET MORNING BRIEF
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {data && (
              <button
                type="button"
                onClick={() => onSpeak(data.spokenSummary)}
                className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1.5 font-mono text-xs text-[#00f0ff] transition hover:bg-[#00f0ff]/20"
              >
                <Volume2 className="h-3.5 w-3.5" />
                SPEAK
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchBrief()}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-full border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-1.5 font-mono text-xs text-[#ff8b99] transition hover:bg-[#ff3046]/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              REFRESH
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-zinc-700 p-1.5 text-zinc-400 hover:border-white hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Mandatory Disclaimer */}
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-mono tracking-wide uppercase">
              General info, not investment advice
            </span>
          </div>

          {/* Watchlist Editor */}
          <div className="rounded-xl border border-zinc-800 bg-black/50 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[11px] tracking-wider text-zinc-400">
                STOCK WATCHLIST
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addTicker();
                  }}
                  placeholder="Add ticker (e.g. ZOMATO.NS)"
                  className="w-40 rounded-lg border border-zinc-700 bg-black/70 px-2.5 py-1 text-xs text-white placeholder:text-zinc-500 focus:border-[#00f0ff] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addTicker}
                  className="rounded-lg border border-[#00f0ff]/40 bg-[#00f0ff]/10 p-1 text-[#00f0ff] hover:bg-[#00f0ff]/20"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {watchlist.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2.5 py-1 font-mono text-xs text-[#00f0ff]"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => removeTicker(t)}
                    className="text-zinc-400 hover:text-[#ff3046]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#ff3046] border-t-[#00f0ff]" />
              <p className="font-mono text-xs tracking-wider text-[#00f0ff]">
                SCANNING CALENDAR, YOUTUBE &amp; LIVE MARKET GROUNDING...
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#ff3046]/50 bg-[#ff3046]/10 p-4 text-sm text-[#ff9aa6]">
              {error}
            </div>
          )}

          {data && !loading && (
            <div className="space-y-4">
              {/* Calendar + YouTube row */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="ultron-panel-cyan rounded-xl p-4">
                  <div className="mb-2 flex items-center gap-2 font-mono text-xs tracking-wider text-[#00f0ff]">
                    <Calendar className="h-4 w-4" />
                    TODAY&apos;S MEETINGS ({data.calendarEvents.length})
                  </div>
                  {data.calendarEvents.length ? (
                    <ul className="space-y-2 text-xs text-zinc-200">
                      {data.calendarEvents.map((ev) => (
                        <li
                          key={ev.id}
                          className="rounded-lg border border-zinc-800 bg-black/50 px-2.5 py-2"
                        >
                          <p className="font-medium text-white">{ev.summary}</p>
                          <p className="font-mono text-[11px] text-zinc-400">
                            {new Date(ev.start).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      No meetings fetched. Connect Google in Workspace or enjoy
                      a clear schedule.
                    </p>
                  )}
                </div>

                <div className="ultron-panel rounded-xl p-4">
                  <div className="mb-2 flex items-center gap-2 font-mono text-xs tracking-wider text-[#ff8b99]">
                    <Video className="h-4 w-4 text-[#ff3046]" />
                    YOUTUBE PULSE
                  </div>
                  {data.youtubeStats ? (
                    <div className="space-y-2 text-xs">
                      <p className="font-semibold text-white">
                        {data.youtubeStats.title}
                      </p>
                      <div className="grid grid-cols-3 gap-2 font-mono">
                        <div className="rounded-lg bg-black/60 p-2 text-center">
                          <div className="text-sm font-bold text-[#00f0ff]">
                            {Number(
                              data.youtubeStats.subscriberCount
                            ).toLocaleString()}
                          </div>
                          <div className="text-[10px] text-zinc-400">SUBS</div>
                        </div>
                        <div className="rounded-lg bg-black/60 p-2 text-center">
                          <div className="text-sm font-bold text-white">
                            {Number(
                              data.youtubeStats.viewCount
                            ).toLocaleString()}
                          </div>
                          <div className="text-[10px] text-zinc-400">VIEWS</div>
                        </div>
                        <div className="rounded-lg bg-black/60 p-2 text-center">
                          <div className="text-sm font-bold text-[#ff8b99]">
                            {data.youtubeStats.videoCount}
                          </div>
                          <div className="text-[10px] text-zinc-400">VIDEOS</div>
                        </div>
                      </div>
                      {data.latestVideo && (
                        <p className="truncate text-[11px] text-zinc-400">
                          Latest: {data.latestVideo.title} (
                          {Number(data.latestVideo.viewCount).toLocaleString()}{" "}
                          views)
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      Connect Google in Workspace to pull live YouTube channel
                      numbers.
                    </p>
                  )}
                </div>
              </div>

              {/* Market Brief */}
              <div className="rounded-xl border border-zinc-800 bg-black/60 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs tracking-wider text-[#00f0ff]">
                    WATCHLIST MARKET BRIEF{" "}
                    {data.grounded ? "(GOOGLE SEARCH GROUNDED)" : "(GEMINI SYNTHESIS)"}
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                  {data.marketBrief}
                </div>

                {data.sources.length > 0 && (
                  <div className="mt-3 border-t border-zinc-800 pt-3">
                    <p className="mb-1.5 font-mono text-[10px] tracking-wider text-zinc-500">
                      GROUNDING SOURCES
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {data.sources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/80 px-2 py-1 text-[11px] text-[#00f0ff] hover:border-[#00f0ff]/50"
                        >
                          <span className="max-w-[180px] truncate">
                            {src.title}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <p className="mt-3 font-mono text-[11px] text-amber-300">
                  ⚠ {data.disclaimer}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
