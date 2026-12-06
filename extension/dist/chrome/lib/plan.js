// Course plan logic. Pure module (no browser APIs).
// A plan is a personal list ("Add to Plan"); it is NOT a registration.

import { sectionKey, validPlanEntry } from "./schema.js";

export const MAX_SECTIONS = 100; // same limit as the server's validSections()

/** @typedef {{ classId: string, code: string }} PlanEntry */

export function emptyPlan() {
  return { sections: [], updatedAt: 0 };
}

export function cleanPlan(plan) {
  const seen = new Set();
  const sections = [];
  for (const entry of Array.isArray(plan?.sections) ? plan.sections : []) {
    if (!validPlanEntry(entry)) continue;
    const item = { classId: entry.classId, code: entry.code.trim().toUpperCase().replace(/\s+/g, " ") };
    const key = sectionKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    sections.push(item);
  }
  return { sections: sections.slice(0, MAX_SECTIONS), updatedAt: Number(plan?.updatedAt) || 0 };
}

export function hasSection(plan, section) {
  const key = sectionKey(section);
  return plan.sections.some((entry) => sectionKey(entry) === key);
}

export function addSection(plan, section, now = Date.now()) {
  const current = cleanPlan(plan);
  if (hasSection(current, section)) return current;
  if (current.sections.length >= MAX_SECTIONS) throw new Error(`A plan holds at most ${MAX_SECTIONS} sections.`);
  return { sections: [...current.sections, { classId: section.classId, code: section.code }], updatedAt: now };
}

export function removeSection(plan, section, now = Date.now()) {
  const current = cleanPlan(plan);
  const key = sectionKey(section);
  return { sections: current.sections.filter((entry) => sectionKey(entry) !== key), updatedAt: now };
}

/** Joins plan entries with loaded section data; entries not in the data are kept as "missing". */
export function resolvePlan(plan, sectionsByKey) {
  return cleanPlan(plan).sections.map((entry) => {
    const section = sectionsByKey.get(sectionKey(entry));
    return section ? { entry, section, missing: false } : { entry, section: null, missing: true };
  });
}

export function credits(items) {
  let total = 0;
  let unknown = 0;
  let counted = 0;
  for (const item of items) {
    const points = item.section?.points;
    if (typeof points === "number") { total += points; counted += 1; }
    else unknown += 1;
  }
  return { total: Math.round(total * 100) / 100, counted, unknown };
}

/** Same rule as the website: shared day and a.start < b.end && b.start < a.end. */
export function findConflicts(items) {
  const timed = items.filter((item) => item.section && item.section.start !== null && item.section.days.length);
  const conflicts = [];
  for (let i = 0; i < timed.length; i += 1) {
    for (let j = i + 1; j < timed.length; j += 1) {
      const a = timed[i].section;
      const b = timed[j].section;
      const days = a.days.filter((d) => b.days.includes(d));
      if (days.length && a.start < b.end && b.start < a.end) conflicts.push({ a, b, days });
    }
  }
  return conflicts;
}

/** Plan sections that overlap `section` in time (the section itself is skipped). */
export function conflictsWith(items, section) {
  if (!section || section.start === null || !section.days?.length) return [];
  const key = sectionKey(section);
  return items
    .map((item) => item.section)
    .filter((other) => other && sectionKey(other) !== key && other.start !== null
      && other.days.some((d) => section.days.includes(d)) && other.start < section.end && section.start < other.end);
}

export function untimed(items) {
  return items.filter((item) => !item.section || item.section.start === null || !item.section.days.length);
}

/** Converts JS getDay() (0 = Sunday) to the data's 1 = Monday … 7 = Sunday. */
export function isoWeekday(date) {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function sectionsOn(items, date) {
  const day = isoWeekday(date);
  return items
    .filter((item) => item.section && item.section.start !== null && item.section.days.includes(day))
    .sort((a, b) => a.section.start - b.section.start);
}

/**
 * Places one day's timed sections in side-by-side lanes so overlapping classes
 * do not cover each other. Each group of mutually overlapping classes shares a lane count.
 * @returns {{ section, lane: number, lanes: number }[]}
 */
export function layoutDay(sections) {
  const sorted = [...sections].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let group = [];
  let groupEnd = -1;
  let laneEnds = [];
  const flush = () => {
    for (const item of group) item.lanes = laneEnds.length;
    out.push(...group);
    group = [];
    laneEnds = [];
  };
  for (const section of sorted) {
    if (section.start >= groupEnd && group.length) flush();
    let lane = laneEnds.findIndex((end) => end <= section.start);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(section.end); } else laneEnds[lane] = section.end;
    group.push({ section, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, section.end);
  }
  if (group.length) flush();
  return out;
}

/**
 * Applies the local add/remove set on top of a remote plan (for revision-conflict retries,
 * same idea as schedule-cloud.js applyChanges()).
 */
export function mergeForSync(remoteSections, before, after) {
  const beforeKeys = new Set(before.map(sectionKey));
  const afterMap = new Map(after.map((entry) => [sectionKey(entry), entry]));
  const removed = [...beforeKeys].filter((key) => !afterMap.has(key));
  const merged = new Map(remoteSections.map((entry) => [sectionKey(entry), { classId: entry.classId, code: entry.code }]));
  for (const key of removed) merged.delete(key);
  for (const [key, entry] of afterMap) if (!beforeKeys.has(key)) merged.set(key, entry);
  return [...merged.values()].slice(0, MAX_SECTIONS);
}
