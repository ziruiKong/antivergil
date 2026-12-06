// Readouts drawn directly on Vergil's page: seats, the enrollment trend, CULPA ratings and past
// offerings for each course, section and My Planner card. Built in the background from the
// catalog and antivergil.cc's public files; the page receives only these small numbers.
// Nothing is estimated: a value that is not in the data is null.

import { enrollmentSeries, recentChange, courseReviews, courseHistory, sameName } from "./insights.js";
import { vergilCodeToCatalog, resolvePlanner } from "./vergil.js";

const SPARK_POINTS = 24;

/** At most `n` points, evenly picked, always keeping the last one. */
export function thin(values, n = SPARK_POINTS) {
  const list = values.filter((v) => v !== null);
  if (list.length <= n) return list;
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(list[Math.round((i * (list.length - 1)) / (n - 1))]);
  return out;
}

// Call numbers an enrollment-history file knows about. Some terms' files cover only part of the
// catalog; a course trend is shown only when every one of its sections is covered.
const covered = new WeakMap();
function knownCalls(history) {
  if (!covered.has(history)) {
    const calls = new Set(Object.keys(history.base?.sections || {}));
    for (const day of history.days || []) for (const call of Object.keys(day.changes || {})) calls.add(call);
    covered.set(history, calls);
  }
  return covered.get(history);
}

const sum = (list) => (list.length ? list.reduce((a, b) => a + b, 0) : null);

function seats(sections) {
  const known = sections.filter((s) => typeof s.enrolled === "number" && typeof s.capacity === "number");
  return known.length ? { enrolled: sum(known.map((s) => s.enrolled)), capacity: sum(known.map((s) => s.capacity)) } : { enrolled: null, capacity: null };
}

function sectionIntel(section, sources) {
  const series = sources.enrollment ? enrollmentSeries(sources.enrollment, [section.callNumber]) : null;
  const reviews = sources.reviews ? courseReviews(sources.reviews, section.code) : null;
  const professor = reviews && section.instructor ? reviews.professors.find((p) => sameName(p.name, section.instructor)) : null;
  const own = seats([section]);
  const latest = series ? series.enrolled.filter((v) => v !== null).at(-1) : null;
  return {
    enrolled: own.enrolled ?? latest ?? null,
    capacity: own.capacity ?? series?.capacity ?? null,
    week: recentChange(series, 7),
    instructor: section.instructor || null,
    rating: professor ? { average: professor.average, count: professor.count } : null,
  };
}

function courseIntel(course, sources) {
  const calls = course.sections.map((s) => s.callNumber).filter(Boolean);
  const complete = sources.enrollment && calls.length && calls.length === course.sections.length
    && calls.every((call) => knownCalls(sources.enrollment).has(call));
  const series = complete ? enrollmentSeries(sources.enrollment, calls) : null;
  const reviews = sources.reviews ? courseReviews(sources.reviews, course.code) : null;
  const history = sources.history ? courseHistory(sources.history, course.code) : null;
  const total = seats(course.sections);
  return {
    code: course.code,
    title: course.title || course.sections[0]?.title || null,
    sections: course.sections.length,
    enrolled: total.enrolled,
    capacity: total.capacity,
    week: recentChange(series, 7),
    spark: series ? thin(series.enrolled) : null,
    sparkCapacity: series?.capacity ?? null,
    from: series?.dates[0] || null,
    to: series?.dates.at(-1) || null,
    rating: reviews && reviews.count ? { average: reviews.average, count: reviews.count, latest: reviews.latest } : null,
    professors: reviews ? reviews.professors.slice(0, 3) : [],
    offered: history ? { terms: history.terms.length, total: history.totalTerms, latest: history.terms.at(-1) || null } : null,
    instructors: [...new Set(course.sections.map((s) => s.instructor).filter(Boolean))].slice(0, 4),
  };
}

/**
 * @param {{ visible: string[], calls: string[], planner: object[] }} report  cleaned Vergil report
 * @param {{ byCode: Map, sections: object[] }} data  catalog of the same term
 * @param {{ enrollment?: object|null, reviews?: object|null, history?: object|null }} sources  any may be null
 */
export function vergilIntel(report, data, sources = {}) {
  const courses = {};
  for (const vergilCode of report.visible || []) {
    const course = data.byCode.get(vergilCodeToCatalog(vergilCode));
    if (course) courses[vergilCode] = courseIntel(course, sources);
  }
  const sections = {};
  for (const call of report.calls || []) {
    const section = data.sections.find((s) => s.callNumber === call);
    if (section) sections[call] = sectionIntel(section, sources);
  }
  const planner = {};
  for (const p of resolvePlanner(report, data)) {
    if (p.section) planner[`${p.vergilCode}|${p.sectionNumber}`] = sectionIntel(p.section, sources);
  }
  return { courses, sections, planner };
}
