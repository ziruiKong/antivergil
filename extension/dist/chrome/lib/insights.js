// Course insights from antivergil.cc's public data: enrollment over the registration period,
// past offerings, CULPA reviews and instructor history. Loaded on demand (the files are large)
// and kept in memory for the life of the page. Nothing here is estimated: missing data stays missing.

import { DATA_ORIGIN } from "./courses.js";

export const INSIGHT_URLS = {
  enrollment: (term) => `${DATA_ORIGIN}/data/enrollment-history/${encodeURIComponent(term)}.json`,
  history: `${DATA_ORIGIN}/data/course-history-index.js`,
  reviews: `${DATA_ORIGIN}/data/culpa-reviews.json`,
  instructors: `${DATA_ORIGIN}/data/instructors.json`,
};

/* ---------- pure helpers (tested) ---------- */

/**
 * Per-section daily enrollment from an enrollment-history file:
 * { base: { sections: { <call>: { enrolled, capacity } } }, days: [{ date, changes: { <call>: { e, c } } }] }.
 * Days without a change carry the previous value forward.
 * @returns {{ dates: string[], enrolled: (number|null)[], capacity: number|null } | null}
 */
export function enrollmentSeries(history, callNumbers) {
  const calls = [...new Set(callNumbers.filter(Boolean))];
  if (!history || !Array.isArray(history.days) || !calls.length) return null;
  const current = new Map();
  const cap = new Map();
  for (const call of calls) {
    const base = history.base?.sections?.[call];
    if (base) { current.set(call, num(base.enrolled)); cap.set(call, num(base.capacity)); }
  }
  const dates = [];
  const enrolled = [];
  for (const day of history.days) {
    for (const call of calls) {
      const change = day.changes?.[call];
      if (change) { current.set(call, num(change.e)); if (num(change.c) !== null) cap.set(call, num(change.c)); }
    }
    dates.push(day.date);
    const values = calls.map((c) => current.get(c)).filter((v) => v !== null && v !== undefined);
    enrolled.push(values.length ? values.reduce((a, b) => a + b, 0) : null);
  }
  if (!enrolled.some((v) => v !== null)) return null;
  const caps = calls.map((c) => cap.get(c)).filter((v) => v !== null && v !== undefined);
  return { dates, enrolled, capacity: caps.length ? caps.reduce((a, b) => a + b, 0) : null };
}

/** Change over the last `days` entries of a series (null if not enough data). */
export function recentChange(series, days = 7) {
  if (!series) return null;
  const values = series.enrolled.filter((v) => v !== null);
  if (values.length < 2) return null;
  return values[values.length - 1] - values[Math.max(0, values.length - 1 - days)];
}

/** Parses course-history-index.js ("window.ANTIVERGIL_COURSE_HISTORY={…};") without evaluating it. */
export function parseCourseHistory(source) {
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Course history file is not in the expected format.");
  const index = JSON.parse(source.slice(start, end + 1));
  if (!Array.isArray(index.terms) || !Array.isArray(index.courses)) throw new Error("Course history file is not in the expected format.");
  return index;
}

/** Terms a course was offered in (bit i of the mask = terms[i]) and every instructor on record. */
export function courseHistory(index, code) {
  const row = index?.courses.find((c) => c[0] === code);
  if (!row) return null;
  const mask = Number(row[5]) || 0;
  const terms = index.terms.filter((_, i) => i < 31 && (mask & (1 << i)) !== 0);
  return { terms, totalTerms: index.terms.length, instructors: Array.isArray(row[4]) ? row[4] : [] };
}

/** CULPA reviews for a course: count, average of the ratings given, and per-professor averages. */
export function courseReviews(cache, code) {
  const entry = cache?.courses?.[code];
  if (!entry || !entry.ok) return null;
  const reviews = Array.isArray(entry.reviews) ? entry.reviews : [];
  const rated = reviews.filter((r) => typeof r.rating === "number");
  const byProfessor = new Map();
  for (const r of rated) {
    const name = r.professor || null;
    if (!name) continue;
    const item = byProfessor.get(name) || { name, sum: 0, count: 0 };
    item.sum += r.rating;
    item.count += 1;
    byProfessor.set(name, item);
  }
  const latest = reviews.map((r) => r.date).filter(Boolean).sort().at(-1) || null;
  return {
    count: Number(entry.reviewCount) || reviews.length,
    average: rated.length ? round(rated.reduce((a, r) => a + r.rating, 0) / rated.length) : null,
    professors: [...byProfessor.values()].map((p) => ({ name: p.name, average: round(p.sum / p.count), count: p.count })).sort((a, b) => b.count - a.count),
    latest: latest ? latest.slice(0, 10) : null,
  };
}

/**
 * An instructor's record from instructors.json: { d: departments, o: offerings, r?: [average, count] }.
 * Offering: [term, code, title, enrolled, capacity, dropRate, points, sections, schedule, …].
 */
export function instructorProfile(index, name) {
  const entry = name ? index?.instructors?.[name] : null;
  if (!entry) return null;
  const offerings = (Array.isArray(entry.o) ? entry.o : []).map((o) => ({
    term: o[0], code: o[1], title: o[2], enrolled: num(o[3]), capacity: num(o[4]), dropRate: num(o[5]),
  }));
  const drops = offerings.map((o) => o.dropRate).filter((v) => v !== null);
  return {
    name,
    departments: Array.isArray(entry.d) ? entry.d : [],
    rating: Array.isArray(entry.r) && typeof entry.r[0] === "number" ? { average: entry.r[0], count: Number(entry.r[1]) || 0 } : null,
    offerings,
    terms: new Set(offerings.map((o) => o.term)).size,
    averageDropRate: drops.length ? round(drops.reduce((a, b) => a + b, 0) / drops.length, 3) : null,
  };
}

/** "Donald F Ferguson" and "Donald Ferguson" are the same person; middle initials and case are ignored. */
export function sameName(a, b) {
  const key = (name) => String(name || "").toLowerCase().replace(/[.,]/g, " ").split(/\s+/).filter((part) => part.length > 1).join(" ");
  return Boolean(key(a)) && key(a) === key(b);
}

function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function round(value, digits = 1) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/* ---------- loaders (memoized per page) ---------- */

const memo = new Map();

function load(key, url, parse) {
  if (!memo.has(key)) {
    const promise = fetch(url, { credentials: "omit" }).then(async (response) => {
      if (!response.ok) throw new Error(`antivergil.cc answered HTTP ${response.status}.`);
      return parse(response);
    });
    promise.catch(() => memo.delete(key)); // allow a retry
    memo.set(key, promise);
  }
  return memo.get(key);
}

export const loadEnrollmentHistory = (term) => load(`enrollment:${term}`, INSIGHT_URLS.enrollment(term), (r) => r.json());
export const loadCourseHistory = () => load("history", INSIGHT_URLS.history, async (r) => parseCourseHistory(await r.text()));
export const loadReviews = () => load("reviews", INSIGHT_URLS.reviews, (r) => r.json());
export const loadInstructors = () => load("instructors", INSIGHT_URLS.instructors, (r) => r.json());
export const isLoaded = (key) => memo.has(key);
