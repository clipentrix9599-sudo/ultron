"use client";

import type { CoreVoiceState } from "@/hooks/useUltronSpeech";

export function UltronCore({
  state,
  audioLevel,
  wakeMode,
  interimText,
}: {
  state: CoreVoiceState;
  audioLevel: number;
  wakeMode: boolean;
  interimText?: string;
}) {
  const isListening = state === "listening";
  const isThinking = state === "thinking";
  const isSpeaking = state === "speaking";

  const dynamicScale = isSpeaking
    ? 1 + audioLevel * 0.34
    : isListening
      ? 1.07
      : 1;

  const statusLabel = isListening
    ? "LISTENING // VOICE CAPTURE"
    : isThinking
      ? "NEURAL SYNTHESIS // GEMINI"
      : isSpeaking
        ? "VOCALIZING // ELEVENLABS"
        : wakeMode
          ? 'STANDBY // "HEY ULTRON" ARMED'
          : "SYSTEMS ONLINE // READY, BOSS";

  const bars = [0.45, 0.85, 0.65, 1.0, 0.72, 0.92, 0.55];

  return (
    <div className="relative flex flex-col items-center justify-center py-4 select-none">
      {/* Ambient red & cyan aura */}
      <div
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-3xl transition-all duration-300 sm:h-80 sm:w-80"
        style={{
          background: isThinking
            ? "radial-gradient(circle, rgba(0,240,255,0.28) 0%, rgba(255,48,70,0.18) 55%, transparent 75%)"
            : "radial-gradient(circle, rgba(255,48,70,0.34) 0%, rgba(0,240,255,0.14) 55%, transparent 75%)",
          transform: `scale(${isSpeaking ? 1 + audioLevel * 0.25 : 1})`,
        }}
      />

      {/* Core HUD Container */}
      <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
        {/* Listening ripples */}
        {isListening && (
          <>
            <span className="animate-ripple absolute inset-2 rounded-full border border-[#ff3046]/65" />
            <span
              className="animate-ripple absolute inset-2 rounded-full border border-[#00f0ff]/45"
              style={{ animationDelay: "0.7s" }}
            />
          </>
        )}

        {/* Outer rotating cyan telemetry ring */}
        <svg
          viewBox="0 0 240 240"
          className={`absolute inset-0 h-full w-full ${
            isThinking ? "animate-spin-fast" : "animate-spin-slow"
          }`}
        >
          <circle
            cx="120"
            cy="120"
            r="110"
            fill="none"
            stroke="rgba(0, 240, 255, 0.38)"
            strokeWidth="1.5"
            strokeDasharray="18 10 4 10"
          />
          <circle
            cx="120"
            cy="120"
            r="98"
            fill="none"
            stroke="rgba(255, 48, 70, 0.35)"
            strokeWidth="1"
            strokeDasharray="40 16"
          />
        </svg>

        {/* Inner counter-rotating crimson arc ring */}
        <svg
          viewBox="0 0 240 240"
          className="animate-spin-reverse absolute inset-4 h-[calc(100%-2rem)] w-[calc(100%-2rem)]"
        >
          <circle
            cx="120"
            cy="120"
            r="92"
            fill="none"
            stroke="#ff3046"
            strokeOpacity={isSpeaking || isListening ? 0.85 : 0.45}
            strokeWidth="2.5"
            strokeDasharray="65 35 20 35"
            strokeLinecap="round"
          />
          <circle
            cx="120"
            cy="120"
            r="76"
            fill="none"
            stroke="#00f0ff"
            strokeOpacity={isThinking ? 0.9 : 0.35}
            strokeWidth="1.5"
            strokeDasharray="12 18"
          />
        </svg>

        {/* Glowing Red Plasma Core */}
        <div
          className={`relative flex h-28 w-28 items-center justify-center rounded-full transition-transform duration-75 sm:h-32 sm:w-32 ${
            isListening
              ? "animate-core-listen"
              : !isSpeaking
                ? "animate-core-breathe"
                : ""
          }`}
          style={{
            transform: isSpeaking ? `scale(${dynamicScale})` : undefined,
            background:
              "radial-gradient(circle at 42% 38%, #ffd1d8 0%, #ff3046 38%, #9b0b22 76%, #240209 100%)",
            boxShadow: isSpeaking
              ? `0 0 ${45 + audioLevel * 65}px rgba(255, 48, 70, 0.95), 0 0 ${
                  75 + audioLevel * 85
                }px rgba(0, 240, 255, 0.42)`
              : "0 0 40px rgba(255, 48, 70, 0.72), 0 0 85px rgba(0, 240, 255, 0.25)",
          }}
        >
          {/* Inner HUD pupil */}
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-black/30 backdrop-blur-sm">
            {isSpeaking ? (
              <div className="flex h-6 items-end gap-0.5">
                {bars.map((mult, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-white transition-all duration-75"
                    style={{
                      height: `${Math.max(
                        20,
                        Math.min(100, (0.25 + audioLevel * mult) * 100)
                      )}%`,
                    }}
                  />
                ))}
              </div>
            ) : (
              <div
                className={`h-3.5 w-3.5 rounded-full transition-all ${
                  isThinking
                    ? "bg-[#00f0ff] shadow-[0_0_16px_#00f0ff]"
                    : "bg-white shadow-[0_0_16px_#ff3046]"
                }`}
              />
            )}
          </div>
        </div>
      </div>

      {/* Telemetry Status */}
      <div className="mt-2 flex flex-col items-center gap-1.5 text-center">
        <span
          className={`rounded-full border px-3 py-1 font-mono text-[11px] tracking-[0.22em] ${
            isThinking
              ? "border-[#00f0ff]/50 bg-[#00f0ff]/10 text-[#00f0ff]"
              : isListening || isSpeaking
                ? "border-[#ff3046]/60 bg-[#ff3046]/15 text-[#ff8b99]"
                : "border-zinc-800 bg-black/60 text-zinc-400"
          }`}
        >
          {statusLabel}
        </span>

        {interimText && (
          <p className="mt-1 max-w-md rounded-lg border border-[#00f0ff]/25 bg-[#060913]/90 px-3 py-1.5 text-xs text-[#00f0ff] shadow-[0_0_15px_rgba(0,240,255,0.12)]">
            “{interimText}”
          </p>
        )}
      </div>
    </div>
  );
}
