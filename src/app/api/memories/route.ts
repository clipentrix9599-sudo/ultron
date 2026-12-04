import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import type { MemoryItem } from "@/lib/types";

export const runtime = "nodejs";

const DATA_FILE = path.join(process.cwd(), "data", "memories.json");

async function readLocalMemories(): Promise<MemoryItem[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemoryItem[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalMemories(items: MemoryItem[]): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(items, null, 2), "utf8");
    return true;
  } catch {
    // Vercel serverless filesystem is read-only; client localStorage remains primary
    return false;
  }
}

export async function GET() {
  const memories = await readLocalMemories();
  return NextResponse.json({ memories });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { memories?: MemoryItem[] };
    const memories = Array.isArray(body.memories) ? body.memories : [];
    const persistedToDisk = await writeLocalMemories(memories);
    return NextResponse.json({ ok: true, persistedToDisk, count: memories.length });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Sync failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
