import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSection, normalizeSections, sectionKey } from "../src/lib/schema.js";
import { emptyPlan, addSection, removeSection, resolvePlan, credits, findConflicts, sectionsOn, untimed, mergeForSync, layoutDay, cleanPlan, MAX_SECTIONS } from "../src/lib/plan.js";
import { meetingTime, creditsLabel, enrollment, UNKNOWN } from "../src/lib/format.js";

const s = (code, classId, extra = {}) => normalizeSection({ code, classId, title: code, days: [1, 3], start: 600, end: 675, points: 3, ...extra });

const a = s("COMS W4111", "W4111-001");
const b = s("QMSS GR5015", "G5015-001", { days: [3], start: 660, end: 720 }); // overlaps a on Wed 11:00–11:15
const c = s("ECON UN1105", "U1105-001", { days: [2, 4], start: 600, end: 675, points: 4 });
const d = s("HIST UN1000", "U1000-001", { days: [], start: null, end: null, points: null });
const byKey = new Map([a, b, c, d].map((x) => [sectionKey(x), x]));

test("schema keeps unknowns as null instead of guessing", () => {
  const x = normalizeSection({ code: "abcd x1234", classId: "X1234-1", start: 700, end: 600, points: "3", days: [9, 1] });
  assert.equal(x.code, "ABCD X1234");
  assert.equal(x.start, null);
  assert.deepEqual(x.days, []);
  assert.equal(x.points, null);
  assert.equal(x.instructor, null);
  assert.equal(normalizeSection({ code: "A", classId: "bad id!" }), null);
  assert.equal(normalizeSections([{ code: "A B1", classId: "1" }, { code: "a  b1", classId: "1" }]).length, 1);
  assert.equal(meetingTime(x), UNKNOWN);
  assert.equal(creditsLabel(null), UNKNOWN);
  assert.equal(enrollment(x), UNKNOWN);
});

test("add / remove / dedupe", () => {
  let plan = emptyPlan();
  plan = addSection(plan, a, 1);
  plan = addSection(plan, a, 2);
  plan = addSection(plan, b, 3);
  assert.equal(plan.sections.length, 2);
  assert.deepEqual(plan.sections[0], { classId: "W4111-001", code: "COMS W4111" });
  plan = removeSection(plan, a, 4);
  assert.deepEqual(plan.sections.map((x) => x.code), ["QMSS GR5015"]);
});

test("plan limit matches the server (100)", () => {
  let plan = emptyPlan();
  for (let i = 0; i < MAX_SECTIONS; i += 1) plan = addSection(plan, s("TEST X1000", `T-${i}`));
  assert.throws(() => addSection(plan, s("TEST X1000", "T-overflow")));
});

test("credits count known points and report unknown ones", () => {
  let plan = emptyPlan();
  for (const x of [a, c, d]) plan = addSection(plan, x);
  const items = resolvePlan(plan, byKey);
  assert.deepEqual(credits(items), { total: 7, counted: 2, unknown: 1 });
  assert.equal(untimed(items).length, 1);
});

test("conflicts use the website rule (same day, a.start < b.end && b.start < a.end)", () => {
  let plan = emptyPlan();
  for (const x of [a, b, c, d]) plan = addSection(plan, x);
  const conflicts = findConflicts(resolvePlan(plan, byKey));
  assert.equal(conflicts.length, 1);
  assert.deepEqual([conflicts[0].a.code, conflicts[0].b.code], ["COMS W4111", "QMSS GR5015"]);
  assert.deepEqual(conflicts[0].days, [3]);
  // Back-to-back classes do not conflict.
  const e = s("BACK B2B1", "B2B-1", { days: [1], start: 675, end: 700 });
  assert.equal(findConflicts([{ section: a }, { section: e }]).length, 0);
});

test("missing sections are kept and flagged, not dropped", () => {
  const plan = cleanPlan({ sections: [{ classId: "GONE-1", code: "GONE G1000" }, { classId: a.classId, code: a.code }] });
  const items = resolvePlan(plan, byKey);
  assert.equal(items.length, 2);
  assert.equal(items[0].missing, true);
  assert.equal(credits(items).unknown, 1);
});

test("today's classes use 1 = Monday … 7 = Sunday", () => {
  const items = resolvePlan(addSection(addSection(emptyPlan(), a), c), byKey);
  const wednesday = new Date(2026, 11, 2); // 2 Dec 2026 is a Wednesday
  assert.deepEqual(sectionsOn(items, wednesday).map((x) => x.section.code), ["COMS W4111"]);
  const sunday = new Date(2026, 11, 6);
  assert.equal(sectionsOn(items, sunday).length, 0);
});

test("layoutDay puts overlapping classes side by side", () => {
  const x = s("X X1000", "X-1", { start: 600, end: 700 });
  const y = s("Y Y1000", "Y-1", { start: 650, end: 750 });
  const z = s("Z Z1000", "Z-1", { start: 800, end: 850 });
  const out = layoutDay([z, y, x]);
  const by = Object.fromEntries(out.map((o) => [o.section.classId, o]));
  assert.deepEqual([by["X-1"].lane, by["X-1"].lanes], [0, 2]);
  assert.deepEqual([by["Y-1"].lane, by["Y-1"].lanes], [1, 2]);
  assert.deepEqual([by["Z-1"].lane, by["Z-1"].lanes], [0, 1]);
});

test("mergeForSync re-applies local adds/removes on a newer remote plan", () => {
  const remote = [{ classId: "R-1", code: "REMO R1000" }, { classId: a.classId, code: a.code }];
  const before = [{ classId: a.classId, code: a.code }];
  const after = [{ classId: b.classId, code: b.code }];
  const merged = mergeForSync(remote, before, after);
  assert.deepEqual(merged.map((x) => x.classId).sort(), ["G5015-001", "R-1"]);
});
