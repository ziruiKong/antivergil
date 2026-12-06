// Vergil backend client. See docs/API-CONTRACT.md.
// No secrets live in the extension. The only credential would be a per-user bearer token
// issued by the (not yet existing) extension-link flow; until then, sync stays blocked.

import { local } from "./compat.js";
import { mergeForSync } from "./plan.js";

export const API_ORIGIN = "https://antivergil-schedule.netlify.app";
export const SCHEDULE_API = `${API_ORIGIN}/api/schedule`;
export const EXTENSION_AUTH_API = `${API_ORIGIN}/api/extension-auth`;
export const SITE = "https://antivergil.cc";
const SESSION_KEY = "vergilSession"; // { token, user, expiresAt } — only ever written by the link flow

/** What is and is not wired up, shown verbatim in the UI. */
export const INTEGRATION = {
  signIn: {
    state: "blocked",
    title: "Sign-in: integration blocked",
    detail: "The Vergil backend has no extension sign-in yet. Website sign-in needs an emailed code behind a security check that only works on antivergil.cc, and the API rejects requests from extension pages.",
  },
  sync: {
    state: "blocked",
    title: "Plan sync: integration blocked",
    detail: "Your plan is saved in this browser only. It will sync with antivergil.cc once the backend accepts extension sessions.",
  },
  advisor: {
    state: "blocked",
    title: "Advisor: integration blocked",
    detail: "Advisor answers come from the Vergil AI service, which needs a signed-in session.",
  },
  calendar: {
    state: "blocked",
    title: "Google Calendar: integration blocked",
    detail: "Calendar status needs a signed-in session. Connecting Google Calendar stays on antivergil.cc.",
  },
};

export async function getSession() {
  const value = await local.get(SESSION_KEY, null);
  if (!value?.token || !/^[\w-]{43}$/.test(value.token)) return null;
  if (value.expiresAt && Date.parse(value.expiresAt) < Date.now()) return null;
  return value;
}

async function request(method, url, { token, body, timeoutMs = 8000 } = {}) {
  const response = await fetch(url, {
    method,
    credentials: "omit",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

/**
 * Real, unauthenticated check of what the backend answers to this extension.
 * Sends no token and no personal data.
 */
export async function probeBackend() {
  const result = { checkedAt: Date.now(), schedule: null, extensionAuth: null };
  try {
    const response = await fetch(SCHEDULE_API, { method: "GET", credentials: "omit", signal: AbortSignal.timeout(8000) });
    const data = await response.json().catch(() => ({}));
    result.schedule = { status: response.status, message: data.error || "" };
  } catch (error) {
    result.schedule = { status: 0, message: error.message };
  }
  try {
    const response = await fetch(EXTENSION_AUTH_API, { method: "GET", credentials: "omit", signal: AbortSignal.timeout(8000) });
    result.extensionAuth = { status: response.status };
  } catch (error) {
    result.extensionAuth = { status: 0, message: error.message };
  }
  result.originAllowed = result.schedule.status === 401; // 401 = origin accepted, token missing
  result.linkAvailable = ![0, 404].includes(result.extensionAuth.status);
  return result;
}

export function describeProbe(probe) {
  if (!probe) return "Not checked yet.";
  const s = probe.schedule;
  if (s.status === 403) return `Schedule API rejected this extension's origin (HTTP 403${s.message ? `: ${s.message}` : ""}).`;
  if (s.status === 401) return `Schedule API accepts this extension's origin and asks for sign-in (HTTP 401). Extension sign-in endpoint: ${probe.linkAvailable ? "available" : `missing (HTTP ${probe.extensionAuth.status})`}.`;
  if (s.status === 0) return `Could not reach the schedule API (${s.message}).`;
  return `Schedule API answered HTTP ${s.status}.`;
}

/**
 * Plan sync against the existing GET/PUT /api/schedule contract (revision + 409 retry).
 * Only callable with a session; nothing in Phase 1 can create one.
 */
export async function syncPlan(term, before, after) {
  const session = await getSession();
  if (!session) {
    const error = new Error(INTEGRATION.sync.detail);
    error.blocked = true;
    throw error;
  }
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { schedules } = await request("GET", SCHEDULE_API, { token: session.token });
    const row = schedules.find((item) => item.term === term);
    const sections = mergeForSync(row?.sections || [], before, after);
    try {
      return await request("PUT", SCHEDULE_API, { token: session.token, body: { term, sections, revision: row?.revision || 0 } });
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  throw new Error("Your plan changed on another device. Try again.");
}

export const siteSearchUrl = (query) => `${SITE}/#/search?q=${encodeURIComponent(query)}`;
