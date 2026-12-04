"use client";

import { useMemo, useState } from "react";
import {
  Brain,
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useMemoryStore } from "@/hooks/useMemoryStore";
import { MEMORY_CATEGORIES } from "@/lib/memory-utils";
import type { MemoryCategory, MemoryItem } from "@/lib/types";

export default function MemoryPage() {
  const {
    hydrated,
    memories,
    addManualMemory,
    updateMemory,
    deleteMemory,
    clearMemories,
  } = useMemoryStore();

  const [filterCat, setFilterCat] = useState<MemoryCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("identity");
  const [newContent, setNewContent] = useState("");
  const [newImportance, setNewImportance] = useState(4);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] =
    useState<MemoryCategory>("identity");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterCat !== "all" && m.category !== filterCat) return false;
      if (q && !m.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [memories, filterCat, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    addManualMemory(newCategory, newContent, newImportance);
    setNewContent("");
  };

  const startEdit = (m: MemoryItem) => {
    setEditingId(m.id);
    setEditContent(m.content);
    setEditCategory(m.category);
  };

  const saveEdit = (id: string) => {
    if (!editContent.trim()) return;
    updateMemory(id, {
      content: editContent.trim(),
      category: editCategory,
    });
    setEditingId(null);
  };

  const badgeClass = (cat: MemoryCategory) =>
    MEMORY_CATEGORIES.find((c) => c.value === cat)?.color ||
    "text-zinc-300 border-zinc-700 bg-zinc-800";

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1
              className="flex items-center gap-2.5 text-xl font-bold tracking-[0.18em] text-white"
              style={{ fontFamily: "var(--font-orbitron)" }}
            >
              <Brain className="h-6 w-6 text-[#ff3046]" />
              ULTRON MEMORY VAULT
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Facts saved automatically from chats and Meeting Mode. Relevant
              memories are injected into every ULTRON request.
            </p>
          </div>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (confirm("Wipe all stored memories, Boss?")) clearMemories();
              }}
              className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3.5 py-2 font-mono text-xs text-[#ff8b99] transition hover:bg-[#ff3046]/25"
            >
              WIPE VAULT
            </button>
          )}
        </div>

        {/* Add Memory Form */}
        <form
          onSubmit={handleAdd}
          className="ultron-panel space-y-3 rounded-2xl p-4"
        >
          <div className="font-mono text-xs tracking-wider text-[#00f0ff]">
            STORE NEW MEMORY
          </div>
          <div className="flex flex-wrap gap-2.5">
            <select
              value={newCategory}
              onChange={(e) =>
                setNewCategory(e.target.value as MemoryCategory)
              }
              className="rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 font-mono text-xs text-white focus:border-[#00f0ff] focus:outline-none"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g., My name is Tushar; launch AI agency by Q2; prefer morning workouts..."
              className="min-w-[220px] flex-1 rounded-xl border border-zinc-700 bg-black/70 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#00f0ff] focus:outline-none"
            />

            <select
              value={newImportance}
              onChange={(e) => setNewImportance(Number(e.target.value))}
              className="rounded-xl border border-zinc-700 bg-black/70 px-3 py-2 font-mono text-xs text-zinc-300 focus:border-[#00f0ff] focus:outline-none"
            >
              <option value={5}>Priority 5 (Core)</option>
              <option value={4}>Priority 4 (High)</option>
              <option value={3}>Priority 3 (Normal)</option>
              <option value={2}>Priority 2 (Low)</option>
            </select>

            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 font-mono text-xs font-semibold tracking-wider text-white shadow-[0_0_16px_rgba(255,48,70,0.4)] hover:bg-[#ff465a]"
            >
              <Plus className="h-4 w-4" />
              ADD FACT
            </button>
          </div>
        </form>

        {/* Search & Category Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat("all")}
              className={`rounded-full border px-3 py-1 font-mono text-xs transition ${
                filterCat === "all"
                  ? "border-[#ff3046] bg-[#ff3046]/20 text-white"
                  : "border-zinc-800 bg-black/50 text-zinc-400 hover:text-white"
              }`}
            >
              ALL ({memories.length})
            </button>
            {MEMORY_CATEGORIES.map((c) => {
              const count = memories.filter(
                (m) => m.category === c.value
              ).length;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setFilterCat(c.value)}
                  className={`rounded-full border px-3 py-1 font-mono text-xs transition ${
                    filterCat === c.value
                      ? "border-[#00f0ff] bg-[#00f0ff]/15 text-[#00f0ff]"
                      : "border-zinc-800 bg-black/50 text-zinc-400 hover:text-white"
                  }`}
                >
                  {c.label.toUpperCase()} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memories..."
              className="w-full rounded-xl border border-zinc-800 bg-black/60 py-2 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#00f0ff] focus:outline-none"
            />
          </div>
        </div>

        {/* Memory List */}
        {!hydrated ? (
          <div className="py-12 text-center font-mono text-xs text-zinc-500">
            LOADING MEMORY MATRIX...
          </div>
        ) : filtered.length === 0 ? (
          <div className="ultron-panel rounded-2xl p-10 text-center text-sm text-zinc-400">
            No memories match this filter yet. Chat with ULTRON or add facts
            above!
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((mem) => (
              <div
                key={mem.id}
                className="ultron-panel flex flex-col justify-between gap-3 rounded-2xl p-4"
              >
                {editingId === mem.id ? (
                  <div className="space-y-2.5">
                    <select
                      value={editCategory}
                      onChange={(e) =>
                        setEditCategory(e.target.value as MemoryCategory)
                      }
                      className="rounded-lg border border-zinc-700 bg-black px-2.5 py-1 font-mono text-xs text-white"
                    >
                      {MEMORY_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full rounded-xl border border-[#00f0ff]/40 bg-black/80 p-2.5 text-sm text-white focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300"
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(mem.id)}
                        className="flex items-center gap-1 rounded-lg bg-[#00f0ff] px-3 py-1 text-xs font-semibold text-black"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${badgeClass(
                            mem.category
                          )}`}
                        >
                          {mem.category.replace("_", " ")}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          SRC: {mem.source.toUpperCase()} • P{mem.importance}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-zinc-100">
                        {mem.content}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2">
                      <span className="font-mono text-[10px] text-zinc-500">
                        {new Date(mem.updatedAt).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(mem)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:border-[#00f0ff]/50 hover:text-[#00f0ff]"
                          title="Edit memory"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMemory(mem.id)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:border-[#ff3046]/60 hover:text-[#ff3046]"
                          title="Delete memory"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
