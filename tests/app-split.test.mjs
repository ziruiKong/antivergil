// app.js is split into classic scripts that share one global scope (lab.js, registration-day.js,
// plan-share.js, …). These checks keep the split safe to load in a browser.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFile(path.join(root, file), "utf8");

// Names declared at the top level of a script (column 0: function, class, let, const, var).
function topLevelNames(source) {
  const names = new Set();
  const pattern = /^(?:async\s+)?(?:function\*?|class|let|const|var)\s+([A-Za-z_$][\w$]*)/gm;
  let match;
  while ((match = pattern.exec(source))) names.add(match[1]);
  return names;
}

test("lab.js evaluates without anything from app.js", async () => {
  const lab = await read("lab.js");
  assert.doesNotThrow(() => vm.runInNewContext(lab, {}, { filename: "lab.js" }));
});

test("split scripts declare no top-level name twice (a SyntaxError in the browser)", async () => {
  const files = ["app.js", "lab.js"];
  const seen = new Map();
  for (const file of files) {
    for (const name of topLevelNames(await read(file))) {
      assert.ok(!seen.has(name), `${name} is declared in both ${seen.get(name)} and ${file}`);
      seen.set(name, file);
    }
  }
  assert.ok(seen.size > 500);
});

test("index.html loads lab.js before app.js, and the build ships every local script it loads", async () => {
  const html = await read("index.html");
  const scripts = [...html.matchAll(/<script[^>]+src="\/?([\w./-]+?)(?:\?[^"]*)?"/g)].map((match) => match[1]).filter((src) => !/^https?:/.test(src));
  assert.ok(scripts.indexOf("lab.js") >= 0 && scripts.indexOf("lab.js") < scripts.indexOf("app.js"));
  const build = await read("build-site.mjs");
  const runtime = build.slice(build.indexOf("runtimeFiles"), build.indexOf("];", build.indexOf("runtimeFiles")));
  for (const script of scripts.filter((src) => !src.startsWith("data/") && !src.includes("/"))) {
    assert.ok(runtime.includes(`"${script}"`), `${script} is in runtimeFiles`);
  }
});

test("every module the browser imports from a runtime .mjs file ships in the build", async () => {
  const build = await read("build-site.mjs");
  const runtime = build.slice(build.indexOf("runtimeFiles"), build.indexOf("];", build.indexOf("runtimeFiles")));
  const shipped = [...runtime.matchAll(/"([\w./-]+\.mjs)"/g)].map((match) => match[1]);
  for (const file of shipped) {
    const source = await read(file);
    for (const [, target] of source.matchAll(/from\s+"\.\/([\w./-]+\.mjs)"/g)) {
      assert.ok(shipped.includes(target), `${file} imports ${target}, which is not in runtimeFiles`);
    }
  }
});
