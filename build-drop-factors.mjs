#!/usr/bin/env node
// Builds data/drop-factors.json for the Lab "Drop-off factors" tab: how drop-off relates to
// start time, meeting days, course level, credits, class size, section type, CULPA rating and
// instructor, pooled over every completed term in data/courses-<term>.json.
//
// One observation is one instructor's offering of one course in one term (all its sections
// together), the same unit and the same drop-off measure as data/instructors.json:
// drop-off = (peak enrollment in the first two weeks of classes - enrollment at the drop
// deadline) / that peak, kept only when the peak is at least MIN_BASE students and the data
// reaches at least three weeks into classes.
//
// Output, per department and for "ALL":
//   factors[key][group] = [n, sum of drop-off, sum of squares]   (client derives means and effect size)
//   instructor          = [n, groups, between-group SS, total SS] (effect size only, no names)
//   terms[term]         = [n, sum of drop-off]
// These are associations across offerings, not causes.
//
// Run: node build-drop-factors.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT = path.join(DATA_DIR, "drop-factors.json");
const TERM_RE = /^courses-(\d{4}-(?:Spring|Fall))\.json$/;
const MIN_BASE = 10;

// Same term calendar and drop-off measure as build-instructor-index.mjs.
function addDays(date, amount) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}
function nthMondayOfMonth(year, month, nth) {
  const value = new Date(Date.UTC(year, month - 1, 1));
  const firstMonday = 1 + ((8 - value.getUTCDay()) % 7);
  value.setUTCDate(firstMonday + (nth - 1) * 7);
  return value.toISOString().slice(0, 10);
}
function semesterStart(term) {
  const match = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
  if (!match) return null;
  return `${match[1]}-${{ Spring: "01-18", Summer: "05-27", Fall: "09-02" }[match[2]]}`;
}
function dropDeadline(term) {
  const match = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
  if (!match) return null;
  const year = Number(match[1]);
  if (match[2] === "Fall") return `${year}-10-20`;
  if (match[2] === "Spring") {
    const start = year === 2021 ? `${year}-01-11` : addDays(nthMondayOfMonth(year, 1, 3), 1);
    return addDays(start, 35);
  }
  return null;
}
function analyzeDrop(series, term) {
  const start = semesterStart(term);
  const deadline = dropDeadline(term);
  if (!start || !deadline || !series.length) return null;
  const window = series.filter(([date]) => date >= start && date <= deadline);
  // Snapshots are sparse in some terms: the last one before the deadline must be at least three
  // weeks into classes, so most of the drop period is covered.
  if (window.length < 2 || window.at(-1)[0] < addDays(start, 21)) return null;
  const opening = window.filter(([date]) => date <= addDays(start, 14));
  const base = Math.max(0, ...opening.map(([, enrolled]) => enrolled || 0));
  if (base < MIN_BASE) return null;
  return Math.max(0, (base - (window.at(-1)[1] || 0)) / base);
}
const cleanInstructor = (value) => String(value || "").trim().replace(/\s+/g, " ");
const normalizeName = (value) => cleanInstructor(value).toLocaleLowerCase("en-US").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();

// CULPA ratings per instructor, as already joined into data/instructors.json.
const culpa = new Map();
try {
  const index = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "instructors.json"), "utf8"));
  for (const [name, profile] of Object.entries(index.instructors || {})) {
    if (profile.r && profile.r[1] >= 3) culpa.set(normalizeName(name), profile.r[0]);
  }
} catch {
  console.warn("data/instructors.json not found: CULPA groups will be empty");
}

const GROUPS = {
  time: (o) => {
    if (o.start == null) return "No set time";
    const h = o.start / 60;
    return h < 10 ? "Before 10am" : h < 12 ? "10am–noon" : h < 14 ? "Noon–2pm" : h < 16 ? "2–4pm" : h < 18 ? "4–6pm" : "6pm or later";
  },
  days: (o) => (!o.days ? "No set days" : o.days === 1 ? "1 day a week" : o.days === 2 ? "2 days a week" : "3+ days a week"),
  level: (o) => {
    const n = Number(String(o.code).match(/(\d{4})/)?.[1] || 0);
    return !n ? "Other" : n < 2000 ? "1000s" : n < 3000 ? "2000s" : n < 4000 ? "3000s" : n < 5000 ? "4000s" : "5000+";
  },
  points: (o) => (o.points >= 5 ? "5+ points" : o.points >= 4 ? "4 points" : o.points >= 3 ? "3 points" : o.points > 0 ? "1–2.5 points" : "0 points"),
  size: (o) => (o.capacity <= 20 ? "Up to 20 seats" : o.capacity <= 40 ? "21–40" : o.capacity <= 80 ? "41–80" : o.capacity <= 150 ? "81–150" : "Over 150"),
  type: (o) => ({ LECTURE: "Lecture", SEMINAR: "Seminar", LANGUAGE: "Language", LABORATORY: "Lab", DISCUSSION: "Discussion", RECITATION: "Recitation" }[o.type] || "Other"),
  culpa: (o) => (o.culpa == null ? "No CULPA rating" : o.culpa < 3 ? "Below 3" : o.culpa < 4 ? "3–3.9" : o.culpa < 4.5 ? "4–4.4" : "4.5 and up"),
};

