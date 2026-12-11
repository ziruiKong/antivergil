// Vergil backend client. See docs/API-CONTRACT.md.
// No secrets live in the extension. The only credential is the user's own bearer token,
// issued by the extension-link flow (§2 of the contract). Until the backend offers that
// flow, every call below reports "integration blocked" with the real HTTP status.

import { local } from "./compat.js";
import { getPlan, savePlan } from "./store.js";
import { mergeForSync } from "./plan.js";
import { sectionKey } from "./schema.js";

export const API_ORIGIN = "https://antivergil-schedule.netlify.app";
export const SCHEDULE_API = `${API_ORIGIN}/api/schedule`;
export const EXTENSION_AUTH_API = `${API_ORIGIN}/api/extension-auth`;
export const SITE = "https://antivergil.cc";
const SESSION_KEY = "vergilSession"; // { token, user, expiresAt }
const SNAPSHOT_KEY = "syncSnapshots"; // { [term]: sections last confirmed by the server }
const STATUS_KEY = "syncStatus"; // { [term]: { at, ok, message } }

/** Static copy for features that need a session; shown when there is none. */
export const INTEGRATION = {
  signIn: {
    title: "Sign-in isn't live yet",
    detail: "antivergil.cc hasn't switched on extension sign-in yet. Until it does, you don't need to sign in here: keep an antivergil.cc tab open and signed in, and the extension reads the courses you saved there (Settings → “Use my plan from antivergil.cc”) and can add them to Vergil's My Planner.",
  },
  sync: {
    title: "Plan sync: integration blocked",
    detail: "Your plan is saved in this browser only. It will sync with antivergil.cc once you connect your account, which needs backend support that is not live yet.",
  },
  advisor: {
    title: "Advisor: integration blocked",
    detail: "Advisor answers come from the Vergil AI service, which needs a signed-in session.",
  },
  calendar: {
    title: "Google Calendar: integration blocked",
    detail: "Calendar status needs a signed-in session. Connecting Google Calendar stays on antivergil.cc.",
  },
};

export class ApiError extends Error {
  constructor(message, status, { blocked = false } = {}) {
    super(message);
    this.status = status;
    this.blocked = blocked;
  }
}

