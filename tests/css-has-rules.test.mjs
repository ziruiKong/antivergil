// Guards the page speed-up from 2026-12: Chrome re-checks a :has() rule after every DOM change under the
// element the :has() sits on. On <html>/<body> or on a wrapper of the whole app that meant restyling most
// of the page on each insert (~25 ms on Planner instead of ~5 ms). Those rules now read classes that
// ai-shell.js keeps on <html>/<body> (see "Page states for the stylesheets" at its top). These checks
// keep new rules from bringing the cost back.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFile(path.join(root, file), "utf8");

// The stylesheets the site publishes: every top-level .css file build-site.mjs names.
const buildScript = await read("build-site.mjs");
const publishedCss = [...new Set(buildScript.match(/"[\w.-]+\.css"/g).map((name) => name.slice(1, -1)))].sort();
const sheets = await Promise.all(publishedCss.map(async (file) => ({ file, text: await read(file) })));

// Elements that hold (almost) the whole app. A :has() that styles something inside one of them makes
// every DOM change in the app re-run that :has().
const WRAPPER = /^(?:html|body|:root|main|\.app-shell|\.main-wrap|\.view|section\.view|#view-[\w-]+|\.community-app|#community-plaza-root|#community-enrollment-root)(?![\w-])/;
const PAGE = /^(?:html|body|:root)(?![\w-])/;

// Walk a string, calling visit(char, index, depth) for characters outside quotes; depth counts ( and [.
function scan(text, visit) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      i = j;
      continue;
    }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (visit(c, i, depth) === false) return;
  }
}

// Every style rule's selector text, with the line it starts on.
function selectorsOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
  const newlines = [];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) newlines.push(i);
  const lineAt = (offset) => {
    let lo = 0, hi = newlines.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (newlines[mid] < offset) lo = mid + 1; else hi = mid; }
    return lo + 1;
  };
  const out = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      i = j;
      continue;
    }
    if (c === ";" || c === "}") { start = i + 1; continue; }
    if (c !== "{") continue;
    const prelude = text.slice(start, i).trim();
    if (prelude.startsWith("@") || !prelude) { start = i + 1; continue; }
    const raw = text.slice(start, i);
    out.push({ selector: prelude.replace(/\s+/g, " "), line: lineAt(start + raw.length - raw.trimStart().length) });
    // Skip the declaration block (nested blocks included).
    let depth = 1, j = i + 1;
    for (; j < text.length && depth; j++) {
      const d = text[j];
      if (d === '"' || d === "'") { let k = j + 1; while (k < text.length && text[k] !== d) k += text[k] === "\\" ? 2 : 1; j = k; continue; }
      if (d === "{") depth++;
      else if (d === "}") depth--;
    }
    i = j - 1;
    start = j;
  }
  return out;
}

// "a, b:has(x) > c" -> ["a", "b:has(x) > c"]
function splitList(selector) {
  const parts = [];
  let from = 0;
  scan(selector, (c, i, depth) => { if (c === "," && depth === 0) { parts.push(selector.slice(from, i).trim()); from = i + 1; } });
  parts.push(selector.slice(from).trim());
  return parts.filter(Boolean);
}

// "a b:has(x) > c" -> ["a", "b:has(x)", "c"] (compound selectors, combinators dropped)
function compoundsOf(selector) {
  const spaced = selector.replace(/\s*([>+~])\s*/g, " $1 ");
  const out = [];
  let from = 0;
  scan(spaced, (c, i, depth) => {
    if (depth === 0 && (c === " " || c === ">" || c === "+" || c === "~")) {
      const piece = spaced.slice(from, i).trim();
      if (piece && !/^[>+~]$/.test(piece)) out.push(piece);
      from = i + 1;
    }
  });
  const last = spaced.slice(from).trim();
  if (last && !/^[>+~]$/.test(last)) out.push(last);
  return out;
}

