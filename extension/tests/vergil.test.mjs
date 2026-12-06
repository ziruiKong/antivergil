import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSection } from "../src/lib/schema.js";
import { groupCourses } from "../src/lib/search.js";
import { conflictsWith } from "../src/lib/plan.js";
import { vergilCodeToCatalog, termFromVergil, isVergilUrl, cleanVergilReport, resolveVergilPage } from "../src/lib/vergil.js";

const s = (code, classId, extra = {}) => normalizeSection({ code, classId, title: code, days: [1, 3], start: 600, end: 675, points: 3, ...extra });
const sections = [
  s("COMS W4111", "W4111-20261-001", { callNumber: "11111" }),
  s("COMS W4111", "W4111-20261-002", { callNumber: "13263", start: 800, end: 875 }),
  s("QMSS GR5015", "G5015-20261-001", { callNumber: "22222", days: [3], start: 660, end: 720 }),
];
const courses = groupCourses(sections);
const data = { sections, courses, byCode: new Map(courses.map((c) => [c.code, c])) };

test("Vergil codes map to catalog codes", () => {
  assert.equal(vergilCodeToCatalog("COMS4111W"), "COMS W4111");
  assert.equal(vergilCodeToCatalog("QMSS5015GR"), "QMSS GR5015");
  assert.equal(vergilCodeToCatalog("CSOR4231E"), "CSOR E4231");
  assert.equal(vergilCodeToCatalog("coms 4111 w"), "COMS W4111");
  assert.equal(vergilCodeToCatalog("COMS4111ABC"), null);
  assert.equal(vergilCodeToCatalog(""), null);
});

test("Vergil term parameter maps to catalog terms", () => {
  assert.equal(termFromVergil("20261"), "2026-Spring");
  assert.equal(termFromVergil("20262"), "2026-Summer");
  assert.equal(termFromVergil("20263"), "2026-Fall");
  assert.equal(termFromVergil("20264"), null);
  assert.equal(termFromVergil(null), null);
});

test("only vergil.columbia.edu counts as Vergil", () => {
  assert.equal(isVergilUrl("https://vergil.columbia.edu/vergil/search?term=20261"), true);
  assert.equal(isVergilUrl("https://vergil.columbia.edu.evil.test/"), false);
  assert.equal(isVergilUrl("http://vergil.columbia.edu/"), false);
  assert.equal(isVergilUrl("not a url"), false);
});

test("page reports are cleaned to codes, section and call numbers only", () => {
  const report = cleanVergilReport({
    term: "20261",
    focus: { code: "COMS4111W", section: "002", callNumber: "13263", name: "someone" },
    visible: ["COMS4111W", "COMS4111W", "<img>", 42, "CSOR4231E"],
    extra: "dropped",
  });
  assert.deepEqual(report, {
    term: "2026-Spring",
    focus: { code: "COMS4111W", section: "002", callNumber: "13263" },
    visible: ["COMS4111W", "CSOR4231E"],
  });
  assert.equal(cleanVergilReport(null), null);
  assert.deepEqual(cleanVergilReport({ focus: { code: "x", section: "1", callNumber: "abc" } }), { term: null, focus: null, visible: [] });
  assert.equal(cleanVergilReport({ visible: Array.from({ length: 80 }, (_, i) => `ABCD${1000 + i}`) }).visible.length, 50);
});

test("resolving finds the course and the open section; unknown courses stay missing", () => {
  const page = resolveVergilPage(cleanVergilReport({
    term: "20261", focus: { code: "COMS4111W", section: "002", callNumber: "13263" }, visible: ["COMS4111W", "QMSS5015GR", "CSOR4231E"],
  }), data);
  assert.equal(page.focus.course.code, "COMS W4111");
  assert.equal(page.focus.section.classId, "W4111-20261-002");
  assert.equal(page.focus.sectionNumber, "002");
  assert.deepEqual(page.visible.map((v) => [v.vergilCode, v.course?.code ?? null]), [["QMSS5015GR", "QMSS GR5015"], ["CSOR4231E", null]]);

  const missing = resolveVergilPage(cleanVergilReport({ focus: { code: "CSOR4231E", section: "001", callNumber: "99999" } }), data);
  assert.equal(missing.focus.course, null);
  assert.equal(missing.focus.section, null);
  assert.equal(missing.focus.catalogCode, "CSOR E4231");
});

test("the call number finds a course whose code is written differently", () => {
  const page = resolveVergilPage(cleanVergilReport({ focus: { code: "QMSS5015G", section: "001", callNumber: "22222" } }), data);
  assert.equal(page.focus.course.code, "QMSS GR5015");
  assert.equal(page.focus.section.classId, "G5015-20261-001");
});

test("conflictsWith lists plan sections that overlap, not the section itself", () => {
  const items = sections.map((section) => ({ section }));
  assert.deepEqual(conflictsWith(items, sections[0]).map((x) => x.classId), ["G5015-20261-001"]);
  assert.deepEqual(conflictsWith(items, sections[1]), []);
  assert.deepEqual(conflictsWith(items, s("HIST UN1000", "U1000-001", { days: [], start: null, end: null })), []);
});
