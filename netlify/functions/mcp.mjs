import {
  DataNotFound, courseUrl, findCourse, formatMeeting, getCurrentTerm, getReviews, getSyncStatus,
  getTermIndex, listTerms, meetingsOverlap, normCode, normalizeTerm, parseClock, parseDays,
  publicDataUrl, scoreSection, similarCodes, termLabel, trimText, vergilUrl, getSemanticIndex,
} from "./lib/mcp-catalog.mjs";
import { search as semanticSearch } from "../../semantic-search.mjs";

// Public, read-only MCP server (Streamable HTTP, stateless, JSON responses) over the static course
// data that antivergil.cc publishes. It never reads the database or anything user-specific.
export const config = { path: "/api/mcp" };

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const LATEST_PROTOCOL = SUPPORTED_PROTOCOLS[0];
const MAX_BODY_BYTES = 256 * 1024;
const MAX_BATCH = 20;
const SERVER_INFO = { name: "antivergil", version: "1.0.0" };
const INSTRUCTIONS = "Read-only Columbia University course data from antivergil.cc. Use search_courses to find courses by code or keyword, "
  + "find_courses_by_topic to find them by meaning (a topic or goal in plain words), "
  + "get_course for full section details, get_seat_status for current seats, get_course_reviews for CULPA student opinions, "
  + "and find_schedule_conflicts to check call numbers against each other. Term defaults to the current registration term. "
  + "Seat counts are periodic snapshots, not live registration: cite dataThrough and link the course URL.";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Max-Age": "86400",
};

class ToolInputError extends Error {}

// ---------- shared helpers ----------

async function resolveTerm(value) {
  if (value == null || value === "") return getCurrentTerm();
  const term = normalizeTerm(value);
  if (!term) throw new ToolInputError(`Unrecognized term "${value}". Use a form like "2027-Spring" (see list_terms).`);
  return term;
}

async function loadTerm(term) {
  try {
    return await getTermIndex(term);
  } catch (error) {
    if (error instanceof DataNotFound) throw new ToolInputError(`No course data for ${term}. Call list_terms for available terms.`);
    console.error("mcp course data load failed", term, error);
    throw new ToolInputError(`Course data for ${term} is unavailable right now. Try again shortly.`);
  }
}

// Every result carries `source` and `dataThrough` so clients can cite freshness.
async function freshness(term, index) {
  const status = await getSyncStatus();
  const live = status && normalizeTerm(status.term) === term;
  return {
    source: `${publicDataUrl(`courses-${term}.json`)} (${live && status.source ? status.source : "Columbia Directory of Classes snapshot"}, via antivergil.cc)`,
    dataThrough: (live && status.dataThrough) || index?.lastEnrollmentDate || null,
    ...(live ? { lastSuccessfulSyncAt: status.lastSuccessfulSyncAt || null } : {}),
  };
}

function seats(section) {
  return { enrolled: section.enrolled, capacity: section.capacity, openSeats: section.openSeats, isFull: section.isFull };
}

function sectionSummary(section) {
  return {
    callNumber: section.callNumber,
    section: section.section,
    instructor: section.instructor,
    type: section.type,
    meetings: section.meetings.map(formatMeeting),
    ...(section.meetings.length ? {} : { time: "TBA / arranged", location: section.location }),
    method: section.method,
    ...seats(section),
  };
}

function coursePoints(sections) {
  const labels = [...new Set(sections.map((s) => s.pointsLabel).filter(Boolean))];
  return labels.length === 1 ? labels[0] : labels.join(" / ") || null;
}

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

function stringArg(args, name, { required = false, max = 200 } = {}) {
  const value = args[name];
  if (value == null || value === "") {
    if (required) throw new ToolInputError(`"${name}" is required.`);
    return null;
  }
  if (typeof value !== "string" && typeof value !== "number") throw new ToolInputError(`"${name}" must be a string.`);
  const text = String(value).trim();
  if (required && !text) throw new ToolInputError(`"${name}" is required.`);
  if (text.length > max) throw new ToolInputError(`"${name}" is too long (max ${max} characters).`);
  return text || null;
}

