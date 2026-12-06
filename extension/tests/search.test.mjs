import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { normalizeSections } from "../src/lib/schema.js";
import { groupCourses, search, parseCodeQuery, parseCourseCode, extractCodes } from "../src/lib/search.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const realFile = path.resolve(here, "../../data/courses-2027-Spring.json");

const raw = (code, classId, extra = {}) => ({ code, classId, title: `${code} title`, days: [1], start: 600, end: 675, points: 3, instructor: "A", ...extra });
const fixture = groupCourses(normalizeSections([
  raw("QMSS GR5015", "G5015-20271-001", { title: "DATA ANALYSIS FOR THE SOCIAL SCIENCES" }),
  raw("QMSS GR5016", "G5016-20271-001", { title: "TIME SERIES ANALYSIS" }),
  raw("QMSS GR5010", "G5010-20271-001", { title: "INTRO TO QMSS" }),
  raw("QMSS UN5015", "U5015-20271-001", { title: "Fake undergrad twin" }),
  raw("STAT GR5015", "G5015-20271-009", { title: "Another dept, same number" }),
  raw("COMS W4111", "W4111-20271-001", { title: "Introduction to Databases" }),
  raw("COMS W4111", "W4111-20271-002", { title: "Introduction to Databases", instructor: "B" }),
]));

test("parses query forms", () => {
  assert.deepEqual(
    { ...parseCodeQuery("QMSS 5015"), compact: undefined },
    { dept: "QMSS", prefix: "", number: "5015", suffix: "", compact: undefined });
  assert.equal(parseCodeQuery("qmss gr5015").prefix, "GR");
  assert.equal(parseCodeQuery("QMSS-GR-5015").number, "5015");
  assert.equal(parseCodeQuery("5015").dept, "");
  assert.equal(parseCodeQuery("data analysis"), null);
  assert.deepEqual(parseCourseCode("ACCT B6001"), { dept: "ACCT", prefix: "B", number: "6001", suffix: "" });
});

test("QMSS 5015 → QMSS GR5015 first; other depts not mixed into exact", () => {
  const result = search(fixture, "QMSS 5015");
  assert.equal(result.kind, "code");
  assert.equal(result.exact[0].code, "QMSS GR5015");
  assert.ok(!result.exact.some((c) => c.code === "STAT GR5015"));
  assert.ok(result.related.every((c) => c.code.startsWith("QMSS ")));
  assert.ok(!result.related.some((c) => result.exact.includes(c)));
});

test("prefix in the query narrows the exact match", () => {
  assert.deepEqual(search(fixture, "QMSS GR5015").exact.map((c) => c.code), ["QMSS GR5015"]);
  assert.deepEqual(search(fixture, "qmssgr5015").exact.map((c) => c.code), ["QMSS GR5015"]);
});

test("related courses are ordered by number distance", () => {
  const related = search(fixture, "QMSS GR5015").related.map((c) => c.code);
  assert.deepEqual(related.slice(0, 2), ["QMSS UN5015", "QMSS GR5016"].filter((c) => related.includes(c)).slice(0, 2));
});

test("sections of one course are grouped", () => {
  const course = fixture.find((c) => c.code === "COMS W4111");
  assert.equal(course.sections.length, 2);
  assert.deepEqual(course.instructors, ["A", "B"]);
  assert.equal(course.points, 3);
});

test("text search finds by title and instructor", () => {
  assert.equal(search(fixture, "databases").exact.concat(search(fixture, "databases").related)[0].code, "COMS W4111");
  assert.equal(search(fixture, "Introduction to Databases").exact[0].code, "COMS W4111");
  assert.equal(search(fixture, "").kind, "empty");
  assert.equal(search(fixture, "zzzz qqqq").exact.length + search(fixture, "zzzz qqqq").related.length, 0);
});

test("department-only query lists that department as best matches", () => {
  const result = search(fixture, "qmss");
  assert.ok(result.exact.length >= 3);
  assert.ok(result.exact.every((c) => c.code.startsWith("QMSS ")));
});

test("extractCodes finds codes in free text", () => {
  assert.deepEqual(extractCodes("Take COMS W4111 and QMSS GR5015, not JUNE 2026? also ECON BC3035."),
    ["COMS W4111", "QMSS GR5015", "JUNE 2026", "ECON BC3035"]);
});

test("real 2027-Spring data: QMSS 5015 → QMSS GR5015 is first", { skip: !existsSync(realFile) && "data file not present" }, () => {
  const courses = groupCourses(normalizeSections(JSON.parse(readFileSync(realFile, "utf8"))));
  assert.ok(courses.length > 500);
  const result = search(courses, "QMSS 5015");
  assert.equal(result.exact[0].code, "QMSS GR5015");
  assert.ok(result.related.length > 0);
  assert.ok(result.related.every((c) => c.code.startsWith("QMSS ")));
  for (const q of ["COMS 4111", "ECON 1105", "ACCT B6001"]) {
    const r = search(courses, q);
    for (const course of r.exact) {
      assert.equal(course.parsed.number, parseCodeQuery(q).number, `${q} exact → ${course.code}`);
    }
  }
});
