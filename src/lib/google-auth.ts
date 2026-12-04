import crypto from "crypto";
import { cookies } from "next/headers";

export const GOOGLE_COOKIE_NAME = "ultron_google_session";
export const GOOGLE_STATE_COOKIE_NAME = "ultron_google_oauth_state";

export const READ_ONLY_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
];

export const CALENDAR_WRITE_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";

export interface StoredGoogleSession {
  accessToken: string;
  refreshToken?: string;
  expiryDate: number; // epoch ms
  scope: string;
  email?: string;
  name?: string;
  picture?: string;
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.APP_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    "ultron-dev-fallback-secret-change-in-prod";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptJson(payload: unknown): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptJson<T>(token: string): T | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function resolveGoogleRedirectUri(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}/api/auth/google/callback`;
  }
  if (
    process.env.GOOGLE_REDIRECT_URI?.trim() &&
    url.hostname === "localhost"
  ) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  return `${url.origin}/api/auth/google/callback`;
}

export async function getGoogleSession(): Promise<StoredGoogleSession | null> {
  const store = await cookies();
  const raw = store.get(GOOGLE_COOKIE_NAME)?.value;
  if (!raw) return null;
  const session = decryptJson<StoredGoogleSession>(raw);
  if (!session?.accessToken) return null;

  // Refresh if expired or expiring within 60 seconds
  if (session.expiryDate < Date.now() + 60_000 && session.refreshToken) {
    const refreshed = await refreshGoogleAccessToken(session);
    if (refreshed) {
      await saveGoogleSessionCookie(refreshed);
      return refreshed;
    }
  }

  return session;
}

export async function saveGoogleSessionCookie(
  session: StoredGoogleSession
): Promise<void> {
  const store = await cookies();
  store.set(GOOGLE_COOKIE_NAME, encryptJson(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearGoogleSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(GOOGLE_COOKIE_NAME);
}

async function refreshGoogleAccessToken(
  session: StoredGoogleSession
): Promise<StoredGoogleSession | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !session.refreshToken) return null;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: session.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
  };
  if (!data.access_token) return null;

  return {
    ...session,
    accessToken: data.access_token,
    expiryDate: Date.now() + (data.expires_in ?? 3600) * 1000,
    scope: data.scope || session.scope,
  };
}

export function hasScope(session: StoredGoogleSession | null, scope: string): boolean {
  if (!session?.scope) return false;
  return session.scope.split(/\s+/).includes(scope);
}
