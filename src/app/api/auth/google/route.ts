import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  CALENDAR_WRITE_SCOPE,
  GOOGLE_STATE_COOKIE_NAME,
  READ_ONLY_SCOPES,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
} from "@/lib/google-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isGoogleOAuthConfigured()) {
    const url = new URL(request.url);
    return NextResponse.redirect(
      new URL("/workspace?google_error=missing_oauth_config", url.origin)
    );
  }

  const reqUrl = new URL(request.url);
  const mode = reqUrl.searchParams.get("mode") || "readonly";
  const returnTo = reqUrl.searchParams.get("returnTo") || "/workspace";

  const scopes =
    mode === "calendar_write"
      ? [...READ_ONLY_SCOPES, CALENDAR_WRITE_SCOPE]
      : READ_ONLY_SCOPES;

  const statePayload = JSON.stringify({
    nonce: crypto.randomBytes(16).toString("hex"),
    returnTo: returnTo.startsWith("/") ? returnTo : "/workspace",
  });
  const encodedState = Buffer.from(statePayload, "utf8").toString("base64url");

  const store = await cookies();
  store.set(GOOGLE_STATE_COOKIE_NAME, encodedState, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const redirectUri = resolveGoogleRedirectUri(request);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", scopes.join(" "));
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", encodedState);

  return NextResponse.redirect(authUrl.toString());
}
