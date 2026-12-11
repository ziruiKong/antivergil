import { access, readFile } from "node:fs/promises";
import path from "node:path";

// Read-only access to the public static data the site serves at https://antivergil.cc/data/.
// Nothing here touches the database or any user data. Set ANTIVERGIL_DATA_DIR to read the same
// files from disk (tests, local dev) or ANTIVERGIL_DATA_ORIGIN to fetch from another host.

export const SITE_ORIGIN = "https://antivergil.cc";
export const FALLBACK_TERM = "2027-Spring";

const CACHE_TTL_MS = 10 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 10;
const SEASON_ORDER = { Winter: 0, Spring: 1, Summer: 2, Fall: 3 };
const SEASON_INDEX = { Spring: 1, Summer: 2, Fall: 3, Winter: 0 };
export const DAY_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_WORDS = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };

export class DataNotFound extends Error {}

const cache = new Map();

function dataDir() {
  return process.env.ANTIVERGIL_DATA_DIR || "";
}

function dataOrigin() {
  return (process.env.ANTIVERGIL_DATA_ORIGIN || SITE_ORIGIN).replace(/\/+$/, "");
}

export function publicDataUrl(file) {
  return `${SITE_ORIGIN}/data/${file}`;
}

async function readSource(file, timeoutMs) {
  const dir = dataDir();
  if (dir) {
    try {
      return JSON.parse(await readFile(path.join(dir, file), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") throw new DataNotFound(file);
      throw error;
    }
  }
  const response = await fetch(`${dataOrigin()}/data/${file}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404) throw new DataNotFound(file);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}`);
  return response.json();
}

// Per-file cache with a 10 minute TTL. Concurrent callers share one in-flight load, and a failed
// refresh keeps serving the previous copy for another minute rather than failing the request.
async function loadData(file, { transform = (value) => value, timeoutMs = 15000 } = {}) {
  const key = (dataDir() ? "dir:" : dataOrigin() + ":") + file;
  const hit = cache.get(key);
  if (hit?.pending) return hit.pending;
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const pending = readSource(file, timeoutMs).then(transform);
  cache.set(key, { ...hit, pending });
  try {
    const value = await pending;
    cache.delete(key);
    cache.set(key, { at: Date.now(), value });
    while (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
    return value;
  } catch (error) {
    if (hit && "value" in hit && !(error instanceof DataNotFound)) {
      cache.set(key, { at: Date.now() - CACHE_TTL_MS + RETRY_AFTER_FAILURE_MS, value: hit.value });
      return hit.value;
    }
    cache.delete(key);
    throw error;
  }
}

let semanticCache = null;
/** The semantic-search index (data/course-embeddings.{json,bin}), cached for 10 minutes. */
export async function getSemanticIndex() {
  if (semanticCache && (semanticCache.pending || Date.now() - semanticCache.at < CACHE_TTL_MS)) return semanticCache.pending || semanticCache.value;
  const pending = (async () => {
    const { createIndex } = await import("../../../semantic-search.mjs");
    const dir = dataDir();
    const read = async (file, kind) => {
      if (dir) {
        const bytes = await readFile(path.join(dir, file));
        return kind === "json" ? JSON.parse(bytes.toString("utf8")) : new Uint8Array(bytes);
      }
      const response = await fetch(`${dataOrigin()}/data/${file}`, { signal: AbortSignal.timeout(15000) });
      if (response.status === 404) throw new DataNotFound(file);
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}`);
      return kind === "json" ? response.json() : new Uint8Array(await response.arrayBuffer());
    };
    const [meta, bin] = await Promise.all([read("course-embeddings.json", "json"), read("course-embeddings.bin", "bin")]);
    return createIndex(meta, bin);
  })();
  semanticCache = { ...semanticCache, pending };
  try {
    const value = await pending;
    semanticCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    semanticCache = semanticCache?.value ? { at: Date.now() - CACHE_TTL_MS + RETRY_AFTER_FAILURE_MS, value: semanticCache.value } : null;
    if (semanticCache) return semanticCache.value;
    throw error;
  }
}

async function fileExists(file) {
  const dir = dataDir();
  if (dir) {
    try {
      await access(path.join(dir, file));
      return true;
    } catch {
      return false;
    }
  }
  try {
    const response = await fetch(`${dataOrigin()}/data/${file}`, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    if (response.ok) return true;
    return response.status === 404 ? false : null;
  } catch {
    return null;
  }
}

// ---------- terms ----------

export function normalizeTerm(value) {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  const year = text.match(/\b(\d{4})\b/)?.[1];
  const season = text.match(/spring|summer|fall|autumn|winter/i)?.[0];
  if (!year || !season) return undefined;
  const name = season.toLowerCase() === "autumn" ? "Fall" : season[0].toUpperCase() + season.slice(1).toLowerCase();
  return `${year}-${name}`;
}

export function termLabel(term) {
  const [year, season] = term.split("-");
  return `${season} ${year}`;
}

function termSortKey(term) {
  const [year, season] = term.split("-");
  return Number(year) * 10 + (SEASON_ORDER[season] ?? 0);
}

export async function getSyncStatus() {
  try {
    return await loadData("sync-status.json", { timeoutMs: 8000 });
  } catch {
    return null;
  }
}

export async function getCurrentTerm() {
  const status = await getSyncStatus();
  return normalizeTerm(status?.term) || FALLBACK_TERM;
}

let termListCache = null;

export async function listTerms() {
  if (termListCache && Date.now() - termListCache.at < CACHE_TTL_MS) return termListCache.value;
  const semesters = await loadData("semesters.json", { timeoutMs: 8000 });
  const terms = [...new Set((Array.isArray(semesters) ? semesters : [])
    .map((item) => normalizeTerm(item?.term)).filter(Boolean))]
    .sort((a, b) => termSortKey(b) - termSortKey(a));
  const availability = await Promise.all(terms.map((term) => fileExists(`courses-${term}.json`)));
  const value = terms.map((term, index) => ({ term, hasCourseData: availability[index] }));
  termListCache = { at: Date.now(), value };
  return value;
}

// ---------- time & day helpers ----------

export function minutesToClock(minutes) {
  if (!Number.isFinite(minutes)) return null;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function parseClock(value) {
  if (value == null || value === "") return null;
  const match = String(value).trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return undefined;
  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  if (match[3]) {
    if (hours < 1 || hours > 12) return undefined;
    hours = (hours % 12) + (match[3] === "pm" ? 12 : 0);
  }
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes)) return undefined;
  return hours * 60 + minutes;
}

const DAY_TOKENS = {
  m: 1, mo: 1, mon: 1, monday: 1,
  t: 2, tu: 2, tue: 2, tues: 2, tuesday: 2,
  w: 3, we: 3, wed: 3, wednesday: 3,
  r: 4, th: 4, thu: 4, thur: 4, thurs: 4, thursday: 4,
  f: 5, fr: 5, fri: 5, friday: 5,
  s: 6, sa: 6, sat: 6, saturday: 6,
  u: 7, su: 7, sun: 7, sunday: 7,
};

// Accepts ["Mon","Wed"], "Mon, Wed", "MW", "TR", or numbers 1-7 (1 = Monday). Returns undefined if invalid.
export function parseDays(value) {
  if (value == null || value === "") return null;
  let tokens;
  if (Array.isArray(value)) tokens = value;
  else if (typeof value === "string" && /^[MTWRFSU]+$/.test(value.trim())) tokens = value.trim().split("");
  else if (typeof value === "string") tokens = value.split(/[\s,/;|]+/).filter(Boolean);
  else return undefined;
  const days = new Set();
  for (const token of tokens) {
    const day = typeof token === "number" ? token : DAY_TOKENS[String(token).trim().toLowerCase()];
    if (!Number.isInteger(day) || day < 1 || day > 7) return undefined;
    days.add(day);
  }
  return days.size ? [...days].sort() : null;
}

function to24(label) {
  return parseClock(label.replace(/\s+/g, ""));
}

// The catalog's day/start/end fields describe the primary meeting. Sections with more than one
// meeting pattern list the extra ones inside `location`, e.g.
// "490 Kravis Hall, Friday 2:00pm-3:30pm 490 Kravis Hall, Tuesday Thursday 10:50am-12:20pm 420 Kravis Hall".
const EXTRA_MEETING = /,\s*((?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*)+)\s*(\d{1,2}:\d{2}\s*[ap]m)\s*-\s*(\d{1,2}:\d{2}\s*[ap]m)\s*([^,]*)/gi;

function meetingsFor(row) {
  const raw = typeof row.location === "string" ? row.location : "";
  const firstExtra = raw.search(/,\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b[^,]*\d:\d{2}\s*[ap]m/i);
  const primaryLocation = (firstExtra >= 0 ? raw.slice(0, firstExtra) : raw).trim() || null;
  const meetings = [];
  const days = Array.isArray(row.days) ? row.days.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7) : [];
  if (days.length && Number.isFinite(row.start) && Number.isFinite(row.end)) {
    meetings.push({ days, start: row.start, end: row.end, location: primaryLocation });
  }
  if (firstExtra >= 0) {
    for (const match of raw.slice(firstExtra).matchAll(EXTRA_MEETING)) {
      const extraDays = match[1].trim().split(/\s+/).map((word) => DAY_WORDS[word.toLowerCase()]).filter(Boolean);
      const start = to24(match[2]);
      const end = to24(match[3]);
      if (!extraDays.length || start == null || end == null || end <= start) continue;
      const duplicate = meetings.some((m) => m.start === start && m.end === end && extraDays.every((d) => m.days.includes(d)));
      if (!duplicate) meetings.push({ days: extraDays, start, end, location: match[4].trim() || null });
    }
  }
  return { primaryLocation, meetings };
}

export function formatMeeting(meeting) {
  return {
    days: meeting.days.map((day) => DAY_SHORT[day]),
    start: minutesToClock(meeting.start),
    end: minutesToClock(meeting.end),
    location: meeting.location,
  };
}

// ---------- course catalog ----------

export function normCode(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
}

export function compactCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// "COMS W4111" -> "COMS4111": lets people type a code without the school letter.
function codeWithoutSchool(code) {
  const [dept, number = ""] = normCode(code).split(" ");
  return compactCode(dept + number.replace(/^[A-Z]+(?=\d)/, ""));
}

export function courseUrl(code, term) {
  const slug = normCode(code).toLowerCase().replace(/\s+/g, "-");
  return `${SITE_ORIGIN}/course/${encodeURIComponent(slug)}/?term=${encodeURIComponent(term)}`;
}

export function vergilUrl(term, callNumber) {
  const [year, season] = term.split("-");
  const index = SEASON_INDEX[season];
  return index && /^\d{4,6}$/.test(String(callNumber)) ? `https://vergil.columbia.edu/vergil/class/${year}${index}/${callNumber}` : null;
}

function normalizeSection(row) {
  const code = normCode(row.code);
  const { primaryLocation, meetings } = meetingsFor(row);
  const enrolled = Number.isFinite(row.enrolled) ? row.enrolled : null;
  const capacity = Number.isFinite(row.capacity) ? row.capacity : null;
  const hasSeatData = enrolled != null && capacity != null && capacity > 0;
  return {
    code,
    compact: compactCode(code),
    compactNoSchool: codeWithoutSchool(code),
    title: String(row.title || "").trim(),
    subtitle: row.subtitle ? String(row.subtitle).trim() : null,
    desc: typeof row.desc === "string" ? row.desc.trim() : "",
    dept: row.dept || null,
    deptCode: row.deptCode ? String(row.deptCode).toUpperCase() : code.split(" ")[0],
    instructor: row.instructor ? String(row.instructor).trim() : null,
    meetings,
    location: primaryLocation,
    method: row.method || null,
    points: Number.isFinite(row.points) ? row.points : null,
    pointsLabel: row.pointsLabel != null ? String(row.pointsLabel) : (Number.isFinite(row.points) ? String(row.points) : null),
    prereqs: Array.isArray(row.prereqs) ? row.prereqs.map((group) => (Array.isArray(group) ? group : [group]).map(String)) : [],
    callNumber: row.callNumber != null ? String(row.callNumber) : null,
    classId: row.classId || null,
    section: String(row.classId || "").split("-")[2] || null,
    enrolled,
    capacity,
    openSeats: hasSeatData ? Math.max(0, capacity - enrolled) : null,
    isFull: hasSeatData ? enrolled >= capacity : null,
    enrollSeries: Array.isArray(row.enrollSeries) ? row.enrollSeries.filter((p) => Array.isArray(p) && p.length >= 2) : [],
    enrollLastDate: row.enrollLastDate || null,
    openTo: Array.isArray(row.openTo) ? row.openTo.map(String) : [],
    type: row.type || null,
    link: row.link || null,
    haystack: {
      title: `${row.title || ""} ${row.subtitle || ""}`.toLowerCase(),
      code: code.toLowerCase(),
      instructor: String(row.instructor || "").toLowerCase(),
      dept: `${row.dept || ""} ${row.deptCode || ""}`.toLowerCase(),
      desc: String(row.desc || "").toLowerCase(),
    },
  };
}

function buildIndex(term, rows) {
  if (!Array.isArray(rows)) throw new Error(`Unexpected course file shape for ${term}`);
  const sections = rows.filter((row) => row && row.code).map(normalizeSection);
  const byCode = new Map();
  const byCall = new Map();
  let lastDate = null;
  for (const section of sections) {
    if (!byCode.has(section.code)) byCode.set(section.code, []);
    byCode.get(section.code).push(section);
    if (section.callNumber) byCall.set(section.callNumber, section);
    if (section.enrollLastDate && (!lastDate || section.enrollLastDate > lastDate)) lastDate = section.enrollLastDate;
  }
  return { term, sections, byCode, byCall, lastEnrollmentDate: lastDate };
}

export async function getTermIndex(term) {
  return loadData(`courses-${term}.json`, { transform: (rows) => buildIndex(term, rows), timeoutMs: 20000 });
}

export async function getReviews() {
  return loadData("culpa-reviews.json", { timeoutMs: 10000 });
}

// Finds the sections of one course code. Accepts "COMS W4111", "coms w4111", "COMSW4111" or "COMS 4111".
export function findCourse(index, code) {
  const exact = index.byCode.get(normCode(code));
  if (exact) return exact;
  const compact = compactCode(code);
  if (!compact) return null;
  for (const [key, sections] of index.byCode) {
    if (sections[0].compact === compact) return index.byCode.get(key);
  }
  const loose = [...index.byCode.values()].filter((sections) => sections[0].compactNoSchool === compact);
  return loose.length === 1 ? loose[0] : null;
}

export function similarCodes(index, code, limit = 5) {
  const compact = compactCode(code);
  const dept = normCode(code).split(" ")[0];
  const digits = compact.match(/\d+/)?.[0] || "";
  const out = [];
  for (const [key, sections] of index.byCode) {
    const s = sections[0];
    if ((digits && s.compact.includes(digits) && s.deptCode === dept) || s.compactNoSchool === compact || (digits.length >= 4 && s.compact.endsWith(digits))) out.push(key);
    if (out.length >= limit) break;
  }
  return out;
}

export function scoreSection(section, query) {
  const qCompact = compactCode(query);
  if (qCompact && section.callNumber === qCompact) return 1000;
  if (qCompact && (section.compact === qCompact || section.compactNoSchool === qCompact)) return 900;
  if (qCompact.length >= 4 && /\d/.test(qCompact) && (section.compact.startsWith(qCompact) || section.compactNoSchool.startsWith(qCompact))) return 700;
  const tokens = query.toLowerCase().split(/[^a-z0-9&+#]+/).filter((token) => token.length >= 2 || /\d/.test(token));
  if (!tokens.length) return 0;
  const h = section.haystack;
  let score = 0;
  for (const token of tokens) {
    let best = 0;
    if (h.code.includes(token)) best = Math.max(best, 12);
    if (h.title.includes(token)) best = Math.max(best, new RegExp(`\\b${escapeRegExp(token)}`).test(h.title) ? 10 : 6);
    if (h.instructor.includes(token)) best = Math.max(best, 8);
    if (h.dept.includes(token)) best = Math.max(best, 5);
    if (!best && h.desc.includes(token)) best = 1;
    if (!best) return 0;
    score += best;
  }
  if (h.title.includes(query.toLowerCase().trim())) score += 15;
  return score;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function meetingsOverlap(a, b) {
  const overlaps = [];
  for (const m1 of a.meetings) {
    for (const m2 of b.meetings) {
      const days = m1.days.filter((day) => m2.days.includes(day));
      const start = Math.max(m1.start, m2.start);
      const end = Math.min(m1.end, m2.end);
      if (days.length && start < end) {
        overlaps.push({ days: days.map((day) => DAY_SHORT[day]), from: minutesToClock(start), to: minutesToClock(end), minutes: end - start });
      }
    }
  }
  return overlaps;
}

export function trimText(text, max) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return value.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}
