// The phone view (/today/): shipped by the build, reachable from the phone gate, and signed in to from a phone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const runtimeList = (build) => build.slice(build.indexOf("runtimeFiles"), build.indexOf("];", build.indexOf("runtimeFiles")));

test("the build ships today.html, every local file it loads, and its /today/ route", async () => {
  const [html, build] = await Promise.all([read("today.html"), read("build-site.mjs")]);
  const runtime = runtimeList(build);
  assert.ok(runtime.includes('"today.html"'));
  assert.ok(build.includes('writeRoute("today", "today.html")'));
  const local = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="\/([\w./-]+?)(?:\?[^"]*)?"/g)].map((match) => match[1])
    .filter((file) => !file.startsWith("assets/") && !file.startsWith("data/"));
  assert.ok(local.length >= 5);
  for (const file of local) assert.ok(runtime.includes(`"${file}"`), `${file} is in runtimeFiles`);
});

test("the manifest starts at /today/ with icons that exist", async () => {
  const manifest = JSON.parse(await read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "/today/");
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons) await assert.doesNotReject(readFile(new URL(`..${icon.src}`, import.meta.url)), icon.src);
});

test("phones get a link to the phone view, and login works on phones", async () => {
  const [gate, login, loginJs, serve] = await Promise.all([read("desktop-only.js"), read("login.html"), read("login.js"), read("serve.mjs")]);
  assert.match(gate, /href="\/today\/"/);
  assert.match(gate, /dataset\.phone === "allow"/);
  assert.match(login, /desktop-only\.js[^"]*" data-phone="allow"/);
  assert.equal(loginJs.split(String.raw`!/^\/today\/?(?:[?#]|$)/.test(next)`).length - 1, 2, "both sign-in paths go back to /today/ without onboarding");
  assert.match(serve, /"\/today"\) urlPath = "\/today\.html"/);
  assert.match(serve, /"\.webmanifest": "application\/manifest\+json/);
});

test("app.js and the phone view share the seat-push helper, loaded before app.js", async () => {
  const [index, app, today] = await Promise.all([read("index.html"), read("app.js"), read("today.html")]);
  assert.ok(index.indexOf("seat-push.js") > 0 && index.indexOf("seat-push.js") < index.indexOf('src="app.js'));
  assert.match(app, /const seatPush = window\.AntivergilSeatPush;/);
  assert.ok(today.includes("/seat-push.js"));
});
