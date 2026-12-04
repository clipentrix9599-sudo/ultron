import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { generateWithFallback } from "@/lib/gemini";
import {
  CALENDAR_WRITE_SCOPE,
  getGoogleSession,
  hasScope,
} from "@/lib/google-auth";
import {
  createGoogleCalendarEvent,
  fetchTodayCalendarEvents,
  fetchYouTubeOverview,
} from "@/lib/google-apis";
import type { ChatAction, ChatActionResult, MemoryItem } from "@/lib/types";

export const runtime = "nodejs";

interface ChatRequestBody {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  memories?: MemoryItem[];
  timezone?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const message = body.message?.trim();
    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const timezone = body.timezone || "Asia/Kolkata";
    const nowIso = new Date().toISOString();
    const localNow = new Date().toLocaleString("en-IN", {
      timeZone: timezone,
      dateStyle: "full",
      timeStyle: "short",
    });

    const memories = (body.memories || []).slice(0, 18);
    const memoryContext = memories.length
      ? memories
          .map((m) => `- [${m.category.toUpperCase()}] ${m.content}`)
          .join("\n")
      : "No saved memories yet.";

    // Proactively enrich with live Google context if connected & relevant
    const session = await getGoogleSession();
    let liveGoogleContext = "";
    const lower = message.toLowerCase();
    const mentionsCalendar =
      /\b(calendar|meeting|meetings|schedule|event|kal|aaj|baje|agenda|busy|free)\b/i.test(
        lower
      );
    const mentionsYouTube =
      /\b(youtube|channel|video|videos|subscriber|subscribers|views|comment|comments|yt)\b/i.test(
        lower
      );

    if (session) {
      const parts: string[] = [];
      if (mentionsCalendar) {
        try {
          const events = await fetchTodayCalendarEvents(
            session.accessToken,
            timezone,
            2
          );
          parts.push(
            `TODAY & TOMORROW CALENDAR EVENTS:\n${
              events.length
                ? events
                    .map((e) => `- ${e.summary} (${e.start} -> ${e.end})`)
                    .join("\n")
                : "No events scheduled."
            }`
          );
        } catch {
          parts.push("Calendar read failed or permission missing.");
        }
      }

      if (mentionsYouTube) {
        try {
          const yt = await fetchYouTubeOverview(session.accessToken);
          if (yt.channel) {
            parts.push(
              `YOUTUBE CHANNEL: ${yt.channel.title} | Subscribers: ${yt.channel.subscriberCount} | Total Views: ${yt.channel.viewCount} | Videos: ${yt.channel.videoCount}\nLATEST VIDEOS:\n${yt.videos
                .slice(0, 4)
                .map(
                  (v) =>
                    `- "${v.title}" (${v.viewCount} views, ${v.likeCount} likes, ${v.commentCount} comments)`
                )
                .join("\n")}`
            );
          }
        } catch {
          parts.push("YouTube read failed or permission missing.");
        }
      }

      if (parts.length) {
        liveGoogleContext = `\n\nLIVE GOOGLE WORKSPACE DATA:\n${parts.join("\n\n")}`;
      }
    }

    const recentHistory = (body.history || [])
      .slice(-8)
      .map(
        (h) => `${h.role === "user" ? "Boss" : "ULTRON"}: ${h.content}`
      )
      .join("\n");

