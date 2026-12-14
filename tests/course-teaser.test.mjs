import test from "node:test";
import assert from "node:assert/strict";
import { coursePage, culpaSummary, fillHistory, fillSentence, seatSnapshot, teaserHtml } from "../build-course-pages.mjs";

const GRID = [0, 1, 2, 3, 4, 5, 7, 10, 14, 21, 28, 42, 56, 84, 112, 140];
const fillModel = {
  grid: GRID,
  seasons: { Spring: { courses: {
    "ECON UN3211": [15, 12, 5, 8, 27, 55, 76, 78, 80, 97, 100, 100, 99, 100, 100, 100, 95, 92, 92],
    "ARTH UN1000": [4, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    "ONCE UN1000": [1, 1, 2, 50, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
  } } },
};

function course(overrides = {}) {
  return {
    code: "ECON UN3211", slug: "econ-un3211", title: "Intermediate Microeconomics", desc: "Prices & <markets>.",
    dept: "Economics", deptCode: "ECON", points: 4, terms: new Set(["2027-Spring", "2026-Spring"]),
    latestTerm: "2027-Spring", latestKey: 20274, instructors: new Map(),
    sections: [
      { type: "LECTURE", enrolled: 90, capacity: 100, enrollSeries: [["2026-12-01", 80], ["2026-12-06", 85], ["2026-12-13", 90]] },
      { type: "LECTURE", enrolled: 50, capacity: 50, enrollSeries: [["2026-12-06", 50], ["2026-12-13", 50]] },
      { type: "RECITATION", enrolled: 10, capacity: 400 },
    ],
    ...overrides,
  };
}

test("seats: lectures only, with this week's change and the newest date", () => {
  const seats = seatSnapshot(course());
  assert.deepEqual(seats, { enrolled: 140, capacity: 150, sections: 2, full: 1, week: 5, asOf: "2026-12-13" });
});

test("seats: nothing when no section has capacity", () => {
  assert.equal(seatSnapshot(course({ sections: [{ type: "LECTURE", enrolled: 0, capacity: 0 }] })), null);
});

test("fill history: same season, needs two past sections", () => {
  const fill = fillHistory(course(), fillModel);
  assert.equal(fill.season, "Spring");
  assert.equal(fill.filled, 12);
  assert.equal(fill.medianDay, 5);
  assert.equal(fill.curve.length, GRID.length);
  assert.equal(fillHistory(course({ code: "ONCE UN1000" }), fillModel), null);
  assert.equal(fillHistory(course({ latestTerm: "2027-Summer" }), fillModel), null);
  assert.equal(fillHistory(course(), null), null);
});

test("fill sentence: days, weeks and never filled", () => {
  assert.equal(fillSentence(fillHistory(course(), fillModel)), "12 of 15 past Spring sections filled, typically about 5 days after registration opened.");
  assert.equal(fillSentence({ season: "Fall", seen: 3, filled: 3, medianDay: 29 }), "3 of 3 past Fall sections filled, typically about 4 weeks after registration opened.");
  assert.equal(fillSentence({ season: "Fall", seen: 2, filled: 1, medianDay: 0 }), "1 of 2 past Fall sections filled, typically within a day of registration opening.");
  assert.equal(fillSentence(fillHistory(course({ code: "ARTH UN1000" }), fillModel)), "None of 4 past Spring sections filled up.");
});

test("CULPA: average of rated reviews, a trimmed excerpt and the course link", () => {
  const culpa = { courses: { "ECON UN3211": { courseId: 42, reviewCount: 9, reviews: [
    { rating: 4, content: "short" },
    { rating: 3, content: `${"Very long review text. ".repeat(20)}` },
    { rating: 0, content: "" },
  ] } } };
  const summary = culpaSummary(course(), culpa);
  assert.equal(summary.average, 3.5);
  assert.equal(summary.count, 9);
  assert.equal(summary.url, "https://culpa.info/course/42");
  assert.ok(summary.excerpt.length <= 171 && summary.excerpt.endsWith("…"));
  assert.equal(culpaSummary(course({ code: "NONE UN1" }), culpa), null);
});

test("teaser: live term invites a seat alert, over-capacity reads Full", () => {
  const html = teaserHtml(course(), { seats: { enrolled: 221, capacity: 200, sections: 1, full: 1, week: 0, asOf: "2026-12-13" }, fill: null, culpa: null }, "/board/?course=X");
  assert.match(html, /Full <small>over capacity<\/small>/);
  assert.match(html, /No change this week/);
  assert.match(html, /Some sections are full/);
  assert.match(html, />Alert me about seats</);
});

test("course page: old terms show final enrollment, no alert, no weekly change", () => {
  const html = coursePage(course({ latestTerm: "2019-Spring", latestKey: 20194 }), new Map(), new Map(), null, { fillModel, liveFromKey: 20271 });
  assert.match(html, /Final enrollment · Spring 2019/);
  assert.doesNotMatch(html, /this week/);
  assert.doesNotMatch(html, /Alert me about seats/);
  assert.match(html, /Open ECON UN3211 in Antivergil/);
});

test("course page: meta description leads with fill speed and stays short; text is escaped", () => {
  const html = coursePage(course(), new Map(), new Map(), null, { fillModel, liveFromKey: 20271 });
  const description = html.match(/name="description" content="([^"]*)"/)[1];
  assert.ok(description.startsWith("ECON UN3211: 12 of 15 past Spring sections filled"));
  assert.ok(description.length <= 160);
  assert.match(html, /Prices &amp; &lt;markets&gt;\./);
  assert.match(html, /At a glance/);
});

test("course page: without teaser data it still renders the call to action", () => {
  const html = coursePage(course({ sections: [] }), new Map(), new Map(), null);
  assert.match(html, /At a glance/);
  assert.doesNotMatch(html, /cp-glance-grid/);
  assert.match(html, /Alert me about seats/);
});
