// Course search. Pure module (no browser APIs).
// Rule from the spec: an exact course-number match always comes first
// ("QMSS 5015" → QMSS GR5015), related courses are returned in a separate list.

const compact = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const words = (value) => String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

/** "QMSS GR5015" → { dept: "QMSS", prefix: "GR", number: "5015", suffix: "" } */
export function parseCourseCode(code) {
  const match = String(code || "").toUpperCase().trim().match(/^([A-Z]{2,5})\s+([A-Z]{0,2})(\d{4})([A-Z]?)$/);
  if (!match) return null;
  return { dept: match[1], prefix: match[2], number: match[3], suffix: match[4] };
}

/**
 * Reads a query as a course number when it looks like one.
 * Accepts "QMSS 5015", "qmss gr5015", "QMSS-GR-5015", "QMSS5015", "GR5015", "5015".
 */
export function parseCodeQuery(query) {
  const text = String(query || "").toUpperCase().replace(/[-_./]/g, " ").replace(/\s+/g, " ").trim();
  let match = text.match(/^([A-Z]{2,5}) ?([A-Z]{1,2})? ?(\d{4})([A-Z]?)$/);
  if (match) {
    // "QMSSGR5015" is ambiguous for the regex (QMSSG + R); handled by compact comparison in search().
    return { dept: match[1], prefix: match[2] || "", number: match[3], suffix: match[4] || "", compact: compact(text) };
  }
  match = text.match(/^([A-Z]{1,2})? ?(\d{4})([A-Z]?)$/);
  if (match) return { dept: "", prefix: match[1] || "", number: match[2], suffix: match[3] || "", compact: compact(text) };
  return null;
}

/**
 * Groups sections into courses (one entry per course code).
 * @param {import('./schema.js').Section[]} sections
 */
export function groupCourses(sections) {
  const byCode = new Map();
  for (const section of sections) {
    let course = byCode.get(section.code);
    if (!course) {
      const parsed = parseCourseCode(section.code);
      course = {
        code: section.code,
        compact: compact(section.code),
        parsed,
        title: section.title,
        dept: section.dept,
        deptCode: section.deptCode || parsed?.dept || null,
        desc: section.desc,
        sections: [],
        search: "",
      };
      byCode.set(section.code, course);
    }
    if (!course.title && section.title) course.title = section.title;
    if (!course.desc && section.desc) course.desc = section.desc;
    course.sections.push(section);
  }
  for (const course of byCode.values()) {
    course.instructors = [...new Set(course.sections.map((s) => s.instructor).filter(Boolean))];
    const points = [...new Set(course.sections.map((s) => s.points).filter((p) => p !== null))];
    course.points = points.length === 1 ? points[0] : null;
    course.pointsRange = points.length > 1 ? [Math.min(...points), Math.max(...points)] : null;
    course.titleWords = words(course.title);
    course.deptWords = words(`${course.dept || ""} ${course.deptCode || ""}`);
    course.instructorWords = words(course.instructors.join(" "));
    course.descWords = words(course.desc).slice(0, 1200);
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

function hasWord(haystack, term) {
  if (!haystack) return false;
  if (term.length > 3) return haystack.includes(term);
  return ` ${haystack} `.includes(` ${term} `);
}

function scoreText(course, phrase, terms) {
  let score = 0;
  let strong = false;
  const phraseCompact = compact(phrase);
  if (phraseCompact.length >= 3 && course.compact.includes(phraseCompact)) { score += 900; strong = true; }
  if (phrase && course.titleWords === phrase) { score += 700; strong = true; }
  else if (phrase && course.titleWords.includes(phrase)) { score += 140; strong = true; }
  if (phrase && course.descWords.includes(phrase)) score += 30;
  for (const term of terms) {
    if (hasWord(course.titleWords, term)) { score += 40; strong = true; }
    if (hasWord(course.deptWords, term)) { score += 22; strong = true; }
    if (hasWord(course.instructorWords, term)) { score += 26; strong = true; }
    if (hasWord(course.descWords, term)) score += 8;
  }
  return { score, strong };
}

/**
 * @returns {{ kind: "empty"|"code"|"text", exact: object[], related: object[] }}
 */
export function search(courses, query, { exactLimit = 20, relatedLimit = 12 } = {}) {
  const raw = String(query || "").trim();
  if (!raw) return { kind: "empty", exact: [], related: [] };
  const code = parseCodeQuery(raw);
  if (code) {
    const exact = courses.filter((course) => {
      if (course.compact === code.compact) return true;
      const p = course.parsed;
      if (!p || p.number !== code.number) return false;
      if (code.suffix && p.suffix !== code.suffix) return false;
      if (code.dept) {
        // "QMSSGR5015" parses as dept QMSSG + prefix R; compact equality above covers it.
        if (p.dept !== code.dept) return false;
        return !code.prefix || p.prefix === code.prefix;
      }
      return !code.prefix || p.prefix === code.prefix;
    });
    const exactCodes = new Set(exact.map((c) => c.code));
    const dept = code.dept || (exact[0]?.parsed?.dept ?? "");
    const target = Number(code.number);
    const related = dept
      ? courses
        .filter((c) => !exactCodes.has(c.code) && c.parsed?.dept === dept)
        .map((c) => ({ c, distance: Math.abs(Number(c.parsed.number) - target) }))
        .filter((item) => item.distance < 1000)
        .sort((a, b) => a.distance - b.distance || a.c.code.localeCompare(b.c.code))
        .slice(0, relatedLimit)
        .map((item) => item.c)
      : [];
    return { kind: "code", exact: exact.slice(0, exactLimit), related };
  }

  const phrase = words(raw);
  const terms = [...new Set(phrase.split(" ").filter((t) => t.length > 1))];
  const deptOnly = /^[A-Za-z]{2,5}$/.test(raw) ? raw.toUpperCase() : "";
  const ranked = [];
  for (const course of courses) {
    let { score, strong } = scoreText(course, phrase, terms);
    if (deptOnly && course.parsed?.dept === deptOnly) { score += 600; strong = true; }
    if (score > 0 && strong) ranked.push({ course, score });
  }
  ranked.sort((a, b) => b.score - a.score || a.course.code.localeCompare(b.course.code));
  // "Exact" for text queries: department code, course number fragment, or the full title.
  const exact = ranked.filter((r) => r.score >= 600).slice(0, exactLimit).map((r) => r.course);
  const exactCodes = new Set(exact.map((c) => c.code));
  const related = ranked.filter((r) => !exactCodes.has(r.course.code)).slice(0, relatedLimit).map((r) => r.course);
  return { kind: "text", exact, related };
}

/** Finds course-code-looking strings in free text (page titles, overlays). */
export function extractCodes(text, limit = 60) {
  const found = new Set();
  const pattern = /\b([A-Z]{2,5})[  ]?([A-Z]{1,2})?[  ]?(\d{4})([A-Z]?)\b/g;
  for (const match of String(text || "").matchAll(pattern)) {
    found.add(`${match[1]} ${match[2] || ""}${match[3]}${match[4] || ""}`);
    if (found.size >= limit) break;
  }
  return [...found];
}
