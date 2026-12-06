// Vergil browser extension sign-in: a device-style hand-off (see extension/docs/API-CONTRACT.md).
//   1. The extension asks for a code            POST /api/extension-auth?start   (extension origin)
//   2. The user, signed in on antivergil.cc,
//      looks it up and confirms it               POST ?lookup / ?approve           (site origin + site session)
//   3. The extension collects its own session   POST ?poll                        (extension origin)
// The extension never sees a password, Google credential or emailed code. No database
// access here: the handler talks to a small store, so it can be tested without Postgres.
import { createHash, randomBytes, randomInt } from "node:crypto";

export const SITE_ORIGIN = "https://antivergil.cc";
export const LINK_TTL_SECONDS = 600;
export const POLL_INTERVAL_SECONDS = 5;
export const SESSION_DAYS = 30;
const MAX_ACTIVE_LINKS = 5000;
const ALPHABET = "BCDFGHJKLMNPQRSTVWXZ23456789"; // no vowels (no words), no 0/O/1/I

export const digest = (value) => createHash("sha256").update(value).digest("hex");

/** Allowed extension origins from EXTENSION_ORIGINS, e.g. "chrome-extension://<32 a–p>,…". */
export function extensionOrigins(env = process.env) {
  return String(env.EXTENSION_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => /^(?:chrome-)?extension:\/\/[a-p]{32}$/.test(value));
}

