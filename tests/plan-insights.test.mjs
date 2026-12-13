// plan-insights.js: exam dates from syllabi, walking time between class buildings, and a term by week.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../plan-insights.js", import.meta.url), "utf8");
const buildingsSource = readFileSync(new URL("../data/buildings.js", import.meta.url), "utf8");
const window = {};
vm.runInNewContext(buildingsSource + "\n" + source, { window });
const insights = window.AntivergilPlanInsights;
const BUILDINGS = window.BUILDINGS;
const plain = (value) => JSON.parse(JSON.stringify(value)); // objects from the vm realm have other prototypes

const syllabus = (term, exams, over = {}) => ({ id: `f-${term || "none"}`, kind: "syllabus", term, facts: { exams, ...over } });

test("exam dates: the term's syllabus counts, other terms are skipped, undated-term syllabi only for upcoming dates", () => {
  const files = [
    syllabus("2027-Spring", [{ name: "Midterm", date: "2027-03-04", when: "Week 7" }, { name: "Final", date: "2027-05-10" }, { name: "Quiz", date: "" }]),
    syllabus("2026-Spring", [{ name: "Midterm", date: "2026-03-05" }]),
    syllabus("", [{ name: "Project due", date: "2027-04-01" }, { name: "Old exam", date: "2026-10-01" }, { name: "Far exam", date: "2028-01-01" }]),
    { id: "notes", kind: "notes", term: "2027-Spring", facts: { exams: [{ name: "Not a syllabus", date: "2027-03-01" }] } },
  ];
  const result = plain(insights.syllabusExams(files, "2027-Spring", "2027-01-10"));
  assert.deepEqual(result.exams.map((exam) => `${exam.date} ${exam.name}`), ["2027-03-04 Midterm", "2027-04-01 Project due", "2027-05-10 Final"]);
  assert.deepEqual(result.otherTerms, ["2026-Spring"]);
  assert.equal(result.exams[0].when, "Week 7");
});

test("exam dates: the same exam in two syllabi is listed once, and impossible dates are dropped", () => {
  const files = [
    syllabus("2027-Spring", [{ name: "Midterm  1", date: "2027-02-30" }, { name: "Midterm 1", date: "2027-03-01" }]),
    { ...syllabus("2027-Spring", [{ name: "midterm 1", date: "2027-03-01" }]), id: "second" },
  ];
  const { exams } = plain(insights.syllabusExams(files, "2027-Spring", "2027-01-10"));
  assert.deepEqual(exams.map((exam) => `${exam.date} ${exam.name}`), ["2027-03-01 Midterm 1"]);
});

test("weekly hours prefer the term's syllabus", () => {
  const files = [syllabus("2026-Fall", [], { hoursPerWeek: 4 }), syllabus("2027-Spring", [], { hoursPerWeek: 9, hoursEstimated: true })];
  assert.deepEqual(plain(insights.syllabusHours(files, "2027-Spring")), { hours: 9, estimated: true });
  assert.deepEqual(plain(insights.syllabusHours(files, "2028-Fall")), { hours: 4, estimated: false });
  assert.equal(insights.syllabusHours([syllabus("2027-Spring", [])], "2027-Spring"), null);
});

test("an exam already on the calendar is recognised by title and day", () => {
  const events = [{ title: "COMS W4111 Midterm", date: "2027-03-04" }];
  assert.equal(insights.examEventTitle(" COMS  W4111 ", "Midterm "), "COMS W4111 Midterm");
  assert.equal(insights.examInCalendar(events, "COMS W4111", { name: "midterm", date: "2027-03-04" }), true);
  assert.equal(insights.examInCalendar(events, "COMS W4111", { name: "Midterm", date: "2027-03-05" }), false);
});

test("class locations find their building by whole words", () => {
  const name = (location) => insights.buildingFor(location, BUILDINGS)?.name ?? null;
  assert.equal(name("301 Uris Hall"), "Uris Hall");
  assert.equal(name("467 EXT Schermerhorn Hall [SCH]"), "Schermerhorn Hall");
  assert.equal(name("417 Mathematics Hall"), "Mathematics Hall");
  assert.equal(name("490 Kravis Hall, Friday 2:00pm-3:30pm 420 Uris Hall"), "Henry R. Kravis Hall", "only the first meeting's place counts");
  assert.equal(name("Pearl Studio"), null, "Earl is not matched inside another word");
  assert.equal(name(""), null);
});

test("walking minutes: same building is 0, Morningside to Manhattanville is a real walk", () => {
  const find = (text) => insights.buildingFor(text, BUILDINGS);
  assert.equal(insights.walkMinutes(find("Uris"), find("Uris Hall")), 0);
  const across = insights.walkMinutes(find("Butler"), find("Kravis"));
  assert.ok(across >= 10 && across <= 25, `Butler to Kravis took ${across} min`);
  assert.ok(insights.walkMinutes(find("Hamilton"), find("Kent")) <= 3);
  assert.equal(insights.walkMinutes(null, find("Kent")), null);
});

