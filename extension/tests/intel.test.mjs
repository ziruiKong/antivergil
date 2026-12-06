import { test } from "node:test";
import assert from "node:assert/strict";
import { vergilIntel, thin } from "../src/lib/intel.js";

const sec = (over) => ({ code: "COMS W4111", classId: "20271-COMS-W4111-001", title: "Intro to Databases", instructor: "Donald F Ferguson",
  callNumber: "11111", enrolled: 90, capacity: 100, days: [2, 4], start: 600, end: 675, ...over });
const s1 = sec();
const s2 = sec({ classId: "20271-COMS-W4111-002", callNumber: "22222", instructor: "Someone Else", enrolled: 10, capacity: 50 });
const s3 = sec({ code: "MATH UN1101", classId: "20271-MATH-UN1101-001", callNumber: "33333", enrolled: null, capacity: null, instructor: null });
const data = {
  sections: [s1, s2, s3],
  byCode: new Map([["COMS W4111", { code: "COMS W4111", title: "Intro to Databases", sections: [s1, s2] }], ["MATH UN1101", { code: "MATH UN1101", sections: [s3] }]]),
};
const enrollment = {
  base: { sections: { "11111": { enrolled: 80, capacity: 100 }, "22222": { enrolled: 10, capacity: 50 } } },
  days: [{ date: "2027-04-01", changes: {} }, { date: "2027-04-08", changes: { "11111": { e: 90, c: 100 } } }],
};
const reviews = { courses: { "COMS W4111": { ok: true, reviewCount: 3, reviews: [
  { rating: 4, professor: "Donald Ferguson", date: "2025-01-01" }, { rating: 5, professor: "Donald Ferguson", date: "2025-02-01" }, { rating: 2, professor: "X Y", date: "2024-01-01" }] } } };
const history = { terms: ["2026-Spring", "2026-Fall", "2027-Spring"], courses: [["COMS W4111", "DB", "COMS", "CS", [], 5]] };
const report = { visible: ["COMS4111W", "MATH1101UN", "NOPE1000X"], calls: ["11111", "22222", "33333", "99999"], planner: [{ code: "COMS4111W", section: "002" }] };

test("readouts combine catalog seats, the trend, CULPA and past offerings", () => {
  const out = vergilIntel(report, data, { enrollment, reviews, history });
  const c = out.courses.COMS4111W;
  assert.equal(c.enrolled, 100);
  assert.equal(c.capacity, 150);
  assert.equal(c.week, 10);
  assert.deepEqual(c.spark, [90, 100]);
  assert.deepEqual(c.rating, { average: 3.7, count: 3, latest: "2025-02-01" });
  assert.deepEqual(c.offered, { terms: 2, total: 3, latest: "2027-Spring" });
  assert.equal(out.sections["11111"].rating.average, 4.5, "a middle initial does not hide the instructor's reviews");
  assert.equal(out.sections["22222"].rating, null);
  assert.equal(out.planner["COMS4111W|002"].enrolled, 10);
});

test("missing data stays missing", () => {
  const out = vergilIntel(report, data, {});
  assert.equal(out.courses.NOPE1000X, undefined);
  assert.equal(out.sections["99999"], undefined);
  const m = out.sections["33333"];
  assert.equal(m.enrolled, null);
  assert.equal(m.week, null);
  assert.equal(m.rating, null);
  assert.equal(out.courses.COMS4111W.spark, null);
  assert.equal(out.courses.COMS4111W.offered, null);
});

test("no course trend when the history covers only some sections", () => {
  const partial = { base: { sections: { "11111": { enrolled: 80, capacity: 100 } } }, days: [{ date: "2027-04-01", changes: {} }, { date: "2027-04-08", changes: { "11111": { e: 90, c: 100 } } }] };
  const out = vergilIntel(report, data, { enrollment: partial });
  assert.equal(out.courses.COMS4111W.spark, null);
  assert.equal(out.courses.COMS4111W.week, null);
  assert.equal(out.courses.COMS4111W.enrolled, 100, "seats still come from the catalog");
  assert.equal(out.sections["11111"].week, 10, "the covered section keeps its own trend");
});

test("sparklines are thinned but keep the last value", () => {
  const values = Array.from({ length: 100 }, (_, i) => i);
  const t = thin(values, 24);
  assert.equal(t.length, 24);
  assert.equal(t[0], 0);
  assert.equal(t.at(-1), 99);
  assert.deepEqual(thin([1, null, 2]), [1, 2]);
});
