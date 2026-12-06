// Columbia's official course system Vergil (vergil.columbia.edu). Pure helpers, no browser APIs.
// Vergil writes course codes as SUBJECT + NUMBER + SUFFIX ("COMS4111W", "QMSS5015GR", "CSOR4231E");
// the Antivergil catalog writes the same course as "COMS W4111", "QMSS GR5015", "CSOR E4231".

import { conflictsWith, hasSection, resolvePlan } from "./plan.js";

export const VERGIL_ORIGIN = "https://vergil.columbia.edu";
export const VERGIL_MATCHES = ["https://vergil.columbia.edu/*"];

const SEASONS = { 1: "Spring", 2: "Summer", 3: "Fall" };
const SECTION = /^[A-Z0-9]{3}$/; // "001", "AU1", "V01"

/** "COMS4111W" → "COMS W4111"; returns null for anything else. */
export function vergilCodeToCatalog(code) {
  const match = String(code || "").toUpperCase().replace(/\s+/g, "").match(/^([A-Z]{2,5})(\d{4})([A-Z]{0,2})$/);
  if (!match) return null;
  return `${match[1]} ${match[3]}${match[2]}`;
}

/** Vergil's term parameter "20261" → "2026-Spring" (1 Spring, 2 Summer, 3 Fall). */
export function termFromVergil(value) {
  const match = String(value || "").match(/^(\d{4})([123])$/);
  return match ? `${match[1]}-${SEASONS[match[2]]}` : null;
}

export function isVergilUrl(url) {
  try { return new URL(url).origin === VERGIL_ORIGIN; } catch { return false; }
}

/**
 * Cleans what the page watcher reported. Shape:
 * { url, term: "20261", focus: { code, section, callNumber } | null, visible: ["COMS4111W", …] }
 */
export function cleanVergilReport(report) {
  if (!report || typeof report !== "object") return null;
  const code = (value) => (typeof value === "string" && /^[A-Z]{2,5}\d{4}[A-Z]{0,2}$/.test(value) ? value : null);
  const focusCode = code(report.focus?.code);
  const planner = [];
  const seen = new Set();
  for (const item of Array.isArray(report.planner) ? report.planner : []) {
    const c = code(item?.code);
    const section = SECTION.test(item?.section || "") ? item.section : null;
    if (!c || seen.has(`${c}|${section}`)) continue;
    seen.add(`${c}|${section}`);
    planner.push({ code: c, section });
  }
  return {
    term: termFromVergil(report.term),
    focus: focusCode ? {
      code: focusCode,
      section: SECTION.test(report.focus.section || "") ? report.focus.section : null,
      callNumber: /^\d{5}$/.test(report.focus.callNumber || "") ? report.focus.callNumber : null,
    } : null,
    visible: [...new Set((Array.isArray(report.visible) ? report.visible : []).map(code).filter(Boolean))].slice(0, 50),
    // Call numbers of the section rows Vergil has rendered (rows exist only in expanded courses).
    calls: [...new Set((Array.isArray(report.calls) ? report.calls : []).filter((c) => typeof c === "string" && /^\d{5}$/.test(c)))].slice(0, 200),
    // Courses in Vergil's "My Planner" (code + section number only), read because the user asked.
    planner: planner.slice(0, 60),
    // Whether the My Planner panel is on the page at all (if not, an empty list means "not read").
    plannerShown: report.plannerShown === true,
  };
}

/** Finds a catalog section by course code and section number ("001", "AU1"); classIds end in "-<section>". */
function sectionByNumber(course, number) {
  if (!course || !number) return null;
  return course.sections.find((s) => s.classId.endsWith(`-${number}`)) || null;
}

/** Vergil's My Planner entries matched against the catalog; unmatched entries keep course/section null. */
export function resolvePlanner(report, data) {
  return (report.planner || []).map((item) => {
    const course = data.byCode.get(vergilCodeToCatalog(item.code)) || null;
    return { vergilCode: item.code, sectionNumber: item.section, course, section: sectionByNumber(course, item.section) };
  });
}

