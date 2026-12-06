import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { enrollmentSeries, recentChange, parseCourseHistory, courseHistory, courseReviews, instructorProfile, sameName } from "../src/lib/insights.js";

const history = {
  base: { sections: { "11111": { enrolled: 0, capacity: 50 }, "22222": { enrolled: 2, capacity: 30 } } },
  days: [
    { date: "2026-04-01", changes: { "11111": { e: 10, c: 50 } } },
    { date: "2026-04-02", changes: {} },
    { date: "2026-04-03", changes: { "22222": { e: 5, c: 35 } } },
    { date: "2026-04-04", changes: { "11111": { e: 8, c: 50 } } },
  ],
};

test("enrollment series sums sections and carries values forward", () => {
  const s = enrollmentSeries(history, ["11111", "22222", null]);
  assert.deepEqual(s.dates, ["2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04"]);
  assert.deepEqual(s.enrolled, [12, 12, 15, 13]);
  assert.equal(s.capacity, 85);
  assert.equal(recentChange(s, 7), 1);
  assert.equal(recentChange(s, 1), -2);
  assert.equal(enrollmentSeries(history, ["99999"]), null, "unknown call numbers give no series, not zeros");
  assert.equal(enrollmentSeries(null, ["11111"]), null);
});

test("course history is parsed without evaluating code", () => {
  const index = parseCourseHistory('window.ANTIVERGIL_COURSE_HISTORY={"terms":["2025-Fall","2026-Spring","2026-Fall"],"courses":[["COMS W4111","DB","COMS","CS",["A","B"],5]]};');
  assert.deepEqual(courseHistory(index, "COMS W4111"), { terms: ["2025-Fall", "2026-Fall"], totalTerms: 3, instructors: ["A", "B"] });
  assert.equal(courseHistory(index, "NOPE X0000"), null);
  assert.throws(() => parseCourseHistory("alert(1)"));
});

test("reviews: averages come from given ratings only", () => {
  const cache = { courses: {
    "AHIS BC1002": { ok: true, reviewCount: 3, averageRating: null, reviews: [
      { rating: 4, professor: "A", date: "2019-06-04T00:00:00" }, { rating: 5, professor: "A", date: "2021-01-01T00:00:00" }, { rating: null, professor: "B" }] },
    "EMPTY X1000": { ok: true, reviewCount: 0, reviews: [] },
  } };
  assert.deepEqual(courseReviews(cache, "AHIS BC1002"), { count: 3, average: 4.5, professors: [{ name: "A", average: 4.5, count: 2 }], latest: "2021-01-01" });
  assert.equal(courseReviews(cache, "EMPTY X1000").average, null);
  assert.equal(courseReviews(cache, "MISSING"), null);
});

test("instructor profile keeps unknown numbers unknown", () => {
  const index = { instructors: { "Jane Doe": { d: ["CS"], o: [["2026-Spring", "COMS W4111", "DB", 100, 120, 0.05], ["2025-Fall", "COMS W4111", "DB", null, 120, null]], r: [3.7, 3] } } };
  const p = instructorProfile(index, "Jane Doe");
  assert.deepEqual(p.rating, { average: 3.7, count: 3 });
  assert.equal(p.terms, 2);
  assert.equal(p.averageDropRate, 0.05);
  assert.equal(p.offerings[1].enrolled, null);
  assert.equal(instructorProfile(index, "Nobody"), null);
});

const DATA = new URL("../../data/", import.meta.url);
test("real repository data has the expected shapes", { skip: !existsSync(new URL("course-history-index.js", DATA)) }, () => {
  const index = parseCourseHistory(readFileSync(new URL("course-history-index.js", DATA), "utf8"));
  const db = courseHistory(index, "COMS W4111");
  assert.ok(db.terms.length > 0 && db.instructors.length > 0);
  const spring = JSON.parse(readFileSync(new URL("enrollment-history/2027-Spring.json", DATA), "utf8"));
  const s = enrollmentSeries(spring, ["12367"]); // COMS W4111 in 2027-Spring (2026-Spring history is partial)
  assert.ok(s && s.enrolled.at(-1) > 0 && s.capacity > 0);
  const reviews = JSON.parse(readFileSync(new URL("culpa-reviews.json", DATA), "utf8"));
  assert.ok(Object.keys(reviews.courses).some((code) => courseReviews(reviews, code)?.average !== null));
});

test("instructor names match across CULPA and class data", () => {
  assert.equal(sameName("Donald F Ferguson", "Donald Ferguson"), true);
  assert.equal(sameName("donald ferguson", "Donald F. Ferguson"), true);
  assert.equal(sameName("Donald Ferguson", "Donald Fergusson"), false);
  assert.equal(sameName("", ""), false);
});
