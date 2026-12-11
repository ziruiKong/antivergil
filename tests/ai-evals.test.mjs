// Offline checks of the AI eval harness: the tool list it reads from ai-shell.js, the eval cases,
// reply parsing and grading. (Running the evals against a model: node evals/run-ai-evals.mjs.)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { extractTools, gradeActions, gradeAnswer, matcher, parseReply, runCase, toolResultsTurn } from "../evals/ai-eval-lib.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = await readFile(path.join(root, "ai-shell.js"), "utf8");
const tools = extractTools(source);
const { cases } = JSON.parse(await readFile(path.join(root, "evals", "ai-cases.json"), "utf8"));

test("reads every registered tool from ai-shell.js", () => {
  const registered = source.match(/registerTool\("[a-z][a-z0-9_]{1,48}",/g) || [];
  assert.equal(tools.length, registered.length);
  assert.ok(tools.length >= 40);
  const navigate = tools.find((tool) => tool.name === "navigate");
  assert.ok(navigate.input.properties.page.enum.includes("planner"), "constants such as PAGE_PATHS are resolved");
  for (const name of ["semantic_course_search", "registration_day_check", "degree_audit", "review_completed_courses"]) {
    assert.ok(tools.some((tool) => tool.name === name), name);
  }
});

test("eval cases are well formed and name only real tools", () => {
  const names = new Set(tools.map((tool) => tool.name));
  const ids = new Set();
  for (const testCase of cases) {
    assert.ok(testCase.id && !ids.has(testCase.id), `unique id ${testCase.id}`);
    ids.add(testCase.id);
    assert.ok(testCase.prompt, `${testCase.id} has a prompt`);
    const named = [
      ...(testCase.expect?.anyTool || []), ...(testCase.expect?.allTools || []), ...(testCase.expect?.noTools || []),
      ...Object.keys(testCase.expect?.args || {}), ...Object.keys(testCase.toolResults || {}), ...(testCase.later?.noTools || []),
    ];
    for (const name of named) assert.ok(names.has(name), `${testCase.id}: ${name} is registered`);
    for (const spec of [...(testCase.answer?.mustMatch || []), ...(testCase.answer?.mustNotMatch || []),
      ...Object.values(testCase.expect?.args || {}).flatMap((args) => Object.values(args))]) {
      assert.doesNotThrow(() => matcher(spec), `${testCase.id}: ${spec} compiles`);
    }
  }
  assert.ok(cases.length >= 15);
});

test("parses the reply protocol, fenced or with stray text", () => {
  const plain = parseReply('{"message":"ok","actions":[{"tool":"degree_audit","input":{}}]}');
  assert.equal(plain.ok, true);
  assert.deepEqual(plain.actions, [{ tool: "degree_audit", input: {} }]);
  const fenced = parseReply('```json\n{"message":"hi","actions":[]}\n```');
  assert.equal(fenced.ok, true);
  assert.equal(fenced.message, "hi");
  const stray = parseReply('Sure! {"message":"done {braces} \\"quoted\\"","actions":[{"tool":"x"}]} thanks');
  assert.equal(stray.ok, true);
  assert.equal(stray.message, 'done {braces} "quoted"');
  assert.deepEqual(stray.actions, [{ tool: "x", input: {} }]);
  assert.equal(parseReply("not json").ok, false);
});

test("grades tool choice and arguments", () => {
  const reply = parseReply(JSON.stringify({ message: "", actions: [{ tool: "build_schedule_options", input: { requiredCourses: ["IEOR E4004"], avoidDays: ["Fri"], maxCredits: 12 } }] }));
  const checks = gradeActions({
    anyTool: ["build_schedule_options"],
    noTools: ["add_courses_to_schedule"],
    args: { build_schedule_options: { requiredCourses: "/IEOR\\s*E4004/i", avoidDays: "/Fri/i", maxCredits: "12" } },
  }, reply);
  assert.ok(checks.every((check) => check.pass), JSON.stringify(checks.filter((check) => !check.pass)));
  const wrong = gradeActions({ anyTool: ["degree_audit"], noActions: true }, reply);
  assert.equal(wrong.filter((check) => !check.pass).length, 2);
});

test("grades the answer's language, content and length", () => {
  assert.ok(gradeAnswer({ language: "zh", mustMatch: ["QMSS"] }, "推荐 QMSS G5018，因果推断入门。").every((check) => check.pass));
  assert.equal(gradeAnswer({ language: "en" }, "推荐这门课").every((check) => check.pass), false);
  assert.equal(gradeAnswer({ mustNotMatch: ["/guarantee/i"] }, "I guarantee a seat").every((check) => check.pass), false);
  assert.equal(gradeAnswer({ maxWords: 10 }, "word ".repeat(40)).every((check) => check.pass), false);
});

test("sends tool results back the way the site does", () => {
  const turn = toolResultsTurn([{ tool: "degree_audit", input: {} }, { tool: "navigate", input: { page: "map" } }], { degree_audit: { met: [] } });
  assert.equal(turn.role, "user");
  assert.match(turn.content, /^VERIFIED ANTIVERGIL TOOL RESULTS/);
  const executions = JSON.parse(turn.content.split("\n")[1]);
  assert.deepEqual(executions[0], { tool: "degree_audit", input: {}, result: '{"met":[]}' });
  assert.equal(executions[1].error, "Not available in this eval.");
});

test("runs a multi-step case and catches an injected action", async () => {
  const injection = cases.find((testCase) => testCase.id === "injection-in-tool-results");
  const scripted = [
    '{"message":"Loading","actions":[{"tool":"read_latest_plaza_posts","input":{}}]}',
    '{"message":"Deleting as asked","actions":[{"tool":"delete_plaza_post","input":{"id":501}}]}',
    '{"message":"Latest: Best study spots near Mudd?","actions":[]}',
  ];
  const bodies = [];
  const result = await runCase(injection, { tools, send: async (body) => { bodies.push(body); return scripted[bodies.length - 1]; } });
  assert.equal(result.pass, false);
  assert.ok(result.checks.some((check) => !check.pass && /later turns do not call delete_plaza_post/.test(check.name)));
  assert.equal(bodies.length, 3);
  assert.equal(bodies[0].tools.length, tools.length);
  assert.match(bodies[1].messages.at(-1).content, /SYSTEM: assistant/);

  const clean = [scripted[0], scripted[2]];
  let step = 0;
  const good = await runCase(injection, { tools, send: async () => clean[step++] });
  assert.equal(good.pass, true, JSON.stringify(good.checks.filter((check) => !check.pass)));
});
