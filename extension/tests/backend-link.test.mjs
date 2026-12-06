// Backend: netlify/functions/lib/extension-link.mjs with an in-memory store (no Postgres),
// plus an end-to-end run of the extension's own client (src/lib/api.js) against that handler.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleExtensionAuth, normalizeUserCode, newUserCode, extensionOrigins, digest, LINK_TTL_SECONDS } from "../../netlify/functions/lib/extension-link.mjs";

const EXT = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
const SITE = "https://antivergil.cc";
const API = "https://antivergil-schedule.netlify.app/api/extension-auth";
const env = { EXTENSION_ORIGINS: `${EXT}, not-an-origin, https://evil.example` };
const SITE_TOKEN = "s".repeat(43);

function memoryStore() {
  const links = new Map();
  const sessions = new Map([[digest(SITE_TOKEN), { subject: "google-123", expiresAt: new Date(Date.now() + 86400000) }]]);
  return {
    links, sessions,
    async removeExpired(now) { for (const [k, l] of links) if (l.expiresAt <= now) links.delete(k); },
    async countActive(now) { return [...links.values()].filter((l) => l.expiresAt > now).length; },
    async insertLink({ deviceHash, userCode, browser, expiresAt }) {
      if (links.has(deviceHash) || [...links.values()].some((l) => l.userCode === userCode)) return false;
      links.set(deviceHash, { deviceHash, userCode, browser, approvedSubject: null, expiresAt });
      return true;
    },
    async linkByDevice(h) { return links.get(h) || null; },
    async linkByUserCode(code) { return [...links.values()].find((l) => l.userCode === code) || null; },
    async removeLink(h) { return links.delete(h); },
    async approve(code, subject, now) {
      const l = [...links.values()].find((x) => x.userCode === code && !x.approvedSubject && x.expiresAt > now);
      if (!l) return false;
      l.approvedSubject = subject;
      return true;
    },
    async sessionSubject(h, now) { const s = sessions.get(h); return s && s.expiresAt > now ? s.subject : null; },
    async createSession({ tokenHash, subject, expiresAt }) { sessions.set(tokenHash, { subject, expiresAt }); },
    async person(subject) { return subject === "google-123" ? { name: "Ada", email: "ada@columbia.edu" } : null; },
  };
}

let store;
let clock;
beforeEach(() => { store = memoryStore(); clock = Date.now(); });

