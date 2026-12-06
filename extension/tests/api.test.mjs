// Tests the extension-link and plan-sync client against the contract in docs/API-CONTRACT.md,
// using an in-memory chrome.storage and a scripted fetch. Test doubles only; nothing here is shipped.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.chrome = {
  runtime: { getManifest: () => ({ version: "0.1.0" }) },
  storage: {
    local: {
      async get(key) { return store.has(key) ? { [key]: structuredClone(store.get(key)) } : {}; },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, structuredClone(v)); },
      async remove(keys) { for (const k of [].concat(keys)) store.delete(k); },
    },
  },
};

let routes;
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method, body: init.body ? JSON.parse(init.body) : null, auth: init.headers?.Authorization });
  const handler = routes[`${init.method} ${url}`];
  if (!handler) return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
  const [status, body] = handler(calls.at(-1));
  return new Response(JSON.stringify(body), { status });
};

const api = await import("../src/lib/api.js");
const { getPlan, addToPlan } = await import("../src/lib/store.js");
const TOKEN = "t".repeat(43);
const DEVICE = "d".repeat(43);
const S = (classId, code) => ({ classId, code });

beforeEach(() => { store.clear(); calls.length = 0; routes = {}; });

test("today's backend: start link reports integration blocked (404 / 403 origin)", async () => {
  await assert.rejects(api.startLink("chrome"), (e) => e.blocked && e.status === 404);
  routes[`POST ${api.EXTENSION_AUTH_API}?start`] = () => [403, { error: "Origin not allowed." }];
  await assert.rejects(api.startLink("chrome"), (e) => e.blocked && e.status === 403);
  assert.match(api.describeError({ blocked: true, status: 403, message: "Origin not allowed." }), /refused the request \(HTTP 403: Origin not allowed\.\)/);
  assert.match(api.describeError({ blocked: true, status: 404 }), /Sign-in isn.t live yet.*antivergil.cc tab/);
});

test("link flow: start → pending → approved saves the session", async () => {
  routes[`POST ${api.EXTENSION_AUTH_API}?start`] = () => [200, { deviceCode: DEVICE, userCode: "ABCD-EFGH", verificationUrl: "https://antivergil.cc/login.html?extension=ABCD-EFGH", interval: 5, expiresIn: 600 }];
  let polls = 0;
  routes[`POST ${api.EXTENSION_AUTH_API}?poll`] = () => (++polls < 2 ? [428, { pending: true }] : [200, { token: TOKEN, expiresAt: "2099-01-01T00:00:00Z", user: { sub: "s1", email: "x@columbia.edu", name: "X" } }]);
  const link = await api.startLink("edge");
  assert.equal(calls[0].body.browser, "edge");
  const session = await api.waitForLink(link, { sleep: async () => {} });
  assert.equal(session.token, TOKEN);
  assert.equal((await api.getSession()).user.email, "x@columbia.edu");
});

test("link flow rejects a verification URL outside antivergil.cc", async () => {
  routes[`POST ${api.EXTENSION_AUTH_API}?start`] = () => [200, { deviceCode: DEVICE, userCode: "ABCD-EFGH", verificationUrl: "https://evil.example/x", interval: 5, expiresIn: 600 }];
  await assert.rejects(api.startLink("chrome"), /unexpected/);
});

test("sync without a session is blocked and sends nothing", async () => {
  assert.deepEqual(await api.syncTerm("2027-Spring"), { state: "blocked" });
  assert.equal(calls.length, 0);
});

test("first sync merges local and remote, then PUTs with the server revision", async () => {
  store.set("vergilSession", { token: TOKEN });
  await addToPlan("2027-Spring", S("L-1", "LOCL L1000"));
  routes[`GET ${api.SCHEDULE_API}`] = () => [200, { schedules: [{ term: "2027-Spring", sections: [S("R-1", "REMO R1000")], revision: 3 }], calendar: null }];
  routes[`PUT ${api.SCHEDULE_API}`] = (call) => [200, { term: call.body.term, sections: call.body.sections, revision: 4 }];
  const result = await api.syncTerm("2027-Spring");
  const put = calls.find((c) => c.method === "PUT");
  assert.equal(put.auth, `Bearer ${TOKEN}`);
  assert.equal(put.body.revision, 3);
  assert.deepEqual(put.body.sections.map((s) => s.classId).sort(), ["L-1", "R-1"]);
  assert.equal(result.state, "synced");
  assert.deepEqual((await getPlan("2027-Spring")).sections.map((s) => s.classId).sort(), ["L-1", "R-1"]);
  assert.equal((await api.getSyncStatus("2027-Spring")).ok, true);
});

test("409 conflict refetches and retries", async () => {
  store.set("vergilSession", { token: TOKEN });
  await addToPlan("2027-Spring", S("L-1", "LOCL L1000"));
  let revision = 1;
  let puts = 0;
  routes[`GET ${api.SCHEDULE_API}`] = () => [200, { schedules: [{ term: "2027-Spring", sections: [], revision }] }];
  routes[`PUT ${api.SCHEDULE_API}`] = (call) => {
    puts += 1;
    if (puts === 1) { revision = 2; return [409, { error: "Schedule changed on another device." }]; }
    assert.equal(call.body.revision, 2);
    return [200, { term: call.body.term, sections: call.body.sections, revision: 3 }];
  };
  assert.equal((await api.syncTerm("2027-Spring")).state, "synced");
  assert.equal(puts, 2);
});

test("an expired session (401) is dropped and the error recorded", async () => {
  store.set("vergilSession", { token: TOKEN });
  routes[`GET ${api.SCHEDULE_API}`] = () => [401, { error: "Your cloud session expired. Sign in again." }];
  await assert.rejects(api.syncTerm("2027-Spring"), /expired/);
  assert.equal(await api.getSession(), null);
  assert.equal((await api.getSyncStatus("2027-Spring")).ok, false);
});

test("a local removal since the last sync is applied to the server copy", async () => {
  store.set("vergilSession", { token: TOKEN });
  store.set("syncSnapshots", { "2027-Spring": [S("A-1", "AAAA A1000"), S("B-1", "BBBB B1000")] });
  store.set("plans", { "2027-Spring": { sections: [S("A-1", "AAAA A1000")], updatedAt: 1 } });
  routes[`GET ${api.SCHEDULE_API}`] = () => [200, { schedules: [{ term: "2027-Spring", sections: [S("A-1", "AAAA A1000"), S("B-1", "BBBB B1000"), S("C-1", "CCCC C1000")], revision: 7 }] }];
  routes[`PUT ${api.SCHEDULE_API}`] = (call) => [200, { term: call.body.term, sections: call.body.sections, revision: 8 }];
  await api.syncTerm("2027-Spring");
  assert.deepEqual(calls.find((c) => c.method === "PUT").body.sections.map((s) => s.classId).sort(), ["A-1", "C-1"]);
});
