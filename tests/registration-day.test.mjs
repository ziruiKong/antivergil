import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../registration-day.js", import.meta.url), "utf8");
function load() {
  const window = {};
  vm.runInNewContext(source, { window, document: { getElementById: () => null }, console });
  return window.AntivergilRegistrationDay;
}

const plain = (value) => JSON.parse(JSON.stringify(value)); // objects from the vm realm have other prototypes
const normCode = (code) => String(code || "").toUpperCase().replace(/\s+/g, " ").trim();
const section = (over) => ({ type: "LECTURE", days: [1, 3], start: 600, end: 675, startLabel: "10:00am", endLabel: "11:15am", ...over });
const DAY = 86400000;

// Registration opened 30 days ago; classes start on day 60, drop deadline day 90.
// A local calendar date: registrationClock reads it as local midnight, so a UTC date would be a day off in the evening west of UTC.
const openingDate = new Date(Date.now() - 30 * DAY);
const opening = `${openingDate.getFullYear()}-${String(openingDate.getMonth() + 1).padStart(2, "0")}-${String(openingDate.getDate()).padStart(2, "0")}`;
const model = {
  term: "2027-Spring", opening, classesStart: 60, dropDeadline: 90, builtAt: "2026-12-07T00:00:00Z",
  sections: {
    "11111": ["COMS W3157", 147, 147, 0, 0, 0, 140, 147, 150, 97],
    "22222": ["COMS W3157", 40, 100, 0, 0, 0, 50, 60, 70, 8],
    "33333": ["COMS W3136", 50, 54, 0, 0, 0, 52, 54, 54, 70],
  },
  seatOpenings: {
    phases: [["4+ weeks before classes", null, -29], ["1–4 weeks before classes", -28, -8], ["Later", -7, null]],
    sizes: [["Under 30 seats", 0, 29], ["30–99 seats", 30, 99], ["100+ seats", 100, null]],
    cells: [
      [[1000, 0.07, 0.85, 44], [800, 0.12, 0.93, 35], [3120, 0.13, 0.96, 33]],
      [[1000, 0.15, 0.78, 16], [800, 0.23, 0.9, 14], [40, 0.3, 0.95, 12]],
      [[1000, 0.05, 0.09, 6], [800, 0.08, 0.15, 7], [700, 0.1, 0.2, 7]],
    ],
    terms: ["2025-Fall", "2026-Spring"],
  },
};

function host(schedule, courses, similar = []) {
  return {
    term: () => "2027-Spring", termLabel: (term) => term, courses: () => courses, schedule: () => schedule, normCode,
    allowed: () => true, similar: async () => similar, forecast: async () => model, signedIn: () => false,
    alerts: { list: async () => ({ watches: [] }), set: async () => ({}) }, dataThrough: () => "", toast() {}, ask() {}, swap() {}, openCourse() {},
  };
}

test("seat status thresholds", () => {
  const rd = load();
  assert.equal(rd.statusOf(null), "unknown");
  assert.equal(rd.statusOf({ enrolled: 30, capacity: 30, open: 0 }), "full");
  assert.equal(rd.statusOf({ enrolled: 92, capacity: 100, open: 8 }), "tight"); // ≤ 10%
  assert.equal(rd.statusOf({ enrolled: 18, capacity: 20, open: 2 }), "tight"); // ≤ 2 seats
  assert.equal(rd.statusOf({ enrolled: 50, capacity: 100, open: 50 }), "open");
});

test("reopen odds pick the cell for timing and size, and skip thin cells", () => {
  const rd = load();
  const clock = rd.registrationClock(model);
  assert.equal(clock.day, 30);
  assert.equal(clock.relToClasses, -30);
  assert.equal(clock.daysToClasses, 30);
  const big = rd.reopenOdds(model, clock, 147);
  assert.equal(big.withinWeek, 0.13);
  assert.equal(big.byDropDeadline, 0.96);
  assert.equal(big.size, "100+ seats");
  assert.equal(rd.reopenOdds(model, { relToClasses: -10 }, 147), null, "40 observations is too few");
  assert.equal(rd.reopenOdds(model, { relToClasses: -10 }, 50).withinWeek, 0.23);
  assert.equal(rd.reopenOdds(model, { relToClasses: 40 }, 10).byDropDeadline, 0.09);
  assert.equal(rd.reopenOdds({}, clock, 50), null);
});

