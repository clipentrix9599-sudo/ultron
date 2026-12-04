"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type CoreVoiceState = "idle" | "listening" | "thinking" | "speaking";

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}
interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

const WAKE_REGEX = /\b(hey\s+ultron|ok\s+ultron|hi\s+ultron|ultron|hey\s+electron)\b/i;
const VOICE_STORAGE_KEY = "ultron_voice_id_v1";

function playHudChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    setTimeout(() => ctx.close().catch(() => undefined), 350);
  } catch {
    // ignore audio chime errors
  }
}

export function useUltronSpeech({
  onFinalTranscript,
}: {
  onFinalTranscript: (text: string) => void;
}) {
  const [voiceState, setVoiceState] = useState<CoreVoiceState>("idle");
  const [interimText, setInterimText] = useState("");
  const [wakeMode, setWakeMode] = useState(false);
  const [lang, setLang] = useState<"en-IN" | "hi-IN" | "en-US">("en-IN");
  const [audioLevel, setAudioLevel] = useState(0);
  const [ttsWarning, setTtsWarning] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [voiceId, setVoiceIdState] = useState<string>("");

  const speechSupported = useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined" &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    () => true
  );

  const onFinalRef = useRef(onFinalTranscript);
  const voiceStateRef = useRef(voiceState);
  const wakeModeRef = useRef(wakeMode);
  const langRef = useRef(lang);
  const mutedRef = useRef(muted);
  const voiceIdRef = useRef(voiceId);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const stored = localStorage.getItem(VOICE_STORAGE_KEY);
        if (stored) setVoiceIdState(stored);
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const setVoiceId = useCallback((nextId: string) => {
    const clean = nextId.trim();
    setVoiceIdState(clean);
    try {
      if (clean) localStorage.setItem(VOICE_STORAGE_KEY, clean);
      else localStorage.removeItem(VOICE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
    voiceStateRef.current = voiceState;
    wakeModeRef.current = wakeMode;
    langRef.current = lang;
    mutedRef.current = muted;
    voiceIdRef.current = voiceId;
  }, [onFinalTranscript, voiceState, wakeMode, lang, muted, voiceId]);

  const activeRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = "";
      audioElRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopAudioMeter();
    if (voiceStateRef.current === "speaking") {
      setVoiceState("idle");
    }
  }, [stopAudioMeter]);

  const stopWakeListener = useCallback(() => {
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    }
  }, []);

  const stopManualListen = useCallback(() => {
    if (activeRecRef.current) {
      try {
        activeRecRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, []);

  const startManualListen = useCallback(() => {
    const SpeechRec =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      return;
    }

    stopSpeaking();
    stopWakeListener();

    if (activeRecRef.current) {
      try {
        activeRecRef.current.abort();
      } catch {
        // ignore
      }
      activeRecRef.current = null;
    }

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = langRef.current;

    let finalBuffer = "";
    let delivered = false;

    setVoiceState("listening");
    setInterimText("Listening, Boss...");

    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const text = res[0]?.transcript || "";
        if (res.isFinal) {
          finalBuffer += (finalBuffer ? " " : "") + text.trim();
        } else {
          interim += text;
        }
      }
      const display = (finalBuffer + " " + interim).trim();
      setInterimText(display || "Listening...");
    };

    rec.onerror = () => {
      if (!delivered) {
        setVoiceState("idle");
        setInterimText("");
      }
    };

    rec.onend = () => {
      activeRecRef.current = null;
      const cleaned = finalBuffer.trim();
      setInterimText("");
      if (cleaned && !delivered) {
        delivered = true;
        onFinalRef.current(cleaned);
      } else if (voiceStateRef.current === "listening") {
        setVoiceState("idle");
      }
    };

    activeRecRef.current = rec;
    try {
      rec.start();
    } catch {
      setVoiceState("idle");
      setInterimText("");
    }
  }, [stopSpeaking, stopWakeListener]);

  // Wake phrase "Hey Ultron" background listener
  useEffect(() => {
    if (!wakeMode) {
      stopWakeListener();
      return;
    }

    if (voiceState !== "idle") {
      stopWakeListener();
      return;
    }

    const SpeechRec =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    let cancelled = false;
    const startWake = () => {
      if (cancelled || !wakeModeRef.current || voiceStateRef.current !== "idle")
        return;

      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = langRef.current;

      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const text = res[0]?.transcript || "";
          const match = text.match(WAKE_REGEX);
          if (match) {
            const idx = (match.index ?? 0) + match[0].length;
            const trailing = text.slice(idx).replace(/^[,.\s]+/, "").trim();
            if (res.isFinal && trailing.length >= 3) {
              playHudChime();
              stopWakeListener();
              onFinalRef.current(trailing);
              return;
            } else if (!trailing || res.isFinal) {
              playHudChime();
              stopWakeListener();
              startManualListen();
              return;
            }
          }
        }
      };

      rec.onerror = () => {
        // restart gently on transient no-speech
      };

      rec.onend = () => {
        wakeRecRef.current = null;
        if (
          !cancelled &&
          wakeModeRef.current &&
          voiceStateRef.current === "idle"
        ) {
          setTimeout(startWake, 350);
        }
      };

      wakeRecRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore start collision
      }
    };

    startWake();
    return () => {
      cancelled = true;
      stopWakeListener();
    };
  }, [wakeMode, voiceState, startManualListen, stopWakeListener]);

  const speak = useCallback(
    async (text: string) => {
      if (mutedRef.current || !text.trim()) {
        setVoiceState("idle");
        return;
      }

      stopSpeaking();
      stopWakeListener();
      setVoiceState("speaking");
      setTtsWarning(null);

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            voiceId: voiceIdRef.current || undefined,
          }),
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
          };
          if (errData.code === "ELEVENLABS_NOT_CONFIGURED") {
            setTtsWarning(
              "ElevenLabs key not connected yet — using browser voice fallback."
            );
          } else {
            setTtsWarning(errData.error || "ElevenLabs TTS unavailable.");
          }

          // Fallback to Web Speech Synthesis so Boss still hears Ultron
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            await new Promise<void>((resolve) => {
              const utter = new SpeechSynthesisUtterance(text);
              utter.rate = 1.02;
              utter.pitch = 0.85;
              let tick: ReturnType<typeof setInterval> | null = setInterval(
                () => setAudioLevel(0.25 + Math.random() * 0.45),
                90
              );
              utter.onend = () => {
                if (tick) clearInterval(tick);
                tick = null;
                resolve();
              };
              utter.onerror = () => {
                if (tick) clearInterval(tick);
                tick = null;
                resolve();
              };
              window.speechSynthesis.speak(utter);
            });
          }
          stopAudioMeter();
          setVoiceState("idle");
          return;
        }

        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);
        audio.crossOrigin = "anonymous";
        audioElRef.current = audio;

        // Wire Web Audio AnalyserNode to drive live core reactivity
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === "suspended") {
            await ctx.resume();
          }
          const src = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          analyser.connect(ctx.destination);

          const data = new Uint8Array(analyser.frequencyBinCount);
          const pump = () => {
            if (!audioElRef.current || audioElRef.current.paused) return;
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const avg = sum / data.length / 255;
            setAudioLevel(Math.min(1, avg * 2.2));
            rafRef.current = requestAnimationFrame(pump);
          };
          rafRef.current = requestAnimationFrame(pump);
        } catch {
          // AudioContext unavailable fallback pulse
        }

        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });

        URL.revokeObjectURL(objectUrl);
        audioElRef.current = null;
        stopAudioMeter();
        setVoiceState("idle");
      } catch {
        stopAudioMeter();
        setVoiceState("idle");
      }
    },
    [stopAudioMeter, stopSpeaking, stopWakeListener]
  );

  return {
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
  };
}