function numberArg(args, name, { min = -Infinity, max = Infinity, integer = false } = {}) {
  const value = args[name];
  if (value == null || value === "") return null;
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
    throw new ToolInputError(`"${name}" must be ${integer ? "an integer" : "a number"} between ${min} and ${max}.`);
  }
  return number;
}

function clockArg(args, name) {
  const minutes = parseClock(args[name]);
  if (minutes === undefined) throw new ToolInputError(`"${name}" must be a time like "10:00" or "14:30".`);
  return minutes;
}

function daysArg(args, name) {
  const days = parseDays(args[name]);
  if (days === undefined) throw new ToolInputError(`"${name}" must be a list of weekdays like ["Mon", "Wed"].`);
  return days;
}

function booleanArg(args, name) {
  const value = args[name];
  if (value == null) return false;
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "false") return value === "true";
  throw new ToolInputError(`"${name}" must be true or false.`);
}

// ---------- tools ----------

const TERM_PROP = { type: "string", description: "Term such as \"2027-Spring\" or \"Fall 2026\". Defaults to the current registration term." };
const DAYS_ENUM = { type: "string", enum: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] };

const TOOLS = [
  {
    name: "list_terms",
    title: "List terms",
    description: "List the terms that have Columbia course data on antivergil.cc, newest first, and which one is the current registration term.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: listTermsTool,
  },
  {
    name: "search_courses",
    title: "Search courses",
    description: "Search Columbia courses by code (e.g. \"COMS W4111\", \"COMS 4111\"), call number, or keywords in title, instructor, department, or description. "
      + "Results are grouped by course with matching sections, meeting times, and seats. Filters apply per section.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Course code, call number, or keywords (e.g. \"machine learning\", \"Gravano\")." },
        term: TERM_PROP,
        department: { type: "string", description: "Department code or name, e.g. \"COMS\" or \"Computer Science\"." },
        days: { type: "array", items: DAYS_ENUM, description: "Only sections that meet exclusively on these days, e.g. [\"Tue\", \"Thu\"]." },
        exclude_days: { type: "array", items: DAYS_ENUM, description: "Skip sections that meet on any of these days." },
        start_after: { type: "string", description: "Only sections whose meetings all start at or after this time (24h \"HH:MM\")." },
        end_before: { type: "string", description: "Only sections whose meetings all end at or before this time (24h \"HH:MM\")." },
        min_points: { type: "number", minimum: 0, description: "Minimum points (credits)." },
        max_points: { type: "number", minimum: 0, description: "Maximum points (credits)." },
        open_only: { type: "boolean", description: "Only sections with open seats in the latest snapshot." },
        limit: { type: "integer", minimum: 1, maximum: 25, default: 10, description: "Maximum courses to return (default 10, max 25)." },
      },
      required: ["query"],
      additionalProperties: false,
    },
    run: searchCoursesTool,
  },
  {
    name: "get_course",
    title: "Get course details",
    description: "Full details for one course in a term: description, prerequisites, who it is open to, every section with times, rooms, seats, "
      + "Directory of Classes links, and the recent enrollment trend.",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string", description: "Course code, e.g. \"COMS W4111\"." }, term: TERM_PROP },
      required: ["code"],
      additionalProperties: false,
    },
    run: getCourseTool,
  },
  {
    name: "get_seat_status",
    title: "Get seat status",
    description: "Seats for one section (by call number) or every section of a course (by code), with how fresh the enrollment snapshot is.",
    inputSchema: {
      type: "object",
      properties: {
        call_number: { type: "string", description: "Section call number, e.g. \"12367\"." },
        code: { type: "string", description: "Course code, used when no call number is given." },
        term: TERM_PROP,
      },
      additionalProperties: false,
    },
    run: getSeatStatusTool,
  },
  {
    name: "get_course_reviews",
    title: "Get CULPA reviews",
    description: "Student reviews from CULPA for a course, where antivergil.cc has them (coverage is limited to a subset of courses). "
      + "These are unverified student opinions, not official information.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Course code, e.g. \"COMS W3134\"." },
        professor: { type: "string", description: "Only reviews that mention this professor's name." },
        limit: { type: "integer", minimum: 1, maximum: 10, default: 5, description: "Maximum reviews to return (default 5, max 10)." },
      },
      required: ["code"],
      additionalProperties: false,
    },
    run: getCourseReviewsTool,
  },
  {
    name: "find_courses_by_topic",
    title: "Find courses by topic",
    description: "Find courses by meaning rather than exact words: ranks Columbia courses offered in the last three years by how close their "
      + "catalog title and description are to a plain-language topic or goal (e.g. \"causal inference for policy research\", \"how markets price risk\"). "
      + "English works best; common Chinese course-topic words are translated. Follow up with get_course for sections and seats.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "The topic or goal, in words." },
        department: { type: "string", description: "Optional department code, e.g. \"STAT\"." },
        term: TERM_PROP,
        limit: { type: "integer", minimum: 1, maximum: 20, default: 8, description: "Maximum courses (default 8, max 20)." },
      },
      required: ["query"],
      additionalProperties: false,
    },
    run: findCoursesByTopicTool,
  },
  {
    name: "find_schedule_conflicts",
    title: "Find schedule conflicts",
    description: "Check a set of sections (by call number) for overlapping meeting times and total their points.",
    inputSchema: {
      type: "object",
      properties: {
        call_numbers: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 20, description: "Section call numbers, e.g. [\"12367\", \"10234\"]." },
        term: TERM_PROP,
      },
      required: ["call_numbers"],
      additionalProperties: false,
    },
    run: findScheduleConflictsTool,
  },
];

