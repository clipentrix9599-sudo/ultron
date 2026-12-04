import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const configured = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const defaultVoiceId =
    process.env.ELEVENLABS_VOICE_ID?.trim() || "FmBhnvP58BK0vz65OOj7";
  return NextResponse.json({
    configured,
    voiceIdConfigured: Boolean(defaultVoiceId),
    defaultVoiceId,
  });
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    const defaultVoiceId =
      process.env.ELEVENLABS_VOICE_ID?.trim() || "FmBhnvP58BK0vz65OOj7";
    const modelId =
      process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_flash_v2_5";

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "ELEVENLABS_API_KEY is not configured yet.",
          code: "ELEVENLABS_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      text?: string;
      voiceId?: string;
    };
    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Text is required for TTS." },
        { status: 400 }
      );
    }

    const requestedVoice = body.voiceId?.trim();
    const voiceId =
      requestedVoice && /^[A-Za-z0-9_-]{8,64}$/.test(requestedVoice)
        ? requestedVoice
        : defaultVoiceId;

    const cleanText = text.slice(0, 2200);
    const client = new ElevenLabsClient({ apiKey });

    const audioStream = await client.textToSpeech.stream(voiceId, {
      text: cleanText,
      modelId,
      outputFormat: "mp3_44100_128",
      voiceSettings: {
        stability: 0.45,
        similarityBoost: 0.82,
        style: 0.35,
        useSpeakerBoost: true,
      },
    });

    return new Response(audioStream, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "TTS error";
    const status = message.includes("402")
      ? 402
      : message.includes("401")
        ? 401
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
