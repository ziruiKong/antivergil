#!/usr/bin/env node
// Builds data/bottlenecks.json for the Lab "Bottlenecks" tab: courses that many other courses
// depend on as a prerequisite and that also tend to fill early.
//
// Prerequisite graph: union of the prereqs listed in the last RECENT_TERMS terms of
// data/courses-<term>.json. An edge A -> B means "A is listed as a prerequisite of B" (any of
// the alternatives in a group counts). Edges to codes never offered are dropped, and so are
// co-requisite sections: a prerequisite whose sections are all discussion / recitation / lab.
//
// Fill history: data/fill-model.json (run build-fill-model.mjs first), Spring and Fall pooled:
//   n sections seen, f of them full, day = median fill day (weighted by f across seasons).
//
// Score (0-100) = reach part x fill part
//   reach part = log2(1 + courses that need it, directly or through a chain), scaled so the
//                95th percentile is 1
//   fill part  = (f + 1) / (n + 2) x (0.5 + 0.5 x speed), the +1/+2 pulling small samples toward half,, speed = 1 when it fills on day 0, 0 at day 42+
// Courses with no fill history get no score. A ranking, not a measure of difficulty.
//
// Run: node build-bottlenecks.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT = path.join(DATA_DIR, "bottlenecks.json");
const TERM_RE = /^courses-(\d{4}-(?:Spring|Fall))\.json$/;
const RECENT_TERMS = 5;
const termKey = (term) => term.replace(/-Spring$/, "-0").replace(/-Fall$/, "-1");
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();
const CO_REQ_TYPES = new Set(["DISCUSSION", "RECITATION", "LABORATORY"]);

const terms = fs.readdirSync(DATA_DIR).map((name) => name.match(TERM_RE)?.[1]).filter(Boolean)
  .sort((a, b) => termKey(a).localeCompare(termKey(b)))
  .slice(-RECENT_TERMS);

const info = new Map(); // code -> { title, types:Set }
const edges = new Map(); // from -> Set(to)
for (const term of terms) {
  const rows = JSON.parse(fs.readFileSync(path.join(DATA_DIR, `courses-${term}.json`), "utf8"));
  for (const row of rows) {
    const code = String(row.code || "").trim();
    if (!code) continue;
    const item = info.get(code) || { title: row.title || code, types: new Set() };
    item.title = row.title || item.title;
    if (row.type) item.types.add(row.type);
    info.set(code, item);
  }
  for (const row of rows) {
    const code = String(row.code || "").trim();
    for (const group of row.prereqs || []) {
      for (const raw of [].concat(group)) {
        const from = String(raw || "").trim();
        if (!from || from === code) continue;
        if (!edges.has(from)) edges.set(from, new Set());
        edges.get(from).add(code);
      }
    }
  }
}
// Keep edges between offered courses, without co-requisite sections.
for (const [from, targets] of [...edges]) {
  const source = info.get(from);
  if (!source || (source.types.size && [...source.types].every((type) => CO_REQ_TYPES.has(type)))) {
    edges.delete(from);
    continue;
  }
  for (const to of targets) if (!info.has(to)) targets.delete(to);
  if (!targets.size) edges.delete(from);
}

// Reach: every course downstream of a course.
const reachCache = new Map();
function reach(code, stack = new Set()) {
  if (reachCache.has(code)) return reachCache.get(code);
  const out = new Set();
  stack.add(code);
  for (const next of edges.get(code) || []) {
    if (stack.has(next)) continue;
    out.add(next);
    for (const deeper of reach(next, stack)) out.add(deeper);
  }
  stack.delete(code);
  reachCache.set(code, out);
  return out;
}

let fill = {};
try {
  fill = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "fill-model.json"), "utf8")).seasons || {};
} catch {
  console.warn("data/fill-model.json not found: run build-fill-model.mjs first");
}
function fillStats(code) {
  let n = 0;
  let f = 0;
  let daySum = 0;
  let dayWeight = 0;
  for (const season of Object.values(fill)) {
    const entry = season.courses?.[code];
    if (!entry) continue;
    n += entry[0];
    f += entry[1];
    if (entry[2] != null && entry[1]) {
      daySum += entry[2] * entry[1];
      dayWeight += entry[1];
    }
  }
  return n ? { n, f, day: dayWeight ? Math.round(daySum / dayWeight) : null } : null;
}

const prereqCodes = [...edges.keys()];
const reaches = prereqCodes.map((code) => reach(code).size).sort((a, b) => a - b);
const r95 = Math.max(2, reaches[Math.floor(reaches.length * 0.95)] || 2);
const nodes = {};
const addNode = (code) => {
  if (nodes[code]) return;
  const stats = fillStats(code);
  const r = reach(code).size;
  const direct = edges.get(code)?.size || 0;
  let score = null;
  if (stats && r) {
    const reachPart = Math.min(1, Math.log2(1 + r) / Math.log2(1 + r95));
    const speed = stats.day == null ? 0 : Math.max(0, 1 - stats.day / 42);
    score = Math.round(100 * reachPart * ((stats.f + 1) / (stats.n + 2)) * (0.5 + 0.5 * speed));
  }
  nodes[code] = [info.get(code)?.title || code, deptOf(code), r, direct, stats?.n || 0, stats?.f || 0, stats?.day ?? null, score];
};
const edgeList = [];
for (const [from, targets] of edges) {
  addNode(from);
  for (const to of targets) {
    addNode(to);
    edgeList.push([from, to]);
  }
}

fs.writeFileSync(OUTPUT, JSON.stringify({ version: 1, builtAt: new Date().toISOString(), terms, r95, nodes, edges: edgeList }));
const scored = Object.entries(nodes).filter(([, n]) => n[7] != null).sort((a, b) => b[1][7] - a[1][7]);
console.log(`Wrote ${path.relative(ROOT, OUTPUT)}: ${Object.keys(nodes).length} courses, ${edgeList.length} prerequisite links, ${scored.length} scored, ${(fs.statSync(OUTPUT).size / 1024).toFixed(0)} KB`);
console.log("Top:", scored.slice(0, 12).map(([code, n]) => `${code} ${n[7]} (reach ${n[2]}, ${n[5]}/${n[4]} full, day ${n[6]})`).join("\n     "));