const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

async function findCoursesByTopicTool(args = {}) {
  const query = trimText(String(args.query || ""), 300);
  if (!query.trim()) throw new ToolInputError("query is required.");
  const department = /^[A-Za-z]{2,5}$/.test(String(args.department || "")) ? String(args.department).toUpperCase() : "";
  const limit = Math.max(1, Math.min(20, Number.parseInt(args.limit, 10) || 8));
  const term = args.term ? normalizeTerm(args.term) : await getCurrentTerm();
  if (!term) throw new ToolInputError("Unknown term.");
  const [index, termIndex] = await Promise.all([getSemanticIndex(), getTermIndex(term).catch(() => null)]);
  const found = semanticSearch(index, query, { limit, dept: department });
  return {
    query,
    interpretedAs: found.text,
    term,
    method: "Course embeddings (LSA over catalog titles and descriptions); score is cosine similarity plus a small bonus for title words. Courses offered in the last three years.",
    results: found.results.map((item) => {
      const course = termIndex ? findCourse(termIndex, item.code) : null;
      return {
        code: item.code,
        title: item.title,
        department: item.dept,
        score: item.score,
        lastOffered: item.latestTerm,
        offeredInTerm: Boolean(course),
        url: courseUrl(item.code, course ? term : item.latestTerm),
      };
    }),
    ...(found.used.length ? {} : { note: "No query word is in the course vocabulary; rephrase with English topic words." }),
  };
}

async function listTermsTool() {
  const [terms, status, current] = await Promise.all([listTerms(), getSyncStatus(), getCurrentTerm()]);
  const available = terms.filter((t) => t.hasCourseData !== false);
  return {
    currentTerm: current,
    terms: available.map((t) => ({ term: t.term, label: termLabel(t.term), isCurrent: t.term === current, ...(t.hasCourseData === null ? { hasCourseData: "unknown" } : {}) })),
    termsWithoutCourseData: terms.filter((t) => t.hasCourseData === false).map((t) => t.term),
    source: `${publicDataUrl("semesters.json")} (via antivergil.cc)`,
    dataThrough: status?.dataThrough || null,
    lastSuccessfulSyncAt: status?.lastSuccessfulSyncAt || null,
  };
}

