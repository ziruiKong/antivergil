// Builds data/fill-model.json: how fast courses fill, learned from past terms' daily
// enrollment history (data/enrollment-history/<term>.json). Used by the Lab "Fill speed" tab.
//
// For every past term we replay each section's enrolled / capacity day by day (base snapshot
// plus daily changes), measured in days since registration opened. "Opened" is the first day
// whose adds reach 2% of the term's peak enrollment: data collection starts weeks earlier and
// at different times per term, so the recorded registrationStart does not line terms up.
// Only completed terms (data through the drop deadline) train the course statistics; the term
// in progress is still replayed for the department chart and gets its opening day recorded. Per season
// (Spring / Fall) we then keep, for each course code:
//   n  sections seen across past terms
//   f  how many of them reached capacity
//   d  median day (since registration opened) on which those sections filled
//   c  median fill ratio (percent) at each GRID day
// and, for each department and for "ALL", the share of sections that were full at each GRID day,
// per term, so the page can draw past terms against the current one.
//
// Run: node build-fill-model.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const HISTORY = path.join(ROOT, "data", "enrollment-history");
const OUT = path.join(ROOT, "data", "fill-model.json");
const GRID = [0, 1, 2, 3, 4, 5, 7, 10, 14, 21, 28, 42, 56, 84, 112, 140];
const SKIP_TERMS = new Set(["2021-Fall"]); // collection began mid-registration
const MIN_CAPACITY = 5;
const MIN_DAYS = 30;

const dayNumber = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86400000);
const median = (values) => {
  const list = values.filter((value) => value != null).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
};
const seasonOf = (term) => term.split("-")[1];
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();

const index = JSON.parse(fs.readFileSync(path.join(HISTORY, "index.json"), "utf8"));
const terms = Object.keys(index)
  .filter((term) => !SKIP_TERMS.has(term) && index[term].days >= MIN_DAYS && fs.existsSync(path.join(HISTORY, `${term}.json`)))
  .sort();

const model = { version: 1, builtAt: new Date().toISOString(), grid: GRID, terms: {}, seasons: {} };

for (const term of terms) {
  const history = JSON.parse(fs.readFileSync(path.join(HISTORY, `${term}.json`), "utf8"));
  const season = seasonOf(term);
  const peak = Math.max(1, ...(history.days || []).map((day) => day.totalEnrolled || 0));
  const openingDay = (history.days || []).find((day) => (day.added || 0) >= 0.02 * peak);
  const opening = openingDay?.date || history.registrationStart;
  const start = dayNumber(opening);
  const complete = Boolean(history.dropDeadline && index[term].latestDate >= history.dropDeadline);
  model.terms[term] = { opening, classesStart: history.classesStart, dropDeadline: history.dropDeadline, season, complete };

  // Replay sections day by day.
  const live = new Map();
  for (const [id, section] of Object.entries(history.base?.sections || {})) {
    live.set(id, { code: section.code, e: section.enrolled || 0, c: section.capacity || 0 });
  }
  const tracks = new Map(); // id -> { code, points: [[offset, e, c]] }
  const record = (offset) => {
    for (const [id, section] of live) {
      if (!tracks.has(id)) tracks.set(id, { code: section.code, points: [] });
      const points = tracks.get(id).points;
      const last = points.at(-1);
      if (!last || last[1] !== section.e || last[2] !== section.c) points.push([offset, section.e, section.c]);
    }
  };
  record(Math.max(0, dayNumber(history.base?.date || history.registrationStart) - start));
  for (const day of history.days || []) {
    for (const [id, change] of Object.entries(day.changes || {})) {
      const prev = live.get(id) || { code: change.code, e: 0, c: 0 };
      live.set(id, { code: change.code || prev.code, e: change.e ?? prev.e, c: change.c ?? prev.c });
    }
    record(dayNumber(day.date) - start);
  }

  const seasonModel = (model.seasons[season] ||= { courses: {}, depts: {} });
  const deptFull = new Map(); // dept -> grid index -> [full, total]
  for (const { code, points } of tracks.values()) {
    const maxCapacity = Math.max(...points.map((point) => point[2]));
    if (maxCapacity < MIN_CAPACITY) continue;
    const at = (offset) => {
      let value = null;
      for (const point of points) {
        if (point[0] > offset) break;
        value = point;
      }
      return value;
    };
    const curve = GRID.map((offset) => {
      const point = at(offset);
      return point && point[2] > 0 ? Math.min(1.5, point[1] / point[2]) : 0;
    });
    const filledPoint = points.find((point) => point[2] >= MIN_CAPACITY && point[1] >= point[2]);
    const fillDay = filledPoint ? Math.max(0, filledPoint[0]) : null;

    if (complete) {
      const course = (seasonModel.courses[code] ||= { curves: [], fillDays: [], n: 0, f: 0 });
      course.curves.push(curve);
      course.n += 1;
      if (fillDay != null) {
        course.f += 1;
        course.fillDays.push(fillDay);
      }
    }

    for (const dept of [deptOf(code), "ALL"]) {
      if (!deptFull.has(dept)) deptFull.set(dept, GRID.map(() => [0, 0]));
      const cells = deptFull.get(dept);
      GRID.forEach((offset, gridIndex) => {
        const point = at(offset);
        if (!point || point[2] < MIN_CAPACITY) return;
        cells[gridIndex][1] += 1;
        if (point[1] >= point[2]) cells[gridIndex][0] += 1;
      });
    }
  }
  for (const [dept, cells] of deptFull) {
    const target = (seasonModel.depts[dept] ||= {});
    target[term] = cells.map(([full, total]) => (total ? Math.round((full / total) * 1000) / 10 : null));
  }
  console.log(`${term}: ${tracks.size} sections replayed`);
}

// Collapse course samples to medians.
for (const seasonModel of Object.values(model.seasons)) {
  for (const [code, course] of Object.entries(seasonModel.courses)) {
    const curve = GRID.map((_, gridIndex) => Math.round((median(course.curves.map((list) => list[gridIndex])) || 0) * 100));
    const day = median(course.fillDays);
    seasonModel.courses[code] = [course.n, course.f, day == null ? null : Math.round(day), ...curve];
  }
}

fs.writeFileSync(OUT, JSON.stringify(model));
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
