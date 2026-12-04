import { NextResponse } from "next/server";
import {
  CALENDAR_WRITE_SCOPE,
  getGoogleSession,
  hasScope,
} from "@/lib/google-auth";
import {
  createGoogleCalendarEvent,
  fetchTodayCalendarEvents,
} from "@/lib/google-apis";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await getGoogleSession();
    if (!session) {
      return NextResponse.json(
        { error: "Google account not connected." },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const timezone = url.searchParams.get("timezone") || "Asia/Kolkata";
    const days = Number(url.searchParams.get("days") || "2");

    const events = await fetchTodayCalendarEvents(
      session.accessToken,
      timezone,
      Number.isFinite(days) ? Math.min(14, Math.max(1, days)) : 2
    );

    return NextResponse.json({ events });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Failed to fetch calendar.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getGoogleSession();
    if (!session) {
      return NextResponse.json(
        { error: "Google account not connected." },
        { status: 401 }
      );
    }

    if (!hasScope(session, CALENDAR_WRITE_SCOPE)) {
      return NextResponse.json(
        {
          error:
            "Calendar write scope not granted yet. Approve calendar write access first.",
          code: "NEEDS_CALENDAR_WRITE",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      summary?: string;
      startIso?: string;
      endIso?: string;
      description?: string;
      timeZone?: string;
    };

    if (!body.summary?.trim() || !body.startIso || !body.endIso) {
      return NextResponse.json(
        { error: "summary, startIso, and endIso are required." },
        { status: 400 }
      );
    }

    const created = await createGoogleCalendarEvent(session.accessToken, {
      summary: body.summary.trim(),
      startIso: body.startIso,
      endIso: body.endIso,
      description: body.description,
      timeZone: body.timeZone || "Asia/Kolkata",
    });

    return NextResponse.json({ event: created });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Failed to create calendar event.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