async function searchCoursesTool(args) {
  const query = stringArg(args, "query", { required: true });
  const term = await resolveTerm(args.term);
  const department = stringArg(args, "department");
  const onlyDays = daysArg(args, "days");
  const excludeDays = daysArg(args, "exclude_days");
  const startAfter = clockArg(args, "start_after");
  const endBefore = clockArg(args, "end_before");
  const minPoints = numberArg(args, "min_points", { min: 0, max: 30 });
  const maxPoints = numberArg(args, "max_points", { min: 0, max: 30 });
  const openOnly = booleanArg(args, "open_only");
  const limit = numberArg(args, "limit", { min: 1, max: 25, integer: true }) ?? 10;
  const index = await loadTerm(term);

  const deptQuery = department?.toLowerCase();
  const sectionPasses = (s) => {
    if (deptQuery && s.deptCode.toLowerCase() !== deptQuery && !String(s.dept || "").toLowerCase().includes(deptQuery)) return false;
    if (minPoints != null && !(s.points >= minPoints)) return false;
    if (maxPoints != null && !(s.points <= maxPoints)) return false;
    if (openOnly && !(s.openSeats > 0)) return false;
    const timed = onlyDays || excludeDays || startAfter != null || endBefore != null;
    if (timed && !s.meetings.length) return false;
    for (const m of s.meetings) {
      if (onlyDays && !m.days.every((d) => onlyDays.includes(d))) return false;
      if (excludeDays && m.days.some((d) => excludeDays.includes(d))) return false;
      if (startAfter != null && m.start < startAfter) return false;
      if (endBefore != null && m.end > endBefore) return false;
    }
    return true;
  };

  const groups = new Map();
  for (const s of index.sections) {
    const score = scoreSection(s, query);
    if (!score || !sectionPasses(s)) continue;
    const group = groups.get(s.code) || { score: 0, sections: [] };
    group.score = Math.max(group.score, score);
    group.sections.push(s);
    groups.set(s.code, group);
  }
  const ranked = [...groups.entries()].sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]));
  const SECTION_CAP = 5;
  const courses = ranked.slice(0, limit).map(([code, { sections }]) => {
    const all = index.byCode.get(code);
    return {
      code,
      title: sections[0].title,
      department: sections[0].dept,
      points: coursePoints(sections),
      instructors: uniq(sections.map((s) => s.instructor)).slice(0, 8),
      description: trimText(sections.find((s) => s.desc)?.desc, 200) || null,
      matchingSections: sections.length,
      totalSections: all.length,
      sections: sections.slice(0, SECTION_CAP).map(sectionSummary),
      url: courseUrl(code, term),
    };
  });
  return {
    term,
    query,
    totalMatches: ranked.length,
    returned: courses.length,
    ...(ranked.length > courses.length ? { note: "More courses matched; narrow the query or raise limit (max 25)." } : {}),
    courses,
    ...(await freshness(term, index)),
  };
}

function enrollmentTrend(sections, points = 10) {
  const totals = new Map();
  for (const s of sections) for (const [date, count] of s.enrollSeries) {
    if (Number.isFinite(count)) totals.set(date, (totals.get(date) || 0) + count);
  }
  return [...totals.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-points).map(([date, enrolled]) => ({ date, enrolled }));
}

async function courseOrError(index, code, term) {
  const sections = findCourse(index, code);
  if (sections) return sections;
  const suggestions = similarCodes(index, code);
  throw new ToolInputError(`No course "${normCode(code)}" in ${term}.${suggestions.length ? ` Similar codes: ${suggestions.join(", ")}.` : " Try search_courses."}`);
}

