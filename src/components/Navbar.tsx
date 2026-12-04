"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brain, Cpu, Globe, Volume2, VolumeX } from "lucide-react";

export function Navbar({
  googleConnected,
  elevenLabsReady,
  muted,
  onToggleMute,
}: {
  googleConnected?: boolean;
  elevenLabsReady?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
}) {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "CORE", icon: Cpu },
    { href: "/workspace", label: "WORKSPACE", icon: Globe },
    { href: "/memory", label: "MEMORY", icon: Brain },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#ff3046]/20 bg-[#030306]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff3046] opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[#ff3046] shadow-[0_0_12px_#ff3046]" />
          </span>
          <span
            className="text-base font-black tracking-[0.26em] text-white sm:text-lg"
            style={{ fontFamily: "var(--font-orbitron)" }}
          >
            ULTRON
          </span>
          <span className="hidden rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-[#00f0ff] sm:inline-block">
            MK-IV
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs tracking-wider transition ${
                  active
                    ? "border border-[#ff3046]/60 bg-[#ff3046]/15 text-white shadow-[0_0_18px_rgba(255,48,70,0.25)]"
                    : "border border-transparent text-zinc-400 hover:border-[#00f0ff]/30 hover:text-[#00f0ff]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {typeof elevenLabsReady === "boolean" && (
            <span
              title={
                elevenLabsReady
                  ? "ElevenLabs Voice Online"
                  : "ElevenLabs Key Pending"
              }
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-wider md:inline-flex ${
                elevenLabsReady
                  ? "border-[#00f0ff]/35 bg-[#00f0ff]/10 text-[#00f0ff]"
                  : "border-amber-400/35 bg-amber-500/10 text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  elevenLabsReady ? "bg-[#00f0ff]" : "bg-amber-400"
                }`}
              />
              VOICE
            </span>
          )}

          {typeof googleConnected === "boolean" && (
            <Link
              href="/workspace"
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-wider sm:inline-flex ${
                googleConnected
                  ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-700 bg-zinc-900/70 text-zinc-400 hover:border-[#00f0ff]/40 hover:text-[#00f0ff]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  googleConnected ? "bg-emerald-400" : "bg-zinc-500"
                }`}
              />
              {googleConnected ? "GOOGLE LINKED" : "LINK GOOGLE"}
            </Link>
          )}

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? "Unmute Ultron Voice" : "Mute Ultron Voice"}
              className={`rounded-full border p-2 transition ${
                muted
                  ? "border-[#ff3046]/50 bg-[#ff3046]/15 text-[#ff3046]"
                  : "border-[#00f0ff]/30 bg-[#070b14] text-[#00f0ff] hover:border-[#00f0ff]"
              }`}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
