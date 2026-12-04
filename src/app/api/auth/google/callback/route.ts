import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_STATE_COOKIE_NAME,
  getGoogleSession,
  resolveGoogleRedirectUri,
  saveGoogleSessionCookie,
} from "@/lib/google-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  const oauthError = reqUrl.searchParams.get("error");

  let returnTo = "/workspace";

  const store = await cookies();
  const savedState = store.get(GOOGLE_STATE_COOKIE_NAME)?.value;
  store.delete(GOOGLE_STATE_COOKIE_NAME);

  if (state) {
    try {
      const parsed = JSON.parse(
        Buffer.from(state, "base64url").toString("utf8")
      ) as { returnTo?: string };
      if (parsed.returnTo?.startsWith("/")) {
        returnTo = parsed.returnTo;
      }
    } catch {
      // ignore invalid state payload
    }
  }

  if (oauthError) {
    return NextResponse.redirect(
      new URL(
        `${returnTo}?google_error=${encodeURIComponent(oauthError)}`,
        reqUrl.origin
      )
    );
  }

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(
      new URL(`${returnTo}?google_error=invalid_state`, reqUrl.origin)
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL(`${returnTo}?google_error=missing_oauth_config`, reqUrl.origin)
    );
  }

  const redirectUri = resolveGoogleRedirectUri(request);
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(
      new URL(`${returnTo}?google_error=token_exchange_failed`, reqUrl.origin)
    );
  }

  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  if (!tokens.access_token) {
    return NextResponse.redirect(
      new URL(`${returnTo}?google_error=missing_access_token`, reqUrl.origin)
    );
  }

  let profile: { email?: string; name?: string; picture?: string } = {};
  try {
    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }
    );
    if (userRes.ok) {
      profile = (await userRes.json()) as typeof profile;
    }
  } catch {
    // non-fatal
  }

  const existing = await getGoogleSession();

  await saveGoogleSessionCookie({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || existing?.refreshToken,
    expiryDate: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    scope: tokens.scope || existing?.scope || "",
    email: profile.email || existing?.email,
    name: profile.name || existing?.name,
    picture: profile.picture || existing?.picture,
  });

  return NextResponse.redirect(
    new URL(`${returnTo}?google_connected=1`, reqUrl.origin)
  );
}