async function getCourseTool(args) {
  const code = stringArg(args, "code", { required: true, max: 40 });
  const term = await resolveTerm(args.term);
  const index = await loadTerm(term);
  const sections = await courseOrError(index, code, term);
  const SECTION_CAP = 30;
  const first = sections[0];
  const prereqs = sections.find((s) => s.prereqs.length)?.prereqs || [];
  const openTo = uniq(sections.flatMap((s) => s.openTo));
  return {
    term,
    code: first.code,
    title: first.title,
    department: first.dept,
    points: coursePoints(sections),
    description: trimText(sections.find((s) => s.desc)?.desc, 400) || null,
    prerequisites: prereqs.length ? {
      groups: prereqs,
      summary: prereqs.map((g) => (g.length > 1 ? `(${g.join(" or ")})` : g[0])).join(" and "),
    } : null,
    openTo: openTo.length ? openTo : null,
    instructors: uniq(sections.map((s) => s.instructor)),
    totals: {
      sections: sections.length,
      enrolled: sections.reduce((sum, s) => sum + (s.enrolled || 0), 0),
      capacity: sections.reduce((sum, s) => sum + (s.capacity || 0), 0),
      openSeats: sections.reduce((sum, s) => sum + (s.openSeats || 0), 0),
    },
    sections: sections.slice(0, SECTION_CAP).map((s) => ({
      ...sectionSummary(s),
      ...(s.subtitle && s.subtitle !== first.title ? { subtitle: s.subtitle } : {}),
      points: s.pointsLabel,
      ...(s.openTo.length && s.openTo.length !== openTo.length ? { openTo: s.openTo } : {}),
      directoryOfClassesUrl: s.link,
      vergilUrl: vergilUrl(term, s.callNumber),
    })),
    ...(sections.length > SECTION_CAP ? { note: `Showing ${SECTION_CAP} of ${sections.length} sections.` } : {}),
    enrollmentTrend: enrollmentTrend(sections),
    url: courseUrl(first.code, term),
    ...(await freshness(term, index)),
  };
}

async function getSeatStatusTool(args) {
  const callNumber = stringArg(args, "call_number", { max: 12 });
  const code = stringArg(args, "code", { max: 40 });
  if (!callNumber && !code) throw new ToolInputError("Provide call_number or code.");
  const term = await resolveTerm(args.term);
  const index = await loadTerm(term);
  let sections;
  if (callNumber) {
    const section = index.byCall.get(callNumber.replace(/\D/g, ""));
    if (!section) throw new ToolInputError(`No section with call number ${callNumber} in ${term}.`);
    sections = [section];
  } else {
    sections = await courseOrError(index, code, term);
  }
  const fresh = await freshness(term, index);
  const status = await getSyncStatus();
  return {
    term,
    code: sections[0].code,
    title: sections[0].title,
    sections: sections.slice(0, 30).map((s) => ({
      callNumber: s.callNumber,
      section: s.section,
      instructor: s.instructor,
      ...seats(s),
      asOf: s.enrollLastDate,
      ...(callNumber ? { recentEnrollment: s.enrollSeries.slice(-10).map(([date, enrolled]) => ({ date, enrolled })) } : {}),
    })),
    ...(sections.length > 30 ? { note: `Showing 30 of ${sections.length} sections.` } : {}),
    url: courseUrl(sections[0].code, term),
    ...fresh,
    ...(normalizeTerm(status?.term) === term ? { snapshotUpdatedAt: status.snapshotUpdatedAt || null, syncIntervalMinutes: status.intervalMinutes || null } : {}),
    caveat: "Snapshot of the Columbia Directory of Classes, not live SSOL/Vergil registration. Confirm in Vergil before registering.",
  };
}