async function request(method, url, { token, body, timeoutMs = 8000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      credentials: "omit",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ApiError(`Could not reach Vergil (${error.message}).`, 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok && response.status !== 428) {
    // 403 from an origin check or 404 for a missing endpoint means the backend is not ready for the extension.
    const blocked = response.status === 404 || (response.status === 403 && /origin/i.test(data.error || "Origin"));
    throw Object.assign(new ApiError(data.error || `Request failed (HTTP ${response.status}).`, response.status, { blocked }), { data });
  }
  return { status: response.status, data };
}

/* ---------- session ---------- */

export async function getSession() {
  const value = await local.get(SESSION_KEY, null);
  if (!value?.token || !/^[\w-]{43}$/.test(value.token)) return null;
  if (value.expiresAt && Date.parse(value.expiresAt) < Date.now()) return null;
  return value;
}

export async function signOut() {
  const session = await getSession();
  await local.remove([SESSION_KEY, SNAPSHOT_KEY, STATUS_KEY]);
  if (session) await request("DELETE", SCHEDULE_API, { token: session.token }).catch(() => {});
}

/* ---------- extension link (contract §2) ---------- */

/** Step 1: ask the backend for a one-time code. Throws ApiError(blocked) while the endpoint is missing. */
export async function startLink(browser) {
  const { data } = await request("POST", `${EXTENSION_AUTH_API}?start`, {
    body: { client: "vergil-extension", version: globalThis.chrome?.runtime?.getManifest?.().version || "dev", browser },
  });
  const valid = typeof data.deviceCode === "string" && /^[\w-]{43}$/.test(data.deviceCode)
    && typeof data.userCode === "string" && /^[A-Z0-9-]{4,16}$/.test(data.userCode)
    && typeof data.verificationUrl === "string" && data.verificationUrl.startsWith(`${SITE}/`);
  if (!valid) throw new ApiError("Vergil sent an unexpected sign-in response.", 502);
  return {
    deviceCode: data.deviceCode,
    userCode: data.userCode,
    verificationUrl: data.verificationUrl,
    interval: Math.min(30, Math.max(2, Number(data.interval) || 5)),
    expiresAt: Date.now() + Math.min(1800, Math.max(60, Number(data.expiresIn) || 600)) * 1000,
  };
}

/** Step 3: one poll. Returns { pending: true } or the saved session. */
export async function pollLink(deviceCode) {
  const { status, data } = await request("POST", `${EXTENSION_AUTH_API}?poll`, { body: { deviceCode } });
  if (status === 428) return { pending: true };
  if (typeof data.token !== "string" || !/^[\w-]{43}$/.test(data.token)) throw new ApiError("Vergil sent an unexpected sign-in response.", 502);
  const session = {
    token: data.token,
    expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    user: {
      sub: String(data.user?.sub || ""),
      name: String(data.user?.name || "").slice(0, 120),
      email: String(data.user?.email || "").slice(0, 200),
      provider: String(data.user?.provider || ""),
    },
  };
  await local.set(SESSION_KEY, session);
  return { pending: false, session };
}

/** Polls until approved, expired or cancelled (signal). */
export async function waitForLink(link, { signal, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  while (Date.now() < link.expiresAt) {
    if (signal?.aborted) throw new ApiError("Sign-in cancelled.", 0);
    await sleep(link.interval * 1000);
    if (signal?.aborted) throw new ApiError("Sign-in cancelled.", 0);
    const result = await pollLink(link.deviceCode);
    if (!result.pending) return result.session;
  }
  throw new ApiError("The sign-in code expired. Start again.", 410);
}

/* ---------- plan sync (contract §3, existing GET/PUT /api/schedule) ---------- */

const sameSet = (a, b) => a.length === b.length && a.map(sectionKey).sort().join("|") === b.map(sectionKey).sort().join("|");

/**
 * Two-way sync of one term's plan. Local changes since the last confirmed snapshot are
 * re-applied on top of the server copy (same idea as schedule-cloud.js), with 409 retries.
 * @returns {Promise<{ state: "blocked" } | { state: "synced", sections, at }>}
 */
export async function syncTerm(term) {
  const session = await getSession();
  if (!session) return { state: "blocked" };
  try {
    const snapshots = await local.get(SNAPSHOT_KEY, {});
    const localPlan = await getPlan(term);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const { data } = await request("GET", SCHEDULE_API, { token: session.token });
      const row = (data.schedules || []).find((item) => item.term === term);
      const remote = row?.sections || [];
      // First sync of this term in this browser: keep both sides (union).
      const before = snapshots[term] || [];
      const sections = mergeForSync(remote, before, localPlan.sections);
      let saved = remote;
      if (!row || !sameSet(remote, sections)) {
        if (!row && !sections.length) saved = [];
        else {
          try {
            ({ data: { sections: saved } } = await request("PUT", SCHEDULE_API, {
              token: session.token,
              body: { term, sections, revision: row?.revision || 0 },
            }));
          } catch (error) {
            if (error.status === 409) continue;
            throw error;
          }
        }
      }
      snapshots[term] = saved;
      await local.set(SNAPSHOT_KEY, snapshots);
      await savePlan(term, { sections: saved, updatedAt: Date.now() });
      const at = Date.now();
      await setStatus(term, { at, ok: true, message: "" });
      return { state: "synced", sections: saved, at };
    }
    throw new ApiError("Your plan changed on another device. Try again.", 409);
  } catch (error) {
    if (error.status === 401) await local.remove(SESSION_KEY);
    await setStatus(term, { at: Date.now(), ok: false, message: error.message });
    throw error;
  }
}

async function setStatus(term, value) {
  const all = await local.get(STATUS_KEY, {});
  all[term] = value;
  await local.set(STATUS_KEY, all);
}

export async function getSyncStatus(term) {
  return (await local.get(STATUS_KEY, {}))[term] || null;
}

/* ---------- seat alerts (GET /api/schedule?alerts&feed) ---------- */

/** Recent seat alerts for the linked account, or null when there is no session. */
export async function fetchSeatAlerts(since = 0) {
  const session = await getSession();
  if (!session) return null;
  const url = `${SCHEDULE_API}?alerts=1&feed=1&since=${Math.max(0, Number(since) || 0)}`;
  try {
    const { data } = await request("GET", url, { token: session.token });
    return data;
  } catch (error) {
    if (error.status === 401) await local.remove(SESSION_KEY);
    throw error;
  }
}

/* ---------- diagnostics ---------- */

/** Real, unauthenticated check of what the backend answers to this extension. Sends no token, no personal data. */
export async function probeBackend() {
  const result = { checkedAt: Date.now(), schedule: null, extensionAuth: null };
  for (const [key, url] of [["schedule", SCHEDULE_API], ["extensionAuth", EXTENSION_AUTH_API]]) {
    try {
      const response = await fetch(url, { method: "GET", credentials: "omit", signal: AbortSignal.timeout(8000) });
      const data = await response.json().catch(() => ({}));
      result[key] = { status: response.status, message: data.error || "" };
    } catch (error) {
      result[key] = { status: 0, message: error.message };
    }
  }
  result.originAllowed = result.schedule.status === 401; // 401 = origin accepted, token missing
  result.linkAvailable = ![0, 404].includes(result.extensionAuth.status);
  return result;
}

export function describeProbe(probe) {
  if (!probe) return "Not checked yet.";
  const s = probe.schedule;
  const link = `Extension sign-in endpoint: ${probe.linkAvailable ? "available" : `missing (HTTP ${probe.extensionAuth.status})`}.`;
  if (s.status === 403) return `Schedule API rejected this extension's origin (HTTP 403${s.message ? `: ${s.message}` : ""}). ${link}`;
  if (s.status === 401) return `Schedule API accepts this extension's origin and asks for sign-in (HTTP 401). ${link}`;
  if (s.status === 0) return `Could not reach the schedule API (${s.message}).`;
  return `Schedule API answered HTTP ${s.status}. ${link}`;
}

export function describeError(error) {
  if (error?.blocked && error.status === 404) return "Sign-in isn't live yet: antivergil.cc hasn't switched on extension sign-in (HTTP 404). Meanwhile, keep an antivergil.cc tab open and signed in; the extension reads your saved courses from there.";
  if (error?.blocked) return `antivergil.cc refused the request (HTTP ${error.status}${error.message ? `: ${error.message}` : ""}). See docs/API-CONTRACT.md.`;
  return error?.message || String(error);
}

export const siteSearchUrl = (query) => `${SITE}/#/search?q=${encodeURIComponent(query)}`;
