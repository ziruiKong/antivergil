// Runtime validation for course data fetched from antivergil.cc.
// Pure module (no browser APIs) so it runs under node:test.
// Anything missing or malformed becomes null and is shown as "Unknown" — never guessed.

const str = (value, max = 4000) => {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
};
const int = (value, min, max) => (Number.isInteger(value) && value >= min && value <= max ? value : null);
const num = (value, min, max) => (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null);

/**
 * @typedef {Object} Section
 * @property {string} code        e.g. "QMSS GR5015"
 * @property {string} classId     e.g. "G5015-20271-001"
 * @property {string|null} title
 * @property {string|null} desc
 * @property {string|null} dept
 * @property {string|null} deptCode
 * @property {string|null} instructor
 * @property {number[]} days      1 = Monday … 7 = Sunday; empty when unknown
 * @property {number|null} start  minutes after midnight
 * @property {number|null} end
 * @property {string|null} startLabel
 * @property {string|null} endLabel
 * @property {string|null} location
 * @property {string|null} method
 * @property {string|null} type
 * @property {number|null} points
 * @property {string|null} pointsLabel
 * @property {string|null} callNumber
 * @property {number|null} enrolled
 * @property {number|null} capacity
 * @property {string|null} enrollLastDate
 * @property {string|null} link
 */

/** @returns {Section|null} */
export function normalizeSection(raw) {
  if (!raw || typeof raw !== "object") return null;
  const code = str(raw.code, 64);
  const classId = str(raw.classId, 64);
  if (!code || !classId || !/^[\w.-]{1,64}$/.test(classId)) return null;
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort()
    : [];
  let start = int(raw.start, 0, 1440);
  let end = int(raw.end, 0, 1440);
  if (start === null || end === null || start >= end) { start = null; end = null; }
  const link = str(raw.link, 500);
  return {
    code: code.toUpperCase(),
    classId,
    title: str(raw.title, 300),
    desc: str(raw.desc, 4000),
    dept: str(raw.dept, 200),
    deptCode: str(raw.deptCode, 12),
    instructor: str(raw.instructor, 200),
    days: start === null ? [] : days,
    start,
    end,
    startLabel: start === null ? null : str(raw.startLabel, 16),
    endLabel: start === null ? null : str(raw.endLabel, 16),
    location: str(raw.location, 300),
    method: str(raw.method, 60),
    type: str(raw.type, 40),
    points: num(raw.points, 0, 30),
    pointsLabel: str(raw.pointsLabel, 20),
    callNumber: str(raw.callNumber, 20),
    enrolled: int(raw.enrolled, 0, 100000),
    capacity: int(raw.capacity, 1, 100000),
    enrollLastDate: str(raw.enrollLastDate, 20),
    link: link && /^https:\/\//.test(link) ? link : null,
  };
}

export function normalizeSections(list) {
  if (!Array.isArray(list)) throw new Error("Course data is not a list.");
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const section = normalizeSection(raw);
    if (!section) continue;
    const key = sectionKey(section);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(section);
  }
  return out;
}

/** Same key the server uses in validSections(): classId + ":" + normalized code. */
export function sectionKey({ classId, code }) {
  return String(classId) + ":" + String(code || "").trim().toUpperCase().replace(/\s+/g, " ");
}

/** Validates one stored plan entry (the server shape: { classId, code }). */
export function validPlanEntry(entry) {
  return Boolean(entry && typeof entry.classId === "string" && /^[\w.-]{1,64}$/.test(entry.classId)
    && typeof entry.code === "string" && entry.code.trim() && entry.code.length <= 64);
}