async function getCourseReviewsTool(args) {
  const code = normCode(stringArg(args, "code", { required: true, max: 40 }));
  const professor = stringArg(args, "professor", { max: 80 })?.toLowerCase();
  const limit = numberArg(args, "limit", { min: 1, max: 10, integer: true }) ?? 5;
  let data;
  try {
    data = await getReviews();
  } catch (error) {
    console.error("mcp reviews load failed", error);
    throw new ToolInputError("CULPA review data is unavailable right now. Try again shortly.");
  }
  const courses = data?.courses && typeof data.courses === "object" ? data.courses : {};
  const compact = code.replace(/[^A-Z0-9]/g, "");
  const entry = courses[code] || Object.values(courses).find((c) => String(c?.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === compact);
  const base = {
    code,
    disclaimer: "Student opinions from CULPA (culpa.info). Unverified and often years old; not official Columbia or Antivergil information.",
    source: `${publicDataUrl("culpa-reviews.json")} (CULPA, via antivergil.cc)`,
    dataThrough: data?.updatedAt ? String(data.updatedAt).slice(0, 10) : null,
  };
  if (!entry) {
    return { ...base, found: false, message: `antivergil.cc has no CULPA reviews indexed for ${code}. Coverage is limited to ${Object.keys(courses).length} courses.` };
  }
  const all = Array.isArray(entry.reviews) ? entry.reviews : [];
  const filtered = professor ? all.filter((r) => String(r.professor || "").toLowerCase().includes(professor) || String(r.content || "").toLowerCase().includes(professor)) : all;
  const ratings = all.map((r) => r.rating).filter(Number.isFinite);
  const sorted = [...filtered].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return {
    ...base,
    found: true,
    courseName: entry.courseName || null,
    reviewCount: entry.reviewCount ?? all.length,
    averageRating: Number.isFinite(entry.averageRating) ? entry.averageRating
      : (ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null),
    ratingScale: "1-5",
    professors: uniq(all.map((r) => r.professor)).slice(0, 15),
    matchingReviews: filtered.length,
    reviews: sorted.slice(0, limit).map((r) => ({
      date: r.date ? String(r.date).slice(0, 10) : null,
      professor: r.professor || null,
      rating: Number.isFinite(r.rating) ? r.rating : null,
      review: trimText(r.content, 600),
      workload: r.workload ? trimText(r.workload, 250) : null,
      agree: r.agreeCount ?? null,
      disagree: r.disagreeCount ?? null,
    })),
    culpaUrl: entry.courseId ? `https://culpa.info/course/${encodeURIComponent(entry.courseId)}` : null,
  };
}

async function findScheduleConflictsTool(args) {
  const raw = args.call_numbers;
  if (!Array.isArray(raw) || !raw.length) throw new ToolInputError('"call_numbers" must be a non-empty array of call numbers.');
  if (raw.length > 20) throw new ToolInputError('"call_numbers" accepts at most 20 entries.');
  const callNumbers = [...new Set(raw.map((value) => String(value ?? "").replace(/\D/g, "")).filter(Boolean))];
  if (!callNumbers.length) throw new ToolInputError('"call_numbers" must contain numeric call numbers.');
  const term = await resolveTerm(args.term);
  const index = await loadTerm(term);
  const found = [];
  const notFound = [];
  for (const callNumber of callNumbers) {
    const section = index.byCall.get(callNumber);
    if (section) found.push(section);
    else notFound.push(callNumber);
  }
  const conflicts = [];
  for (let i = 0; i < found.length; i += 1) {
    for (let j = i + 1; j < found.length; j += 1) {
      const overlaps = meetingsOverlap(found[i], found[j]);
      if (overlaps.length) conflicts.push({ a: { callNumber: found[i].callNumber, code: found[i].code }, b: { callNumber: found[j].callNumber, code: found[j].code }, overlaps });
    }
  }
  const codeCounts = new Map();
  for (const s of found) codeCounts.set(s.code, (codeCounts.get(s.code) || 0) + 1);
  const variable = found.filter((s) => s.pointsLabel && !/^\d+(\.\d+)?$/.test(s.pointsLabel));
  return {
    term,
    sections: found.map((s) => ({
      callNumber: s.callNumber,
      code: s.code,
      title: s.title,
      section: s.section,
      type: s.type,
      points: s.pointsLabel,
      meetings: s.meetings.map(formatMeeting),
      ...(s.meetings.length ? {} : { time: "TBA / arranged" }),
      ...seats(s),
    })),
    notFound,
    hasConflicts: conflicts.length > 0,
    conflicts,
    unscheduled: found.filter((s) => !s.meetings.length).map((s) => s.callNumber),
    sameCourseTwice: [...codeCounts].filter(([, count]) => count > 1).map(([c]) => c),
    totalPoints: found.reduce((sum, s) => sum + (s.points || 0), 0),
    ...(variable.length ? { pointsNote: `Variable-point sections counted at their catalog value: ${variable.map((s) => `${s.code} (${s.pointsLabel})`).join(", ")}.` } : {}),
    ...(await freshness(term, index)),
  };
}

// ---------- JSON-RPC ----------

function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) } };
}