// Selectors with a :has() on <html>/<body>, or a :has() on an app wrapper that styles something inside it.
function costlyHas(css) {
  const found = [];
  for (const { selector, line } of selectorsOf(css)) {
    for (const one of splitList(selector)) {
      const compounds = compoundsOf(one);
      compounds.forEach((compound, index) => {
        if (!compound.includes(":has(")) return;
        const isLast = index === compounds.length - 1 && !/::[\w-]+/.test(compound);
        if (PAGE.test(compound)) found.push({ line, selector: one, why: "on <html>/<body>" });
        else if (!isLast && WRAPPER.test(compound)) found.push({ line, selector: one, why: "on an app wrapper, styling its contents" });
      });
    }
  }
  return found;
}

test("the scanner finds the costly :has() forms and lets cheap ones through", () => {
  const sample = `
    /* body:has(.ignored-in-comments) .x { } */
    body:has(.modal) .topbar { color: red; }
    html[data-look="flat"]:has(#modal:not([hidden]))::after { content: ""; }
    @media (max-width: 600px) { .main-wrap:has(> .main-footbar) > main { padding: 0; } }
    #view-planner:not([hidden]):has(.x) .y, .ok { color: red; }
    .card:has(img) .title { color: red; }
    #view-me:has(.x) { color: red; }
    .content[data-x="a{b"] { color: red; }
    .after-string:has(.x) { color: red; }
  `;
  const hits = costlyHas(sample).map((hit) => hit.selector);
  assert.deepEqual(hits, [
    "body:has(.modal) .topbar",
    'html[data-look="flat"]:has(#modal:not([hidden]))::after',
    ".main-wrap:has(> .main-footbar) > main",
    "#view-planner:not([hidden]):has(.x) .y",
  ]);
});

test("the published stylesheets were found", () => {
  for (const file of ["styles.css", "ai-shell.css", "scholar.css", "syllabi.css", "browse-intro.css"]) {
    assert.ok(publishedCss.includes(file), `${file} is published`);
  }
});

for (const { file, text } of sheets) {
  test(`${file}: no :has() on <html>, <body> or an app wrapper's contents`, () => {
    const hits = costlyHas(text);
    assert.deepEqual(
      hits.map((hit) => `${file}:${hit.line} ${hit.why}: ${hit.selector}`),
      [],
      "Read a page state class instead: add the selector to `states` at the top of ai-shell.js and use"
        + " body.<class> (pad with :is(.<class>, #av-none…) to keep the old specificity).",
    );
  });
}

test("every page state ai-shell.js keeps is read by a stylesheet", async () => {
  const source = await read("ai-shell.js");
  const block = source.slice(source.indexOf("const states = {"), source.indexOf("const sync = () =>"));
  const names = [...block.matchAll(/^\s*"(av-[\w-]+)":/gm)].map((match) => match[1]);
  assert.ok(names.length >= 10, "found the states map");
  const allCss = sheets.map((sheet) => sheet.text).join("\n");
  for (const name of names) assert.match(allCss, new RegExp(`\\.${name}(?![\\w-])`), `${name} is used by some stylesheet`);
});

test("the specificity padding never matches an element", async () => {
  // Rules pad page-state classes with :is(.state, #av-none.av-none) so they keep the specificity the old
  // :has() gave them. That only works while nothing on the site is called av-none.
  const files = (await readdir(root)).filter((name) => /\.(?:html|js|mjs)$/.test(name));
  for (const file of files) {
    const text = await read(file);
    assert.doesNotMatch(text, /["'`][^"'`\n]*(?<![\w-])av-none(?![\w-])[^"'`\n]*["'`]/, `${file} must not use av-none as a class or id`);
  }
  for (const { file, text } of sheets) {
    for (const match of text.matchAll(/:is\(([^()]*av-none[^()]*)\)/g)) {
      const pads = splitList(match[1]).filter((part) => part.includes("av-none"));
      for (const pad of pads) assert.match(pad, /^(?:av-none)?(?:[#.]av-none)+$/, `${file}: padding "${pad}" is only av-none parts`);
    }
  }
});
