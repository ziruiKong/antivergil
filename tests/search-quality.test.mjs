// The search-quality eval set stays usable: every case compiles and has relevant courses in the index.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { relevantCodes, scoreRanking } from "../evals/search-quality.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { cases } = JSON.parse(await readFile(path.join(root, "evals", "search-cases.json"), "utf8"));
const meta = JSON.parse(await readFile(path.join(root, "data", "course-embeddings.json"), "utf8"));

test("every search case has a group and at least one relevant indexed course", () => {
  const ids = new Set();
  for (const testCase of cases) {
    assert.ok(!ids.has(testCase.id), `unique ${testCase.id}`);
    ids.add(testCase.id);
    assert.ok(testCase.group, `${testCase.id} has a group`);
    assert.ok(relevantCodes(testCase, meta.courses).size >= 1, `${testCase.id} has relevant courses`);
  }
  assert.ok(cases.length >= 30);
});

test("ranking scores", () => {
  const relevant = new Set(["B", "D"]);
  assert.deepEqual(scoreRanking(["A", "B", "C", "D"], relevant), { hit5: 1, p10: 1, rr: 0.5 });
  assert.deepEqual(scoreRanking(["A", "C", "E", "F", "G", "B"], relevant), { hit5: 0, p10: 0.5, rr: 1 / 6 });
  assert.deepEqual(scoreRanking(["A"], relevant), { hit5: 0, p10: 0, rr: 0 });
});

test("the glossary has no duplicate terms and translates free wording", async () => {
  const source = await readFile(path.join(root, "semantic-glossary.mjs"), "utf8");
  const keys = [...source.matchAll(/(?:^\s*|[{,]\s*)([\u3400-\u9fff]+):/gm)].map((match) => match[1]);
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
  assert.deepEqual(duplicates, [], "a repeated key silently replaces the earlier one");
  const { GLOSSARY } = await import("../semantic-glossary.mjs");
  assert.equal(Object.keys(GLOSSARY).length, keys.length);
  for (const [zh, en] of Object.entries(GLOSSARY)) assert.match(en, /^[a-z][a-z -]*$/, `${zh} → ${en}`);
  const { translateQuery } = await import("../semantic-search.mjs");
  assert.match(translateQuery("让电脑看懂图片").text, /computer/);
  assert.match(translateQuery("适合做政策研究的因果推断课").text, /causal inference/);
});
