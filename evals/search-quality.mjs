// Search-quality evals for semantic course search (evals/search-cases.json).
//
//   node evals/search-quality.mjs                  # keyword (BM25) and LSA side by side
//   node evals/search-quality.mjs --engine lsa     # one engine
//   node evals/search-quality.mjs --engine ./my-engine.mjs
//       an engine module exports `async function createEngine({ meta, courses })` that returns
//       `{ name, search(query, k) → Promise<string[]> }` (course codes, best first)
//   --verbose prints each query's top 5
//
// Metrics, over the courses in the semantic index:
//   hit@5  share of queries with at least one relevant course in the top 5
//   P@10   relevant courses in the top 10 ÷ min(10, number relevant), averaged
//   MRR    1 ÷ rank of the first relevant course (0 if none in the top 20), averaged
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadColumbiaCourses } from "../course-corpus.mjs";
import { createIndex, search, termCounts, translateQuery } from "../semantic-search.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : ""; };
const verbose = args.includes("--verbose");

/** Relevant codes for a case: indexed courses whose title matches `relevant` and not `exclude`. */
export function relevantCodes(testCase, indexed) {
  const include = new RegExp(testCase.relevant, "i");
  const exclude = testCase.exclude ? new RegExp(testCase.exclude, "i") : null;
  return new Set(indexed.filter(([, title]) => include.test(title) && !(exclude && exclude.test(title))).map(([code]) => code));
}

/** Scores one ranked list against the relevant set. */
export function scoreRanking(ranked, relevant) {
  const top = ranked.slice(0, 20);
  const first = top.findIndex((code) => relevant.has(code));
  const inTop10 = top.slice(0, 10).filter((code) => relevant.has(code)).length;
  return {
    hit5: first >= 0 && first < 5 ? 1 : 0,
    p10: relevant.size ? inTop10 / Math.min(10, relevant.size) : 0,
    rr: first >= 0 ? 1 / (first + 1) : 0,
  };
}

/* ---------- built-in engines ---------- */

async function lsaEngine({ meta }) {
  const buffer = await readFile(path.join(root, "data", "course-embeddings.bin"));
  const index = createIndex(meta, new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
  return {
    name: "lsa",
    async search(query, k) {
      return search(index, query, { limit: k, minScore: 0 }).results.map((result) => result.code);
    },
  };
}

// Plain BM25 over title (×3) and description, with the same Chinese glossary: the "just words" baseline.
async function keywordEngine({ meta, courses }) {
  const docs = meta.courses.map(([code, title]) => {
    const course = courses.get(code);
    return { code, counts: termCounts(course?.desc || "", 1, termCounts(title, 3)) };
  });
  const df = new Map();
  let totalLength = 0;
  for (const doc of docs) {
    doc.length = [...doc.counts.values()].reduce((sum, n) => sum + n, 0);
    totalLength += doc.length;
    for (const term of doc.counts.keys()) df.set(term, (df.get(term) || 0) + 1);
  }
  const avg = totalLength / docs.length;
  const n = docs.length;
  return {
    name: "keyword",
    async search(query, k) {
      const terms = [...termCounts(translateQuery(query).text).keys()];
      const scored = [];
      for (const doc of docs) {
        let score = 0;
        for (const term of terms) {
          const tf = doc.counts.get(term);
          if (!tf) continue;
          const idf = Math.log(1 + (n - df.get(term) + 0.5) / (df.get(term) + 0.5));
          score += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * doc.length / avg));
        }
        if (score > 0) scored.push([doc.code, score]);
      }
      return scored.sort((a, b) => b[1] - a[1]).slice(0, k).map(([code]) => code);
    },
  };
}

const BUILT_IN = { keyword: keywordEngine, lsa: lsaEngine };

async function loadEngine(name, context) {
  if (BUILT_IN[name]) return BUILT_IN[name](context);
  const module = await import(pathToFileURL(path.resolve(name)).href);
  return module.createEngine(context);
}

/* ---------- run ---------- */

async function main() {
  const meta = JSON.parse(await readFile(path.join(root, "data", "course-embeddings.json"), "utf8"));
  const { courses } = await loadColumbiaCourses(path.join(root, "data"));
  const { cases } = JSON.parse(await readFile(path.join(here, "search-cases.json"), "utf8"));
  const titles = new Map(meta.courses.map(([code, title]) => [code, title]));
  const names = option("engine") ? [option("engine")] : ["keyword", "lsa"];
  const summary = [];
  const misses = {};
  const groups = [...new Set(cases.map((testCase) => testCase.group || "all"))];
  for (const name of names) {
    const engine = await loadEngine(name, { meta, courses });
    const rows = [];
    for (const testCase of cases) {
      const relevant = relevantCodes(testCase, meta.courses);
      if (!relevant.size) { console.warn(`skip ${testCase.id}: no relevant course in the index`); continue; }
      const ranked = await engine.search(testCase.query, 20);
      const score = scoreRanking(ranked, relevant);
      rows.push({ id: testCase.id, group: testCase.group || "all", ...score });
      if (verbose) {
        console.log(`[${engine.name}] ${testCase.id}  rr=${score.rr.toFixed(2)}  (${relevant.size} relevant)`);
        for (const code of ranked.slice(0, 5)) console.log(`    ${relevant.has(code) ? "✓" : " "} ${code}  ${titles.get(code) || ""}`);
      }
    }
    const mean = (list, key) => (list.length ? list.reduce((sum, row) => sum + row[key], 0) / list.length : 0);
    for (const [label, list] of [["all", rows], ...groups.map((group) => [group, rows.filter((row) => row.group === group)])]) {
      summary.push({ engine: engine.name, queries: `${label} (${list.length})`, "hit@5": mean(list, "hit5").toFixed(2), "P@10": mean(list, "p10").toFixed(2), MRR: mean(list, "rr").toFixed(2) });
    }
    misses[engine.name] = rows.filter((row) => row.rr === 0).map((row) => row.id);
  }
  console.table(summary);
  for (const [name, list] of Object.entries(misses)) console.log(`${name}: nothing relevant in the top 20 for ${list.length ? list.join(", ") : "no query"}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