export function newUserCode(pick = randomInt) {
  let code = "";
  for (let i = 0; i < 8; i += 1) code += ALPHABET[pick(ALPHABET.length)];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function normalizeUserCode(value) {
  const code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 8 || ![...code].every((c) => ALPHABET.includes(c))) return null;
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

const json = async (request) => {
  const raw = await request.text();
  if (raw.length > 2000) return null;
  try { return raw ? JSON.parse(raw) : {}; } catch { return null; }
};

/**
 * @param {Request} request
 * @param {{ store: ReturnType<typeof sqlStore>, env?: object, now?: () => number }} deps
 */
export async function handleExtensionAuth(request, { store, env = process.env, now = Date.now }) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const extensions = extensionOrigins(env);
  const siteOrigins = [url.origin, SITE_ORIGIN];
  const fromExtension = Boolean(origin) && extensions.includes(origin);
  const fromSite = Boolean(origin) && siteOrigins.includes(origin);
  const headers = { "Cache-Control": "no-store", Vary: "Origin" };
  if (fromExtension || fromSite) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  const send = (body, status = 200) => Response.json(body, { status, headers });
  if (origin && !fromExtension && !fromSite) return send({ error: "Origin not allowed." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return send({ error: "Method not allowed." }, 405);

  const action = ["start", "poll", "lookup", "approve"].find((name) => url.searchParams.has(name));
  if (!action) return send({ error: "Unknown action." }, 400);
  // The extension half only from an allow-listed extension; the approval half only from the website.
  if ((action === "start" || action === "poll") && !fromExtension) return send({ error: "Origin not allowed." }, 403);
  if ((action === "lookup" || action === "approve") && !fromSite) return send({ error: "Origin not allowed." }, 403);

  const body = await json(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) return send({ error: "Invalid JSON." }, 400);
  const nowMs = now();

  if (action === "start") {
    if (body.client !== "vergil-extension" || !["chrome", "edge"].includes(body.browser)) return send({ error: "Unknown client." }, 400);
    await store.removeExpired(new Date(nowMs));
    if (await store.countActive(new Date(nowMs)) >= MAX_ACTIVE_LINKS) return send({ error: "Too many sign-in requests. Try again in a few minutes." }, 503);
    const deviceCode = randomBytes(32).toString("base64url");
    const expiresAt = new Date(nowMs + LINK_TTL_SECONDS * 1000);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const userCode = newUserCode();
      if (await store.insertLink({ deviceHash: digest(deviceCode), userCode, browser: body.browser, expiresAt })) {
        return send({
          deviceCode,
          userCode,
          verificationUrl: `${SITE_ORIGIN}/extension-link/?code=${userCode}`,
          interval: POLL_INTERVAL_SECONDS,
          expiresIn: LINK_TTL_SECONDS,
        });
      }
    }
    return send({ error: "Could not create a sign-in code. Try again." }, 503);
  }

  if (action === "poll") {
    if (typeof body.deviceCode !== "string" || !/^[\w-]{43}$/.test(body.deviceCode)) return send({ error: "Invalid device code." }, 400);
    const deviceHash = digest(body.deviceCode);
    const link = await store.linkByDevice(deviceHash);
    if (!link || link.expiresAt.getTime() <= nowMs) {
      if (link) await store.removeLink(deviceHash);
      return send({ error: "expired" }, 410);
    }
    if (!link.approvedSubject) return send({ pending: true }, 428);
    // One-time: only the request that deletes the row gets a session.
    if (!(await store.removeLink(deviceHash))) return send({ error: "expired" }, 410);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(nowMs + SESSION_DAYS * 86400000);
    await store.createSession({ tokenHash: digest(token), subject: link.approvedSubject, expiresAt });
    const person = await store.person(link.approvedSubject);
    return send({
      token,
      expiresAt: expiresAt.toISOString(),
      user: {
        sub: link.approvedSubject,
        name: person?.name || "",
        email: person?.email || "",
        provider: link.approvedSubject.startsWith("email:") ? "email" : "google",
      },
    });
  }

  // lookup / approve: the website, with the user's own site session.
  const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  const subject = token ? await store.sessionSubject(digest(token), new Date(nowMs)) : null;
  if (!subject) return send({ error: "Sign in again to connect the extension." }, 401);
  const userCode = normalizeUserCode(body.userCode);
  if (!userCode) return send({ error: "Enter the 8-character code shown in the extension." }, 400);
  const link = await store.linkByUserCode(userCode);
  if (!link || link.expiresAt.getTime() <= nowMs || link.approvedSubject) {
    return send({ error: "This code expired or was already used. Start again in the extension." }, 404);
  }
  if (action === "lookup") {
    return send({ userCode, browser: link.browser, expiresIn: Math.round((link.expiresAt.getTime() - nowMs) / 1000) });
  }
  if (body.approve === false) {
    await store.removeLink(link.deviceHash);
    return send({ approved: false });
  }
  if (body.approve !== true) return send({ error: "Confirm or cancel." }, 400);
  const approved = await store.approve(userCode, subject, new Date(nowMs));
  return approved ? send({ approved: true }) : send({ error: "This code expired or was already used. Start again in the extension." }, 404);
}

/** Postgres store (Netlify Database). */
export function sqlStore(sql) {
  const row = (r) => r && ({ deviceHash: r.device_hash, userCode: r.user_code, browser: r.browser, approvedSubject: r.approved_subject, expiresAt: new Date(r.expires_at) });
  return {
    async removeExpired(now) { await sql`DELETE FROM extension_link_requests WHERE expires_at <= ${now}`; },
    async countActive(now) {
      const [r] = await sql`SELECT count(*)::int AS n FROM extension_link_requests WHERE expires_at > ${now}`;
      return r.n;
    },
    async insertLink({ deviceHash, userCode, browser, expiresAt }) {
      const rows = await sql`INSERT INTO extension_link_requests (device_hash, user_code, browser, expires_at)
        VALUES (${deviceHash}, ${userCode}, ${browser}, ${expiresAt}) ON CONFLICT DO NOTHING RETURNING device_hash`;
      return rows.length > 0;
    },
    async linkByDevice(deviceHash) {
      const [r] = await sql`SELECT * FROM extension_link_requests WHERE device_hash = ${deviceHash}`;
      return row(r);
    },
    async linkByUserCode(userCode) {
      const [r] = await sql`SELECT * FROM extension_link_requests WHERE user_code = ${userCode}`;
      return row(r);
    },
    async removeLink(deviceHash) {
      const rows = await sql`DELETE FROM extension_link_requests WHERE device_hash = ${deviceHash} RETURNING device_hash`;
      return rows.length > 0;
    },
    async approve(userCode, subject, now) {
      const rows = await sql`UPDATE extension_link_requests SET approved_subject = ${subject}
        WHERE user_code = ${userCode} AND approved_subject IS NULL AND expires_at > ${now} RETURNING device_hash`;
      return rows.length > 0;
    },
    async sessionSubject(tokenHash, now) {
      const [r] = await sql`SELECT google_subject FROM course_schedule_sessions WHERE token_hash = ${tokenHash} AND expires_at > ${now}`;
      return r?.google_subject || null;
    },
    async createSession({ tokenHash, subject, expiresAt }) {
      await sql`INSERT INTO course_schedule_sessions (token_hash, google_subject, expires_at) VALUES (${tokenHash}, ${subject}, ${expiresAt})`;
    },
    async person(subject) {
      const [r] = await sql`SELECT p.display_name AS name, r.email FROM (SELECT ${subject}::text AS subject) s
        LEFT JOIN campus_people p ON p.subject = s.subject
        LEFT JOIN course_alert_recipients r ON r.subject = s.subject`;
      return r || null;
    },
  };
}
