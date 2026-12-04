import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const currentDefault =
    process.env.ELEVENLABS_VOICE_ID?.trim() || "FmBhnvP58BK0vz65OOj7";

  if (!apiKey) {
    return NextResponse.json({
      configured: false,
      defaultVoiceId: currentDefault,
      voices: [],
    });
  }

  try {
    const client = new ElevenLabsClient({ apiKey });
    const res = await client.voices.getAll();
    const voices = (res.voices || []).map((v) => ({
      voiceId: v.voiceId,
      name: v.name || "Unnamed Voice",
      category: v.category || "custom",
      description: v.description || "",
      previewUrl: v.previewUrl || "",
    }));

    return NextResponse.json({
      configured: true,
      defaultVoiceId: currentDefault,
      voices,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to load voices.";
    return NextResponse.json(
      {
        configured: true,
        defaultVoiceId: currentDefault,
        voices: [],
        error: msg,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { voiceId?: string };
    const voiceId = body.voiceId?.trim();
    if (!voiceId || !/^[A-Za-z0-9_-]{8,64}$/.test(voiceId)) {
      return NextResponse.json(
        { error: "Invalid Voice ID format." },
        { status: 400 }
      );
    }

    let persistedToEnvLocal = false;
    try {
      const envLocalPath = path.join(process.cwd(), ".env.local");
      const content = await fs.readFile(envLocalPath, "utf8");
      const updated = /^ELEVENLABS_VOICE_ID=.*$/m.test(content)
        ? content.replace(
            /^ELEVENLABS_VOICE_ID=.*$/m,
            `ELEVENLABS_VOICE_ID=${voiceId}`
          )
        : `${content.trimEnd()}\nELEVENLABS_VOICE_ID=${voiceId}\n`;
      await fs.writeFile(envLocalPath, updated, "utf8");
      process.env.ELEVENLABS_VOICE_ID = voiceId;
      persistedToEnvLocal = true;
    } catch {
      // Read-only filesystem on Vercel; browser localStorage still applies
    }

    return NextResponse.json({
      ok: true,
      voiceId,
      persistedToEnvLocal,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to save voice ID.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
