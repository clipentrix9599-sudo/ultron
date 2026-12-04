import { NextResponse } from "next/server";
import {
  CALENDAR_WRITE_SCOPE,
  clearGoogleSessionCookie,
  getGoogleSession,
  hasScope,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";
import type { GoogleSessionStatus } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const session = await getGoogleSession();
  const status: GoogleSessionStatus = {
    connected: Boolean(session),
    email: session?.email,
    name: session?.name,
    picture: session?.picture,
    hasCalendarRead:
      hasScope(session, "https://www.googleapis.com/auth/calendar.readonly") ||
      hasScope(session, CALENDAR_WRITE_SCOPE),
    hasCalendarWrite: hasScope(session, CALENDAR_WRITE_SCOPE),
    hasYouTubeRead: hasScope(
      session,
      "https://www.googleapis.com/auth/youtube.readonly"
    ),
    oauthConfigured: isGoogleOAuthConfigured(),
  };

  return NextResponse.json(status);
}

export async function DELETE() {
  await clearGoogleSessionCookie();
  return NextResponse.json({ ok: true });
}
