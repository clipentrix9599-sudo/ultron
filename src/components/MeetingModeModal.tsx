"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Mic,
  Radio,
  Save,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { MeetingSummaryData, MemoryCategory } from "@/lib/types";

interface SpeechRecLite {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: {
    resultIndex: number;
    results: {
      length: number;
      [k: number]: { isFinal: boolean; 0?: { transcript?: string } };
    };
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function MeetingModeModal({
  open,
  onClose,
  onSaveMemories,
  onSpeak,
}: {
  open: boolean;
  onClose: () => void;
  onSaveMemories: (
    items: Array<{
      category: MemoryCategory;
      content: string;
      importance?: number;
    }>,
    source: "meeting"
  ) => void;
  onSpeak: (text: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [title, setTitle] = useState("");
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<MeetingSummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const recRef = useRef<SpeechRecLite | null>(null);
  const activeRef = useRef(false);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    if (!open && activeRef.current) {
      activeRef.current = false;
      setRecording(false);
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    }
  }, [open]);

  if (!open) return null;

  const startListening = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLite;
      webkitSpeechRecognition?: new () => SpeechRecLite;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "SpeechRecognition is not supported in this browser. You can still paste meeting notes below."
      );
      return;
    }

    setError(null);
    setSummary(null);
    setSavedNotice(false);
    activeRef.current = true;
    setRecording(true);

    const launch = () => {
      if (!activeRef.current) return;
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";

      rec.onresult = (ev) => {
        let interimBuf = "";
        let finalBuf = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          const text = r[0]?.transcript || "";
          if (r.isFinal) {
            finalBuf += (finalBuf ? " " : "") + text.trim();
          } else {
            interimBuf += text;
          }
        }
        if (finalBuf) {
          setTranscript((prev) => (prev ? `${prev}\n${finalBuf}` : finalBuf));
        }
        setInterim(interimBuf);
      };

      rec.onerror = () => {
        // auto-restart handled by onend
      };

      rec.onend = () => {
        setInterim("");
        if (activeRef.current) {
          setTimeout(launch, 300);
        }
      };

      recRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore
      }
    };

    launch();
  };

  const stopListening = () => {
    activeRef.current = false;
    setRecording(false);
    setInterim("");
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
  };

  const handleSummarize = async () => {
    if (recording) stopListening();
    if (transcript.trim().length < 15) {
      setError("Capture or paste a bit more meeting audio/notes first, Boss.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/meeting-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: transcript.trim(),
          meetingTitle: title.trim() || undefined,
        }),
      });
      const json = (await res.json()) as MeetingSummaryData & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Summary failed.");

      setSummary(json);

      // Automatically save summary + action items + extracted facts to Memory
      const toSave: Array<{
        category: MemoryCategory;
        content: string;
        importance: number;
      }> = [
        {
          category: "meeting_note",
          content: `[Meeting: ${json.title}] ${json.summary}`,
          importance: 4,
        },
        ...json.actionItems.map((a) => ({
          category: "task" as MemoryCategory,
          content: `${a.task}${a.owner ? ` (Owner: ${a.owner})` : ""}${
            a.due ? ` [Due: ${a.due}]` : ""
          }`,
          importance: 4,
        })),
        ...(json.extractedMemories || []),
      ];

      onSaveMemories(toSave, "meeting");
      setSavedNotice(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to summarize meeting."
      );
    } finally {
      setLoading(false);
    }
  };

  const fmtTime = (s: number) => {
    const mins = String(Math.floor(s / 60)).padStart(2, "0");
    const secs = String(s % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6">
      <div className="ultron-panel relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#ff3046]/25 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Radio
              className={`h-5 w-5 ${
                recording ? "animate-pulse text-[#ff3046]" : "text-[#00f0ff]"
              }`}
            />
            <h2
              className="text-sm font-bold tracking-[0.2em] text-white sm:text-base"
              style={{ fontFamily: "var(--font-orbitron)" }}
            >
              MEETING MODE // SPEAKER CAPTURE
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-zinc-700 bg-black/70 px-3 py-1 font-mono text-xs text-[#00f0ff]">
              {fmtTime(seconds)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (recording) stopListening();
                onClose();
              }}
              className="rounded-full border border-zinc-700 p-1.5 text-zinc-400 hover:border-white hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Meeting title (optional, e.g. Product Sync)"
              className="min-w-[200px] flex-1 rounded-xl border border-zinc-800 bg-black/60 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#00f0ff] focus:outline-none"
            />
            {!recording ? (
              <button
                type="button"
                onClick={startListening}
                className="flex items-center gap-2 rounded-xl border border-[#ff3046] bg-[#ff3046]/20 px-4 py-2 font-mono text-xs font-semibold tracking-wider text-white shadow-[0_0_20px_rgba(255,48,70,0.3)] transition hover:bg-[#ff3046]/35"
              >
                <Mic className="h-4 w-4 text-[#ff3046]" />
                LISTEN TO SPEAKER
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="flex items-center gap-2 rounded-xl border border-[#00f0ff] bg-[#00f0ff]/15 px-4 py-2 font-mono text-xs font-semibold tracking-wider text-[#00f0ff] transition hover:bg-[#00f0ff]/25"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                STOP CAPTURE
              </button>
            )}
          </div>

          {/* Live Transcript Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>LIVE TRANSCRIPT (EDITABLE)</span>
              {recording && (
                <span className="text-[#ff8b99]">● RECORDING SPEAKER AUDIO</span>
              )}
            </div>
            <textarea
              rows={7}
              value={transcript + (interim ? `\n${interim}` : "")}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Put your phone or call on speaker and tap LISTEN TO SPEAKER, or paste notes here..."
              className="w-full rounded-xl border border-zinc-800 bg-black/70 p-3.5 text-sm leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-[#00f0ff] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setTranscript("");
                setSeconds(0);
                setSummary(null);
                setSavedNotice(false);
              }}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 font-mono text-xs text-zinc-400 hover:border-zinc-600 hover:text-white"
            >
              CLEAR
            </button>

            <button
              type="button"
              onClick={handleSummarize}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border border-[#00f0ff]/60 bg-[#00f0ff]/15 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-[#00f0ff] shadow-[0_0_20px_rgba(0,240,255,0.2)] transition hover:bg-[#00f0ff]/25 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {loading ? "SUMMARIZING..." : "SUMMARIZE & SAVE TO MEMORY"}
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-[#ff3046]/50 bg-[#ff3046]/10 p-3 text-xs text-[#ff9aa6]">
              {error}
            </div>
          )}

          {summary && (
            <div className="ultron-panel-cyan space-y-3 rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {summary.title}
                  </h3>
                  {savedNotice && (
                    <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Summary &amp; action items saved to Memory
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSpeak(
                      `Meeting summarized, Boss. ${summary.summary}. You have ${summary.actionItems.length} action items saved to memory.`
                    )
                  }
                  className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 font-mono text-xs text-[#00f0ff]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  SPEAK
                </button>
              </div>

              <p className="text-sm leading-relaxed text-zinc-200">
                {summary.summary}
              </p>

              {summary.keyDecisions.length > 0 && (
                <div>
                  <h4 className="mb-1 font-mono text-[11px] tracking-wider text-[#00f0ff]">
                    KEY DECISIONS
                  </h4>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-300">
                    {summary.keyDecisions.map((d, idx) => (
                      <li key={idx}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.actionItems.length > 0 && (
                <div>
                  <h4 className="mb-1 font-mono text-[11px] tracking-wider text-[#ff8b99]">
                    ACTION ITEMS
                  </h4>
                  <ul className="space-y-1.5">
                    {summary.actionItems.map((item, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-zinc-800 bg-black/50 px-3 py-2 text-xs text-zinc-200"
                      >
                        <span className="font-medium text-white">
                          {item.task}
                        </span>
                        {(item.owner || item.due) && (
                          <span className="ml-2 font-mono text-[11px] text-[#00f0ff]">
                            {[item.owner, item.due].filter(Boolean).join(" • ")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
