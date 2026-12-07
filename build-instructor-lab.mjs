#!/usr/bin/env node
// Builds data/instructor-lab.json for the Lab "Instructors" tab: one compact row per instructor
// with how full their courses get, how fast they fill and how many students drop, over every
// term that has enrollment snapshots (data/courses-<term>.json with enrollSeries).
//
// Unit: one instructor's offering of one course in one term (all its sections together).
// - Fill:     final enrollment / capacity, and whether it reached capacity by the drop deadline.
// - Fill day: days from the term's registration opening (data/fill-model.json) to the first
//             snapshot at capacity. Snapshots are sparse in some terms, so this is approximate.
// - Drop-off: same measure as build-drop-factors.mjs (peak in the first two weeks of classes to the
//             last snapshot before the drop deadline, peak at least 10, covering three weeks).
//
// Row: [name, mainDept, depts, offerings, terms, enrolled, capacity, fullOfferings, cappedOfferings,
//       medianFillDay|null, dropWeighted|null, dropOfferings, topCodes, perTerm]
//   perTerm: [[termIndex, enrolled, drop|null], ...]
// Run after build-fill-model.mjs: node build-instructor-lab.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT = path.join(DATA_DIR, "instructor-lab.json");
const TERM_RE = /^courses-(\d{4}-(?:Spring|Fall))\.json$/;
const MIN_BASE = 10;
const MIN_CAPACITY = 5;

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
  return match ? `${match[1]}-${{ Spring: "01-18", Summer: "05-27", Fall: "09-02" }[match[2]]}` : null;
}
function dropDeadline(term) {
  const match = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
  if (!match) return null;
  const year = Number(match[1]);
  if (match[2] === "Fall") return `${year}-10-20`;
  if (match[2] === "Spring") return addDays(year === 2021 ? `${year}-01-11` : addDays(nthMondayOfMonth(year, 1, 3), 1), 35);
  return null;
}
function analyzeDrop(series, term) {
  const start = semesterStart(term);
  const deadline = dropDeadline(term);
  if (!start || !deadline || !series.length) return null;
  const window = series.filter(([date]) => date >= start && date <= deadline);
  if (window.length < 2 || window.at(-1)[0] < addDays(start, 21)) return null;
  const opening = window.filter(([date]) => date <= addDays(start, 14));
  const base = Math.max(0, ...opening.map(([, enrolled]) => enrolled || 0));
  if (base < MIN_BASE) return null;
  return { rate: Math.max(0, (base - (window.at(-1)[1] || 0)) / base), base };
}
const cleanInstructor = (value) => String(value || "").trim().replace(/\s+/g, " ");
const normalizeName = (value) => cleanInstructor(value).toLocaleLowerCase("en-US").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();
const dayNumber = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86400000);
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

let openings = {};
try {
  openings = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(DATA_DIR, "fill-model.json"), "utf8")).terms || {}).map(([term, info]) => [term, info.opening]));
} catch {
  console.warn("data/fill-model.json not found: fill days will be empty (run build-fill-model.mjs first)");
}

const termKey = (term) => term.replace(/-Spring$/, "-0").replace(/-Fall$/, "-1");
const files = fs.readdirSync(DATA_DIR)
  .map((name) => ({ name, match: name.match(TERM_RE) }))
  .filter((entry) => entry.match)
  .sort((a, b) => termKey(a.match[1]).localeCompare(termKey(b.match[1])));

const terms = [];
const people = new Map();
for (const { name, match } of files) {
  const term = match[1];
  const rows = JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
  if (!rows.some((section) => (section.enrollSeries || []).length > 3)) continue;
  const termIndex = terms.push(term) - 1;
  const grouped = new Map();
  for (const section of rows) {
    const instructor = cleanInstructor(section.instructor);
    const code = String(section.code || "").trim();
    if (!instructor || !code || /tba|^faculty$|^staff$/i.test(instructor)) continue;
    const key = `${normalizeName(instructor)}\0${code}`;
    const item = grouped.get(key) || { instructor, code, capacity: 0, series: new Map() };
    item.capacity += Number(section.capacity) || 0;
    for (const [date, enrolled] of section.enrollSeries || []) item.series.set(date, (item.series.get(date) || 0) + (Number(enrolled) || 0));
    grouped.set(key, item);
  }
  for (const item of grouped.values()) {
    const series = [...item.series.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (!series.length) continue;
    const key = normalizeName(item.instructor);
    const person = people.get(key) || { name: item.instructor, offerings: [], depts: new Map(), codes: new Map() };
    const enrolled = series.at(-1)[1] || 0;
    let fillDay = null;
    let full = false;
    if (item.capacity >= MIN_CAPACITY) {
      // Only fills before the drop deadline count: capacity is often cut after the term ends.
      const deadline = dropDeadline(term);
      const hit = series.find(([date, e]) => e >= item.capacity && (!deadline || date <= deadline));
      full = Boolean(hit);
      if (hit && openings[term]) fillDay = Math.max(0, dayNumber(hit[0]) - dayNumber(openings[term]));
    }
    person.offerings.push({ termIndex, code: item.code, enrolled, capacity: item.capacity, full, fillDay, drop: analyzeDrop(series, term) });
    person.depts.set(deptOf(item.code), (person.depts.get(deptOf(item.code)) || 0) + 1);
    person.codes.set(item.code, (person.codes.get(item.code) || 0) + 1);
    people.set(key, person);
  }
  console.log(`${term}: ${grouped.size} instructor offerings`);
}

const rows = [];
for (const person of people.values()) {
  const list = person.offerings;
  const capped = list.filter((o) => o.capacity >= MIN_CAPACITY);
  const drops = list.filter((o) => o.drop);
  const dropBase = drops.reduce((sum, o) => sum + o.drop.base, 0);
  const perTerm = new Map();
  for (const o of list) {
    const cell = perTerm.get(o.termIndex) || { enrolled: 0, dropSum: 0, dropBase: 0 };
    cell.enrolled += o.enrolled;
    if (o.drop) {
      cell.dropSum += o.drop.rate * o.drop.base;
      cell.dropBase += o.drop.base;
    }
    perTerm.set(o.termIndex, cell);
  }
  const depts = [...person.depts.entries()].sort((a, b) => b[1] - a[1]).map(([dept]) => dept);
  rows.push([
    person.name,
    depts[0],
    depts.slice(0, 6),
    list.length,
    perTerm.size,
    list.reduce((sum, o) => sum + o.enrolled, 0),
    capped.reduce((sum, o) => sum + o.capacity, 0),
    capped.filter((o) => o.full).length,
    capped.length,
    median(list.filter((o) => o.fillDay != null).map((o) => o.fillDay)),
    dropBase ? Math.round((drops.reduce((sum, o) => sum + o.drop.rate * o.drop.base, 0) / dropBase) * 1000) / 1000 : null,
    drops.length,
    [...person.codes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([code, count]) => [code, count]),
    [...perTerm.entries()].sort((a, b) => a[0] - b[0]).map(([index, cell]) => [index, cell.enrolled, cell.dropBase ? Math.round((cell.dropSum / cell.dropBase) * 1000) / 1000 : null]),
  ]);
}
rows.sort((a, b) => b[5] - a[5]);
fs.writeFileSync(OUTPUT, JSON.stringify({ version: 1, builtAt: new Date().toISOString(), terms, rows }));
console.log(`Wrote ${path.relative(ROOT, OUTPUT)}: ${rows.length} instructors, ${(fs.statSync(OUTPUT).size / 1024).toFixed(0)} KB`);