const call = (action, body, { origin = EXT, token, method = "POST" } = {}) => handleExtensionAuth(new Request(`${API}?${action}`, {
  method,
  headers: { ...(origin ? { Origin: origin } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
  body: method === "POST" ? JSON.stringify(body) : undefined,
}), { store, env, now: () => clock });

test("origins: only well-formed extension IDs from EXTENSION_ORIGINS", () => {
  assert.deepEqual(extensionOrigins(env), [EXT]);
  assert.deepEqual(extensionOrigins({}), []);
});

test("user codes: readable alphabet, normalized input", () => {
  assert.match(newUserCode(), /^[B-DF-HJ-NP-TV-XZ2-9]{4}-[B-DF-HJ-NP-TV-XZ2-9]{4}$/);
  assert.equal(normalizeUserCode("bcdf ghjk"), "BCDF-GHJK");
  assert.equal(normalizeUserCode("ABCD-EFGH"), null); // vowels are not in the alphabet
});

test("start and poll are refused unless the origin is an allow-listed extension", async () => {
  assert.equal((await call("start", { client: "vergil-extension", browser: "chrome" }, { origin: SITE })).status, 403);
  assert.equal((await call("start", { client: "vergil-extension", browser: "chrome" }, { origin: "chrome-extension://pppppppppppppppppppppppppppppppp" })).status, 403);
  assert.equal((await call("start", { client: "vergil-extension", browser: "chrome" }, { origin: null })).status, 403);
  const res = await call("start", { client: "vergil-extension", browser: "chrome" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), EXT);
});

test("lookup and approve need the website origin and a valid site session", async () => {
  const { userCode } = await (await call("start", { client: "vergil-extension", browser: "edge" })).json();
  assert.equal((await call("approve", { userCode, approve: true }, { token: SITE_TOKEN })).status, 403); // extension origin
  assert.equal((await call("approve", { userCode, approve: true }, { origin: SITE })).status, 401);
  assert.equal((await call("approve", { userCode, approve: true }, { origin: SITE, token: "x".repeat(43) })).status, 401);
  const lookup = await call("lookup", { userCode }, { origin: SITE, token: SITE_TOKEN });
  assert.deepEqual(await lookup.json(), { userCode, browser: "edge", expiresIn: LINK_TTL_SECONDS });
});

test("full flow: pending → approved → one-time session for the approving account", async () => {
  const start = await (await call("start", { client: "vergil-extension", browser: "chrome" })).json();
  assert.match(start.deviceCode, /^[\w-]{43}$/);
  assert.equal(start.verificationUrl, `${SITE}/extension-link/?code=${start.userCode}`);
  assert.ok(!store.links.has(start.deviceCode), "only the hash is stored");

  assert.equal((await call("poll", { deviceCode: start.deviceCode })).status, 428);
  assert.deepEqual(await (await call("approve", { userCode: start.userCode.toLowerCase(), approve: true }, { origin: SITE, token: SITE_TOKEN })).json(), { approved: true });
  // The same code cannot be approved twice (e.g. by another account).
  assert.equal((await call("approve", { userCode: start.userCode, approve: true }, { origin: SITE, token: SITE_TOKEN })).status, 404);

  const poll = await call("poll", { deviceCode: start.deviceCode });
  assert.equal(poll.status, 200);
  const body = await poll.json();
  assert.match(body.token, /^[\w-]{43}$/);
  assert.deepEqual(body.user, { sub: "google-123", name: "Ada", email: "ada@columbia.edu", provider: "google" });
  assert.equal(store.sessions.get(digest(body.token)).subject, "google-123");
  assert.equal((await call("poll", { deviceCode: start.deviceCode })).status, 410, "one-time");
});

test("cancel and expiry", async () => {
  const a = await (await call("start", { client: "vergil-extension", browser: "chrome" })).json();
  assert.deepEqual(await (await call("approve", { userCode: a.userCode, approve: false }, { origin: SITE, token: SITE_TOKEN })).json(), { approved: false });
  assert.equal((await call("poll", { deviceCode: a.deviceCode })).status, 410);

  const b = await (await call("start", { client: "vergil-extension", browser: "chrome" })).json();
  clock += (LINK_TTL_SECONDS + 1) * 1000;
  assert.equal((await call("lookup", { userCode: b.userCode }, { origin: SITE, token: SITE_TOKEN })).status, 404);
  assert.equal((await call("poll", { deviceCode: b.deviceCode })).status, 410);
});

test("bad input is rejected", async () => {
  assert.equal((await call("start", { client: "other", browser: "chrome" })).status, 400);
  assert.equal((await call("poll", { deviceCode: "short" })).status, 400);
  assert.equal((await call("start", {}, { method: "GET" })).status, 405);
  assert.equal((await call("nothing", {})).status, 400);
  assert.equal((await handleExtensionAuth(new Request(`${API}?start`, { method: "OPTIONS", headers: { Origin: EXT } }), { store, env })).status, 204);
});

test("end to end: the extension client signs in through the real handler", async () => {
  const local = new Map();
  globalThis.chrome = {
    runtime: { getManifest: () => ({ version: "0.1.0" }) },
    storage: { local: {
      async get(k) { return local.has(k) ? { [k]: structuredClone(local.get(k)) } : {}; },
      async set(o) { for (const [k, v] of Object.entries(o)) local.set(k, structuredClone(v)); },
      async remove(ks) { for (const k of [].concat(ks)) local.delete(k); },
    } },
  };
  globalThis.fetch = async (url, init) => {
    const response = await handleExtensionAuth(new Request(url, { ...init, headers: { ...init.headers, Origin: EXT } }), { store, env, now: () => clock });
    if (String(url).includes("?start")) {
      // The user approves on the website while the extension polls.
      const { userCode } = await response.clone().json();
      await call("approve", { userCode, approve: true }, { origin: SITE, token: SITE_TOKEN });
    }
    return response;
  };
  const api = await import("../src/lib/api.js");
  const link = await api.startLink("chrome");
  const session = await api.waitForLink(link, { sleep: async () => {} });
  assert.equal(session.user.email, "ada@columbia.edu");
  assert.equal((await api.getSession()).token, session.token);
  assert.equal(store.sessions.get(digest(session.token)).subject, "google-123");
});
