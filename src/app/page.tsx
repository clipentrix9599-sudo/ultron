"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  Ear,
  Mic,
  MicOff,
  Radio,
  Send,
  Sliders,
  Sparkles,
  Sunrise,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { UltronCore } from "@/components/UltronCore";
import { MorningBriefModal } from "@/components/MorningBriefModal";
import { MeetingModeModal } from "@/components/MeetingModeModal";
import { useMemoryStore } from "@/hooks/useMemoryStore";
import { useUltronSpeech } from "@/hooks/useUltronSpeech";
import type {
  ChatActionResult,
  ChatMessage,
  GoogleSessionStatus,
  MemoryCategory,
} from "@/lib/types";

export default function UltronHomePage() {
  const {
    memories,
    watchlist,
    messages,
    setWatchlist,
    setMessages,
    addExtractedMemories,
    getRelevant,
  } = useMemoryStore();

  const [inputText, setInputText] = useState("");
  const [googleStatus, setGoogleStatus] = useState<GoogleSessionStatus | null>(
    null
  );
  const [elevenLabsReady, setElevenLabsReady] = useState<boolean | undefined>(
    undefined
  );
  const [briefOpen, setBriefOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<
    Array<{ voiceId: string; name: string; category: string }>
  >([]);
  const [defaultVoiceId, setDefaultVoiceId] = useState("FmBhnvP58BK0vz65OOj7");
  const [customVoiceInput, setCustomVoiceInput] = useState("");
  const [savingVoice, setSavingVoice] = useState(false);

  const messagesRef = useRef(messages);
  const sendPromptRef = useRef<(text: string) => Promise<void>>(async () => {});

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const {
    voiceState,
    setVoiceState,
    interimText,
    wakeMode,
    setWakeMode,
    lang,
    setLang,
    audioLevel,
    speechSupported,
    ttsWarning,
    muted,
    setMuted,
    voiceId,
    setVoiceId,
    startManualListen,
    stopManualListen,
    speak,
    stopSpeaking,
  } = useUltronSpeech({
    onFinalTranscript: (transcript) => {
      sendPromptRef.current(transcript);
    },
  });

  useEffect(() => {
    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d: GoogleSessionStatus) => setGoogleStatus(d))
      .catch(() => undefined);

    fetch("/api/tts")
      .then((r) => r.json())
      .then((d: { configured?: boolean; defaultVoiceId?: string }) => {
        setElevenLabsReady(Boolean(d.configured));
        if (d.defaultVoiceId) setDefaultVoiceId(d.defaultVoiceId);
      })
      .catch(() => undefined);
  }, []);

  const openVoicePicker = async () => {
    setVoiceModalOpen(true);
    setCustomVoiceInput(voiceId || defaultVoiceId);
    try {
      const res = await fetch("/api/voices");
      const data = (await res.json()) as {
        defaultVoiceId?: string;
        voices?: Array<{ voiceId: string; name: string; category: string }>;
      };
      if (data.defaultVoiceId) setDefaultVoiceId(data.defaultVoiceId);
      if (Array.isArray(data.voices)) setAvailableVoices(data.voices);
    } catch {
      // ignore
    }
  };

  const applyVoiceId = async (nextId: string) => {
    const clean = nextId.trim();
    if (!clean) return;
    setSavingVoice(true);
    setVoiceId(clean);
    setDefaultVoiceId(clean);
    try {
      await fetch("/api/voices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voiceId: clean }),
      });
    } catch {
      // localStorage already updated
    } finally {
      setSavingVoice(false);
      setVoiceModalOpen(false);
    }
  };

  const sendPrompt = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      setVoiceState("thinking");

      try {
        const relevant = getRelevant(text, 14);
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            memories: relevant,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          extractedMemories?: Array<{
            category: MemoryCategory;
            content: string;
            importance?: number;
          }>;
          actionResult?: ChatActionResult;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Neural core request failed.");
        }

        const saved = addExtractedMemories(
          data.extractedMemories || [],
          "chat"
        );

        const replyText =
          data.reply || "Systems calibrated, Boss. Waiting for your next move.";

        const assistantMsg: ChatMessage = {
          id: `msg_${Date.now()}_a`,
          role: "assistant",
          content: replyText,
          timestamp: new Date().toISOString(),
          newMemories: saved.length ? saved : undefined,
          actionResult: data.actionResult,
        };

        setMessages([...nextHistory, assistantMsg]);
        await speak(replyText);
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error ? err.message : "Something went wrong, Boss.";
        const fallbackMsg: ChatMessage = {
          id: `msg_${Date.now()}_e`,
          role: "assistant",
          content: `Core interrupt, Boss: ${errMsg}`,
          timestamp: new Date().toISOString(),
        };
        setMessages([...nextHistory, fallbackMsg]);
        setVoiceState("idle");
      }
    },
    [addExtractedMemories, getRelevant, setMessages, setVoiceState, speak]
  );

  useEffect(() => {
    sendPromptRef.current = sendPrompt;
  }, [sendPrompt]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const text = inputText;
    setInputText("");
    sendPrompt(text);
  };

  const handleMicClick = () => {
    if (voiceState === "listening") {
      stopManualListen();
    } else if (voiceState === "speaking") {
      stopSpeaking();
    } else if (voiceState === "idle") {
      startManualListen();
    }
  };

  const quickPrompts = [
    "Hey Ultron, introduce yourself",
    "Meeting kal 4 baje set karo",
    "Aaj meri kaun si meetings hain?",
    "Mera YouTube channel kaisa chal raha hai?",
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        googleConnected={googleStatus?.connected}
        elevenLabsReady={elevenLabsReady}
        muted={muted}
        onToggleMute={() => {
          if (!muted) stopSpeaking();
          setMuted(!muted);
        }}
      />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-10 pt-4">
        {/* Top Control Pills */}
        <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setBriefOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-[#ff3046]/45 bg-[#ff3046]/12 px-3.5 py-1.5 font-mono text-xs tracking-wider text-white shadow-[0_0_16px_rgba(255,48,70,0.2)] transition hover:bg-[#ff3046]/25"
          >
            <Sunrise className="h-3.5 w-3.5 text-[#ff3046]" />
            MORNING BRIEF
          </button>

          <button
            type="button"
            onClick={() => setMeetingOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3.5 py-1.5 font-mono text-xs tracking-wider text-[#00f0ff] shadow-[0_0_16px_rgba(0,240,255,0.16)] transition hover:bg-[#00f0ff]/20"
          >
            <Radio className="h-3.5 w-3.5" />
            MEETING MODE
          </button>

          <button
            type="button"
            onClick={() => setWakeMode((w) => !w)}
            disabled={!speechSupported}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs tracking-wider transition ${
              wakeMode
                ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.22)]"
                : "border-zinc-700 bg-black/50 text-zinc-400 hover:border-[#00f0ff]/40 hover:text-zinc-200"
            }`}
          >
            <Ear className="h-3.5 w-3.5" />
            &ldquo;HEY ULTRON&rdquo; {wakeMode ? "ON" : "OFF"}
          </button>

          <select
            aria-label="Speech recognition language"
            value={lang}
            onChange={(e) =>
              setLang(e.target.value as "en-IN" | "hi-IN" | "en-US")
            }
            className="rounded-full border border-zinc-700 bg-[#070810] px-3 py-1.5 font-mono text-xs text-zinc-300 focus:border-[#00f0ff] focus:outline-none"
          >
            <option value="en-IN">EN + Hinglish (IN)</option>
            <option value="hi-IN">Hindi (IN)</option>
            <option value="en-US">English (US)</option>
          </select>

          <button
            type="button"
            onClick={openVoicePicker}
            className="flex items-center gap-1.5 rounded-full border border-zinc-700 bg-[#070810] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-[#00f0ff]/50 hover:text-[#00f0ff]"
          >
            <Sliders className="h-3.5 w-3.5 text-[#ff3046]" />
            VOICE ID
          </button>
        </div>

        {/* Warnings */}
        {ttsWarning && (
          <div className="mx-auto mb-2 max-w-xl rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-center font-mono text-[11px] text-amber-200">
            {ttsWarning}
          </div>
        )}

        {!speechSupported && (
          <div className="mx-auto mb-2 max-w-xl rounded-xl border border-[#ff3046]/35 bg-[#ff3046]/10 px-3.5 py-2 text-center font-mono text-[11px] text-[#ff9aa6]">
            Web Speech API isn&apos;t available in this browser — use Chrome /
            Edge / Android Chrome for voice, or type commands below.
          </div>
        )}

        {/* Centre Animated Red Core */}
        <UltronCore
          state={voiceState}
          audioLevel={audioLevel}
          wakeMode={wakeMode}
          interimText={interimText}
        />

        {/* Big Mic Button */}
        <div className="my-3 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleMicClick}
            disabled={voiceState === "thinking" || !speechSupported}
            aria-label={
              voiceState === "listening"
                ? "Stop listening"
                : voiceState === "speaking"
                  ? "Stop speaking"
                  : "Talk to Ultron"
            }
            className={`group relative flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all duration-200 active:scale-95 disabled:opacity-50 ${
              voiceState === "listening"
                ? "border-[#00f0ff] bg-[#ff3046] text-white shadow-[0_0_40px_rgba(255,48,70,0.85),0_0_70px_rgba(0,240,255,0.45)]"
                : voiceState === "speaking"
                  ? "border-[#00f0ff] bg-[#0b1322] text-[#00f0ff] shadow-[0_0_30px_rgba(0,240,255,0.45)]"
                  : "border-[#ff3046]/80 bg-gradient-to-b from-[#ff3046]/25 to-black text-white shadow-[0_0_32px_rgba(255,48,70,0.45)] hover:border-[#ff3046] hover:shadow-[0_0_45px_rgba(255,48,70,0.75)]"
            }`}
          >
            {voiceState === "listening" ? (
              <MicOff className="h-8 w-8 animate-pulse" />
            ) : (
              <Mic className="h-8 w-8 transition-transform group-hover:scale-110" />
            )}
          </button>
          <span className="font-mono text-[11px] tracking-[0.2em] text-zinc-400">
            {voiceState === "listening"
              ? "TAP TO SEND"
              : voiceState === "speaking"
                ? "TAP TO INTERRUPT"
                : "TAP MIC TO TALK TO ULTRON"}
          </span>
        </div>

        {/* Text Command Input */}
        <form
          onSubmit={handleFormSubmit}
          className="ultron-panel mx-auto mt-1 flex w-full max-w-2xl items-center gap-2 rounded-2xl p-2"
        >
          <input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='Command ULTRON (e.g. "Meeting kal 4 baje set karo")...'
            className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || voiceState === "thinking"}
            className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 font-mono text-xs font-semibold tracking-wider text-white shadow-[0_0_16px_rgba(255,48,70,0.45)] transition hover:bg-[#ff465a] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            SEND
          </button>
        </form>

        {/* Quick Prompts */}
        {messages.length === 0 && (
          <div className="mx-auto mt-3 flex max-w-2xl flex-wrap justify-center gap-2">
            {quickPrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendPrompt(p)}
                className="rounded-full border border-zinc-800 bg-black/60 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-[#00f0ff]/50 hover:text-[#00f0ff]"
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {/* Chat History Below */}
        <section className="mx-auto mt-6 w-full max-w-2xl space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-mono text-xs tracking-[0.22em] text-zinc-400">
              NEURAL LOG ({messages.length}) • MEMORIES LOADED ({memories.length})
            </h2>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="flex items-center gap-1 font-mono text-[11px] text-zinc-500 transition hover:text-[#ff3046]"
              >
                <Trash2 className="h-3 w-3" />
                CLEAR LOG
              </button>
            )}
          </div>

          {messages.length === 0 ? (
            <div className="ultron-panel rounded-2xl p-6 text-center text-sm text-zinc-400">
              <p className="font-mono text-xs tracking-wider text-[#00f0ff]">
                AWAITING DIRECTIVE
              </p>
              <p className="mt-1">
                Tap the mic or say &ldquo;Hey Ultron&rdquo; (when Wake Mode is
                ON). Speak in English or Hinglish — I adapt instantly, Boss.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {[...messages].reverse().map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl p-4 ${
                    msg.role === "user"
                      ? "ml-6 border border-[#00f0ff]/30 bg-[#070d18]/85"
                      : "ultron-panel mr-6"
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`font-mono text-[10px] font-bold tracking-[0.2em] ${
                        msg.role === "user"
                          ? "text-[#00f0ff]"
                          : "text-[#ff3046]"
                      }`}
                    >
                      {msg.role === "user" ? "BOSS" : "ULTRON"}
                    </span>
                    <div className="flex items-center gap-2">
                      {msg.role === "assistant" && (
                        <button
                          type="button"
                          onClick={() => speak(msg.content)}
                          className="text-zinc-400 transition hover:text-[#00f0ff]"
                          title="Replay voice"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="font-mono text-[10px] text-zinc-500">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-zinc-100">
                    {msg.content}
                  </p>

                  {/* Newly extracted memory badges */}
                  {msg.newMemories && msg.newMemories.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-zinc-800/80 pt-2">
                      {msg.newMemories.map((mem) => (
                        <span
                          key={mem.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[#00f0ff]/35 bg-[#00f0ff]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#00f0ff]"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          Saved [{mem.category}]: {mem.content}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Calendar Action feedback */}
                  {msg.actionResult && msg.actionResult.status !== "none" && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-2 text-xs">
                      {msg.actionResult.status === "created" && (
                        <a
                          href={msg.actionResult.eventLink || "/workspace"}
                          target={
                            msg.actionResult.eventLink ? "_blank" : undefined
                          }
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          {msg.actionResult.message}
                        </a>
                      )}

                      {msg.actionResult.status === "needs_google_auth" && (
                        <a
                          href="/api/auth/google?mode=readonly&returnTo=/"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f0ff]/50 bg-[#00f0ff]/15 px-3 py-1 font-mono text-[11px] text-[#00f0ff]"
                        >
                          Connect Google Account
                        </a>
                      )}

                      {msg.actionResult.status === "needs_google_write" && (
                        <a
                          href="/api/auth/google?mode=calendar_write&returnTo=/"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/15 px-3 py-1 font-mono text-[11px] text-[#ff8b99]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          Grant Calendar Write Permission
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <MorningBriefModal
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        watchlist={watchlist}
        onUpdateWatchlist={setWatchlist}
        memories={memories}
        onSpeak={(txt) => speak(txt)}
      />

      <MeetingModeModal
        open={meetingOpen}
        onClose={() => setMeetingOpen(false)}
        onSaveMemories={(items, src) => addExtractedMemories(items, src)}
        onSpeak={(txt) => speak(txt)}
      />

      {voiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="ultron-panel w-full max-w-lg space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-[#ff3046]/25 pb-3">
              <h2
                className="text-sm font-bold tracking-[0.2em] text-white"
                style={{ fontFamily: "var(--font-orbitron)" }}
              >
                ELEVENLABS VOICE ID
              </h2>
              <button
                type="button"
                onClick={() => setVoiceModalOpen(false)}
                className="rounded-full border border-zinc-700 p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block font-mono text-[11px] text-zinc-400">
                ACTIVE VOICE ID (CURRENT:{" "}
                <span className="text-[#00f0ff]">
                  {voiceId || defaultVoiceId}
                </span>
                )
              </label>
              <div className="flex gap-2">
                <input
                  value={customVoiceInput}
                  onChange={(e) => setCustomVoiceInput(e.target.value)}
                  placeholder="Paste ElevenLabs Voice ID..."
                  className="flex-1 rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 font-mono text-xs text-white focus:border-[#00f0ff] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingVoice || !customVoiceInput.trim()}
                  onClick={() => applyVoiceId(customVoiceInput)}
                  className="rounded-xl bg-[#ff3046] px-4 py-2 font-mono text-xs font-semibold text-white hover:bg-[#ff465a] disabled:opacity-50"
                >
                  {savingVoice ? "SAVING..." : "APPLY"}
                </button>
              </div>
            </div>

            {availableVoices.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono text-[11px] text-zinc-400">
                  YOUR ACCOUNT VOICES (CLICK TO SELECT)
                </p>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {availableVoices.map((v) => {
                    const active = (voiceId || defaultVoiceId) === v.voiceId;
                    return (
                      <button
                        key={v.voiceId}
                        type="button"
                        onClick={() => applyVoiceId(v.voiceId)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          active
                            ? "border-[#00f0ff] bg-[#00f0ff]/15 text-white"
                            : "border-zinc-800 bg-black/50 text-zinc-300 hover:border-[#ff3046]/50"
                        }`}
                      >
                        <div>
                          <span className="font-semibold text-white">
                            {v.name}
                          </span>
                          <span className="ml-2 font-mono text-[10px] text-zinc-400">
                            {v.category}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#00f0ff]">
                          {v.voiceId}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
