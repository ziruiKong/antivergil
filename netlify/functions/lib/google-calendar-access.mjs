import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

// Needs GOOGLE_WEB_CLIENT_ID and GOOGLE_WEB_CLIENT_SECRET in the Netlify environment (the Web
// OAuth client also used by Google sign-in). GOOGLE_CALENDAR_TOKEN_KEY, if set, encrypts stored
// calendar tokens instead of the client secret, so the secret can be rotated without losing them.
function clientConfig() {
  const clientId = String(process.env.GOOGLE_WEB_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_WEB_CLIENT_SECRET || "").trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function googleCalendarConfigured() {
  return Boolean(clientConfig());
}

function key() {
  const secret = String(process.env.GOOGLE_CALENDAR_TOKEN_KEY || process.env.GOOGLE_WEB_CLIENT_SECRET || "");
  return createHash("sha256").update(`antivergil-google-calendar:${secret}`).digest();
}

function seal(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}

function open(sealed) {
  const [iv, tag, body] = String(sealed).split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}

async function tokenRequest(params) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(8000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error_description || result.error || "Google token request failed.");
    error.code = result.error;
    throw error;
  }
  return result;
}

// Exchange the code from the sign-in popup. Returns the ID token and, when the user
// allowed calendar access, the refresh token and granted scopes.
export async function exchangeGoogleCode(code) {
  const config = clientConfig();
  if (!config) throw new Error("Google sign-in with calendar access is not configured.");
  const result = await tokenRequest({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: "postmessage",
    grant_type: "authorization_code",
  });
  return { idToken: result.id_token, refreshToken: result.refresh_token || "", scope: result.scope || "" };
}

export async function saveGoogleCalendarAccess(sql, subject, { refreshToken, scope }) {
  if (!scope.split(/\s+/).includes(GOOGLE_CALENDAR_SCOPE)) {
    // The user unticked calendar access on Google's consent screen.
    await sql`DELETE FROM campus_google_calendar_access WHERE subject = ${subject}`;
    return false;
  }
  if (!refreshToken) return false; // Google only sends it on first consent; keep the stored one.
  await sql`INSERT INTO campus_google_calendar_access (subject, refresh_token_enc, scope)
    VALUES (${subject}, ${seal(refreshToken)}, ${scope})
    ON CONFLICT (subject) DO UPDATE
      SET refresh_token_enc = excluded.refresh_token_enc, scope = excluded.scope, updated_at = now()`;
  return true;
}

// A fresh access token for the signed-in account, or null when calendar access was never
// granted or has been revoked in the Google account.
export async function googleCalendarAccessToken(sql, subject) {
  const config = clientConfig();
  if (!config) return null;
  const [row] = await sql`SELECT refresh_token_enc FROM campus_google_calendar_access WHERE subject = ${subject}`;
  if (!row) return null;
  try {
    const result = await tokenRequest({
      refresh_token: open(row.refresh_token_enc),
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
    });
    return { accessToken: result.access_token, expiresAt: Date.now() + (Number(result.expires_in) || 3600) * 1000 };
  } catch (error) {
    if (error.code === "invalid_grant" || /Unsupported state|auth/i.test(error.message)) {
      await sql`DELETE FROM campus_google_calendar_access WHERE subject = ${subject}`;
      return null;
    }
    throw error;
  }
}

export async function removeGoogleCalendarAccess(sql, subject) {
  const [row] = await sql`DELETE FROM campus_google_calendar_access WHERE subject = ${subject} RETURNING refresh_token_enc`;
  if (!row) return;
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: open(row.refresh_token_enc) }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {}
}
