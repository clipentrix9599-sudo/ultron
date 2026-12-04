"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Link2,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type {
  CalendarEventItem,
  GoogleSessionStatus,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeDraftSuggestion,
  YouTubeVideoItem,
} from "@/lib/types";

export default function WorkspacePage() {
  const [status, setStatus] = useState<GoogleSessionStatus | null>(null);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [ytChannel, setYtChannel] = useState<YouTubeChannelStats | null>(null);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [ytComments, setYtComments] = useState<YouTubeCommentItem[]>([]);
  const [drafts, setDrafts] = useState<YouTubeDraftSuggestion | null>(null);
  const [editableReplies, setEditableReplies] = useState<
    Record<string, string>
  >({});
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick event form
  const [evSummary, setEvSummary] = useState("");
  const [evDate, setEvDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [evTime, setEvTime] = useState("16:00");

  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    setError(null);
    try {
      const stRes = await fetch("/api/auth/google/status");
      const st = (await stRes.json()) as GoogleSessionStatus;
      setStatus(st);

      if (!st.connected) return;

      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const [calRes, ytRes] = await Promise.allSettled([
        fetch(
          `/api/google/calendar?timezone=${encodeURIComponent(tz)}&days=3`
        ),
        fetch("/api/google/youtube"),
      ]);

      if (calRes.status === "fulfilled" && calRes.value.ok) {
        const calJson = (await calRes.value.json()) as {
          events?: CalendarEventItem[];
        };
        setEvents(calJson.events || []);
      }

      if (ytRes.status === "fulfilled" && ytRes.value.ok) {
        const ytJson = (await ytRes.value.json()) as {
          channel: YouTubeChannelStats | null;
          videos: YouTubeVideoItem[];
          comments: YouTubeCommentItem[];
        };
        setYtChannel(ytJson.channel);
        setYtVideos(ytJson.videos || []);
        setYtComments(ytJson.comments || []);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load Google data."
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadWorkspaceData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadWorkspaceData]);

  const handleGenerateDrafts = async () => {
    setLoadingDrafts(true);
    setError(null);
    try {
      const res = await fetch("/api/google/youtube", { method: "POST" });
      const json = (await res.json()) as YouTubeDraftSuggestion & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Draft generation failed.");
      setDrafts(json);
      const map: Record<string, string> = {};
      for (const r of json.commentReplies || []) {
        map[r.commentId] = r.draftReply;
      }
      setEditableReplies(map);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not generate drafts."
      );
    } finally {
      setLoadingDrafts(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evSummary.trim() || !evDate || !evTime) return;
    setCreatingEvent(true);
    setError(null);
    try {
      const start = new Date(`${evDate}T${evTime}:00`);
      const end = new Date(start.getTime() + 30 * 60_000);
      const res = await fetch("/api/google/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: evSummary.trim(),
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to create event.");
      setEvSummary("");
      await loadWorkspaceData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Event creation failed.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleDisconnect = async () => {
    await fetch("/api/auth/google/status", { method: "DELETE" });
    setEvents([]);
    setYtChannel(null);
    setYtVideos([]);
    setYtComments([]);
    setDrafts(null);
    await loadWorkspaceData();
  };

  const approveAndCopy = async (commentId: string, text: string) => {
    setApprovedIds((prev) => ({ ...prev, [commentId]: true }));
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(commentId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar googleConnected={status?.connected} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6">
        {/* Google OAuth Connection Card */}
        <section className="ultron-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#00f0ff]" />
              <h1
                className="text-lg font-bold tracking-[0.18em] text-white"
                style={{ fontFamily: "var(--font-orbitron)" }}
              >
                GOOGLE WORKSPACE LINK
              </h1>
            </div>
            <p className="text-xs text-zinc-400">
              Read-only scopes first (`youtube.readonly`, `calendar.readonly`).
              Grant calendar write only when creating events. Nothing is posted
              to YouTube without your approval.
            </p>
            {status?.connected && (
              <p className="font-mono text-xs text-emerald-300">
                Connected as {status.name || status.email} ({status.email}) •
                Calendar Write:{" "}
                {status.hasCalendarWrite ? "ENABLED" : "READ-ONLY"}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!status?.oauthConfigured ? (
              <span className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 font-mono text-xs text-amber-200">
                Set GOOGLE_CLIENT_ID &amp; GOOGLE_CLIENT_SECRET in .env.local
              </span>
            ) : !status?.connected ? (
              <a
                href="/api/auth/google?mode=readonly&returnTo=/workspace"
                className="flex items-center gap-2 rounded-xl bg-[#ff3046] px-4 py-2.5 font-mono text-xs font-semibold tracking-wider text-white shadow-[0_0_20px_rgba(255,48,70,0.4)] hover:bg-[#ff465a]"
              >
                <Link2 className="h-4 w-4" />
                SIGN IN WITH GOOGLE (READ-ONLY)
              </a>
            ) : (
              <>
                {!status.hasCalendarWrite && (
                  <a
                    href="/api/auth/google?mode=calendar_write&returnTo=/workspace"
                    className="flex items-center gap-1.5 rounded-xl border border-[#00f0ff]/50 bg-[#00f0ff]/10 px-3.5 py-2 font-mono text-xs text-[#00f0ff] hover:bg-[#00f0ff]/20"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    ENABLE CALENDAR WRITE
                  </a>
                )}
                <button
                  type="button"
                  onClick={loadWorkspaceData}
                  disabled={loadingData}
                  className="flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3.5 py-2 font-mono text-xs text-zinc-200 hover:border-[#00f0ff]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`}
                  />
                  SYNC
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="flex items-center gap-1.5 rounded-xl border border-[#ff3046]/40 px-3.5 py-2 font-mono text-xs text-[#ff8b99] hover:bg-[#ff3046]/15"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  DISCONNECT
                </button>
              </>
            )}
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-[#ff3046]/50 bg-[#ff3046]/10 p-3.5 text-sm text-[#ff9aa6]">
            {error}
          </div>
        )}

        {/* Calendar + YouTube Grid */}
        {status?.connected && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Google Calendar */}
            <section className="ultron-panel-cyan space-y-4 rounded-2xl p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-[#00f0ff]">
                  <Calendar className="h-4 w-4" />
                  GOOGLE CALENDAR
                </h2>
                <span className="font-mono text-[11px] text-zinc-400">
                  {events.length} UPCOMING
                </span>
              </div>

              {events.length === 0 ? (
                <p className="rounded-xl border border-zinc-800 bg-black/50 p-4 text-xs text-zinc-400">
                  No meetings found for today &amp; tomorrow.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {events.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-zinc-800 bg-black/60 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-white">
                          {ev.summary}
                        </p>
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="text-zinc-400 hover:text-[#00f0ff]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#00f0ff]">
                        {new Date(ev.start).toLocaleString([], {
                          weekday: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              {/* Quick Create Event */}
              <form
                onSubmit={handleCreateEvent}
                className="space-y-2.5 border-t border-zinc-800 pt-4"
              >
                <div className="font-mono text-[11px] tracking-wider text-zinc-400">
                  QUICK SCHEDULE EVENT
                </div>
                <input
                  value={evSummary}
                  onChange={(e) => setEvSummary(e.target.value)}
                  placeholder="Meeting title (or speak in Core HUD)"
                  className="w-full rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#00f0ff] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 font-mono text-xs text-white"
                  />
                  <input
                    type="time"
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    className="rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingEvent || !status.hasCalendarWrite}
                  className="w-full rounded-xl border border-[#00f0ff]/50 bg-[#00f0ff]/15 py-2 font-mono text-xs font-semibold text-[#00f0ff] hover:bg-[#00f0ff]/25 disabled:opacity-40"
                >
                  {status.hasCalendarWrite
                    ? creatingEvent
                      ? "CREATING..."
                      : "CREATE CALENDAR EVENT"
                    : "ENABLE CALENDAR WRITE ABOVE FIRST"}
                </button>
              </form>
            </section>

            {/* YouTube Data API v3 */}
            <section className="ultron-panel space-y-5 rounded-2xl p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-[#ff8b99]">
                  <Video className="h-4 w-4 text-[#ff3046]" />
                  YOUTUBE STUDIO INTEL
                </h2>
                {ytChannel && (
                  <button
                    type="button"
                    onClick={handleGenerateDrafts}
                    disabled={loadingDrafts}
                    className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-3.5 py-1.5 font-mono text-xs font-semibold text-white shadow-[0_0_16px_rgba(255,48,70,0.4)] hover:bg-[#ff465a] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {loadingDrafts
                      ? "ANALYZING..."
                      : "SUGGEST IDEAS & DRAFT REPLIES"}
                  </button>
                )}
              </div>

              {ytChannel ? (
                <>
                  <div className="grid grid-cols-3 gap-3 rounded-xl border border-zinc-800 bg-black/60 p-3.5 text-center font-mono">
                    <div>
                      <div className="text-lg font-bold text-[#00f0ff]">
                        {Number(ytChannel.subscriberCount).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        SUBSCRIBERS
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-bold text-white">
                        {Number(ytChannel.viewCount).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        TOTAL VIEWS
                      </div>
                    </div>
                    <div>
                      <div className="text-lg font-bold text-[#ff8b99]">
                        {ytChannel.videoCount}
                      </div>
                      <div className="text-[10px] text-zinc-400">VIDEOS</div>
                    </div>
                  </div>

                  {/* Latest Videos */}
                  <div>
                    <h3 className="mb-2 font-mono text-[11px] tracking-wider text-zinc-400">
                      LATEST VIDEOS
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {ytVideos.slice(0, 4).map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-zinc-800 bg-black/50 p-3"
                        >
                          <p className="line-clamp-2 text-xs font-semibold text-white">
                            {v.title}
                          </p>
                          <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
                            {Number(v.viewCount).toLocaleString()} views •{" "}
                            {Number(v.likeCount).toLocaleString()} likes •{" "}
                            {v.commentCount} comments
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top Comments */}
                  {ytComments.length > 0 && (
                    <div>
                      <h3 className="mb-2 flex items-center gap-1.5 font-mono text-[11px] tracking-wider text-zinc-400">
                        <MessageSquare className="h-3.5 w-3.5" />
                        RECENT TOP COMMENTS
                      </h3>
                      <div className="space-y-2">
                        {ytComments.slice(0, 4).map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-zinc-800 bg-black/50 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px] text-[#00f0ff]">
                              <span>{c.authorName}</span>
                              <span className="text-zinc-500">
                                {c.likeCount} likes
                              </span>
                            </div>
                            <p className="mt-1 text-zinc-200">{c.text}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI Video Ideas & Approval-Gated Draft Replies */}
                  {drafts && (
                    <div className="space-y-4 border-t border-[#ff3046]/25 pt-4">
                      <div>
                        <h3 className="mb-2 font-mono text-xs tracking-wider text-[#00f0ff]">
                          AI VIDEO IDEAS &amp; TITLES
                        </h3>
                        <div className="space-y-2">
                          {drafts.ideas?.map((idea, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-[#00f0ff]/25 bg-[#060b14] p-3 text-xs"
                            >
                              <p className="font-semibold text-white">
                                {idea.title}
                              </p>
                              <p className="mt-1 text-[#00f0ff]">
                                Hook: {idea.hook}
                              </p>
                              <p className="mt-0.5 text-zinc-400">
                                {idea.whyItWorks}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {drafts.commentReplies?.length > 0 && (
                        <div>
                          <h3 className="mb-2 font-mono text-xs tracking-wider text-[#ff8b99]">
                            DRAFT COMMENT REPLIES (APPROVE BEFORE POSTING)
                          </h3>
                          <div className="space-y-3">
                            {drafts.commentReplies.map((r) => {
                              const currentText =
                                editableReplies[r.commentId] ?? r.draftReply;
                              const isApproved = approvedIds[r.commentId];
                              return (
                                <div
                                  key={r.commentId}
                                  className="space-y-2 rounded-xl border border-zinc-800 bg-black/65 p-3 text-xs"
                                >
                                  <p className="text-zinc-400">
                                    <span className="font-mono text-[#00f0ff]">
                                      {r.authorName}:
                                    </span>{" "}
                                    {r.originalComment}
                                  </p>
                                  <textarea
                                    rows={2}
                                    value={currentText}
                                    onChange={(e) =>
                                      setEditableReplies((prev) => ({
                                        ...prev,
                                        [r.commentId]: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-zinc-700 bg-black/80 p-2 text-xs text-white focus:border-[#00f0ff] focus:outline-none"
                                  />
                                  <div className="flex items-center justify-between">
                                    <span className="font-mono text-[10px] text-zinc-500">
                                      Draft only — never auto-posted
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        approveAndCopy(
                                          r.commentId,
                                          currentText
                                        )
                                      }
                                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition ${
                                        isApproved
                                          ? "border border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                                          : "border border-[#00f0ff]/50 bg-[#00f0ff]/15 text-[#00f0ff] hover:bg-[#00f0ff]/25"
                                      }`}
                                    >
                                      {copiedId === r.commentId ? (
                                        <>
                                          <Check className="h-3.5 w-3.5" />
                                          APPROVED &amp; COPIED
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3.5 w-3.5" />
                                          {isApproved
                                            ? "APPROVED (COPY AGAIN)"
                                            : "APPROVE & COPY"}
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-zinc-400">
                  No YouTube channel data loaded yet. Click SYNC or verify your
                  Google account has a YouTube channel.
                </p>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