/**
 * Hints drawn on the Vergil page: per course (collapsed or not) and per rendered section row.
 * Uses only the loaded catalog and the local plan. A different term on Vergil gives { mismatch }.
 * @param {{ term: string, sections: object[], byCode: Map, byKey: Map }} data
 */
export function annotateVergil(report, data, plan) {
  if (report.term && report.term !== data.term) return { mismatch: report.term, courses: {}, sections: {}, planner: {} };
  // Compare against the Antivergil plan and Vergil's My Planner together.
  const plannerSections = resolvePlanner(report, data).map((p) => p.section).filter(Boolean);
  const inPlanner = (s) => plannerSections.some((p) => p.classId === s.classId && p.code === s.code);
  const mine = (s) => hasSection(plan, s) || inPlanner(s);
  const items = [...resolvePlan(plan, data.byKey), ...plannerSections.filter((s) => !hasSection(plan, s)).map((section) => ({ section }))];
  const planned = items.length > 0;
  const timed = (s) => s.start !== null && s.days.length > 0;
  const courses = {};
  for (const vergilCode of report.visible) {
    const course = data.byCode.get(vergilCodeToCatalog(vergilCode));
    if (!course) { courses[vergilCode] = { missing: true }; continue; }
    const open = course.sections.filter((s) => timed(s) && !mine(s));
    courses[vergilCode] = {
      code: course.code,
      inPlan: course.sections.some((s) => hasSection(plan, s)),
      inPlanner: course.sections.some(inPlanner),
      planned,
      timed: open.length,
      clashing: open.filter((s) => conflictsWith(items, s).length).length,
    };
  }
  const sections = {};
  for (const call of report.calls) {
    const section = data.sections.find((s) => s.callNumber === call);
    if (!section) { sections[call] = { missing: true }; continue; }
    sections[call] = {
      code: section.code,
      inPlan: hasSection(plan, section),
      inPlanner: inPlanner(section),
      planned,
      timed: timed(section),
      clashes: [...new Set(conflictsWith(items, section).map((s) => s.code))],
    };
  }
  // My Planner cards: overlaps with the other planner entries and the Antivergil plan.
  const planner = {};
  for (const p of resolvePlanner(report, data)) {
    const key = `${p.vergilCode}|${p.sectionNumber}`;
    planner[key] = p.section
      ? { code: p.section.code, inPlan: hasSection(plan, p.section), timed: timed(p.section), clashes: [...new Set(conflictsWith(items, p.section).map((s) => s.code))] }
      : { missing: true };
  }
  return { mismatch: null, courses, sections, planner };
}

/**
 * Resolves Vergil codes against the loaded catalog. Unknown courses stay listed as missing:
 * the catalog does not cover every Vergil subject, and nothing is made up for them.
 * @param {{ byCode: Map, sections: object[] }} data
 */
export function resolveVergilPage(report, data) {
  const lookup = (vergilCode) => {
    const catalogCode = vergilCodeToCatalog(vergilCode);
    const course = catalogCode ? data.byCode.get(catalogCode) || null : null;
    return { vergilCode, catalogCode, course };
  };
  let focus = null;
  if (report.focus) {
    focus = lookup(report.focus.code);
    // The call number is the most precise key; it also finds courses whose code is written differently.
    const byCall = report.focus.callNumber ? data.sections.find((s) => s.callNumber === report.focus.callNumber) : null;
    if (!focus.course && byCall) focus.course = data.byCode.get(byCall.code) || null;
    focus.section = byCall && focus.course && byCall.code === focus.course.code ? byCall : null;
    focus.sectionNumber = report.focus.section;
    focus.callNumber = report.focus.callNumber;
  }
  const visible = report.visible.filter((c) => c !== report.focus?.code).map(lookup);
  return { focus, visible };
}
