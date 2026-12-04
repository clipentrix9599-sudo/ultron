"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CHAT_STORAGE_KEY,
  DEFAULT_WATCHLIST,
  MEMORY_STORAGE_KEY,
  WATCHLIST_STORAGE_KEY,
  mergeExtractedMemories,
  selectRelevantMemories,
} from "@/lib/memory-utils";
import type { ChatMessage, MemoryCategory, MemoryItem } from "@/lib/types";

export function useMemoryStore() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const rawMem = localStorage.getItem(MEMORY_STORAGE_KEY);
        if (rawMem) {
          const parsed = JSON.parse(rawMem);
          if (Array.isArray(parsed)) setMemories(parsed);
        } else {
          // Seed from local dev server backup if localStorage is empty
          fetch("/api/memories")
            .then((r) => r.json())
            .then((data: { memories?: MemoryItem[] }) => {
              if (Array.isArray(data.memories) && data.memories.length) {
                setMemories(data.memories);
                localStorage.setItem(
                  MEMORY_STORAGE_KEY,
                  JSON.stringify(data.memories)
                );
              }
            })
            .catch(() => undefined);
        }

        const rawWatch = localStorage.getItem(WATCHLIST_STORAGE_KEY);
        if (rawWatch) {
          const parsed = JSON.parse(rawWatch);
          if (Array.isArray(parsed) && parsed.length) setWatchlist(parsed);
        }

        const rawChat = localStorage.getItem(CHAT_STORAGE_KEY);
        if (rawChat) {
          const parsed = JSON.parse(rawChat);
          if (Array.isArray(parsed)) setMessages(parsed);
        }
      } catch {
        // ignore storage errors
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const persistMemories = useCallback((next: MemoryItem[]) => {
    setMemories(next);
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    fetch("/api/memories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memories: next }),
    }).catch(() => undefined);
  }, []);

  const persistWatchlist = useCallback((next: string[]) => {
    setWatchlist(next);
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const persistMessages = useCallback((next: ChatMessage[]) => {
    const trimmed = next.slice(-60);
    setMessages(trimmed);
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore
    }
  }, []);

  const addExtractedMemories = useCallback(
    (
      extracted: Array<{
        category: MemoryCategory;
        content: string;
        importance?: number;
      }>,
      source: "chat" | "meeting"
    ): MemoryItem[] => {
      if (!extracted.length) return [];
      const { updated, added } = mergeExtractedMemories(
        memories,
        extracted,
        source
      );
      if (added.length) {
        persistMemories(updated);
      }
      return added;
    },
    [memories, persistMemories]
  );

  const addManualMemory = useCallback(
    (category: MemoryCategory, content: string, importance = 4) => {
      const now = new Date().toISOString();
      const item: MemoryItem = {
        id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category,
        content: content.trim(),
        importance,
        source: "manual",
        createdAt: now,
        updatedAt: now,
      };
      persistMemories([item, ...memories]);
      return item;
    },
    [memories, persistMemories]
  );

  const updateMemory = useCallback(
    (
      id: string,
      patch: Partial<Pick<MemoryItem, "category" | "content" | "importance">>
    ) => {
      const now = new Date().toISOString();
      const next = memories.map((m) =>
        m.id === id ? { ...m, ...patch, updatedAt: now } : m
      );
      persistMemories(next);
    },
    [memories, persistMemories]
  );

  const deleteMemory = useCallback(
    (id: string) => {
      persistMemories(memories.filter((m) => m.id !== id));
    },
    [memories, persistMemories]
  );

  const clearMemories = useCallback(() => {
    persistMemories([]);
  }, [persistMemories]);

  const getRelevant = useCallback(
    (query: string, limit = 14) =>
      selectRelevantMemories(memories, query, limit),
    [memories]
  );

  return {
    hydrated,
    memories,
    watchlist,
    messages,
    setWatchlist: persistWatchlist,
    setMessages: persistMessages,
    addExtractedMemories,
    addManualMemory,
    updateMemory,
    deleteMemory,
    clearMemories,
    getRelevant,
  };
}