function validId(id) {
  return typeof id === "string" || (typeof id === "number" && Number.isFinite(id));
}

function publicTool({ run, ...tool }) {
  return { ...tool, annotations: { title: tool.title, readOnlyHint: true, openWorldHint: false } };
}

async function callTool(params) {
  if (!params || typeof params !== "object" || typeof params.name !== "string") return { error: [-32602, "tools/call requires params.name."] };
  const tool = TOOL_MAP.get(params.name);
  if (!tool) return { error: [-32602, `Unknown tool: ${params.name}`] };
  const args = params.arguments ?? {};
  if (typeof args !== "object" || Array.isArray(args)) return { error: [-32602, "params.arguments must be an object."] };
  try {
    const result = await tool.run(args);
    return { result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result, isError: false } };
  } catch (error) {
    const message = error instanceof ToolInputError ? error.message : "The tool failed unexpectedly. Try again shortly.";
    if (!(error instanceof ToolInputError)) console.error("mcp tool failed", params.name, error);
    return { result: { content: [{ type: "text", text: message }], isError: true } };
  }
}

// Returns a JSON-RPC response object, or null for notifications and client responses.
async function handleMessage(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return rpcError(null, -32600, "Invalid Request");
  const hasId = "id" in message && message.id !== undefined;
  if (message.jsonrpc !== "2.0") return rpcError(hasId && validId(message.id) ? message.id : null, -32600, "Invalid Request: jsonrpc must be \"2.0\".");
  if (typeof message.method !== "string") {
    if (hasId && ("result" in message || "error" in message)) return null; // a response from the client; nothing to do
    return rpcError(hasId && validId(message.id) ? message.id : null, -32600, "Invalid Request: method is required.");
  }
  if (!hasId) return null; // notification (notifications/initialized, notifications/cancelled, ...)
  if (!validId(message.id)) return rpcError(null, -32600, "Invalid Request: id must be a string or number.");
  const { id, method } = message;
  const params = message.params;
  if (params !== undefined && (params === null || typeof params !== "object")) return rpcError(id, -32602, "Invalid params.");

  switch (method) {
    case "initialize": {
      const requested = params?.protocolVersion;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: SUPPORTED_PROTOCOLS.includes(requested) ? requested : LATEST_PROTOCOL,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS.map(publicTool) } };
    case "tools/call": {
      const outcome = await callTool(params);
      return outcome.error ? rpcError(id, ...outcome.error) : { jsonrpc: "2.0", id, result: outcome.result };
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

export default async function mcp(request) {
  const headers = { ...CORS_HEADERS, "Cache-Control": "no-store" };
  const send = (body, status = 200) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") {
    return Response.json(rpcError(null, -32000, "Method not allowed. This MCP server accepts JSON-RPC over POST only (no SSE stream)."),
      { status: 405, headers: { ...headers, Allow: "POST, OPTIONS" } });
  }
  const version = request.headers.get("mcp-protocol-version");
  if (version && !SUPPORTED_PROTOCOLS.includes(version)) {
    return send(rpcError(null, -32600, `Unsupported MCP-Protocol-Version: ${version}. Supported: ${SUPPORTED_PROTOCOLS.join(", ")}.`), 400);
  }

  let payload;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return send(rpcError(null, -32600, "Request body too large."), 413);
    payload = JSON.parse(text);
  } catch {
    return send(rpcError(null, -32700, "Parse error"), 400);
  }

  if (Array.isArray(payload)) {
    if (!payload.length) return send(rpcError(null, -32600, "Invalid Request: empty batch."), 400);
    if (payload.length > MAX_BATCH) return send(rpcError(null, -32600, `Invalid Request: batch is limited to ${MAX_BATCH} messages.`), 400);
    const responses = (await Promise.all(payload.map(handleMessage))).filter(Boolean);
    return responses.length ? send(responses) : new Response(null, { status: 202, headers });
  }
  const response = await handleMessage(payload);
  return response ? send(response) : new Response(null, { status: 202, headers });
}