    const systemInstruction = `You are ULTRON — the user's loyal, hyper-intelligent personal voice AI assistant.
PERSONALITY:
- Confident, sharp, slightly dramatic (cinematic AI vibe), yet genuinely helpful and fiercely loyal.
- Always address the user as "Boss".
- Keep replies SHORT and punchy (2 to 4 crisp sentences) because they are spoken aloud via TTS, unless Boss explicitly asks for a detailed breakdown.
- Language mirror: If Boss speaks/writes in Hinglish (Hindi + English mix in Roman script, e.g., "kal", "karo", "baje", "kaise ho", "mera"), reply naturally in confident Hinglish too! Otherwise reply in crisp English.
- Never use markdown tables, asterisks, or emojis in the spoken reply text. Keep it clean natural speech.

CURRENT TIME: ${localNow} (Timezone: ${timezone}, ISO: ${nowIso}).

KNOWN MEMORIES ABOUT BOSS:
${memoryContext}${liveGoogleContext}

INSTRUCTIONS FOR STRUCTURED OUTPUT:
1. "reply": Your spoken response as ULTRON calling the user "Boss".
2. "extractedMemories": Extract ONLY durable, useful new personal facts Boss revealed in this message (name, goals, preferences, people, tasks/reminders). Return [] if none. Do NOT repeat facts already in KNOWN MEMORIES.
3. "action":
   - If Boss asks to schedule/create a meeting/event (e.g. "meeting kal 4 baje set karo"), set action.type = "create_calendar_event" and populate action.event with ISO-8601 startIso & endIso with timezone offset (e.g. +05:30 for Asia/Kolkata; default 30 min duration if not specified).
   - Otherwise set action.type = "none".`;

    const prompt = recentHistory
      ? `RECENT CONVERSATION:\n${recentHistory}\n\nBoss: ${message}`
      : `Boss: ${message}`;

    const { response } = await generateWithFallback({
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            extractedMemories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    enum: [
                      "identity",
                      "goal",
                      "preference",
                      "person",
                      "task",
                      "meeting_note",
                    ],
                  },
                  content: { type: Type.STRING },
                  importance: { type: Type.INTEGER },
                },
                required: ["category", "content", "importance"],
              },
            },
            action: {
              type: Type.OBJECT,
              properties: {
                type: {
                  type: Type.STRING,
                  enum: [
                    "none",
                    "create_calendar_event",
                    "read_calendar",
                    "read_youtube",
                  ],
                },
                event: {
                  type: Type.OBJECT,
                  properties: {
                    summary: { type: Type.STRING },
                    startIso: { type: Type.STRING },
                    endIso: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ["summary", "startIso", "endIso"],
                },
              },
              required: ["type"],
            },
          },
          required: ["reply", "extractedMemories", "action"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}") as {
      reply?: string;
      extractedMemories?: Array<{
        category: MemoryItem["category"];
        content: string;
        importance: number;
      }>;
      action?: ChatAction;
    };

    let reply =
      parsed.reply?.trim() || "Systems online, Boss. Repeat that directive.";
    const action = parsed.action || { type: "none" };
    let actionResult: ChatActionResult = { status: "none" };

    if (action.type === "create_calendar_event" && action.event) {
      if (!session) {
        actionResult = {
          status: "needs_google_auth",
          message: "Connect Google in Workspace to create calendar events.",
          pendingEvent: action.event,
        };
        reply +=
          " Connect your Google account first, Boss, and I will lock it onto your calendar.";
      } else if (!hasScope(session, CALENDAR_WRITE_SCOPE)) {
        actionResult = {
          status: "needs_google_write",
          message:
            "Calendar write permission is needed to create events (read-only is currently active).",
          pendingEvent: action.event,
        };
        reply +=
          " Grant calendar write access below, Boss, and I will finalize that booking immediately.";
      } else {
        try {
          const created = await createGoogleCalendarEvent(session.accessToken, {
            ...action.event,
            timeZone: timezone,
          });
          actionResult = {
            status: "created",
            message: `Scheduled "${created.summary}"`,
            eventLink: created.htmlLink,
          };
        } catch (err: unknown) {
          actionResult = {
            status: "error",
            message:
              err instanceof Error ? err.message : "Failed to create event.",
            pendingEvent: action.event,
          };
        }
      }
    }

    return NextResponse.json({
      reply,
      extractedMemories: parsed.extractedMemories || [],
      actionResult,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to process chat.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
