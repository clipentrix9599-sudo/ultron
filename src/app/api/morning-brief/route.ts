import { NextResponse } from "next/server";
import { generateWithFallback } from "@/lib/gemini";
import { getGoogleSession } from "@/lib/google-auth";
import {
  fetchTodayCalendarEvents,
  fetchYouTubeOverview,
} from "@/lib/google-apis";
import type {
  CalendarEventItem,
  MemoryItem,
  MorningBriefData,
  YouTubeChannelStats,
  YouTubeVideoItem,
} from "@/lib/types";

export const runtime = "nodejs";

const DISCLAIMER = "General info, not investment advice";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      watchlist?: string[];
      memories?: MemoryItem[];
      timezone?: string;
    };

    const timezone = body.timezone || "Asia/Kolkata";
    const defaultStocks = (
      process.env.DEFAULT_WATCHLIST ||
      "RELIANCE.NS,TCS.NS,HDFCBANK.NS,NVDA,AAPL"
    )
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const watchlist =
      body.watchlist && body.watchlist.length ? body.watchlist : defaultStocks;

    const session = await getGoogleSession();
    let calendarEvents: CalendarEventItem[] = [];
    let youtubeStats: YouTubeChannelStats | null = null;
    let latestVideo: YouTubeVideoItem | null = null;

    if (session) {
      await Promise.allSettled([
        fetchTodayCalendarEvents(session.accessToken, timezone, 1).then(
          (events) => {
            calendarEvents = events;
          }
        ),
        fetchYouTubeOverview(session.accessToken).then((yt) => {
          youtubeStats = yt.channel;
          latestVideo = yt.videos[0] || null;
        }),
      ]);
    }

    const todayLabel = new Date().toLocaleDateString("en-IN", {
      timeZone: timezone,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const marketPrompt = `Today is ${todayLabel}. Give a sharp pre-market Morning Brief on these watchlist stocks: ${watchlist.join(
      ", "
    )}.
Cover:
1. Key overnight/pre-market sentiment and major recent news catalysts for each ticker in brief bullets.
2. What to watch today (macro, sector cues, earnings/events if any).
Keep it concise, structured, factual, and end with "${DISCLAIMER}".`;

    let marketBrief = "";
    let sources: Array<{ title: string; uri: string }> = [];
    let grounded = false;

    try {
      const { response } = await generateWithFallback({
        contents: marketPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          temperature: 0.3,
        },
      });
      marketBrief = response.text?.trim() || "";
      grounded = true;
      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      sources = chunks
        .map((c) => ({
          title: c.web?.title || "Source",
          uri: c.web?.uri || "",
        }))
        .filter((s) => Boolean(s.uri))
        .slice(0, 6);
    } catch {
      // Fallback if search grounding hits quota/tier limits
      const { response } = await generateWithFallback({
        contents: `${marketPrompt}\nNote: Live web search grounding was unavailable on this request; give a concise sector & watchlist watchpoint overview without fabricating live quotes.`,
        config: { temperature: 0.4 },
      });
      marketBrief = response.text?.trim() || "Market brief unavailable.";
      grounded = false;
    }

    // Build a crisp ULTRON spoken summary combining Calendar + YouTube + Market
    const memHints = (body.memories || [])
      .slice(0, 5)
      .map((m) => m.content)
      .join("; ");

    const ytData = youtubeStats as YouTubeChannelStats | null;
    const latestVid = latestVideo as YouTubeVideoItem | null;

    const spokenPrompt = `Create a 3-4 sentence dramatic, confident spoken Morning Brief for Boss (addressed as "Boss").
Calendar today: ${
      calendarEvents.length
        ? calendarEvents.map((e) => `${e.summary} at ${e.start}`).join(", ")
        : session
          ? "No meetings today."
          : "Google Calendar not connected."
    }
YouTube: ${
      ytData
        ? `${ytData.title} has ${ytData.subscriberCount} subscribers and ${ytData.viewCount} total views. Latest video "${
            latestVid?.title || "N/A"
          }" has ${latestVid?.viewCount || "0"} views.`
        : "YouTube not connected."
    }
Market Watchlist (${watchlist.join(", ")}): ${marketBrief.slice(0, 700)}
Boss context: ${memHints || "None"}
Always include the phrase "${DISCLAIMER}" at the end. Keep plain text only, no markdown or emojis.`;

    let spokenSummary = `Good morning, Boss. ${
      calendarEvents.length
        ? `You have ${calendarEvents.length} events on your calendar today.`
        : "Your schedule is clear."
    } ${DISCLAIMER}.`;

    try {
      const { response } = await generateWithFallback({
        contents: spokenPrompt,
        config: { temperature: 0.6 },
      });
      if (response.text?.trim()) {
        spokenSummary = response.text.trim();
      }
    } catch {
      // keep clean fallback
    }

    const payload: MorningBriefData = {
      generatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER,
      spokenSummary,
      calendarEvents,
      youtubeStats,
      latestVideo,
      marketBrief,
      sources,
      grounded,
      watchlist,
    };

    return NextResponse.json(payload);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Morning Brief failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
