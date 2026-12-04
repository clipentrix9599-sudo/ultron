"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegister() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handlePrompt);
    return () => window.removeEventListener("beforeinstallprompt", handlePrompt);
  }, []);

  if (!deferredPrompt) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        setDeferredPrompt(null);
      }}
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-[#00f0ff]/40 bg-[#070912]/90 px-4 py-2 text-xs font-medium tracking-wider text-[#00f0ff] shadow-[0_0_20px_rgba(0,240,255,0.25)] backdrop-blur-md transition hover:border-[#00f0ff] hover:bg-[#0b1220]"
    >
      <Download className="h-3.5 w-3.5" />
      INSTALL ULTRON PWA
    </button>
  );
}
