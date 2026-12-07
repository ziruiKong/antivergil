#!/usr/bin/env node
// Builds data/trends.json for the Lab "Trends" tab: per department and term, how many sections,
// distinct courses, new courses and seats were offered, plus two topic series (AI / machine
// learning and data / analytics) found by course title.
//
// Two sources sit in data/courses-<term>.json:
// - 2020 Fall onward: the same tracked departments every term, with capacity. Comparable.
// - 2015 Fall to 2020 Spring: an archive whose coverage jumps from term to term and has no
//   capacity. Kept for reference only (the page draws it faintly and never measures growth on it).
// "New course" = a course code not listed in any earlier term, archive included.
//
// Run: node build-trends.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT = path.join(DATA_DIR, "trends.json");
const TERM_RE = /^courses-(\d{4}-(?:Spring|Fall))\.json$/;
const termKey = (term) => term.replace(/-Spring$/, "-0").replace(/-Fall$/, "-1");
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();

const THEMES = {
  ai: { label: "AI & machine learning", re: /machine learning|artificial intelligence|deep learning|neural net|reinforcement learning|\bA\.?I\.?\b|large language|\bLLMs?\b|generative|computer vision|natural language/i },
  data: { label: "Data & analytics", re: /data science|data analy|analytics|big data|data visuali|data mining|statistical learning|data engineering|\bdata\b/i },
};

const terms = fs.readdirSync(DATA_DIR)
  .map((name) => name.match(TERM_RE)?.[1])
  .filter(Boolean)
  .sort((a, b) => termKey(a).localeCompare(termKey(b)));

const loaded = terms.map((term) => ({ term, rows: JSON.parse(fs.readFileSync(path.join(DATA_DIR, `courses-${term}.json`), "utf8")) }));
// The tracked era starts with the first term that reports capacity.
const firstTracked = loaded.find(({ rows }) => rows.some((row) => row.capacity != null))?.term;
const trackedIndex = terms.indexOf(firstTracked);
const trackedDepts = new Set(loaded.slice(trackedIndex).flatMap(({ rows }) => rows.map((row) => deptOf(row.code))));

const names = {};
const depts = {};
const all = { s: [], u: [], n: [], c: [] };
const themes = Object.fromEntries(Object.entries(THEMES).map(([key, theme]) => [key, { label: theme.label, s: [], u: [], top: [] }]));
const seen = new Set();
const blank = () => ({ s: terms.map(() => 0), u: terms.map(() => 0), n: terms.map(() => 0), c: terms.map(() => null) });

loaded.forEach(({ term, rows }, t) => {
  const tracked = t >= trackedIndex;
  const codesByDept = new Map();
  const newCodes = new Set();
  const themeCodes = Object.fromEntries(Object.keys(THEMES).map((key) => [key, new Map()]));
  const themeSections = Object.fromEntries(Object.keys(THEMES).map((key) => [key, 0]));
  let capacity = 0;
  for (const row of rows) {
    const code = String(row.code || "").trim();
    const dept = deptOf(code);
    if (!code || !trackedDepts.has(dept)) continue;
    if (row.dept && !names[dept]) names[dept] = String(row.dept).replace(/\s*\([A-Z]+\)\s*$/, "");
    const d = (depts[dept] ||= blank());
    d.s[t] += 1;
    if (tracked) d.c[t] = (d.c[t] || 0) + (Number(row.capacity) || 0);
    capacity += Number(row.capacity) || 0;
    if (!codesByDept.has(dept)) codesByDept.set(dept, new Set());
    codesByDept.get(dept).add(code);
    if (!seen.has(code)) newCodes.add(code);
    for (const [key, theme] of Object.entries(THEMES)) {
      if (theme.re.test(row.title || "")) {
        themeSections[key] += 1;
        themeCodes[key].set(code, row.title);
      }
    }
  }
  for (const [dept, codes] of codesByDept) {
    depts[dept].u[t] = codes.size;
    depts[dept].n[t] = t ? [...codes].filter((code) => newCodes.has(code)).length : 0;
  }
  all.s.push(rows.filter((row) => trackedDepts.has(deptOf(row.code))).length);
  all.u.push([...codesByDept.values()].reduce((sum, codes) => sum + codes.size, 0));
  all.n.push(t ? newCodes.size : 0);
  all.c.push(tracked ? capacity : null);
  for (const key of Object.keys(THEMES)) {
    themes[key].s.push(themeSections[key]);
    themes[key].u.push(themeCodes[key].size);
    // A few example titles that are new this term, for the tooltip.
    themes[key].top.push([...themeCodes[key]].filter(([code]) => newCodes.has(code)).slice(0, 3).map(([code, title]) => `${code} ${title}`));
  }
  for (const { code } of rows) seen.add(String(code || "").trim());
  console.log(`${term}: ${rows.length} sections${tracked ? "" : " (archive)"}`);
});

fs.writeFileSync(OUTPUT, JSON.stringify({ version: 1, builtAt: new Date().toISOString(), terms, firstTracked, names, all, depts, themes }));
console.log(`Wrote ${path.relative(ROOT, OUTPUT)}: ${Object.keys(depts).length} departments, ${(fs.statSync(OUTPUT).size / 1024).toFixed(0)} KB`);
