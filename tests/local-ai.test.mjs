// The local AI bridge: who may call it, and what it refuses before any AI is started.
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { askLocalAi, handleLocalAi, requestAllowed, startupEntry } from "../local-ai.mjs";

const local = "127.0.0.1";
const allowed = (headers, remoteAddress = local) => requestAllowed({ remoteAddress, headers });

test("only Antivergil pages on this computer may use the AI", () => {
  const host = "localhost:8000";
  assert.equal(allowed({ host, origin: "http://localhost:8000" }), true);
  assert.equal(allowed({ host, "sec-fetch-site": "same-origin" }), true);
  assert.equal(allowed({ host: "127.0.0.1:47821", origin: "https://antivergil.cc" }), true);

  assert.equal(allowed({ host, origin: "https://evil.example" }), false, "another website");
  assert.equal(allowed({ host, origin: "http://localhost:3000" }), false, "another local app");
  assert.equal(allowed({ host, origin: "null" }), false, "a sandboxed page");
  assert.equal(allowed({ host, "sec-fetch-site": "cross-site" }), false, "a cross-site request without an origin");
  assert.equal(allowed({ host: "evil.example:47821" }), false, "DNS rebinding");
  assert.equal(allowed({ host, origin: "http://localhost:8000" }, "192.168.1.20"), false, "another device on the network");
});

test("rejects bad requests before starting an AI", async () => {
  const messages = [{ role: "user", content: "hi" }];
  await assert.rejects(askLocalAi({ agent: "constructor", messages }), { status: 400 });
  await assert.rejects(askLocalAi({ agent: "claude", messages, model: "--dangerously-skip-permissions" }), { status: 400 });
  await assert.rejects(askLocalAi({ agent: "claude", messages: [] }), { status: 400 });
});

test("answers over HTTP with CORS for the live site only", async (t) => {
  const server = http.createServer(async (req, res) => { if (!await handleLocalAi(req, res)) res.writeHead(404).end(); });
  await new Promise((resolve) => server.listen(0, local, resolve));
  t.after(() => server.close());
  const base = `http://${local}:${server.address().port}/api/local-ai`;

  const preflight = await fetch(`${base}/chat`, { method: "OPTIONS", headers: { Origin: "https://antivergil.cc" } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "https://antivergil.cc");

  const stranger = await fetch(`${base}/chat`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
  assert.equal(stranger.status, 403);
  assert.equal(stranger.headers.get("access-control-allow-origin"), null);

  const plain = await fetch(`${base}/chat`, { method: "POST", body: "{}", headers: { "Content-Type": "text/plain" } });
  assert.equal(plain.status, 415);
  assert.equal((await fetch(`${base}/other`)).status, 404);
});

test("the sign-in entry keeps paths with spaces and symbols in one piece", () => {
  const at = (platform) => startupEntry({ platform, home: "/home/a", node: "/opt/my node/node", script: "/home/a & b/local-ai.mjs", searchPath: "/usr/bin:/opt/$x" });
  assert.equal(at("win32").registry, '"/opt/my node/node" "/home/a & b/local-ai.mjs" --background');
  assert.match(at("darwin").text, /<string>\/home\/a &amp; b\/local-ai\.mjs<\/string>/);
  assert.equal(at("darwin").file, "/home/a/Library/LaunchAgents/cc.antivergil.local-ai.plist");
  assert.match(at("linux").text, /^Exec=env "PATH=\/usr\/bin:\/opt\/\\\$x" "\/opt\/my node\/node" "\/home\/a & b\/local-ai\.mjs"$/m);
});