test("tight walks: back-to-back classes too far apart are listed, close or spaced-out ones are not", () => {
  const sections = [
    { code: "ECON UN1105", days: [2, 4], start: 610, end: 685, location: "309 Havemeyer Hall" },     // Tu/Th 10:10–11:25
    { code: "BUSI B1234", days: [2], start: 700, end: 775, location: "490 Kravis Hall" },            // Tu 11:40, 15 min later, Manhattanville
    { code: "PHIL UN1010", days: [4], start: 700, end: 775, location: "Philosophy Hall 301" },       // Th 11:40, next door
    { code: "MATH UN1101", days: [2], start: 900, end: 975, location: "Butler Library 203" },        // Tu 3pm: two hours later
    { code: "COMS W4995", days: [5], start: 600, end: 675, location: "To be announced" },           // no building
  ];
  const walks = plain(insights.tightWalks(sections, BUILDINGS));
  assert.equal(walks.length, 1);
  assert.equal(walks[0].day, 2);
  assert.equal(walks[0].from, "ECON UN1105");
  assert.equal(walks[0].to, "BUSI B1234");
  assert.equal(walks[0].gap, 15);
  assert.equal(walks[0].toBuilding, "Henry R. Kravis Hall");
  assert.ok(walks[0].minutes > 13);
});

test("term weeks start on the Monday of the first week and hold each exam once", () => {
  const weeks = plain(insights.termWeeks("2027-01-19", "2027-05-03", [
    { code: "COMS W4111", exams: [{ name: "Midterm", date: "2027-03-04" }, { name: "Final", date: "2027-05-20" }] },
    { code: "ECON UN1105", exams: [{ name: "Midterm", date: "2027-03-01" }, { name: "Quiz", date: "2027-01-19" }] },
  ]));
  assert.equal(weeks[0].start, "2027-01-18", "Jan 19, 2027 is a Tuesday");
  assert.equal(weeks.at(-1).end, "2027-05-09");
  assert.equal(weeks.length, 16);
  const week7 = weeks.find((week) => week.start === "2027-03-01");
  assert.deepEqual(week7.exams.map((exam) => exam.code), ["ECON UN1105", "COMS W4111"]);
  assert.deepEqual(weeks[0].exams.map((exam) => exam.name), ["Quiz"]);
  assert.equal(weeks.flatMap((week) => week.exams).length, 3, "the May 20 final is after the term's last week");
  assert.deepEqual(plain(insights.termWeeks("2027-05-03", "2027-01-19", [])), []);
});

test("term dates: known Columbia dates win, other terms fall back to the usual start and 15 weeks", () => {
  assert.deepEqual(plain(insights.termRange("2027-Spring")), { start: "2027-01-19", end: "2027-05-03" });
  assert.deepEqual(plain(insights.termRange("2026-Fall")), { start: "2026-09-02", end: "2026-12-14" });
  assert.deepEqual(plain(insights.termRange("2027-Summer")), { start: "2027-05-27", end: "2027-07-07" });
  assert.equal(insights.termRange("oxford:2027-Spring"), null);
  assert.equal(insights.termRange("2027-Winter"), null);
});

test("the active term is the one in session, else the next to start", () => {
  const terms = ["2026-Fall", "2027-Spring", "2025-Fall"];
  assert.equal(insights.activeTerm(terms, "2026-12-14"), "2026-Fall", "last day of fall classes");
  assert.equal(insights.activeTerm(terms, "2026-12-15"), "2027-Spring", "reading period: next up is spring");
  assert.equal(insights.activeTerm(["2025-Fall"], "2026-12-15"), null);
  assert.equal(insights.activeTerm([], "2026-12-15"), null);
});

test("classes on a day, and the next day with a class still to come", () => {
  const sections = [
    { code: "COMS W4111", days: [2, 4], start: 610, end: 685 },  // Tue, Thu 10:10
    { code: "ECON UN1105", days: [2], start: 540, end: 600 },    // Tue 9:00
    { code: "QMSS GR5051", days: [], start: null, end: null },  // no set time
  ];
  // 2027-01-19 is a Tuesday.
  assert.deepEqual(plain(insights.classesOn(sections, "2027-01-19")).map((s) => s.code), ["ECON UN1105", "COMS W4111"]);
  assert.deepEqual(plain(insights.classesOn(sections, "2027-01-20")), []);
  const range = insights.termRange("2027-Spring");
  const first = plain(insights.nextClassDay(sections, range, "2026-12-15"));
  assert.equal(first.date, "2027-01-19", "before the term: its first class day");
  assert.equal(first.classes.length, 2);
  const later = plain(insights.nextClassDay(sections, range, "2027-01-19", 620));
  assert.deepEqual(later.classes.map((s) => s.code), ["COMS W4111"], "10:20am: the 9:00 class is over, 10:10 is still on");
  assert.equal(plain(insights.nextClassDay(sections, range, "2027-01-19", 700)).date, "2027-01-21", "after Tuesday's last class: Thursday");
  assert.equal(insights.nextClassDay(sections, range, "2027-05-04"), null, "after the term");
});

test("program short names: the school's abbreviation, else field and track in short form", () => {
  const cases = {
    "M.A. Quantitative Methods in the Social Sciences (QMSS)": "M.A. QMSS",
    "M.S. Computer Science (Machine Learning Track)": "M.S. CS · ML",
    "M.S. Computer Science (Natural Language Processing Track)": "M.S. CS · NLP",
    "M.A. Statistics (Risk & Financial Modeling Track)": "M.A. Stats · Risk",
    "M.S. Management Science and Engineering": "M.S. MS&E",
    "M.S. Operations Research": "M.S. Operations Research",
    "MBA Core Curriculum (Full-Time MBA)": "MBA Core",
    "Master of International Affairs (MIA), Track II": "MIA · Track II",
    "Master of Public Administration (MPA)": "MPA",
    "Ph.D. in Something Else": "Ph.D. in Something Else",
    "": "",
  };
  for (const [name, short] of Object.entries(cases)) assert.equal(insights.programShortName(name), short, name);
});
