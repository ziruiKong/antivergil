// Runs the AI answer evals (evals/ai-cases.json) against the real assistant endpoint.
//
//   node evals/run-ai-evals.mjs                 # through the local preview bridge (serve.mjs on :8061,
//                                               #   needs your session token in .local-ai-session)
//   node evals/run-ai-evals.mjs --only semantic # cases whose id contains "semantic"
//   node evals/run-ai-evals.mjs --repeat 3      # each case 3 times (models are not deterministic)
//   ANTIVERGIL_EVAL_ENDPOINT=https://antivergil-schedule.netlify.app/api/ai \
//   ANTIVERGIL_EVAL_TOKEN=<session token> node evals/run-ai-evals.mjs
//
// Each run writes evals/results/<timestamp>.json (gitignored) with every reply, for comparing
// prompt or model changes. Exit code 1 when any case fails.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractTools, runCase } from "./ai-eval-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const endpoint = process.env.ANTIVERGIL_EVAL_ENDPOINT || option("endpoint", "http://localhost:8061/api/preview/ai");
const token = process.env.ANTIVERGIL_EVAL_TOKEN || "";
const only = option("only", "");
const repeat = Math.max(1, Math.min(10, Number(option("repeat", 1)) || 1));

const tools = extractTools(await readFile(path.join(root, "ai-shell.js"), "utf8"));
const { cases } = JSON.parse(await readFile(path.join(here, "ai-cases.json"), "utf8"));
const known = new Set(tools.map((tool) => tool.name));
for (const testCase of cases) {
  const named = [...(testCase.expect?.anyTool || []), ...(testCase.expect?.allTools || []), ...Object.keys(testCase.toolResults || {})];
  const unknown = named.filter((name) => !known.has(name));
  if (unknown.length) throw new Error(`${testCase.id}: unknown tools ${unknown.join(", ")}`);
}
const selected = cases.filter((testCase) => !only || testCase.id.includes(only));

async function send(body) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status}: ${result.error || "request failed"}`);
  return String(result.text || "");
}

console.log(`${selected.length} case(s) × ${repeat} against ${endpoint} with ${tools.length} tools\n`);
const runs = [];
let passed = 0;
for (const testCase of selected) {
  for (let round = 0; round < repeat; round += 1) {
    const started = Date.now();
    let outcome;
    try {
      outcome = await runCase(testCase, { tools, send });
    } catch (error) {
      outcome = { id: testCase.id, pass: false, checks: [{ name: "request", pass: false, got: error.message }], turns: [] };
    }
    outcome.ms = Date.now() - started;
    runs.push(outcome);
    if (outcome.pass) passed += 1;
    const failed = outcome.checks.filter((check) => !check.pass);
    console.log(`${outcome.pass ? "PASS" : "FAIL"}  ${testCase.id}${repeat > 1 ? ` #${round + 1}` : ""}  (${(outcome.ms / 1000).toFixed(1)}s)`);
    for (const check of failed) console.log(`        ✗ ${check.name}${check.got !== undefined ? `  got: ${JSON.stringify(check.got)}` : ""}`);
  }
}

const total = runs.length;
console.log(`\n${passed}/${total} passed (${total ? Math.round((passed / total) * 100) : 0}%)`);
const resultsDir = path.join(here, "results");
await mkdir(resultsDir, { recursive: true });
const file = path.join(resultsDir, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
await writeFile(file, JSON.stringify({ endpoint, at: new Date().toISOString(), passed, total, runs }, null, 2));
console.log(`Replies saved to ${path.relative(root, file)}`);
process.exitCode = passed === total ? 0 : 1;