const termKey = (term) => term.replace(/-Spring$/, "-0").replace(/-Fall$/, "-1");
const files = fs.readdirSync(DATA_DIR)
  .map((name) => ({ name, match: name.match(TERM_RE) }))
  .filter((entry) => entry.match)
  .sort((a, b) => termKey(a.match[1]).localeCompare(termKey(b.match[1])));

const observations = [];
for (const { name, match } of files) {
  const term = match[1];
  const rows = JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
  const grouped = new Map();
  for (const section of rows) {
    const instructor = cleanInstructor(section.instructor);
    const code = String(section.code || "").trim();
    if (!instructor || !code || /tba/i.test(instructor)) continue;
    const key = `${normalizeName(instructor)}\0${code}`;
    const item = grouped.get(key) || { instructor, code, sections: [], series: new Map() };
    item.sections.push(section);
    for (const [date, enrolled] of section.enrollSeries || []) item.series.set(date, (item.series.get(date) || 0) + (Number(enrolled) || 0));
    grouped.set(key, item);
  }
  let kept = 0;
  for (const item of grouped.values()) {
    const rate = analyzeDrop([...item.series.entries()].sort(([a], [b]) => a.localeCompare(b)), term);
    if (rate == null) continue;
    const first = item.sections.find((section) => section.start != null) || item.sections[0];
    observations.push({
      term,
      dept: deptOf(item.code),
      code: item.code,
      instructor: normalizeName(item.instructor),
      rate,
      start: first.start ?? null,
      days: (first.days || []).length,
      points: Number(first.points) || 0,
      capacity: item.sections.reduce((sum, section) => sum + (Number(section.capacity) || 0), 0),
      type: first.type || "",
      culpa: culpa.get(normalizeName(item.instructor)) ?? null,
    });
    kept += 1;
  }
  if (kept) console.log(`${term}: ${kept} offerings with complete drop-off data`);
}

const round = (value) => Math.round(value * 1e4) / 1e4;
function summarize(list) {
  const factors = {};
  for (const [key, groupOf] of Object.entries(GROUPS)) {
    const groups = {};
    for (const o of list) {
      const cell = (groups[groupOf(o)] ||= [0, 0, 0]);
      cell[0] += 1;
      cell[1] += o.rate;
      cell[2] += o.rate * o.rate;
    }
    for (const cell of Object.values(groups)) {
      cell[1] = round(cell[1]);
      cell[2] = round(cell[2]);
    }
    factors[key] = groups;
  }
  // Instructor: between-group and total sums of squares only.
  const mean = list.reduce((sum, o) => sum + o.rate, 0) / (list.length || 1);
  const byInstructor = new Map();
  for (const o of list) {
    const cell = byInstructor.get(o.instructor) || [0, 0];
    cell[0] += 1;
    cell[1] += o.rate;
    byInstructor.set(o.instructor, cell);
  }
  let ssb = 0;
  for (const [n, sum] of byInstructor.values()) ssb += n * (sum / n - mean) ** 2;
  const sst = list.reduce((sum, o) => sum + (o.rate - mean) ** 2, 0);
  const terms = {};
  for (const o of list) {
    const cell = (terms[o.term] ||= [0, 0]);
    cell[0] += 1;
    cell[1] = round(cell[1] + o.rate);
  }
  return { n: list.length, factors, instructor: [list.length, byInstructor.size, round(ssb), round(sst)], terms };
}

const depts = {};
const byDept = new Map();
for (const o of observations) {
  if (!byDept.has(o.dept)) byDept.set(o.dept, []);
  byDept.get(o.dept).push(o);
}
for (const [dept, list] of byDept) if (list.length >= 30) depts[dept] = summarize(list);

const output = {
  version: 1,
  builtAt: new Date().toISOString(),
  minBase: MIN_BASE,
  terms: [...new Set(observations.map((o) => o.term))].sort((a, b) => termKey(a).localeCompare(termKey(b))),
  all: summarize(observations),
  depts,
};
fs.writeFileSync(OUTPUT, JSON.stringify(output));
console.log(`Wrote ${path.relative(ROOT, OUTPUT)}: ${observations.length} offerings, ${Object.keys(depts).length} departments, ${(fs.statSync(OUTPUT).size / 1024).toFixed(0)} KB`);