test("a full section gets odds and conflict-free backups; conflicting ones are left out", async () => {
  const rd = load();
  const full = section({ code: "COMS W3157", title: "Advanced Programming", classId: "W3157-001", callNumber: "11111", enrolled: 147, capacity: 147 });
  const other = section({ code: "COMS W3157", title: "Advanced Programming", classId: "W3157-002", callNumber: "22222", enrolled: 40, capacity: 100, days: [2, 4] });
  const clash = section({ code: "COMS W3157", title: "Advanced Programming", classId: "W3157-003", callNumber: "44444", enrolled: 10, capacity: 100, days: [5], start: 780, end: 900 });
  const stat = section({ code: "STAT UN2102", title: "Applied Statistical Computing", classId: "S2102-001", callNumber: "55555", enrolled: 10, capacity: 60, days: [5], start: 800, end: 880 });
  const alt = section({ code: "COMS W3136", title: "Essential Data Structures", classId: "W3136-001", callNumber: "33333", enrolled: 50, capacity: 54, days: [2] });
  const altFull = section({ code: "COMS W3101", title: "Programming Languages", classId: "W3101-001", callNumber: "66666", enrolled: 30, capacity: 30, days: [4] });
  const recitation = section({ code: "COMS W3157", type: "RECITATION", classId: "W3157-R1", callNumber: "77777", enrolled: 0, capacity: 30, days: [2, 4] });
  rd.configure(host([full, stat], [full, other, clash, stat, alt, altFull, recitation], [
    { code: "COMS W3101", score: 0.5 }, { code: "COMS W3136", score: 0.4 }, { code: "STAT UN2102", score: 0.3 },
  ]));
  const result = await rd.assess();
  assert.deepEqual(plain(result.counts), { full: 1, tight: 0, open: 1, unknown: 0 });
  const item = result.items.find((entry) => entry.classId === "W3157-001");
  assert.equal(item.status, "full");
  assert.equal(item.chanceFull, 97);
  assert.equal(item.reopen.withinWeek, 0.13);
  assert.deepEqual(plain(item.sameCourse.map((option) => option.classId)), ["W3157-002"], "the Friday section clashes with STAT UN2102; recitations are not lecture backups");
  assert.deepEqual(plain(item.alternatives.map((option) => option.code)), ["COMS W3136"], "full and already-scheduled courses are skipped");
  assert.equal(item.alternatives[0].similarity, 0.4);
  const statItem = result.items.find((entry) => entry.classId === "S2102-001");
  assert.equal(statItem.atRisk, false);
  assert.equal(statItem.sameCourse, undefined);
});

test("forecast for another term is ignored", async () => {
  const rd = load();
  const one = section({ code: "COMS W3157", classId: "W3157-001", callNumber: "11111", enrolled: 147, capacity: 147 });
  const h = host([one], [one]);
  h.term = () => "2027-Fall";
  rd.configure(h);
  const result = await rd.assess();
  assert.equal(result.clock, null);
  assert.equal(result.items[0].chanceFull, null);
  assert.equal(result.items[0].reopen, null);
});

test("overlap needs a shared day and overlapping times", () => {
  const rd = load();
  assert.equal(rd.overlaps(section({}), section({ days: [3], start: 670, end: 700 })), true);
  assert.equal(rd.overlaps(section({}), section({ days: [3], start: 675, end: 700 })), false, "back to back");
  assert.equal(rd.overlaps(section({}), section({ days: [2] })), false);
  assert.equal(rd.overlaps(section({ start: null }), section({})), false);
});
