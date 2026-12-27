// The local AI bridge: who may call it, and what it refuses before any AI is started.
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { readFileSync } from "node:fs";
import { askLocalAi, handleLocalAi, requestAllowed, startupEntry, claudeEvents, codexEvents } from "../local-ai.mjs";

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

test("Claude's stream becomes thinking, searches and reply text", () => {
  const seen = [];
  const feed = claudeEvents((event) => seen.push(event));
  const stream = (event, extra = {}) => feed({ type: "stream_event", event, parent_tool_use_id: null, ...extra });
  stream({ type: "message_start" });
  stream({ type: "content_block_start", content_block: { type: "thinking", thinking: "" } });
  stream({ type: "content_block_delta", delta: { type: "thinking_delta", thinking: "Checking Monday." } });
  stream({ type: "content_block_delta", delta: { type: "text_delta", text: "from a subagent" } }, { parent_tool_use_id: "x" });
  feed({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "WebSearch", input: { query: "columbia news" } }] } });
  feed({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: 'Results\n\nLinks: [{"title":"News","url":"https://news.columbia.edu/"},{"title":"Bad","url":"javascript:alert(1)"}]\n\nMore' }] } });
  stream({ type: "content_block_delta", delta: { type: "text_delta", text: "Hello" } });
  assert.deepEqual(seen, [
    { type: "draft" },
    { type: "thinking", text: "", start: true },
    { type: "thinking", text: "Checking Monday." },
    { type: "search", id: "t1", status: "start", kind: "search", query: "columbia news" },
    { type: "search", id: "t1", status: "done", sources: [{ title: "News", url: "https://news.columbia.edu/" }] },
    { type: "text", text: "Hello" },
  ]);
});

test("Codex's steps become the same events", () => {
  const seen = [];
  const feed = codexEvents((event) => seen.push(event));
  feed({ type: "thread.started" });
  feed({ type: "item.started", item: { id: "s1", type: "web_search", query: "", action: { type: "other" } } });
  feed({ type: "item.completed", item: { id: "s1", type: "web_search", query: "q", action: { type: "search", query: "q" }, results: [{ title: "A", url: "https://a.example/" }] } });
  feed({ type: "item.completed", item: { id: "r1", type: "reasoning", text: "**Comparing times**" } });
  feed({ type: "item.completed", item: { id: "m1", type: "agent_message", text: "Done" } });
  assert.deepEqual(seen.map((event) => [event.type, event.status ?? event.text]), [
    ["search", "start"], ["search", "done"], ["thinking", "**Comparing times**"], ["draft", undefined], ["text", "Done"],
  ]);
  assert.deepEqual(seen[1].sources, [{ title: "A", url: "https://a.example/" }]);
});

test("a live request refused before the AI starts still gets a normal error", async (t) => {
  const server = http.createServer(async (req, res) => { if (!await handleLocalAi(req, res)) res.writeHead(404).end(); });
  await new Promise((resolve) => server.listen(0, local, resolve));
  t.after(() => server.close());
  const response = await fetch(`http://${local}:${server.address().port}/api/local-ai/chat`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stream: true, agent: "claude", messages: [] }),
  });
  assert.equal(response.status, 400);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.ok((await response.json()).error);
});

test("the page reads the reply out of unfinished JSON", () => {
  const source = readFileSync(new URL("../ai-shell.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const code = source.match(/  function partialReplyText\(raw\) \{[\s\S]*?\n  \}\n/)[0];
  const read = new Function(`${code}; return partialReplyText;`)();
  assert.equal(read('{"mess'), "");
  assert.equal(read('{"message":"Take 001.\\nIt'), "Take 001.\nIt");
  assert.equal(read('{"message":"She said \\"yes\\" 你'), 'She said "yes" 你');
  assert.equal(read('{"message":"cut \\'), "cut ");
  assert.equal(read('{"message":"cut \\u4f'), "cut ");
  assert.equal(read('{"message":"ok \\ud83d'), "ok ");
  assert.equal(read('{"message":"ok \\ud83d\\ude00"'), "ok 😀");
  assert.equal(read('```json\n{"message":"done","actions":[{"tool":"x"}]}'), "done");
  assert.equal(read("Plain words"), "Plain words");
  assert.equal(read("<tool>"), "");
});

test("a plain-text reply with a card in it keeps all of its words", () => {
  const source = readFileSync(new URL("../ai-shell.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const code = ["parseModelReply", "parseDsmlCalls", "stripDsmlMarkup", "normalizeDsmlControlText"]
    .map((name) => source.match(new RegExp(`  function ${name}\\([\\s\\S]*?\\n  \\}\\n`))[0]).join("\n");
  const parse = new Function(`const errorFallback = () => "ERR"; ${code}; return parseModelReply;`)();
  const card = '```ui\n{"type":"callout","text":"Only this"}\n```';
  const plain = `First line.\n\n${card}\n\nLast line.`;
  assert.deepEqual(parse(plain), { message: plain, actions: [] });
  assert.equal(parse(`Intro.\n\n${card}`).message, `Intro.\n\n${card}`);
  assert.equal(parse(JSON.stringify({ message: plain, actions: [] })).message, plain);
  assert.equal(parse('```json\n{"message":"hi","actions":[]}\n```').message, "hi");
  assert.equal(parse('Sure. {"message":"hi","actions":[{"tool":"navigate","input":{}}]}').actions[0].tool, "navigate");
  assert.equal(parse("Just words").message, "Just words");
});
