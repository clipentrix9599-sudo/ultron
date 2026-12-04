import type { MemoryCategory, MemoryItem } from "./types";

export const MEMORY_STORAGE_KEY = "ultron_memories_v1";
export const WATCHLIST_STORAGE_KEY = "ultron_watchlist_v1";
export const CHAT_STORAGE_KEY = "ultron_chat_v1";

export const DEFAULT_WATCHLIST = [
  "RELIANCE.NS",
  "TCS.NS",
  "HDFCBANK.NS",
  "NVDA",
  "AAPL",
];

export const MEMORY_CATEGORIES: Array<{
  value: MemoryCategory;
  label: string;
  color: string;
}> = [
  { value: "identity", label: "Identity", color: "text-[#00f0ff] border-[#00f0ff]/40 bg-[#00f0ff]/10" },
  { value: "goal", label: "Goals", color: "text-[#ff3046] border-[#ff3046]/40 bg-[#ff3046]/10" },
  { value: "preference", label: "Preferences", color: "text-purple-300 border-purple-400/40 bg-purple-500/10" },
  { value: "person", label: "People", color: "text-amber-300 border-amber-400/40 bg-amber-500/10" },
  { value: "task", label: "Tasks", color: "text-emerald-300 border-emerald-400/40 bg-emerald-500/10" },
  { value: "meeting_note", label: "Meeting Notes", color: "text-sky-300 border-sky-400/40 bg-sky-500/10" },
];

/**
 * Selects the most relevant memories for a given prompt using keyword overlap,
 * importance weighting, and recency, capped at `limit` items.
 */
export function selectRelevantMemories(
  memories: MemoryItem[],
  query: string,
  limit = 14
): MemoryItem[] {
  if (!memories.length) return [];

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((t) => t.length > 2);

  const scored = memories.map((m) => {
    const hay = `${m.category} ${m.content}`.toLowerCase();
    let score = m.importance * 2;
    if (m.category === "identity" || m.category === "goal") {
      score += 3;
    }
    for (const token of tokens) {
      if (hay.includes(token)) score += 4;
    }
    const ageHours =
      (Date.now() - new Date(m.updatedAt || m.createdAt).getTime()) / 3_600_000;
    if (!Number.isNaN(ageHours)) {
      score += Math.max(0, 2 - ageHours / 48);
    }
    return { item: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Deduplicates newly extracted memories against existing memories.
 */
export function mergeExtractedMemories(
  existing: MemoryItem[],
  extracted: Array<{ category: MemoryCategory; content: string; importance?: number }>,
  source: "chat" | "meeting"
): { updated: MemoryItem[]; added: MemoryItem[] } {
  const now = new Date().toISOString();
  const normalizedExisting = new Set(
    existing.map((m) => m.content.trim().toLowerCase())
  );

  const added: MemoryItem[] = [];
  for (const raw of extracted) {
    const clean = raw.content?.trim();
    if (!clean || clean.length < 4) continue;
    const key = clean.toLowerCase();
    if (normalizedExisting.has(key)) continue;

    // Also skip near-exact substring duplicates
    const isDup = existing.some(
      (e) =>
        e.content.toLowerCase().includes(key) ||
        key.includes(e.content.toLowerCase())
    );
    if (isDup) continue;

    normalizedExisting.add(key);
    added.push({
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      category: raw.category,
      content: clean,
      importance: Math.min(5, Math.max(1, raw.importance ?? 3)),
      source,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    updated: [...added, ...existing],
    added,
  };
}
