"use strict";
// Orb weather preview (?orb-weather=rain …, ?orb-weather=off to stop): saved before routing rewrites the URL.
try {
  const orbWeather = new URLSearchParams(location.search).get("orb-weather");
  if (orbWeather === "off") sessionStorage.removeItem("antivergil-orb-weather-preview");
  else if (orbWeather) sessionStorage.setItem("antivergil-orb-weather-preview", orbWeather.toLowerCase());
} catch {}

/* ============================================================
 * Columbia Course Planner — 前端逻辑（零依赖）
 * 数据来自 data/courses.js（window.COURSES）、data/semesters.js、
 * data/buildings.js。历史学期通过 fetch 直接拉取 GitHub 镜像（CORS 支持）。
 * ============================================================ */

const COURSES_2027 = window.COURSES_2027_SPRING || window.COURSES || [];
const COURSES_2026 = window.COURSES_2026_FALL || [];
const COURSES_2026_SPRING = window.COURSES_2026_SPRING || [];
const COLUMBIA_TERM_DATA = {
  "2027-Spring": COURSES_2027,
  "2026-Fall": COURSES_2026,
  "2026-Spring": COURSES_2026_SPRING,
};
const OXFORD_TERM_DATA = {};
let TERM_DATA = COLUMBIA_TERM_DATA;
const COURSES = COURSES_2027;
const COLUMBIA_SEMESTERS = window.SEMESTERS || [];
const OXFORD_SEMESTERS = window.OXFORD_SEMESTERS || [];
const OXFORD_DATA_VERSION = "20261127-oxford-1";
const OXFORD_CATALOG_SUMMARY = {
  semesterCount: OXFORD_SEMESTERS.length,
  sectionCount: OXFORD_SEMESTERS.reduce((total, semester) => total + (Number(semester.sectionCount) || 0), 0),
  asOf: OXFORD_SEMESTERS.find((semester) => semester.asOf)?.asOf || "",
};
let SEMESTERS = COLUMBIA_SEMESTERS;
const BUILDINGS = window.BUILDINGS || [];
const enrollHistoryCache = new Map();
const culpaReviewCache = new Map();
if (window.ENROLL_HISTORY && window.ENROLL_HISTORY.term) {
  enrollHistoryCache.set(window.ENROLL_HISTORY.term, window.ENROLL_HISTORY);
}
let enrollLoadChain = Promise.resolve();
const enrollHistoryLoading = new Set();
const MIRROR_BASE = "https://raw.githubusercontent.com/soid/columbia-catalog-data/master";
const CUSTOM_TERMS_KEY = "cu-custom-terms";
const TERM_STORAGE_KEY = "cu-selected-term";
const COURSE_RATINGS_KEY = "cu-course-ratings-v1";
const PENDING_COURSE_KEY = "cu-auth-pending-course";
const CONSENT_STORAGE_KEY = "antivergil-consent-v1";
const SCHOOL_STORAGE_KEY = "antivergil-selected-school";
let courseRatingCache = null;

function preferenceStorageAllowed() {
  try {
    const consent = JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY) || "null");
    return consent?.preferences !== false;
  } catch {
    return true;
  }
}

function readCourseRatings() {
  if (courseRatingCache) return courseRatingCache;
  try {
    const stored = JSON.parse(localStorage.getItem(COURSE_RATINGS_KEY) || "{}");
    courseRatingCache = stored && typeof stored === "object" ? stored : {};
  } catch {
    courseRatingCache = {};
  }
  return courseRatingCache;
}

function setCourseRating(code, value) {
  const key = normCode(code);
  if (!key) return;
  const ratings = { ...readCourseRatings() };
  if (value == null) delete ratings[key];
  else ratings[key] = { value: Math.max(1, Math.min(5, Number(value))), updatedAt: new Date().toISOString() };
  courseRatingCache = ratings;
  try { localStorage.setItem(COURSE_RATINGS_KEY, JSON.stringify(ratings)); } catch { /* ignore storage errors */ }
}

function readSavedTerm() {
  if (!preferenceStorageAllowed()) return null;
  try {
    return localStorage.getItem(`${TERM_STORAGE_KEY}:${state.school}`)
      || (state.school === "columbia" ? localStorage.getItem(TERM_STORAGE_KEY) : null);
  } catch { return null; }
}
function saveSelectedTerm(term) {
  if (!preferenceStorageAllowed()) {
    try { localStorage.removeItem(TERM_STORAGE_KEY); } catch { /* ignore */ }
    return;
  }
  try {
    localStorage.setItem(`${TERM_STORAGE_KEY}:${state.school}`, term);
    if (state.school === "columbia") localStorage.setItem(TERM_STORAGE_KEY, term);
  } catch { /* ignore */ }
}

const SCHOOL_INFO = {
  columbia: { label: "Columbia", short: "Columbia", logo: "/assets/columbia-crown.jpg" },
  miami: { label: "Miami Oxford", short: "Oxford", logo: "/assets/miami-logo.png" },
};

function schoolFromEmail(email) {
  const domain = String(email || "").trim().toLowerCase().split("@").at(-1);
  return domain === "miamioh.edu" || domain.endsWith(".miamioh.edu") ? "miami" : "columbia";
}

function studentSchool() {
  return schoolFromEmail(authUser?.email);
}

function scheduleTermKey(term = state.term) {
  return state.school === "miami" ? `oxford:${term}` : term;
}

function termWithoutSchoolPrefix(term) {
  return String(term || "").replace(/^oxford:/, "");
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const DAY_MINI = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FOCUS_LABEL = "GSAS × IEOR × Business";
const GSAS_CODES = new Set([
  "AHIS", "ANTH", "ASTR", "BIOL", "CHEM", "CLAS", "CLCV", "CLEN", "CLLN", "CLPH",
  "COMS", "CSER", "EAAS", "EALC", "EAST", "ECON", "EEEB", "EESC", "ENGL", "FREN",
  "GERM", "GREK", "HIST", "ITAL", "LATN", "LING", "MATH", "MESA", "MUSI", "PHAR",
  "PHIL", "PHYS", "POLS", "PORT", "PSYC", "QMSS", "RELI", "RUSS", "SOCI", "SPAN",
  "STAT", "SDEV", "AFAS", "AMST", "TIBT", "YIDD", "WGS",
  "ARAB", "HEBR", "PERS", "TURK", "URDU", "HIND", "TAML", "SWAH", "CHIN", "JAPN",
  "KORE", "SANS", "AHUM", "MDES", "CHNS", "JPNS", "KORN", "ASCE", "HSEA", "GRKM",
  "CPLS", "WMST", "HRTS", "NSBV", "COGS", "URBS", "EDUC", "NUTR", "RESI", "BINF", "NBHV",
]);
const BUSINESS_CODES = new Set(["FINC", "DROM", "ACCT", "BUEC"]);

function scopeOf(c) {
  const code = String(c.deptCode || "").toUpperCase();
  const name = c.dept || "";
  if (code === "IEOR") return "IEOR";
  if (BUSINESS_CODES.has(code)) return "Business";
  if (code === "BUSI") {
    return /business|mendelson/i.test(name) && !/professional|auditing|columbia college/i.test(name)
      ? "Business" : null;
  }
  if (GSAS_CODES.has(code)) return "GSAS";
  return null;
}

function isInScope(c) { return scopeOf(c) !== null; }

const state = {
  school: "columbia",
  courses: COURSES,
  term: "2027-Spring",
  schedule: [],            // 加入课表的 section 对象
  taken: [],               // 已修课程号
  completedCourses: [],    // 已修课程、成绩、学分与学期
  planBuckets: [[], [], [], [], [], [], [], []],  // 8 个学期
  planTarget: 0,
  planTemplate: "IEOR (sample)",
  browsePage: 0,
  pageSize: 48,
  filters: { scope: "all", dept: "all", level: "all", campus: "all", method: "all", day: "all", sort: "default" },
  recResult: [],
  recDept: "QMSS",
  recSort: "score",
  dailyDept: "all",
  searchQuery: "",
  searchDepartment: "all",
  searchInstructor: "",
  searchPage: 0,
  instructorName: "",
  instructorReturn: null,
  departmentCode: "",
  departmentReturn: null,
  departmentInstructorsExpanded: false,
  calendarView: window.matchMedia("(max-width: 700px)").matches ? "agenda" : "week",
  rankingsMode: "score",
  rankingsQuery: "",
  rankingsLimit: 100,
  calendarSelected: null,
  calendarMiniMonth: null,
  calendarQuery: "",
  calendarEvents: null,
  calendarHiddenSources: null,
  calendarTimeFormat: "24h",
  googleCalendarEvents: [],
  googleCalendarConnected: false,
  googleCalendarLoading: false,
  googleCalendarError: "",
  googleCalendarSyncedAt: null,
  modalCourse: null,
  courseReturnPath: null,
};

window.AntivergilSchool = {
  current: () => state.school,
  label: () => SCHOOL_INFO[state.school]?.label || "Columbia",
  term: () => state.term,
  scheduleTerm: () => scheduleTermKey(),
  catalogTerms: () => [...new Set(SEMESTERS.map((item) => item.term).filter(Boolean))].sort(),
  historicalTermCount: () => SEMESTERS.filter((item) => !item.custom && /^\d{4}-/.test(item.term || "")).length,
};

let instructorIndexCache = null;
let instructorIndexPromise = null;

function currentProfile() {
  return authUser && window.AntivergilProfile
    ? window.AntivergilProfile.read(authUser.email)
    : null;
}

function savedCourseSchedules() {
  return authUser ? window.AntivergilProfile?.readSchedules(authUser.email) || {} : {};
}

let academicCatalogCache = null;

function academicCatalogCourses() {
  if (academicCatalogCache) return academicCatalogCache;
  const unique = new Map();
  for (const rows of [...Object.values(TERM_DATA), state.courses]) {
    for (const course of Array.isArray(rows) ? rows : []) {
      const code = normCode(course?.code || "");
      if (!code || unique.has(code)) continue;
      const credits = Number(course.minPoints ?? course.points ?? course.section?.points ?? 3);
      unique.set(code, {
        code,
        title: String(course.title || "").trim(),
        credits: Number.isFinite(credits) && credits >= 0 && credits <= 12 ? credits : 3,
      });
    }
  }
  academicCatalogCache = [...unique.values()];
  return academicCatalogCache;
}

function lookupAcademicCourse(code) {
  const key = normCode(code);
  return academicCatalogCourses().find((course) => normCode(course.code) === key) || null;
}

function restoreAcademicRecord() {
  const record = authUser
    ? window.AntivergilProfile?.readAcademicRecord?.(authUser.email)
    : null;
  state.completedCourses = Array.isArray(record?.completedCourses) ? record.completedCourses : [];
  state.taken = [...new Set(state.completedCourses.map((course) => normCode(course.code)).filter(Boolean))];
}

async function saveAcademicRecord(courses) {
  if (!authUser?.email) throw new Error("Sign in to save your academic record.");
  const saved = window.AntivergilProfile?.saveAcademicRecord?.(authUser.email, courses);
  if (!saved) throw new Error("Your academic record could not be saved.");
  state.completedCourses = saved.completedCourses;
  state.taken = [...new Set(saved.completedCourses.map((course) => normCode(course.code)).filter(Boolean))];
  renderTaken();
  if (document.body.dataset.view === "planner") renderPlanner();
  let synced = false;
  if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profile) {
    try {
      await window.AntivergilScheduleCloud.profile(
        authUser,
        window.AntivergilProfile?.cloudPayload?.(saved.profile),
      );
      synced = true;
    } catch (error) {
      console.warn("Academic record was saved locally but could not sync.", error);
    }
  }
  return { ...saved, synced };
}

function restoreProfileSchedule() {
  const saved = savedCourseSchedules()[scheduleTermKey()];
  if (!Array.isArray(saved)) {
    state.schedule = [];
    return;
  }
  const key = (section) => String(section.classId) + ":" + normCode(section.code);
  const sections = new Map(state.courses.map((section) => [key(section), section]));
  const seen = new Set();
  state.schedule = saved.flatMap((item) => {
    if (!item) return [];
    const id = key(item);
    const section = sections.get(id);
    if (!section || seen.has(id)) return [];
    seen.add(id);
    return [section];
  });
}

let cloudScheduleStatus = "pending";
let cloudScheduleRevision = 0;
let cloudScheduleRefresh = null;
let cloudScheduleLastChecked = 0;

function showCloudScheduleStatus(status) {
  cloudScheduleStatus = status;
  if (!window.AntivergilScheduleCloud?.enabled) return;
  const messages = {
    pending: "Syncing calendar…",
    saved: "Calendar synced",
    signIn: "Sign in to sync your calendar",
    failed: "Calendar sync failed",
  };
  document.querySelectorAll("[data-cloud-schedule-status]").forEach((host) => {
    host.hidden = !authUser;
    host.dataset.state = status;
    host.textContent = messages[status];
    if (status === "signIn") {
      const link = document.createElement("a");
      link.href = `/login/?next=${encodeURIComponent(location.pathname + location.search)}`;
      link.textContent = "Reconnect";
      host.append(link);
    } else if (status === "failed") {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => refreshCloudSchedule({ force: true }));
      host.append(retry);
    }
    if (status === "saved" && host.closest("#calendar-sidebar") && legacyCalendarEvents().length) {
      const importButton = document.createElement("button");
      importButton.type = "button";
      importButton.textContent = "Import browser events";
      importButton.addEventListener("click", importLegacyCalendarEvents);
      host.append(importButton);
    }
  });
}

function applyCloudSchedules(user, { schedules, calendar }, revision, repaint, targetTermKey = scheduleTermKey()) {
  if (authUser?.sub !== user.sub || cloudScheduleRevision !== revision) return;
  const before = savedCourseSchedules()[targetTermKey] || [];
  window.AntivergilProfile.cacheSchedules(user.email, schedules);
  const coursesChanged = JSON.stringify(before) !== JSON.stringify(schedules[targetTermKey] || []);
  const calendarChanged = Array.isArray(calendar) && JSON.stringify(state.calendarEvents) !== JSON.stringify(calendar);
  if (calendarChanged) {
    state.calendarEvents = calendar;
    cacheCalendarEvents(calendar);
  }
  if (repaint && targetTermKey === scheduleTermKey() && (coursesChanged || calendarChanged)) {
    restoreProfileSchedule();
    renderCalendar();
    refreshMapPins();
    if (!$("#view-me").hidden) renderMyPage();
  }
  showCloudScheduleStatus("saved");
}

function refreshCloudSchedule({ force = false, repaint = true } = {}) {
  const cloud = window.AntivergilScheduleCloud;
  if (!cloud?.enabled || !authUser || (!force && document.hidden)) return;
  if (cloudScheduleRefresh) return cloudScheduleRefresh;
  if (!force && (cloudScheduleStatus === "signIn" || Date.now() - cloudScheduleLastChecked < 60000)) return;
  const user = authUser;
  const revision = cloudScheduleRevision;
  cloudScheduleLastChecked = Date.now();
  cloudScheduleRefresh = cloud.sync(user, savedCourseSchedules()).then(
      (schedules) => applyCloudSchedules(user, schedules, revision, repaint, scheduleTermKey()),
    (error) => {
      if (authUser?.sub === user.sub && cloudScheduleRevision === revision) {
        showCloudScheduleStatus(error.status === 401 ? "signIn" : "failed");
      }
    },
  ).finally(() => { cloudScheduleRefresh = null; });
  return cloudScheduleRefresh;
}

// Plaza lists the courses in your plans so you can follow their discussions.
window.AntivergilMyCourses = () => {
  const codes = new Set();
  for (const [term, sections] of Object.entries(savedCourseSchedules())) {
    if (term.startsWith("_") || !Array.isArray(sections)) continue;
    for (const section of sections) if (section?.code) codes.add(normCode(section.code));
  }
  return [...codes];
};

// Scholar reads this term's catalog to list real courses under each research field.
window.AntivergilCatalog = () => (state.school === "miami" ? null : { term: state.term, courses: state.courses, schedule: state.schedule });
window.AntivergilCourseActions = {
  open: (code) => openCourse(normCode(code)),
  add: (code) => aiAddCourse({ code }),
};

window.importCommunitySchedule = async ({term,sections}) => {
  const account = authUser;
  const previous = savedCourseSchedules()[term] || [];
  const merged = new Map(previous.map(section => [section.classId + ":" + normCode(section.code),section]));
  for (const section of sections) merged.set(section.classId + ":" + normCode(section.code), section);
  if (merged.size > 100) throw new Error("Calendar limit is 100 sections.");
  const next = [...merged.values()];
  const revision = ++cloudScheduleRevision;
  const schedules = await window.AntivergilScheduleCloud.update(account,term,previous,next);
  applyCloudSchedules(account,schedules,revision,true,term);
};

function persistProfileSchedule() {
  if (!authUser) return true;
  const cloud = window.AntivergilScheduleCloud;
  try {
    const activeTermKey = scheduleTermKey();
    const previous = savedCourseSchedules()[activeTermKey] || [];
    const saved = Boolean(window.AntivergilProfile?.saveSchedule(authUser.email, activeTermKey, state.schedule));
    if (saved && cloud?.enabled) {
      const user = authUser;
      const revision = ++cloudScheduleRevision;
      showCloudScheduleStatus("pending");
      cloud.update(user, activeTermKey, previous, state.schedule).then(
        (schedules) => applyCloudSchedules(user, schedules, revision, true, activeTermKey),
        (error) => {
          if (authUser?.sub === user.sub && cloudScheduleRevision === revision) {
            showCloudScheduleStatus(error.status === 401 ? "signIn" : "failed");
          }
        },
      );
    }
    return saved;
  } catch {
    return false;
  }
}

function profileAllowsCourse(code) {
  if (state.school === "miami") return true;
  const profile = currentProfile();
  return !profile || !window.AntivergilProfile || window.AntivergilProfile.canViewCourse(profile, code);
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normCode(s) {
  return String(s || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function daysLabel(days) {
  if (!days || !days.length) return "Time TBA";
  return days.map((d) => DAY_NAMES[d - 1]).join(" · ");
}

function timeLabel(min) {
  if (min == null) return "";
  const h24 = Math.floor(min / 60), m = min % 60;
  const ap = h24 < 12 ? "am" : "pm";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, "0")}${ap}`;
}

function meetingKey(s) {
  return `${(s.days || []).join("")}|${s.start}|${s.end}`;
}

function timeRangeLabel(start, end) {
  const s = timeLabel(start);
  const e = timeLabel(end);
  const sa = s.slice(-2);
  const ea = e.slice(-2);
  if (sa === ea && !s.startsWith("12")) return `${s.slice(0, -2)}–${e}`;
  return `${s}–${e}`;
}

function formatMeeting(s) {
  const days = (s.days || []).map((d) => DAY_MINI[d - 1]).join(" / ");
  if (s.start == null) return days ? `${days} · Time TBA` : "Time TBA";
  const time = timeRangeLabel(s.start, s.end);
  return days ? `${days} · ${time}` : `${time} · Day TBA`;
}

function meetingsOf(sections) {
  const seen = new Set();
  const out = [];
  for (const s of sections) {
    if (s.start == null && !(s.days || []).length) continue;
    const key = meetingKey(s);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(formatMeeting(s));
  }
  return out;
}

function meetingParts(section) {
  const days = (section.days || []).map((d) => DAY_MINI[d - 1]).join("/");
  return {
    days: days || "Day TBA",
    time: section.start != null ? timeRangeLabel(section.start, section.end) : "Time TBA",
  };
}

function cleanLocation(location) {
  if (!location) return "";
  let s = String(location).trim().split(",")[0];
  s = s.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b.*$/i, "").trim();
  s = s.replace(/\b\d{1,2}:\d{2}\s*(am|pm)?\b.*$/i, "").trim();
  s = s.replace(/\bTime TBA\b.*$/i, "").trim();
  return s || String(location).split(",")[0].trim();
}

function termShort(term) {
  const m = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/i);
  if (!m) return term || "";
  const season = { spring: "SP", summer: "SU", fall: "AU", winter: "WI" }[m[2].toLowerCase()];
  return `${season}${m[1]}`;
}

function termLabel(term) {
  const m = String(term || "").match(/^(\d{4})-(\w+)$/);
  if (!m) return term || "";
  return `${m[1]} ${m[2]}`;
}

function semesterStart(term) {
  const m = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
  if (!m) return null;
  if (state.school === "miami") {
    const md = { Spring: "01-18", Summer: "05-20", Fall: "08-24", Winter: "01-02" }[m[2]];
    return `${m[1]}-${md}`;
  }
  const knownStart = typeof CALENDAR_ACADEMIC_DATES !== "undefined"
    ? CALENDAR_ACADEMIC_DATES.find((event) =>
        event.date.startsWith(`${m[1]}-`) && /classes begin/i.test(event.title))
    : null;
  if (knownStart) return knownStart.date;
  const md = { Spring: "01-18", Summer: "05-27", Fall: "09-02" }[m[2]];
  return `${m[1]}-${md}`;
}

function calendarTermStartKey(term) {
  const year = String(term || "").match(/^(\d{4})-/)?.[1];
  if (!year) return null;
  if (state.school === "miami") return semesterStart(term);
  const academicStart = CALENDAR_ACADEMIC_DATES.find((event) =>
    event.date.startsWith(`${year}-`) && /classes begin/i.test(event.title));
  return academicStart?.date || semesterStart(term);
}

function defaultCalendarDateForTerm(term) {
  const startKey = calendarTermStartKey(term);
  if (!startKey) return new Date();
  const start = calendarFromKey(startKey);
  const end = calendarAddDays(start, 130);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today < start || today > end ? start : today;
}

function nthMondayOfMonth(year, month, nth) {
  const d = new Date(Date.UTC(year, month - 1, 1));
  const firstMon = 1 + ((8 - d.getUTCDay()) % 7);
  d.setUTCDate(firstMon + (nth - 1) * 7);
  return d.toISOString().slice(0, 10);
}

/** 可以 drop 课的最后一天（Course Drop Deadline，与 snapshot.mjs 一致）。 */
function termDropDeadline(term) {
  const m = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
  if (!m) return null;
  const year = Number(m[1]);
  if (m[2] === "Fall") return `${year}-10-20`;
  if (m[2] === "Winter") return `${year}-01-20`;
  if (m[2] === "Spring") {
    const start = year === 2021 ? `${year}-01-11` : addDaysStr(nthMondayOfMonth(year, 1, 3), 1);
    return addDaysStr(start, 35);
  }
  return null;
}

function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function pointAt(series, dateStr) {
  if (!series || !series.length) return null;
  const hit = series.find(([d]) => d >= dateStr);
  const p = hit || series[series.length - 1];
  return { d: p[0], e: p[1] };
}

/**
 * 退课率只使用开学后至 drop deadline 的数据：
 * - base 取开学前 14 天内的最高在册人数，避免把报名阶段增长算成退课；
 * - end 取 drop deadline 或当前最后一个有效点；
 * - 少于 10 人或样本不足时标记 lowSample，不用它做教师评价。
 */
function enrollAnalysis(course, term = state.term) {
  const series = [...(course.series || [])].sort(([a], [b]) => a.localeCompare(b));
  const startDate = semesterStart(term);
  if (!series.length || !startDate) return null;
  const deadline = termDropDeadline(term);
  const endBoundary = deadline || series.at(-1)[0];
  const postStart = series.filter(([date]) => date >= startDate && date <= endBoundary);
  const latest = { d: series.at(-1)[0], e: series.at(-1)[1] };
  if (!postStart.length) {
    const point = pointAt(series, startDate) || latest;
    return {
      start: point,
      week1: point,
      week2: point,
      end: latest,
      base: 0,
      drop: 0,
      rate: 0,
      ended: latest.e === 0,
      lowSample: true,
      hasPostStart: false,
      startDate,
      deadline,
      samplePoints: 0,
    };
  }
  const start = pointAt(postStart, startDate) || postStart[0];
  const week1 = pointAt(postStart, addDaysStr(startDate, 7)) || start;
  const week2 = pointAt(postStart, addDaysStr(startDate, 14)) || week1;
  const [endDate, endEnrollment] = postStart.at(-1);
  const end = { d: endDate, e: endEnrollment };
  const opening = postStart.filter(([date]) => date <= addDaysStr(startDate, 14));
  const base = Math.max(0, ...opening.map(([, enrolled]) => enrolled || 0));
  if (!base) {
    return {
      start,
      week1,
      week2,
      end,
      base: 0,
      drop: 0,
      rate: 0,
      ended: end.e === 0,
      lowSample: true,
      hasPostStart: true,
      startDate,
      deadline,
      samplePoints: postStart.length,
    };
  }
  const drop = base - end.e;
  const rate = drop / base;
  const ended = end.e === 0 || (base >= 20 && end.e < base * 0.15);
  return {
    start,
    week1,
    week2,
    end,
    base,
    drop,
    rate,
    ended,
    lowSample: base < 10 || postStart.length < 2,
    hasPostStart: true,
    startDate,
    deadline,
    complete: Boolean(deadline && end.d >= deadline),
    samplePoints: postStart.length,
  };
}

function difficultySignal(rate, ended = false) {
  if (ended) return { label: "Ended / module", tone: "info" };
  if (rate >= 0.25) return { label: "≥25% drop", tone: "high" };
  if (rate >= 0.12) return { label: "12–24% drop", tone: "mid" };
  if (rate >= 0.04) return { label: "4–11% drop", tone: "low" };
  return { label: "Stable / increasing", tone: "stable" };
}

function levelOf(code) {
  const m = String(code || "").match(/(\d{3,4})/);
  return m ? Number(m[1]) : 0;
}

function sectionTitle(s) {
  return s.code || "";
}

function displayInstructorName(value) {
  return String(value || "").split(/\s*;\s*/).map((entry) => {
    const parts = entry.split(",");
    if (parts.length < 2) return entry.trim();
    return `${parts.slice(1).join(",").trim()} ${parts[0].trim()}`.trim();
  }).filter(Boolean).join("; ");
}

/* ---------- 课程分组 ---------- */
function groupByCode(courses) {
  const map = new Map();
  for (const c of courses) {
    const k = normCode(c.code);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(c);
  }
  const list = [];
  const deadline = termDropDeadline(state.term);
  for (const [code, sections] of map) {
    const best = sections.find((s) => s.instructor && s.instructor !== "Staff")
      || sections.find((s) => s.instructorPrevious)
      || sections[0];
    const culpaMax = Math.max(...sections.map((s) => s.culpa || 0));
    const points = sections.map((s) => s.points).filter((p) => p != null);
    const capacityTotal = sections.reduce((a, s) => a + (s.capacity || 0), 0);
    const hasCapacity = sections.some((s) => s.capacity != null);
    const seriesMap = new Map();
    let enrolledTotal = 0;
    let enrollLastDate = null;
    for (const s of sections) {
      const pts = (s.enrollSeries || []).filter(([d]) => !deadline || d <= deadline);
      for (const p of pts) {
        seriesMap.set(p[0], (seriesMap.get(p[0]) || 0) + (p[1] || 0));
      }
      const last = pts[pts.length - 1];
      enrolledTotal += last ? (last[1] || 0) : (s.enrolled || 0);
      if (last && (!enrollLastDate || last[0] > enrollLastDate)) enrollLastDate = last[0];
    }
    const series = [...seriesMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    list.push({
      code,
      title: best.title,
      dept: best.dept,
      deptCode: best.deptCode,
      sections,
      culpa: culpaMax,
      level: levelOf(code),
      minPoints: points.length ? Math.min(...points) : null,
      campuses: [...new Set(sections.map((s) => s.campus).filter(Boolean))],
      enrolledTotal,
      capacityTotal,
      hasCapacity,
      series,
      enrollLastDate,
    });
  }
  return list;
}

/* 缓存“按课程号分组 + 搜索文本”，避免每次输入都重算整个目录 */
let groupedCache = null;
function getGrouped() {
  if (groupedCache && groupedCache.src === state.courses) return groupedCache.list;
  const visibleCourses = state.courses.filter((course) => profileAllowsCourse(course.code));
  const list = groupByCode(visibleCourses).map((c) => ({
    ...c,
    hay: [c.code, c.title, c.dept, c.deptCode,
      ...c.sections.map((s) => s.instructor || ""),
      ...c.sections.map((s) => s.instructorPrevious || ""),
      ...c.sections.map((s) => s.desc || "")].join(" ").toLowerCase(),
  }));
  groupedCache = { src: state.courses, list };
  return list;
}

function sectionLabel(section) {
  if (!section) return "";
  const id = section.classId || "";
  const last = id.split("-").pop();
  if (/^[A-Za-z0-9]{1,4}$/.test(last)) return last;
  return section.callNumber || id || "";
}

function withZeroBaseline(series) {
  if (!series || !series.length) return [];
  const first = series.findIndex((p) => p[1] > 0);
  if (first === -1) return series;
  const baselineDate = addDaysStr(series[first][0], -1);
  if (first > 0 && series[first - 1][0] === baselineDate) return series.slice(first - 1);
  return [[baselineDate, 0], ...series.slice(first)];
}

function sectionToCard(section) {
  const deadline = termDropDeadline(state.term);
  const clipped = deadline
    ? (section.enrollSeries || []).filter(([d]) => d <= deadline)
    : (section.enrollSeries || []);
  const lastPt = clipped[clipped.length - 1];
  return {
    code: normCode(section.code),
    title: section.title,
    dept: section.dept,
    deptCode: section.deptCode,
    sections: [section],
    culpa: section.culpa || 0,
    level: levelOf(section.code),
    minPoints: section.points,
    campuses: section.campus ? [section.campus] : [],
    enrolledTotal: lastPt ? lastPt[1] || 0 : (section.enrolled || 0),
    capacityTotal: section.capacity || 0,
    hasCapacity: section.capacity != null,
    series: withZeroBaseline(clipped),
    enrollLastDate: lastPt ? lastPt[0] : (section.enrollLastDate || null),
    section,
  };
}

let sectionCache = null;
/** Every section of the term, for the Lab: enrollment data is not split by the profile's
 * graduate / undergraduate setting the way Browse is. */
let labSectionCache = null;
function getLabSections() {
  if (labSectionCache && labSectionCache.src === state.courses) return labSectionCache.list;
  labSectionCache = { src: state.courses, list: state.courses.map(sectionToCard) };
  return labSectionCache.list;
}

function getSections() {
  if (sectionCache && sectionCache.src === state.courses) return sectionCache.list;
  const list = state.courses
    .filter((course) => profileAllowsCourse(course.code))
    .map(sectionToCard).map((c) => ({
    ...c,
    hay: [
      c.code, c.title, c.dept, c.deptCode,
      c.section.instructor || "", c.section.instructorPrevious || "", c.section.desc || "",
      c.section.location || "", c.section.classId || "",
      c.section.callNumber || "",
    ].join(" ").toLowerCase(),
  }));
  sectionCache = { src: state.courses, list };
  return list;
}

/* ---------- 路由 / 导航 ---------- */
const NAV = [
  ["plaza", "Plaza"],
  ["browse", "Board"],
  ["community", "Community"],
  ["analysis", "Lab"],
  // ["plan", "Plan"], // hidden for now; the /plan/ route still works
  ["calendar", "Calendar"],
  ["scholar", "Scholar"],
];
const MIAMI_VIEWS = new Set(["browse", "search", "planner", "calendar", "community", "me", "points"]);

function currentNav() {
  return state.school === "miami" ? NAV.filter(([id]) => MIAMI_VIEWS.has(id)) : NAV;
}

const AUTH_REQUIRED_VIEWS = new Set(["rankings", "analysis", "history", "instructor", "department", "me", "community", "points", "recharge"]);

const VIEW_PATHS = {
  browse: "/board/",
  rankings: "/rankings/",
  analysis: "/lab/",
  planner: "/planner/",
  plan: "/plan/",
  calendar: "/calendar/",
  scholar: "/scholar/",
  map: "/map/",
  history: "/history/",
  me: "/profile/",
  points: "/points/",
  recharge: "/points/add/",
  community: "/community/",
  plaza: "/plaza/",
  search: "/search/",
  instructor: "/instructor/",
  department: "/department/",
};

/** Each Lab tab has its own address under /lab/; the Overview is /lab/ itself. */
const LAB_TAB_SLUGS = {
  home: "",
  courses: "courses",
  fill: "fill-speed",
  heat: "heatmap",
  slots: "time-slots",
  factors: "drop-off",
  instructors: "instructors",
  trends: "trends",
  bottle: "bottlenecks",
  campus: "campus",
  dist: "distributions",
};
const LAB_TAB_TITLES = { home: "Overview", courses: "Courses", fill: "Fill speed", heat: "Heatmap", slots: "Times & buildings", factors: "Drop-off factors", instructors: "Instructors", trends: "Trends", dist: "Distributions", bottle: "Bottlenecks", campus: "Campus" };
let labActiveTab = "home";

function labTabFromSlug(slug) {
  const s = String(slug || "").toLowerCase();
  // Campus now lives inside Time slots; old /lab/campus/ links open that tab.
  if (s === "campus") return "slots";
  return (s && Object.keys(LAB_TAB_SLUGS).find((tab) => LAB_TAB_SLUGS[tab] === s)) || "home";
}

function labPath(tab = labActiveTab) {
  const slug = LAB_TAB_SLUGS[tab];
  return slug ? `/lab/${slug}/` : "/lab/";
}

function labTitle(tab = labActiveTab) {
  return LAB_TAB_TITLES[tab] ? `${LAB_TAB_TITLES[tab]} · Antivergil Lab` : "Antivergil · Lab";
}

const PATH_VIEWS = {
  lab: "community",
  board: "browse",
  browse: "browse",
  rankings: "rankings",
  ranking: "rankings",
  enrollment: "community",
  analysis: "community",
  planner: "planner",
  plan: "plan",
  calendar: "calendar",
  scholar: "scholar",
  p: "scholar",
  map: "map",
  history: "history",
  points: "points",
  recharge: "recharge",
  account: "me",
  profile: "me",
  me: "me",
  community: "community",
  plaza: "community",
  search: "search",
  instructor: "instructor",
  department: "department",
};

function routeSlug(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function authViewPath(id) {
  if (id === "community") {
    if (communityMode === "enrollment") return labPath();
    if (communityMode !== "plaza") return VIEW_PATHS.community;
    return communityTag
      ? `${VIEW_PATHS.plaza}tag/${encodeURIComponent(communityTag)}/`
      : VIEW_PATHS.plaza;
  }
  if (id === "scholar") return window.AntivergilScholar?.path() || VIEW_PATHS.scholar;
  const base = VIEW_PATHS[id] || VIEW_PATHS.browse;
  if (id === "instructor") {
    const name = routeSlug(state.instructorName);
    return `${base}${name ? `?name=${name}` : ""}`;
  }
  if (id === "department") {
    const code = String(state.departmentCode || "").trim().toUpperCase();
    return `${base}${code ? `?code=${encodeURIComponent(code)}` : ""}`;
  }
  if (id === "search") {
    const query = searchHash();
    return `${base}${query ? `?${query}` : ""}`;
  }
  return base;
}

function redirectToLogin(nextPath) {
  const next = nextPath || `${location.pathname}${location.search}`;
  try { sessionStorage.setItem("antivergil-next", next || "/board/"); } catch { /* ignore storage errors */ }
  location.assign("/login/");
}

function requireAuthenticated(nextPath) {
  if (authUser) return true;
  redirectToLogin(nextPath);
  return false;
}

const viewStack = [];
let viewIndex = -1;

function legacyViewEntry(hash = location.hash) {
  const rawHash = String(hash || "").replace(/^#\/?/, "");
  const [path, queryString = ""] = rawHash.split("?");
  const params = new URLSearchParams(queryString);
  if (path === "search") {
    return {
      view: "search",
      q: params.get("q") || "",
      dept: params.get("dept") || "all",
      instructor: params.get("instructor") || "",
      instructorName: null,
      departmentCode: null,
    };
  }
  if (path === "me") {
    return { view: "me", q: null, dept: null, instructor: null, instructorName: null, departmentCode: null };
  }
  if (path === "plaza") {
    return { view: "community", q: null, dept: null, instructor: null, instructorName: null, departmentCode: null, communityMode: "plaza" };
  }
  if (path === "lab" || path === "enrollment" || path === "analysis") {
    return { view: "community", q: null, dept: null, instructor: null, instructorName: null, departmentCode: null, communityMode: "enrollment" };
  }
  if (path.startsWith("instructor/")) {
    let instructorName = "";
    try { instructorName = decodeURIComponent(path.slice("instructor/".length)); } catch { /* ignore malformed hashes */ }
    return { view: "instructor", q: null, dept: null, instructor: null, instructorName, departmentCode: null };
  }
  if (path.startsWith("department/")) {
    let departmentCode = "";
    try { departmentCode = decodeURIComponent(path.slice("department/".length)).trim().toUpperCase(); } catch { /* ignore malformed hashes */ }
    return { view: "department", q: null, dept: null, instructor: null, instructorName: null, departmentCode };
  }
  const view = NAV.some(([id]) => id === path) ? path : "browse";
  return { view, q: null, dept: null, instructor: null, instructorName: null, departmentCode: null, communityMode: path === "community" ? "messages" : null };
}

function pathViewEntry(pathname = location.pathname, search = location.search) {
  const segments = String(pathname || "/").split("/").filter(Boolean);
  const first = (segments[0] || "").toLowerCase();
  if (first === "points" && segments[1]?.toLowerCase() === "add") {
    return {
      view: "recharge",
      q: null,
      dept: null,
      instructor: null,
      instructorName: null,
      departmentCode: null,
    };
  }
  const view = PATH_VIEWS[first] || "browse";
  const params = new URLSearchParams(search || "");
  if (view === "community") {
    let pathTag = "";
    if (first === "plaza" && segments[1]?.toLowerCase() === "tag" && segments[2]) {
      try { pathTag = decodeURIComponent(segments.slice(2).join("/")); } catch { pathTag = segments.slice(2).join("/"); }
    }
    return {
      view,
      q: null,
      dept: null,
      instructor: null,
      instructorName: null,
      departmentCode: null,
      communityMode: first === "plaza" ? "plaza" : ["lab", "enrollment", "analysis"].includes(first) ? "enrollment" : "messages",
      labTab: first === "lab" ? labTabFromSlug(segments[1]) : "home",
      communityTag: pathTag || (first === "plaza" && segments[1]?.toLowerCase() === "tag" ? (params.get("tag") || "") : ""),
    };
  }
  if (view === "search") {
    return {
      view,
      q: params.get("q") || "",
      dept: params.get("dept") || "all",
      instructor: params.get("instructor") || "",
      instructorName: null,
      departmentCode: null,
    };
  }
  if (view === "instructor") {
    const encodedName = params.get("name") || segments.slice(1).join(" ");
    let instructorName = encodedName || "";
    try { instructorName = decodeURIComponent(instructorName); } catch { /* keep raw value */ }
    return { view, q: null, dept: null, instructor: null, instructorName, departmentCode: null };
  }
  if (view === "department") {
    const encodedCode = params.get("code") || segments.slice(1).join("/");
    let departmentCode = encodedCode || "";
    try { departmentCode = decodeURIComponent(departmentCode); } catch { /* keep raw value */ }
    return {
      view,
      q: null,
      dept: null,
      instructor: null,
      instructorName: null,
      departmentCode: String(departmentCode).trim().toUpperCase(),
    };
  }
  return { view, q: null, dept: null, instructor: null, instructorName: null, departmentCode: null };
}

function currentViewEntry() {
  const isLegacyDocument = /\/index\.html?$/i.test(location.pathname) || location.pathname === "/";
  if (isLegacyDocument && /^#\/?/.test(location.hash)) return legacyViewEntry(location.hash);
  // The site opens on Plaza for signed-in visitors (Plaza needs an account); everyone else lands on Browse.
  if (location.pathname === "/" && !location.hash) {
    let signedIn = false;
    try { signedIn = Boolean(authUser); } catch { signedIn = false; }
    return pathViewEntry(signedIn && state.school !== "miami" ? "/plaza/" : "/board/");
  }
  return pathViewEntry();
}

function sameViewEntry(a, b) {
  return Boolean(a && b)
    && a.view === b.view
    && (a.q || "") === (b.q || "")
    && (a.dept || "all") === (b.dept || "all")
    && (a.instructor || "") === (b.instructor || "")
    && (a.instructorName || "") === (b.instructorName || "")
    && (a.departmentCode || "") === (b.departmentCode || "")
    && (a.communityMode || "messages") === (b.communityMode || "messages")
    && (a.communityTag || "") === (b.communityTag || "")
    && (a.communityMode === "enrollment" ? (a.labTab || "home") === (b.labTab || "home") : true);
}

function restoreViewEntry(entry) {
  if (entry.view === "search") {
    state.searchQuery = entry.q || "";
    state.searchDepartment = entry.dept || "all";
    state.searchInstructor = entry.instructor || "";
    syncSearchFields();
  }
  if (entry.view === "instructor") state.instructorName = entry.instructorName || "";
  if (entry.view === "department") state.departmentCode = entry.departmentCode || "";
  if (entry.view === "community") {
    communityMode = ["plaza", "enrollment"].includes(entry.communityMode) ? entry.communityMode : "messages";
    communityTag = communityMode === "plaza" ? entry.communityTag || "" : "";
    if (communityMode === "enrollment") showLabTab(entry.labTab || "home");
  }
}

let communityMode = "messages";
let communityTag = "";

/** The Lab is visible either as its own view or as the Lab mode of the Community page. */
function labIsVisible() {
  const view = $("#view-analysis");
  if (view && !view.hidden) return true;
  const lab = $("#community-enrollment-root");
  return Boolean(lab && !lab.hidden && !$("#view-community")?.hidden && communityMode === "enrollment");
}

function mountCommunityEnrollment() {
  const root = $("#community-enrollment-root");
  const source = $("#view-analysis");
  if (!root || !source || root.childElementCount) return;
  root.innerHTML = `<div class="enrollment-layout is-sidebar-removed">
    <section class="enrollment-content"></section>
  </div>`;
  const content = root.querySelector(".enrollment-content");
  content.append(...source.children);
  // Database-console layout: toolbar, KPI strip, course table + detail panel, then the index chart.
  content.classList.add("dc-console");
  const toolbar = content.querySelector(".enrollment-content-toolbar");
  const controls = content.querySelector(".analysis-stat-controls");
  const daily = content.querySelector("#analysis-daily");
  const index = content.querySelector("#program-development-index");
  const head = content.querySelector(".analysis-table-head");
  const list = content.querySelector("#analysis-list");
  toolbar.classList.add("dc-toolbar");
  toolbar.innerHTML = `
    <div class="dc-title"><b>Enrollment</b><span data-dc-term></span></div>
    <nav class="dc-tabs" role="tablist" aria-label="Lab views">
      <button type="button" role="tab" data-dc-tab="home" aria-selected="true">Overview</button>
      <button type="button" role="tab" data-dc-tab="courses" aria-selected="false">Courses</button>
      <button type="button" role="tab" data-dc-tab="fill" aria-selected="false">Fill speed</button>
      <button type="button" role="tab" data-dc-tab="heat" aria-selected="false">Heatmap</button>
      <button type="button" role="tab" data-dc-tab="slots" aria-selected="false">Times &amp; buildings</button>
      <button type="button" role="tab" data-dc-tab="factors" aria-selected="false">Drop-off factors</button>
      <button type="button" role="tab" data-dc-tab="instructors" aria-selected="false">Instructors</button>
      <button type="button" role="tab" data-dc-tab="trends" aria-selected="false">Trends</button>
      <button type="button" role="tab" data-dc-tab="dist" aria-selected="false">Distributions</button>
      <button type="button" role="tab" data-dc-tab="bottle" aria-selected="false">Bottlenecks</button>
    </nav>
    <div class="dc-filter-slot"></div>
    <div class="dc-tools"></div>`;
  const tools = toolbar.querySelector(".dc-tools");
  if (controls) tools.append(controls);
  tools.insertAdjacentHTML("beforeend", `
    <button class="dc-export" type="button" title="Download the course table as CSV">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v9M6.5 8.5 10 12l3.5-3.5M4 14.5v1.5h12v-1.5"/></svg>
      <span>Export</span>
    </button>`);
  tools.querySelector(".dc-export").addEventListener("click", exportLabTable);
  content.dataset.dcTab = labActiveTab;
  toolbar.querySelectorAll("[data-dc-tab]").forEach((button) => button.setAttribute("aria-selected", String(button.dataset.dcTab === labActiveTab)));
  toolbar.querySelector(".dc-tabs").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-dc-tab]");
    if (!tab || tab.dataset.dcTab === labActiveTab) return;
    showLabTab(tab.dataset.dcTab);
    pushLabTabHistory();
  });
  const search = controls?.querySelector("#analysis-search");
  if (search) {
    search.placeholder = "Search courses or instructors";
    search.setAttribute("aria-label", "Search courses or instructors");
    search.insertAdjacentHTML("afterend", `<kbd class="dc-kbd" aria-hidden="true">/</kbd>`);
    // "/" focuses the search from anywhere in the Lab; Escape clears it.
    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!labIsVisible() || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      search.focus();
      search.select();
    });
    search.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !search.value) return;
      event.preventDefault();
      search.value = "";
      renderAnalysis();
    });
  }
  const body = document.createElement("div");
  body.className = "dc-body";
  body.innerHTML = `<div class="dc-main"></div><aside class="dc-detail" id="lab-detail" aria-live="polite"></aside>`;
  body.querySelector(".dc-main").append(head, list);
  body.querySelector(".dc-detail").addEventListener("click", onLabDetailClick);
  if ("ResizeObserver" in window) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - lastWidth) < 8) return;
      const first = !lastWidth;
      lastWidth = width;
      if (!first) requestAnimationFrame(renderLabDetail);
    }).observe(body.querySelector(".dc-detail"));
  }
  head.addEventListener("click", (event) => {
    const button = event.target.closest("[data-lab-sort]");
    if (button) setLabSort(button.dataset.labSort);
  });
  const indexWrap = document.createElement("div");
  indexWrap.className = "dc-index";
  indexWrap.append(index);
  const fill = document.createElement("div");
  fill.className = "dc-body dc-fill";
  fill.innerHTML = `<div class="dc-main">
      <div class="fill-head" role="row">
        <span role="columnheader">Course <em data-fill-count></em></span>
        <span role="columnheader">Filled now</span>
        <span role="columnheader">Usually fills</span>
        <span role="columnheader">Pace</span>
        <span role="columnheader">Forecast</span>
      </div>
      <div class="fill-list" role="rowgroup"></div>
    </div>
    <aside class="dc-detail fill-detail" aria-live="polite"></aside>`;
  bindLabFill(fill);
  const forecast = document.createElement("div");
  forecast.className = "dc-forecast";
  forecast.innerHTML = `<div class="heat-insights fc-insights"></div>
    <div class="fc-top"><div class="fc-main"></div><aside class="fc-side"></aside></div>
    <div class="fc-checks"></div>
    <p class="fc-note"></p>`;
  bindLabForecast(forecast);
  const heat = document.createElement("div");
  heat.className = "dc-heat";
  heat.innerHTML = `<div class="heat-insights"></div>
    <div class="heat-bar">
      <div class="heat-seg" role="group" aria-label="Measure">
        <button type="button" data-heat-metric="added">Adds</button>
        <button type="button" data-heat-metric="dropped">Drops</button>
        <button type="button" data-heat-metric="net">Net</button>
      </div>
      <div class="heat-seg" role="group" aria-label="Scale">
        <button type="button" data-heat-scale="count">Count</button>
        <button type="button" data-heat-scale="rate">Per 100 enrolled</button>
      </div>
      <div class="heat-legend"><span>0</span><i class="heat-legend-ramp"></i><span data-heat-legend-max></span></div>
    </div>
    <div class="heat-body"></div>`;
  bindLabHeat(heat);
  const slots = document.createElement("div");
  slots.className = "dc-body dc-slots";
  slots.innerHTML = `<div class="dc-main">
      <div class="heat-insights slot-insights"></div>
      <div class="heat-bar">
        <div class="heat-seg" role="group" aria-label="Measure">
          <button type="button" data-slot-metric="fill">Seats filled</button>
          <button type="button" data-slot-metric="full">Sections full</button>
          <button type="button" data-slot-metric="drop">Drop-off</button>
          <button type="button" data-slot-metric="count">Sections</button>
        </div>
        <div class="heat-legend slot-legend"></div>
      </div>
      <div class="slot-wrap"><div class="slot-grid" role="grid" aria-label="Weekday by start hour"></div><div class="slot-lock"></div></div>
    </div>
    <aside class="dc-detail slot-detail" aria-live="polite"></aside>`;
  bindLabSlots(slots);
  const factors = document.createElement("div");
  factors.className = "dc-factors";
  const instr = document.createElement("div");
  instr.className = "dc-body dc-instr";
  const sortButton = (key, label) => `<button class="dc-sort" type="button" data-instr-sort="${key}">${label}<i aria-hidden="true"></i></button>`;
  instr.innerHTML = `<div class="dc-main">
      <div class="instr-head" role="row">
        <span role="columnheader">${sortButton("name", "Instructor")}<em data-instr-count></em></span>
        <span role="columnheader">Enrolled by term</span>
        <span role="columnheader">${sortButton("offerings", "Courses")}</span>
        <span role="columnheader">${sortButton("fill", "Seats filled")}</span>
        <span role="columnheader">${sortButton("fillDay", "Fills by")}</span>
        <span role="columnheader">${sortButton("drop", "Drop-off")}</span>
      </div>
      <div class="instr-list" role="rowgroup"></div>
    </div>
    <aside class="dc-detail instr-detail" aria-live="polite"></aside>`;
  bindLabInstructors(instr);
  const trends = document.createElement("div");
  trends.className = "dc-trends";
  trends.innerHTML = `<div class="heat-bar">
      <div class="heat-seg" role="group" aria-label="Measure">
        <button type="button" data-trend-metric="u">Courses</button>
        <button type="button" data-trend-metric="s">Sections</button>
        <button type="button" data-trend-metric="n">New courses</button>
        <button type="button" data-trend-metric="c">Seats</button>
      </div>
      <div class="heat-seg" role="group" aria-label="Order">
        <button type="button" data-trend-sort="growth">Fastest growing</button>
        <button type="button" data-trend-sort="size">Largest</button>
        <button type="button" data-trend-sort="name">A–Z</button>
      </div>
      <label class="trend-archive-toggle"><input type="checkbox" data-trend-archive> Show 2015–2020 archive</label>
    </div>
    <div class="trend-body"></div>`;
  bindLabTrends(trends);
  const dist = document.createElement("div");
  dist.className = "dc-dist";
  dist.innerHTML = `<div class="heat-bar">
      <div class="heat-seg" role="group" aria-label="Measure">
        <button type="button" data-dist-measure="fill">Seats filled</button>
        <button type="button" data-dist-measure="size">Class size</button>
      </div>
      <div class="heat-seg" role="group" aria-label="Group by">
        <button type="button" data-dist-group="dept">Department</button>
        <button type="button" data-dist-group="level">Level</button>
        <button type="button" data-dist-group="time">Start time</button>
      </div>
    </div>
    <div class="heat-insights dist-insights"></div>
    <div class="dist-body" role="presentation"></div>
    <p class="dist-note"></p>`;
  bindLabDist(dist);
  const bottle = document.createElement("div");
  bottle.className = "dc-body dc-bottle";
  bottle.innerHTML = `<div class="dc-main">
      <div class="bn-head" role="row">
        <span role="columnheader">Course <em data-bn-count></em></span>
        <span role="columnheader">Needed by</span>
        <span role="columnheader">Filled before</span>
        <span role="columnheader">Bottleneck score</span>
      </div>
      <div class="bn-list" role="rowgroup"></div>
    </div>
    <aside class="dc-detail bn-detail" aria-live="polite"></aside>`;
  bindLabBottlenecks(bottle);
  const campus = document.createElement("div");
  campus.className = "dc-body dc-campus";
  const lockGlyph = `<svg viewBox="0 0 20 20" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>`;
  campus.innerHTML = `<div class="dc-main">
    <div class="cp-stage">
      <div class="heat-bar cp-bar">
        <div class="heat-seg" role="group" aria-label="Campus">
          <button type="button" data-campus-area="ms">Morningside &amp; Barnard</button>
          <button type="button" data-campus-area="mv">Manhattanville</button>
        </div>
        <div class="heat-seg" role="group" aria-label="Measure">
          <button type="button" data-campus-metric="peak">Peak hour</button>
          <button type="button" data-campus-metric="students">Students</button>
          <button type="button" data-campus-metric="seats">Seats</button>
          <button type="button" data-campus-metric="fill">Seats filled</button>
          <button type="button" data-campus-metric="now" class="cp-now">${lockGlyph}In class at…</button>
        </div>
        <button type="button" class="cp-btn" data-campus-rotate title="Turn the model a quarter turn">
          <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 8.5A6 6 0 1 0 16 12"/><path d="M16 4v4.5h-4.5"/></svg>Turn
        </button>
      </div>
      <div class="cp-time">
        <div class="heat-seg" role="group" aria-label="Weekday">${["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => `<button type="button" data-campus-day="${i + 1}">${d}</button>`).join("")}</div>
        <button type="button" class="cp-btn cp-play" data-campus-play aria-pressed="false" title="Play through the week">
          <svg class="play" viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><path d="M6 4.5v11l9-5.5z" fill="currentColor"/></svg><svg class="pause" viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><path d="M6 4.5h3v11H6zM11 4.5h3v11h-3z" fill="currentColor"/></svg>
        </button>
        <input type="range" min="0" max="27" step="1" aria-label="Time of day">
        <span class="cp-clock" data-campus-clock></span>
      </div>
      <div class="cp-map"></div>
      <div class="heat-legend cp-legend"></div>
    </div>
      <div class="cp-head" role="row">
        <span role="columnheader">Building <em data-cp-count></em></span>
        <span role="columnheader">Peak hour</span>
        <span role="columnheader">Students</span>
        <span role="columnheader">Seats filled</span>
      </div>
      <div class="cp-list" role="rowgroup"></div>
    </div>
    <aside class="dc-detail cp-detail" aria-live="polite"></aside>`;
  bindLabCampus(campus);
  const home = document.createElement("div");
  home.className = "dc-home";
  home.addEventListener("click", (event) => {
    const go = event.target.closest("[data-home-tab]");
    if (!go) return;
    showLabTab(go.dataset.homeTab);
    pushLabTabHistory();
  });
  content.replaceChildren(toolbar, home, daily, body, forecast, fill, heat, slots, factors, instr, trends, dist, bottle, campus, indexWrap);
}

function placeEnrollmentContentFilters() {
  const root = $("#community-enrollment-root");
  const slot = root?.querySelector(".dc-filter-slot");
  const filters = root?.querySelector("#analysis-daily .daily-head-side");
  const term = root?.querySelector("[data-dc-term]");
  if (term) term.textContent = termLabel(state.term);
  if (!slot || !filters) return;
  filters.classList.remove("enrollment-sidebar-filters");
  filters.classList.add("enrollment-content-filters");
  slot.replaceChildren(filters);
}

/** Show one Lab tab (no history change). Before the Lab is built this only records the choice. */
function showLabTab(tab) {
  if (tab === "campus") tab = "slots";
  labActiveTab = LAB_TAB_SLUGS[tab] !== undefined ? tab : "home";
  const content = $("#community-enrollment-root .dc-console");
  if (!content) return;
  const changed = content.dataset.dcTab !== labActiveTab;
  content.dataset.dcTab = labActiveTab;
  content.querySelectorAll("[data-dc-tab]").forEach((button) => button.setAttribute("aria-selected", String(button.dataset.dcTab === labActiveTab)));
  if (labIsVisible()) document.title = labTitle();
  if (!changed) return;
  content.scrollTop = 0;
  if (labActiveTab === "home") renderLabHome();
  if (labActiveTab === "fill") renderLabFill();
  if (labActiveTab === "fill") renderLabForecast();
  if (labActiveTab === "heat") renderLabHeat();
  if (labActiveTab === "slots") renderLabSlots();
  if (labActiveTab === "factors") renderLabFactors();
  if (labActiveTab === "instructors") renderLabInstructors();
  if (labActiveTab === "trends") renderLabTrends();
  if (labActiveTab === "dist") renderLabDist();
  if (labActiveTab === "bottle") renderLabBottlenecks();
  // Time slots also shows the campus model below the weekday × hour grid.
  if (labActiveTab === "slots") renderLabCampus();
  else stopLabCampusPlay();
}

/** Give the tab just opened its own address and back-button step. */
function pushLabTabHistory() {
  const entry = { view: "community", q: null, dept: null, instructor: null, instructorName: null, departmentCode: null, communityMode: "enrollment", communityTag: "", labTab: labActiveTab };
  if (!sameViewEntry(viewStack[viewIndex], entry)) {
    viewStack.length = viewIndex + 1;
    viewStack.push(entry);
    viewIndex = viewStack.length - 1;
  }
  const currentState = history.state && typeof history.state === "object" ? history.state : {};
  history.pushState({ ...currentState, appViewEntry: entry }, "", labPath());
  updateViewNav();
}

function arrangeEnrollmentSidebar() {
  placeEnrollmentContentFilters();
}

function setCommunityMode(mode) {
  communityMode = ["plaza", "enrollment"].includes(mode) ? mode : "messages";
  document.body.dataset.communityMode = communityMode;
  const messages = $("#community-chat-root");
  const plaza = $("#community-plaza-root");
  const enrollment = $("#community-enrollment-root");
  if (messages) messages.hidden = communityMode !== "messages";
  if (plaza) plaza.hidden = communityMode !== "plaza";
  if (enrollment) enrollment.hidden = communityMode !== "enrollment";
  document.querySelectorAll("[data-community-mode]").forEach((button) => {
    const active = button.dataset.communityMode === communityMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  if (communityMode === "plaza") {
    window.AntivergilPlaza?.setAccount(authUser);
    window.AntivergilPlaza?.show();
  } else {
    document.querySelectorAll("#community-plaza-root dialog[open]").forEach((dialog) => dialog.close());
  }
  if (communityMode === "enrollment") renderAnalysis();
  if (communityMode === "enrollment") requestAnimationFrame(arrangeEnrollmentSidebar);
}

function changeCommunityMode(mode) {
  const nextMode = ["plaza", "enrollment"].includes(mode) ? mode : "messages";
  if (communityMode === nextMode) {
    if (nextMode === "plaza" && communityTag) openPlazaTopic("");
    return;
  }
  setCommunityMode(nextMode);
  communityTag = "";
  document.title = nextMode === "plaza"
    ? "Antivergil · Plaza"
    : nextMode === "enrollment" ? labTitle() : "Antivergil";
  const entry = {
    view: "community",
    q: null,
    dept: null,
    instructor: null,
    instructorName: null,
    departmentCode: null,
    communityMode: nextMode,
    communityTag: "",
    labTab: labActiveTab,
  };
  const current = viewStack[viewIndex];
  if (!sameViewEntry(current, entry)) {
    viewStack.length = viewIndex + 1;
    viewStack.push(entry);
    viewIndex = viewStack.length - 1;
  }
  const currentState = history.state && typeof history.state === "object" ? history.state : {};
  history.pushState(
    { ...currentState, appViewEntry: entry },
    "",
    nextMode === "plaza" ? VIEW_PATHS.plaza : nextMode === "enrollment" ? labPath() : VIEW_PATHS.community,
  );
  updateViewNav();
}

document.querySelector(".community-mode-tabs")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-community-mode]");
  if (button) changeCommunityMode(button.dataset.communityMode);
});

function handleBrowserPopState(event) {
  if (state.modalCourse) closeModal({ restoreCoursePath: false });
  const entry = event.state?.appViewEntry || currentViewEntry();
  restoreViewEntry(entry);
  let index = viewStack.findIndex((item) => sameViewEntry(item, entry));
  if (index < 0) {
    viewStack.length = viewIndex + 1;
    viewStack.push(entry);
    index = viewStack.length - 1;
  }
  viewIndex = index;
  switchView(entry.view, { noHistory: true, noBrowserHistory: true });
}

window.addEventListener("popstate", handleBrowserPopState);

function openPlazaTopic(topic) {
  const value = String(topic || "").trim();
  communityMode = "plaza";
  communityTag = value.toLowerCase() === "all" ? "" : value;
  setCommunityMode("plaza");
  document.title = communityTag ? `#${communityTag} · Antivergil Plaza` : "Antivergil · Plaza";
  window.AntivergilPlaza?.setTopic(communityTag || "all");
  const entry = {
    view: "community",
    q: null,
    dept: null,
    instructor: null,
    instructorName: null,
    departmentCode: null,
    communityMode: "plaza",
    communityTag,
  };
  const current = viewStack[viewIndex];
  if (!sameViewEntry(current, entry)) {
    viewStack.length = viewIndex + 1;
    viewStack.push(entry);
    viewIndex = viewStack.length - 1;
  }
  const currentState = history.state && typeof history.state === "object" ? history.state : {};
  history.pushState({ ...currentState, appViewEntry: entry }, "", authViewPath("community"));
  updateViewNav();
}

window.AntivergilCommunity = { openPlazaTopic };

function updateViewNav() {
  const back = $("#nav-back");
  const fwd = $("#nav-forward");
  if (back) back.disabled = viewIndex <= 0;
  if (fwd) fwd.disabled = viewIndex >= viewStack.length - 1;
}

function goView(delta) {
  const next = viewIndex + delta;
  if (next < 0 || next >= viewStack.length) return;
  viewIndex = next;
  const entry = viewStack[viewIndex];
  if (entry.view === "search") {
    state.searchQuery = entry.q || "";
    state.searchDepartment = entry.dept || "all";
    state.searchInstructor = entry.instructor || "";
    syncSearchFields();
  }
  if (entry.view === "instructor") {
    state.instructorName = entry.instructorName || "";
  }
  if (entry.view === "department") {
    state.departmentCode = entry.departmentCode || "";
  }
  switchView(entry.view, { noHistory: true });
}

/** Plan: a whiteboard of programmable blocks (plan-board.js), fed by this term's catalog. */
function mountPlanBoard() {
  const host = $("#plan-board-root");
  if (!host || !window.PlanBoard) return;
  window.PlanBoard.mount(host, {
    courses: () => state.courses || [],
    termLabel: () => termLabel(state.term),
    openCourse: (code) => openCourse(code),
    schedule: () => state.schedule || [],
    addToSchedule: (course) => {
      const chosen = (state.courses || []).find((c) => c.classId && c.classId === course.classId) || course;
      return commitScheduleSection(chosen);
    },
    term: () => state.term,
    profile: () => currentProfile(),
    taken: () => state.completedCourses || [],
    loadHistory: () => loadCourseHistoryIndex(),
  });
}

function switchView(id, opts = {}) {
  if (state.school === "miami" && !MIAMI_VIEWS.has(id)) id = "browse";
  const requestedNavId = id;
  if (id === "analysis") {
    communityMode = "enrollment";
    id = "community";
  }
  if (id === "plaza") {
    communityMode = "plaza";
    communityTag = "";
    id = "community";
  }
  $("#mobile-nav-toggle").setAttribute("aria-expanded", "false");
  const targetPath = authViewPath(id);
  if (AUTH_REQUIRED_VIEWS.has(id) && !requireAuthenticated(targetPath)) return;
  $$(".view").forEach((v) => (v.hidden = v.id !== `view-${id}`));
  const navId = requestedNavId === "analysis" || (id === "community" && communityMode === "enrollment")
    ? "analysis"
    : requestedNavId === "plaza" || (id === "community" && communityMode === "plaza")
      ? "plaza"
      : id === "points" || id === "recharge" ? "me" : id === "map" ? "calendar" : id === "search" || id === "instructor" || id === "department" ? "browse" : id;
  $$(".nav button").forEach((button) => {
    const active = button.dataset.view === navId;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  $("#mobile-nav-label").textContent = id === "community"
    ? communityMode === "plaza" ? "Plaza" : communityMode === "enrollment" ? "Lab" : "Messages"
    : currentNav().find(([view]) => view === navId)?.[1] || "Menu";
  document.title = id === "community" && communityMode === "plaza"
    ? communityTag ? `#${communityTag} · Antivergil Plaza` : "Antivergil · Plaza"
    : id === "community" && communityMode === "enrollment" ? labTitle()
    : id === "recharge" ? "Antivergil · Add points"
    : id === "plan" ? "Antivergil · Plan"
    : id === "scholar" ? window.AntivergilScholar?.title() || "Antivergil · Scholar"
    : state.school === "miami" ? "Antivergil · Miami Oxford" : "Antivergil";
  if (id !== "browse") setFilterPanelOpen(false);
  if (document.body.dataset.view === "map" && id !== "map") window.CampusSocial?.stop();
  document.body.dataset.view = id;
  const courseValidator = $("#course-validator");
  const hasTicketCanvas = id === "browse" || id === "search";
  if (courseValidator) courseValidator.hidden = !hasTicketCanvas;
  if (!hasTicketCanvas) document.body.classList.remove("validator-open", "validator-dragging");
  if (id === "calendar") {
    document.body.style.overflow = "auto";
    document.documentElement.style.overflow = "";
  }
  let historyEntry = viewStack[viewIndex] || currentViewEntry();
  if (!opts.noHistory) {
    historyEntry = {
      view: id,
      q: id === "search" ? (opts.q ?? state.searchQuery) : null,
      dept: id === "search" ? state.searchDepartment : null,
      instructor: id === "search" ? state.searchInstructor : null,
      instructorName: id === "instructor" ? state.instructorName : null,
      departmentCode: id === "department" ? state.departmentCode : null,
      communityMode: id === "community" ? communityMode : null,
      communityTag: id === "community" ? communityTag : null,
      labTab: id === "community" && communityMode === "enrollment" ? labActiveTab : null,
    };
    const cur = viewStack[viewIndex];
    if (!sameViewEntry(cur, historyEntry)) {
      viewStack.length = viewIndex + 1;
      viewStack.push(historyEntry);
      viewIndex = viewStack.length - 1;
    }
  } else {
    historyEntry = viewStack[viewIndex] || historyEntry;
  }
  updateViewNav();
  const nextUrl = targetPath;
  if (!opts.noBrowserHistory) {
    const currentState = history.state && typeof history.state === "object" ? history.state : {};
    const nextState = { ...currentState, appViewEntry: historyEntry };
    const currentUrl = `${location.pathname}${location.search}`;
    if (opts.replaceHistory || opts.noHistory || currentUrl === nextUrl) {
      history.replaceState(nextState, "", nextUrl);
    } else {
      history.pushState(nextState, "", nextUrl);
    }
  }
  if (id === "map") { window.CampusSocial?.setAccount(authUser, state.term); initMap(); refreshMapPins(); }
  if (id === "plan") mountPlanBoard();
  if (id === "scholar") window.AntivergilScholar?.mount($("#scholar-root"));
  if (id === "search") renderSearchResults();
  if (id === "instructor") renderInstructorProfile();
  if (id === "department") renderDepartmentProfile();
  if (id === "rankings") renderRankings();
  if (id === "me") renderMyPage();
  if (id === "points") renderPointsPage();
  if (id === "recharge") renderRechargePage();
  if (id === "community") {
    window.CampusSocial?.setAccount(authUser, state.term);
    setCommunityMode(communityMode);
    if (communityMode === "plaza") window.AntivergilPlaza?.setTopic(communityTag || "all");
  }
  if (id === "analysis") renderAnalysis();
  if (id === "planner") renderPlanner();
  if (id === "calendar") {
    renderCalendar();
    ensureGoogleCalendarAccess().then((connected) => {
      if (connected && Date.now() - (state.googleCalendarSyncedAt || 0) > 60_000) syncGoogleCalendar();
    });
  }
  if (["calendar", "map", "me"].includes(id)) {
    showCloudScheduleStatus(cloudScheduleStatus);
    refreshCloudSchedule();
  }
  window.scrollTo({ top: 0 });
}

const NAV_ICONS = {
  browse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',
  recommend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.7 1.9 1.9.7-1.9.7L19 20.2l-.7-1.9-1.9-.7 1.9-.7z"/></svg>',
  analysis: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M5 16l4-5 4 3 6-8"/><path d="M16 6h3v3"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M10 7h3a2 2 0 0 1 2 2v5"/></svg>',
  planner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 20V11"/><path d="M10 20V4"/><path d="M16 20v-6"/><path d="M22 20H2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  scholar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
};

function buildNav() {
  const nav = $("#nav");
  const inkPath = "M110 27C105 14 82 7 56 7C30 7 8 13 5 23C2 34 24 44 53 46C80 48 105 40 111 31C116 24 105 16 94 12C82 8 68 7 55 8";
  // Community stays reachable at /community/ but is no longer listed in the top nav.
  const items = currentNav().filter(([id]) => id !== "community" && (!["plaza", "analysis"].includes(id) || authUser));
  nav.innerHTML = items.map(([id, label]) =>
    `<button data-view="${id}" title="${esc(label)}" aria-label="${esc(label)}">
      <span class="nav-label">
        ${label}
        <svg class="nav-hand-ink" viewBox="0 0 120 48" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path class="nav-ink-line" pathLength="1" d="${inkPath}" />
          <path class="nav-ink-grain" pathLength="1" d="${inkPath}" />
        </svg>
      </span>
      ${id === "community" || id === "plaza" ? '<span class="nav-notification-dot" data-community-notification-dot hidden aria-hidden="true"></span>' : ""}
    </button>`).join("");
  nav.querySelector("button")?.classList.add("active");
  if (nav.dataset.bound !== "true") {
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const toggle = $("#mobile-nav-toggle");
      if (toggle.getAttribute("aria-expanded") === "true") toggle.focus();
      const targetView = b.dataset.view;
      if (targetView === "community") {
        communityMode = "messages";
        communityTag = "";
      }
      switchView(targetView);
    });
    const toggle = $("#mobile-nav-toggle");
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
    });
    // The open menu is a floating card: a tap anywhere else closes it.
    document.addEventListener("pointerdown", (event) => {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (event.target.closest?.("#nav, #mobile-nav-toggle")) return;
      toggle.setAttribute("aria-expanded", "false");
    });
    nav.parentElement.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
      toggle.setAttribute("aria-expanded", "false");
      toggle.focus();
    });
    nav.dataset.bound = "true";
  }
}

function renderTermSwitch() {
  const terms = SEMESTERS
    .filter((s) => /(?:Spring|Summer|Fall|Winter)$/i.test(s.term))
    .sort((a, b) => String(b.sourceTermCode || b.term).localeCompare(String(a.sourceTermCode || a.term)))
    .map((s) => s.term);
  const selectTerms = [...new Set([state.term, ...terms])].filter(Boolean);
  const labelText = (t) => {
    const m = String(t).match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
    return m ? `${m[2]} ${m[1]}` : t;
  };
  const labelEl = $("#term-menu-label");
  if (labelEl) {
    const fullLabel = labelText(state.term);
    const m = String(state.term).match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
    const shortSeason = { Spring: "SP", Summer: "SU", Fall: "AU", Winter: "WI" };
    labelEl.dataset.fullLabel = fullLabel;
    labelEl.dataset.shortLabel = m ? `${shortSeason[m[2]]}${m[1].slice(-2)}` : fullLabel;
    syncTermMenuLabel();
    $("#term-menu-btn")?.setAttribute("aria-label", `Term: ${fullLabel}`);
  }
  const menu = $("#term-menu");
  if (menu) {
    // One row per year, newest first; seasons in calendar order. Terms without data leave a gap.
    const SEASONS = ["Winter", "Spring", "Summer", "Fall"];
    const years = new Map();
    for (const t of selectTerms) {
      const m = String(t).match(/^(\d{4})-(Spring|Summer|Fall|Winter)$/);
      if (!m) continue;
      if (!years.has(m[1])) years.set(m[1], new Map());
      years.get(m[1]).set(m[2], t);
    }
    const used = SEASONS.filter((x) => [...years.values()].some((y) => y.has(x)));
    menu.style.setProperty("--term-cols", used.length);
    menu.innerHTML = [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, seasons]) =>
      `<div class="term-year" role="group" aria-label="${year}"><span class="term-year-label">${year}</span>${used.map((season) => {
        const t = seasons.get(season);
        return t
          ? `<button type="button" role="option" data-term-option="${esc(t)}" class="${state.term === t ? "active" : ""}" aria-selected="${state.term === t}" aria-label="${esc(labelText(t))}">${season}</button>`
          : `<span class="term-gap" aria-hidden="true"></span>`;
      }).join("")}</div>`).join("");
  }
}

function syncTermMenuLabel() {
  const labelEl = $("#term-menu-label");
  if (!labelEl) return;
  labelEl.textContent = labelEl.dataset.shortLabel || labelEl.dataset.fullLabel || "";
}

function setTerm(term) {
  const data = TERM_DATA[term];
  if (!data || !data.length) {
    toast("This term is not available.");
    return;
  }
  state.term = term;
  state.courses = data;
  saveSelectedTerm(term);
  restoreProfileSchedule();
  state.calendarSelected = defaultCalendarDateForTerm(term);
  state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
  state.browsePage = 0;
  groupedCache = null;
  sectionCache = null;
  buildFilters();
  renderBrowse();
  renderTermSwitch();
  renderCalendar();
  refreshDataFreshness();
  if (!$("#view-search").hidden) renderSearchResults();
  if (labIsVisible()) renderAnalysis();
  const sel = $("#term-select");
  if (sel && [...sel.options].some((o) => o.value === term)) {
    sel.value = term;
    updateHistoryLinks();
  }
  refreshMapPins();
  if (!$("#view-me").hidden) renderMyPage();
  toast(`Switched to ${termShort(term)}.`);
}

const termBundleLoading = new Map();
const COURSE_HISTORY_INDEX_VERSION = "course-history-20261201-1";
let courseHistoryIndexPromise = null;

/** 按需加载本地打包的学期数据（完整课表 + 选课记录）。 */
function loadTermBundle(term) {
  if (TERM_DATA[term] && TERM_DATA[term].length) return Promise.resolve(TERM_DATA[term]);
  const globalName = `${state.school === "miami" ? "OXFORD_" : ""}COURSES_${term.replace("-", "_").toUpperCase()}`;
  if (window[globalName] && window[globalName].length) {
    TERM_DATA[term] = window[globalName];
    return Promise.resolve(TERM_DATA[term]);
  }
  if (termBundleLoading.has(term)) return termBundleLoading.get(term);
  const p = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = state.school === "miami"
      ? `data/oxford/courses-${term}.js?v=${OXFORD_DATA_VERSION}`
      : `data/courses-${term}.js?v=official-instructors-20261203-1`;
    s.onload = () => {
      const data = window[globalName];
      if (data && data.length) TERM_DATA[term] = data;
      termBundleLoading.delete(term);
      resolve(data && data.length ? data : null);
    };
    s.onerror = () => { termBundleLoading.delete(term); resolve(null); };
    document.head.appendChild(s);
  });
  termBundleLoading.set(term, p);
  return p;
}

function loadCourseHistoryIndex() {
  if (window.ANTIVERGIL_COURSE_HISTORY?.version) {
    return Promise.resolve(window.ANTIVERGIL_COURSE_HISTORY);
  }
  if (courseHistoryIndexPromise) return courseHistoryIndexPromise;
  courseHistoryIndexPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `/data/course-history-index.js?v=${COURSE_HISTORY_INDEX_VERSION}`;
    script.onload = () => {
      const index = window.ANTIVERGIL_COURSE_HISTORY;
      if (!index?.courses?.length) {
        courseHistoryIndexPromise = null;
        reject(new Error("The historical course index is unavailable."));
        return;
      }
      resolve(index);
    };
    script.onerror = () => {
      courseHistoryIndexPromise = null;
      reject(new Error("The historical course index could not be loaded."));
    };
    document.head.append(script);
  });
  return courseHistoryIndexPromise;
}

function historyTermsFromMask(index, mask) {
  return (index.terms || []).filter((_, termIndex) => (mask & (2 ** termIndex)) !== 0);
}

function normalizedTermKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

async function resolveAiCatalogTerm(term = "") {
  const value = String(term || "").trim();
  if (!value || /^(?:all|history|all-history)$/i.test(value)) return "";
  const index = state.school === "columbia" ? await loadCourseHistoryIndex() : null;
  const terms = [...new Set([...(index?.terms || []), ...SEMESTERS.map((item) => item.term).filter(Boolean)])];
  const key = normalizedTermKey(value);
  const match = terms.find((item) => normalizedTermKey(item) === key)
    || terms.find((item) => normalizedTermKey(item).includes(key));
  if (!match) throw new Error(`Course term “${value}” is not available.`);
  return match;
}

async function aiCatalogRowsForTerm(term = "") {
  if (!term) return null;
  const loaded = await loadTermBundle(term);
  if (!loaded?.length) throw new Error(`No course data is available for ${term}.`);
  return loaded;
}

function renderSchoolSwitch() {
  const school = state.school;
  const info = SCHOOL_INFO[school];
  const label = $("#school-menu-label");
  const mark = $("#school-menu-mark");
  if (label) label.textContent = info.label;
  if (mark) {
    mark.classList.add("has-logo");
    mark.innerHTML = `<img src="${info.logo}" alt="">`;
  }
  $("#school-menu-btn")?.setAttribute("aria-expanded", "false");
  const menu = $("#school-menu");
  if (menu) {
    menu.hidden = true;
    menu.querySelectorAll("[data-school-option]").forEach((button) => {
      const active = button.dataset.schoolOption === school;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
      const optionMark = button.querySelector(".school-option-mark");
      if (optionMark) {
        optionMark.classList.add("has-logo");
        optionMark.innerHTML = `<img src="${SCHOOL_INFO[button.dataset.schoolOption].logo}" alt="">`;
      }
    });
  }
  document.documentElement.dataset.school = school;
  document.body.dataset.school = school;
}

async function activateSchool(school, { initial = false } = {}) {
  if (!SCHOOL_INFO[school]) school = "columbia";
  if (!initial && state.school !== school) persistProfileSchedule();
  state.school = school;
  TERM_DATA = school === "miami" ? OXFORD_TERM_DATA : COLUMBIA_TERM_DATA;
  SEMESTERS = school === "miami" ? OXFORD_SEMESTERS : COLUMBIA_SEMESTERS;
  academicCatalogCache = null;

  renderSchoolSwitch();
  document.title = school === "miami" ? "Antivergil · Miami Oxford" : "Antivergil";

  const available = SEMESTERS.map((item) => item.term).filter(Boolean);
  const fallback = school === "miami"
    ? (available.includes("2027-Spring") ? "2027-Spring" : available[0])
    : "2027-Spring";
  const savedTerm = readSavedTerm();
  let term = available.includes(savedTerm) ? savedTerm : fallback;
  if (!available.length) {
    state.term = fallback;
    state.courses = [];
    return;
  }
  state.courses = [];
  const candidates = [term, ...available.filter((item) => item !== term)];
  for (const candidate of candidates) {
    const data = await loadTermBundle(candidate);
    if (data?.length) {
      term = candidate;
      state.term = candidate;
      state.courses = data;
      break;
    }
  }
  if (!state.courses.length) return;
  state.browsePage = 0;
  state.filters = { ...state.filters, scope: "all", dept: "all", level: "all", campus: "all", method: "all", day: "all" };
  groupedCache = null;
  sectionCache = null;
  state.calendarSelected = defaultCalendarDateForTerm(term);
  state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
  saveSelectedTerm(term);
  restoreProfileSchedule();

  if (!initial) {
    buildNav();
    buildFilters();
    renderBrowse();
    renderTermSwitch();
    renderCalendar();
    renderSchoolSwitch();
    renderHistory();
    const current = document.body.dataset.view;
    if (school === "miami" && !MIAMI_VIEWS.has(current)) switchView("browse");
    else {
      updateViewNav();
      window.scrollTo({ top: 0 });
    }
  }
}

async function syncSchoolForAccount() {
  const desired = schoolFromEmail(authUser?.email);
  if (desired === state.school) return;
  await activateSchool(desired);
  window.CampusSocial?.setAccount(authUser, state.term);
}

/** 选择任一学期：优先用本地完整数据包，缺失时再回退到镜像。 */
async function selectTerm(term) {
  if (TERM_DATA[term] && TERM_DATA[term].length) { setTerm(term); return; }
  const info = SEMESTERS.find((s) => s.term === term);
  if (!info) { toast("This term is not available."); return; }
  toast(`Loading ${termShort(term)}…`);
  const bundled = await loadTermBundle(term);
  if (bundled) { setTerm(term); return; }
  if (state.school === "miami") {
    toast(`Could not load ${termShort(term)} from the Miami catalog.`);
    return;
  }
  try {
    const res = await fetch(info.json);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const normalized = raw.map((rec) => normalizeRecord(rec)).filter(isInScope);
    if (!normalized.length) throw new Error("No in-scope sections");
    TERM_DATA[term] = normalized;
    state.term = term;
    state.courses = normalized;
    saveSelectedTerm(term);
    restoreProfileSchedule();
    state.calendarSelected = defaultCalendarDateForTerm(term);
    state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
    state.browsePage = 0;
    groupedCache = null;
    sectionCache = null;
    buildFilters();
    renderBrowse();
    renderTermSwitch();
    renderCalendar();
    refreshDataFreshness();
    if (labIsVisible()) renderAnalysis();
    refreshMapPins();
    if (!$("#view-me").hidden) renderMyPage();
    toast(`Switched to ${termShort(term)}.`);
  } catch (err) {
    toast(`Could not load ${termShort(term)}: ${err.message}`);
    if (!state.courses.length) {
      state.term = "2027-Spring";
      state.courses = COURSES_2027;
      restoreProfileSchedule();
      saveSelectedTerm(state.term);
      buildFilters();
      renderBrowse();
      renderTermSwitch();
      renderCalendar();
    }
  }
}

/* ============================================================
 * 课程浏览
 * ============================================================ */
const LEVEL_OPTIONS = [
  ["all", "All levels"],
  ["1", "1000 level (intro)"],
  ["2", "2000 level"],
  ["3", "3000 level"],
  ["4", "4000 level"],
  ["5", "5000+ level (graduate)"],
];
const METHOD_OPTIONS = [
  ["all", "All modes"],
  ["In-Person", "In-Person"],
  ["Hybrid", "Hybrid"],
  ["Online", "Online"],
];
const SORT_OPTIONS = [
  ["default", "Sort: default"],
  ["title", "Sort: Course title"],
  ["points", "Sort: Credits (high → low)"],
  ["culpa", "Sort: CULPA (high → low)"],
];
const DAY_OPTIONS = [
  ["all", "Any day"],
  ["1", "Monday"],
  ["2", "Tuesday"],
  ["3", "Wednesday"],
  ["4", "Thursday"],
  ["5", "Friday"],
  ["6", "Saturday"],
  ["7", "Sunday"],
];

function filterSelectHTML(key, options, current) {
  const cur = options.find(([v]) => String(v) === String(current)) || options[0];
  return `
    <div class="filter-dd" data-filter="${key}">
      <button class="filter-dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false">
        <span class="filter-dd-label">${esc(cur[1])}</span>
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div class="filter-dd-menu" role="listbox" hidden>
        <input class="filter-dd-input" type="text" autocomplete="off" spellcheck="false" placeholder="Type to filter…" aria-label="Filter options" />
        <div class="filter-dd-options">
          ${options.map(([v, t]) => `<button class="filter-dd-option" type="button" role="option" data-value="${esc(v)}" class="${String(v) === String(current) ? "active" : ""}" aria-selected="${String(v) === String(current)}">${esc(t)}</button>`).join("")}
        </div>
      </div>
    </div>`;
}

function buildFilters() {
  const all = getSections();
  const depts = [...new Set(all.map((c) => c.deptCode).filter(Boolean))].sort();
  const campuses = [...new Set(all.map((c) => c.section.campus).filter(Boolean))].sort();
  const levelOptions = state.school === "miami"
    ? [["all", "All levels"], ["1", "100 level"], ["2", "200 level"], ["3", "300 level"], ["4", "400 level"], ["5", "500 level"], ["6", "600+ level"]]
    : LEVEL_OPTIONS;
  const methodOptions = state.school === "miami"
    ? [["all", "All modes"], ...[...new Set(all.map((c) => c.section.method).filter(Boolean))].sort().map((method) => [method, method])]
    : METHOD_OPTIONS;
  const f = state.filters;
  if (f.dept !== "all" && !depts.includes(f.dept)) f.dept = "all";
  if (f.campus !== "all" && !campuses.includes(f.campus)) f.campus = "all";
  const deptNames = new Map(all.map((course) => [course.deptCode, course.dept]).filter(([, name]) => name));
  const deptOptions = state.school === "miami"
    ? [["all", "All colleges & departments"], ...depts.map((code) => [code, deptNames.get(code) ? `${code} · ${deptNames.get(code)}` : code])]
    : [["all", "All depts"], ...depts.map((dept) => [dept, dept])];
  const campusOptions = [["all", "All campuses"], ...campuses.map((c) => [c, c])];
  $("#filters").innerHTML = [
    filterSelectHTML("dept", deptOptions, f.dept),
    filterSelectHTML("level", levelOptions, f.level),
    filterSelectHTML("campus", campusOptions, f.campus),
    filterSelectHTML("method", methodOptions, f.method),
    filterSelectHTML("sort", SORT_OPTIONS.map(([value, label]) =>
      value === "default" && currentProfile() ? [value, "Sort: For you"] : [value, label]), f.sort),
    filterSelectHTML("day", DAY_OPTIONS, f.day),
  ].join("");
  updateFilterToggle();
}

function closeFilterMenus() {
  $$(".filter-dd.open").forEach((dd) => {
    dd.classList.remove("open");
    dd.querySelector(".filter-dd-btn")?.setAttribute("aria-expanded", "false");
    const menu = dd.querySelector(".filter-dd-menu");
    if (menu) setTimeout(() => { if (!dd.classList.contains("open")) menu.hidden = true; }, 160);
  });
}

function activeFilterCount() {
  const f = state.filters;
  return ["dept", "level", "campus", "method", "day"].filter((key) => f[key] !== "all").length
    + (f.sort !== "default" ? 1 : 0);
}

function updateFilterToggle() {
  const button = $("#filter-toggle");
  const badge = $("#filter-count");
  if (!button || !badge) return;
  const count = activeFilterCount();
  badge.textContent = count;
  badge.hidden = count === 0;
  button.setAttribute("aria-label", count ? `Filters, ${count} active` : "Filters");
}

function setFilterPanelOpen(open) {
  const panel = $("#filter-panel");
  const button = $("#filter-toggle");
  if (!panel || !button) return;
  panel.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  if (open) {
    hideSearchSuggestions();
    closeFilterMenus();
  }
}

function matchesFilters(course) {
  const f = state.filters;
  if (state.school !== "miami" && f.scope !== "all" && scopeOf(course) !== f.scope) return false;
  if (f.dept !== "all" && course.deptCode !== f.dept) return false;
  if (f.level !== "all") {
    const unit = state.school === "miami" ? 100 : 1000;
    const minOnly = state.school === "miami" ? f.level === "6" : (f.level === "5" || f.level === "6");
    if (minOnly && course.level < (state.school === "miami" ? 600 : Number(f.level) * 1000)) return false;
    if (!minOnly && Math.floor(course.level / unit) * unit !== Number(f.level) * unit) return false;
  }
  if (f.campus !== "all" && !course.campuses.includes(f.campus)) return false;
  if (f.method !== "all" && !course.sections.some((s) => (s.method || "").toLowerCase() === f.method.toLowerCase())) return false;
  if (f.day !== "all") {
    const day = Number(f.day);
    if (!course.sections.some((s) => s.days && s.days.includes(day))) return false;
  }
  return true;
}

function sortCourses(list) {
  const s = state.filters.sort;
  if (s === "title") return list.sort((a, b) => a.title.localeCompare(b.title));
  if (s === "points") return list.sort((a, b) => (b.minPoints || 0) - (a.minPoints || 0));
  if (s === "culpa") return list.sort((a, b) => (b.culpa || 0) - (a.culpa || 0));
  const profile = currentProfile();
  if (profile) {
    return list.sort((a, b) =>
      AntivergilProfile.relevance(profile, b) - AntivergilProfile.relevance(profile, a)
      || a.deptCode.localeCompare(b.deptCode)
      || a.code.localeCompare(b.code));
  }
  return list.sort((a, b) => a.deptCode.localeCompare(b.deptCode) || a.code.localeCompare(b.code));
}

const COURSE_SEARCH_CONCEPTS = [
  {
    id: "hci",
    departmentCodes: ["COMS"],
    triggers: ["hci", "human computer interaction", "human-computer interaction", "ux", "user experience", "usability", "interaction design", "人机交互", "用户体验", "界面设计"],
    expansions: ["human computer interaction", "interaction", "interface", "usability", "user experience", "ux", "prototyp", "design"],
  },
  {
    id: "ai",
    departmentCodes: ["COMS", "STAT", "QMSS", "IEOR"],
    triggers: ["ai", "artificial intelligence", "machine learning", "ml", "deep learning", "人工智能", "机器学习", "深度学习"],
    expansions: ["artificial intelligence", "machine learning", "deep learning", "neural", "statistical learning"],
  },
  {
    id: "integrated-circuits",
    departmentCodes: ["ELEN", "ELEC", "EECS", "COMS"],
    triggers: ["integrated circuits", "integrated circuit", "microelectronics", "semiconductor", "semiconductors", "vlsi", "digital circuits", "集成电路", "微电子", "半导体", "芯片", "电路设计"],
    expansions: ["integrated circuit", "circuit", "circuits", "microelectronic", "semiconductor", "vlsi", "digital design", "hardware"],
  },
  {
    id: "computer-science",
    departmentCodes: ["COMS"],
    triggers: ["cs", "computer science", "computing", "software engineering", "计算机科学", "软件工程", "编程"],
    expansions: ["computer science", "computing", "software", "programming", "algorithm", "computational"],
  },
  {
    id: "cognitive-science",
    departmentCodes: ["PSYC", "COGS", "NSBV"],
    triggers: ["cognitive science", "cogs", "cognition", "认知科学", "认知", "心理学"],
    expansions: ["cognitive", "cognition", "psychology", "neuroscience"],
  },
  {
    id: "data-science",
    departmentCodes: ["STAT", "QMSS", "COMS", "IEOR"],
    triggers: ["data", "data science", "analytics", "statistics", "数据", "数据科学", "数据分析", "统计", "定量"],
    expansions: ["data", "analytics", "statistics", "statistical", "quantitative", "modeling"],
  },
  {
    id: "finance",
    departmentCodes: ["FINC", "ECON", "IEOR", "ACCT", "BUSI"],
    triggers: ["finance", "financial", "fintech", "金融", "财务", "投资", "估值"],
    expansions: ["finance", "financial", "market", "investment", "valuation", "risk"],
  },
  {
    id: "accounting",
    departmentCodes: ["ACCT", "BUSI"],
    triggers: ["accounting", "accountancy", "会计", "会计学", "财会", "审计", "税务"],
    expansions: ["accounting", "accountancy", "audit", "tax", "financial reporting", "assurance"],
  },
  {
    id: "design",
    departmentCodes: ["ARCH", "COMS", "VIAR"],
    triggers: ["design", "prototype", "prototyping", "设计", "原型", "产品设计"],
    expansions: ["design", "prototyp", "interface"],
  },
  {
    id: "music",
    kind: "domain",
    departmentCodes: ["MUSI"],
    triggers: ["music", "musical", "song", "songs", "sound", "audio", "音乐", "歌曲", "声音", "音频", "作曲", "声乐", "演奏"],
    expansions: ["music", "musical", "song", "sound", "audio", "composition", "ensemble", "orchestra", "jazz", "opera", "sonic"],
  },
  {
    id: "fun",
    kind: "modifier",
    triggers: ["fun", "interesting", "easy", "light", "轻松", "有趣", "好玩", "水课"],
    expansions: ["creative", "storytelling", "fiction", "film", "cinema", "music", "theater", "theatre", "art", "design", "media", "culture", "recreation", "sport"],
  },
  {
    id: "public-policy",
    departmentCodes: ["POLS", "INAF", "PUAF", "URBS"],
    triggers: ["policy", "public policy", "政策", "公共政策", "治理"],
    expansions: ["policy", "governance", "public affairs", "regulation"],
  },
  {
    id: "climate",
    departmentCodes: ["EESC", "EAEE", "SDEV", "EEEB"],
    triggers: ["climate", "environment", "sustainability", "气候", "环境", "可持续"],
    expansions: ["climate", "environment", "sustainability", "energy", "ecology"],
  },
  {
    id: "data-visualization",
    departmentCodes: ["QMSS", "STAT", "COMS", "ARCH"],
    triggers: ["data visualization", "visualization", "visual analytics", "数据可视化", "可视化"],
    expansions: ["data visualization", "visualization", "visual analytics"],
  },
  {
    id: "social-network-analysis",
    departmentCodes: ["QMSS", "SOCI", "STAT", "COMS"],
    triggers: ["social network analysis", "social networks", "社会网络分析", "社交网络分析", "网络分析"],
    expansions: ["social network", "social networks", "network analysis", "graph", "networks"],
  },
  {
    id: "bayesian",
    departmentCodes: ["STAT", "QMSS"],
    triggers: ["bayesian statistics", "bayesian", "贝叶斯统计", "贝叶斯"],
    expansions: ["bayesian", "probability", "statistics", "statistical"],
  },
  {
    id: "nlp",
    departmentCodes: ["COMS", "LING", "QMSS"],
    triggers: ["natural language processing", "nlp", "自然语言处理", "自然语言"],
    expansions: ["natural language", "language processing", "linguistics", "nlp"],
  },
  {
    id: "causal-inference",
    departmentCodes: ["STAT", "QMSS", "EPID", "SOCI"],
    triggers: ["causal inference", "因果推断", "因果分析"],
    expansions: ["causal inference", "causal", "inference", "statistics"],
  },
  {
    id: "financial-engineering",
    departmentCodes: ["IEOR"],
    triggers: ["financial engineering", "金融工程"],
    expansions: ["financial engineering", "finance", "financial", "quantitative"],
  },
  {
    id: "operations-research",
    departmentCodes: ["IEOR"],
    triggers: ["operations research", "运筹学"],
    expansions: ["operations research", "optimization", "stochastic", "simulation"],
  },
  {
    id: "probability",
    departmentCodes: ["STAT", "MATH", "IEOR"],
    triggers: ["probability", "概率", "概率论"],
    expansions: ["probability", "statistics", "statistical", "stochastic"],
  },
];

COURSE_SEARCH_CONCEPTS.push(
  {
    id: "economics",
    departmentCodes: ["ECON"],
    triggers: ["economics", "economic", "economy", "microeconomics", "macroeconomics", "econometrics", "经济", "经济学", "微观经济", "宏观经济", "计量经济"],
    expansions: ["economics", "economic", "economy", "microeconomics", "macroeconomics", "econometrics"],
  },
  {
    id: "psychology",
    departmentCodes: ["PSYC", "COGS"],
    triggers: ["psychology", "psychological", "behavioral science", "心理", "心理学", "行为科学"],
    expansions: ["psychology", "psychological", "behavioral", "behavior", "cognition"],
  },
  {
    id: "sociology",
    departmentCodes: ["SOCI"],
    triggers: ["sociology", "sociological", "社会学", "社会研究"],
    expansions: ["sociology", "sociological", "society", "social theory", "social research"],
  },
  {
    id: "political-science",
    departmentCodes: ["POLS", "INAF", "PUAF"],
    triggers: ["political science", "politics", "government", "international affairs", "政治", "政治学", "国际关系", "政府"],
    expansions: ["political science", "politics", "political", "government", "international affairs", "public affairs"],
  },
  {
    id: "history",
    departmentCodes: ["HIST"],
    triggers: ["history", "historical", "历史", "历史学"],
    expansions: ["history", "historical", "archive", "archives", "empire"],
  },
  {
    id: "philosophy",
    departmentCodes: ["PHIL"],
    triggers: ["philosophy", "philosophical", "哲学"],
    expansions: ["philosophy", "philosophical", "ethics", "metaphysics", "epistemology"],
  },
  {
    id: "literature-writing",
    departmentCodes: ["ENGL", "CLEN", "CLLN", "WRIT"],
    triggers: ["literature", "literary", "writing", "creative writing", "fiction", "poetry", "文学", "写作", "创意写作", "小说", "诗歌"],
    expansions: ["literature", "literary", "writing", "fiction", "poetry", "novel", "narrative", "creative writing"],
  },
  {
    id: "art-history",
    departmentCodes: ["AHIS", "VIAR"],
    triggers: ["art history", "art", "visual art", "visual arts", "艺术史", "艺术", "视觉艺术", "美术"],
    expansions: ["art history", "art", "visual art", "painting", "sculpture", "museum"],
  },
  {
    id: "film",
    departmentCodes: ["FILM", "EAAS", "JPNS"],
    triggers: ["film", "cinema", "movie", "movies", "电影", "影片", "影视"],
    expansions: ["film", "cinema", "movie", "screen", "documentary"],
  },
  {
    id: "theater",
    departmentCodes: ["THTR", "EAAS"],
    triggers: ["theater", "theatre", "drama", "performance", "戏剧", "剧场", "表演"],
    expansions: ["theater", "theatre", "drama", "performance", "acting", "stage"],
  },
  {
    id: "media-journalism",
    departmentCodes: ["JOUR", "MDES", "COMS"],
    triggers: ["media", "journalism", "communication", "新闻", "传媒", "媒体", "传播"],
    expansions: ["media", "journalism", "communication", "reporting", "press", "digital media"],
  },
  {
    id: "law",
    departmentCodes: ["LAW"],
    triggers: ["law", "legal", "法律", "法学", "司法"],
    expansions: ["law", "legal", "constitutional", "regulation", "rights"],
  },
  {
    id: "public-health",
    departmentCodes: ["PUBH", "EPID", "NUTR"],
    triggers: ["public health", "health", "epidemiology", "公共卫生", "健康", "流行病"],
    expansions: ["public health", "health", "epidemiology", "nutrition", "global health", "policy"],
  },
  {
    id: "biology",
    departmentCodes: ["BIOL", "EEEB"],
    triggers: ["biology", "biological", "生命科学", "生物", "生物学"],
    expansions: ["biology", "biological", "cell", "genetics", "ecology", "organism"],
  },
  {
    id: "chemistry",
    departmentCodes: ["CHEM"],
    triggers: ["chemistry", "chemical", "化学"],
    expansions: ["chemistry", "chemical", "molecule", "organic", "physical chemistry"],
  },
  {
    id: "physics",
    departmentCodes: ["PHYS", "ASTR"],
    triggers: ["physics", "astronomy", "astrophysics", "物理", "物理學", "天文", "天体物理"],
    expansions: ["physics", "astronomy", "astrophysics", "quantum", "mechanics", "cosmology"],
  },
  {
    id: "mathematics",
    departmentCodes: ["MATH"],
    triggers: ["mathematics", "mathematical", "math", "数学", "数学课"],
    expansions: ["mathematics", "mathematical", "math", "algebra", "geometry"],
  },
  {
    id: "engineering",
    departmentCodes: ["IEOR", "COMS", "APMA", "BMEN", "CHEN", "ELEN", "MECE"],
    triggers: ["engineering", "engineer", "工程", "工科"],
    expansions: ["engineering", "mechanical", "electrical", "biomedical", "civil", "optimization"],
  },
  {
    id: "architecture",
    departmentCodes: ["ARCH"],
    triggers: ["architecture", "architectural", "建筑", "建筑学"],
    expansions: ["architecture", "architectural", "urban design", "built environment"],
  },
  {
    id: "business",
    departmentCodes: ["BUSI", "FINC", "ACCT", "BUEC"],
    triggers: ["business", "management", "marketing", "entrepreneurship", "商科", "商业", "管理", "营销", "创业"],
    expansions: ["business", "management", "marketing", "entrepreneurship", "strategy", "leadership"],
  },
  {
    id: "east-asian-studies",
    departmentCodes: ["EAAS", "EALC", "CHIN", "JPNS", "KORN"],
    triggers: ["east asian studies", "east asia", "china studies", "japan studies", "korea studies", "东亚研究", "中国研究", "日本研究", "韩国研究", "东亚"],
    expansions: ["east asian", "china", "chinese", "japan", "japanese", "korea", "korean"],
  },
);

function courseSearchText(value) {
  return String(value || "").normalize("NFKD").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

function courseSearchDistance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[b.length];
}

function fuzzyWordMatch(term, haystack) {
  if (!term || !haystack) return false;
  if (haystack.includes(term) || term.includes(haystack)) return true;
  if (term.length < 4) return false;
  const prefixLength = Math.min(term.length, Math.max(6, term.length - 3));
  return haystack.split(/\s+/).some((word) =>
    word.length >= 4 && (word.startsWith(term.slice(0, prefixLength)) || courseSearchDistance(word, term) <= 1));
}

function courseTriggerMatches(normalized, trigger) {
  const term = courseSearchText(trigger);
  if (!term) return false;
  if (/[\p{Script=Han}]/u.test(term) || term.includes(" ")) return normalized.includes(term);
  if (term.length <= 3) {
    return normalized.split(/\s+/).some((word) => word === term || word === `${term}s`);
  }
  return normalized.includes(term);
}

function focusedCourseSearchQuery(query) {
  const normalized = courseSearchText(query);
  const focused = normalized
    .replace(/\b(?:please|show me|find(?: me)?|looking for|i want|i need|recommend(?: me)?|suggest(?: me)?)\b/gi, " ")
    .replace(/^(?:请|麻烦|帮我|我想要|我想选|我想|想找|想选|找几个|介绍几个|推荐一些|推荐几门|推荐|有没有|有哪些)\s*/, "")
    .replace(/(?:适合我的|适合)$/, "")
    .replace(/(?:\b(?:courses?|classes?)\b|(?:课程|课))$/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return focused.length >= 2 ? focused : normalized;
}

function courseSearchPlan(query) {
  const normalized = courseSearchText(query);
  const focused = focusedCourseSearchQuery(query);
  const terms = new Set(focused.split(/\s+/).filter(Boolean));
  const matches = COURSE_SEARCH_CONCEPTS
    .map((concept) => ({
      concept,
      triggerLength: Math.max(0, ...concept.triggers
        .map((trigger) => courseSearchText(trigger))
        .filter((trigger) => trigger && courseTriggerMatches(focused, trigger))
        .map((trigger) => trigger.length)),
    }))
    .filter((match) => match.triggerLength > 0);
  const domains = matches.filter(({ concept }) => concept.kind !== "modifier");
  const modifiers = matches.filter(({ concept }) => concept.kind === "modifier");
  const eligible = domains.length ? domains : modifiers;
  let relevant = [];
  if (eligible.length) {
    const strongest = Math.max(...eligible.map((match) => match.triggerLength));
    relevant = eligible.filter((match) => match.triggerLength >= strongest - 1);
    for (const { concept } of relevant) {
      concept.expansions.forEach((term) => terms.add(courseSearchText(term)));
    }
  }
  return {
    terms: [...terms].filter(Boolean),
    domains: domains.map(({ concept }) => concept.id).filter(Boolean),
    modifiers: modifiers.map(({ concept }) => concept.id).filter(Boolean),
    departmentCodes: [...new Set(relevant.flatMap(({ concept }) => concept.departmentCodes || []))],
    hasDomainIntent: domains.length > 0,
  };
}

function expandedCourseSearch(query) {
  return courseSearchPlan(query).terms;
}

function exactCourseCodeQuery(query) {
  const compact = courseSearchText(query).replace(/\s+/g, "").toUpperCase();
  return /^[A-Z]{2,10}\d{3,4}[A-Z]?$/.test(compact) ? compact : "";
}

function courseMatchReason(record, query) {
  const exactCode = exactCourseCodeQuery(query);
  const code = normCode(record.code).replace(/\s+/g, "");
  if (exactCode && code === exactCode) return "Exact course code";
  const focused = focusedCourseSearchQuery(query);
  const title = courseSearchText(record.title);
  if (focused && title.includes(focused)) return "Title match";
  const plan = courseSearchPlan(query);
  if (plan.departmentCodes.includes(String(record.deptCode || "").toUpperCase())) {
    const topic = plan.domains[0] || plan.modifiers[0] || "";
    return topic ? `Topic match · ${titleCaseLabel(topic.replace(/-/g, " "))}` : "Department match";
  }
  const instructor = courseSearchText(record.instructor || record.section?.instructor || "");
  if (focused && instructor.includes(focused)) return "Instructor match";
  return "";
}

function courseTextHasTerm(haystack, term) {
  if (!haystack || !term) return false;
  if (/[\p{Script=Han}]/u.test(term) || term.includes(" ")) return haystack.includes(term);
  if (term.length > 3) return haystack.includes(term);
  const words = haystack.split(/\s+/);
  return words.some((word) => word === term || word === `${term}s`);
}

function scoreFuzzyCourse(record, terms, phrase, departmentCodes = []) {
  const title = courseSearchText(record.title);
  const code = courseSearchText(record.code);
  const instructor = courseSearchText(record.instructor || record.section?.instructor || "");
  const department = courseSearchText(`${record.dept || ""} ${record.deptCode || ""}`);
  const description = courseSearchText(record.desc || record.section?.desc || "");
  const deptCode = String(record.deptCode || record.section?.deptCode || "").toUpperCase();
  let score = 0;
  let titleHits = 0;
  let descriptionHits = 0;
  let strongMatch = false;
  const compactPhrase = phrase.replace(/\s+/g, "");
  const compactCode = code.replace(/\s+/g, "");
  if (compactPhrase && compactCode === compactPhrase) {
    score += 5000;
    strongMatch = true;
  } else if (compactPhrase && compactCode.includes(compactPhrase)) {
    score += 900;
    strongMatch = true;
  }
  if (phrase && title.includes(phrase)) {
    score += 120;
    titleHits += 1;
    strongMatch = true;
  }
  if (phrase && code.includes(phrase) && compactCode !== compactPhrase) {
    score += 140;
    strongMatch = true;
  }
  if (phrase && description.includes(phrase)) {
    score += 45;
    descriptionHits += 1;
  }
  for (const term of terms) {
    if (phrase && term === phrase) continue;
    if (courseTextHasTerm(title, term)) {
      score += 38;
      titleHits += 1;
      strongMatch = true;
    }
    if (courseTextHasTerm(code, term)) {
      score += 34;
      strongMatch = true;
    }
    if (courseTextHasTerm(department, term)) {
      score += 22;
      strongMatch = true;
    }
    if (courseTextHasTerm(instructor, term)) {
      score += 16;
      strongMatch = true;
    }
    if (courseTextHasTerm(description, term)) {
      score += 13;
      descriptionHits += 1;
    } else if (fuzzyWordMatch(term, title)) {
      score += 18;
      titleHits += 1;
      strongMatch = true;
    } else if (fuzzyWordMatch(term, description)) {
      score += 7;
      descriptionHits += 1;
    }
  }
  if (score > 0 && departmentCodes.includes(deptCode)) score += 55;
  if (titleHits > 1) score += Math.min(48, (titleHits - 1) * 12);
  if (descriptionHits > 2) score += Math.min(24, (descriptionHits - 2) * 6);
  return { score, strongMatch, descriptionHits };
}

function fuzzyCourseRanking(records, query, limit = Infinity) {
  const phrase = courseSearchText(query);
  if (!phrase) return records.slice(0, limit);
  const plan = courseSearchPlan(query);
  return records
    .map((record) => ({ record, ...scoreFuzzyCourse(record, plan.terms, phrase, plan.departmentCodes) }))
    .filter((item) => item.score > 0 && (item.strongMatch || item.descriptionHits >= 2))
    .sort((a, b) => b.score - a.score || a.record.code.localeCompare(b.record.code))
    .slice(0, limit)
    .map((item) => item.record);
}

function searchCourses(q) {
  const list = getSections();
  return q.trim() ? fuzzyCourseRanking(list, q) : list;
}

function searchCoursesByFields({ course = "", department = "all", instructor = "" }) {
  const courseNeedle = normalizeSearchText(course);
  const instructorNeedle = normalizeSearchText(instructor);
  const exactCode = exactCourseCodeQuery(course);
  const candidates = getSections().filter((item) => {
    if (department !== "all" && item.deptCode !== department) return false;
    if (exactCode && normCode(item.code).replace(/\s+/g, "") !== exactCode) return false;
    const courseHay = normalizeSearchText([
      item.code,
      item.title,
      item.section.classId,
      item.section.callNumber,
    ].join(" "));
    const instructorHay = normalizeSearchText(item.section.instructor || "");
    if (instructorNeedle && !instructorNeedle.split(" ").every((token) => instructorHay.includes(token))) return false;
    return true;
  });
  if (exactCode) {
    return candidates.sort((left, right) =>
      String(left.section?.classId || "").localeCompare(String(right.section?.classId || "")));
  }
  return courseNeedle ? fuzzyCourseRanking(candidates, courseNeedle) : candidates;
}

async function historicalCourseNumberMatches(number) {
  if (state.school !== "columbia" || !/^\d{3,4}$/.test(number)) return [];
  try {
    const index = await loadCourseHistoryIndex();
    return (index.courses || [])
      .filter(([code]) => String(code || "").match(/(?:^|\s)[A-Z]*?(\d{3,4})[A-Z]?$/i)?.[1] === number)
      .slice(0, 4)
      .map(([code, title, , , , termMask]) => ({
        code,
        title,
        terms: historyTermsFromMask(index, termMask),
      }));
  } catch {
    return [];
  }
}

// Past-catalog matches for a bare course number: one flat row per course, with its offered terms as chips.
function historicalMatchesHTML(matches) {
  const termLabel = (term) => {
    const [year, season] = String(term).split("-");
    return season && year ? `${season} ${year}` : String(term);
  };
  const current = state.term;
  const currentLabel = termLabel(current);
  const rows = matches.map((match) => {
    const terms = [...new Set(match.terms || [])];
    const listedNow = terms.includes(current);
    const past = terms.filter((term) => term !== current);
    const last = past[past.length - 1];
    const status = listedNow ? `In the ${currentLabel} catalog · no sections yet` : `Not offered in ${currentLabel}`;
    const chips = past.map((term) => `<li${term === last ? ' class="is-last"' : ""}><i data-season="${esc(String(term).split("-")[1] || "")}"></i>${esc(termLabel(term))}</li>`).join("");
    return `<article class="hist-match">
        <header class="hist-match-head">
          <span class="hist-match-code">${esc(match.code)}</span>
          <span class="hist-match-title">${esc(match.title)}</span>
          <span class="hist-match-status${listedNow ? " is-listed" : ""}">${esc(status)}</span>
        </header>
        ${chips ? `<div class="hist-match-terms"><span>Offered ${past.length} time${past.length === 1 ? "" : "s"}${last ? ` · last in ${esc(termLabel(last))}` : ""}</span><ul>${chips}</ul></div>` : '<div class="hist-match-terms"><span>No earlier offerings on record.</span></div>'}
      </article>`;
  }).join("");
  return `<section class="hist-matches" style="grid-column:1/-1">${rows}</section>`;
}

// Past-catalog matches as the same ticket cards Browse uses: each course's most recent offering,
// loaded from that term's bundle, under a slim label saying when it last ran.
async function historicalMatchCardsHTML(matches) {
  const termLabel = (term) => {
    const [year, season] = String(term).split("-");
    return season && year ? `${season} ${year}` : String(term);
  };
  const blocks = [];
  const notes = [];
  for (const match of matches) {
    const past = [...new Set(match.terms || [])].filter((term) => term !== state.term);
    const last = past[past.length - 1];
    if (!last) continue;
    const rows = await loadTermBundle(last).catch(() => null);
    const code = normCode(match.code).replace(/s+/g, "");
    const sections = (rows || []).filter((row) => normCode(row.code).replace(/s+/g, "") === code).slice(0, 6);
    if (!sections.length) continue;
    const listedNow = (match.terms || []).includes(state.term);
    const note = listedNow ? `In the ${termLabel(state.term)} catalog, no sections yet` : `Not offered in ${termLabel(state.term)}`;
    notes.push(`${note} · showing ${termLabel(last)}, its last offering`);
    blocks.push(sections.map((section) => cardHTML(sectionToCard(section)).replace('<div class="course-card"', '<div class="course-card is-past-offering"')).join(""));
  }
  historicalMatchCardsHTML.note = notes[0] || "";
  return blocks.join("");
}

function diversifySearchRows(rows, limit = 18, perCourse = 2) {
  const counts = new Map();
  const selected = [];
  for (const row of rows) {
    const code = String(row.code || row.section?.code || "").trim();
    const seen = counts.get(code) || 0;
    if (code && seen >= perCourse) continue;
    selected.push(row);
    if (code) counts.set(code, seen + 1);
    if (selected.length >= limit) break;
  }
  return selected;
}

function titleCaseLabel(value) {
  return String(value || "").trim().toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

const COURSE_REGISTRATION_GROUPS = {
  undergraduate: {
    "columbia-college": ["Columbia College"],
    engineering: ["Engineering:Undergraduate"],
    "general-studies": ["General Studies"],
    barnard: ["Barnard College"],
  },
  graduate: {
    gsas: ["GSAS"],
    engineering: ["Engineering:Graduate"],
    business: ["Business"],
    sipa: ["SIPA"],
    mailman: ["Public Health", "Human Nutrition"],
    journalism: ["Journalism"],
    law: ["Law"],
    "teachers-college": ["Teachers College"],
  },
};

const PROFILE_MAJOR_PROGRAM_ALIASES = {
  "computer-science": ["computer science", "computer science department"],
  "data-science": ["data science"],
  economics: ["economics", "economics majors"],
  "financial-engineering": ["financial engineering", "msfe", "m.s. program in fe", "fe students"],
  "operations-research": ["operations research", "industrial engineering", "ieor", "or:ems", "or:fe"],
  mathematics: ["mathematics", "math majors"],
  statistics: ["statistics major", "statistics majors", "statistics students", "statistics program"],
  "ma-statistics": [
    "ma statistics", "ma in statistics", "master of arts in statistics", "ma statistics program",
    "ma statistics students", "ma students in statistics", "students in ma statistics",
    "m a statistics", "m a in statistics", "m a statistics program", "m a students in statistics",
  ],
  "statistics-phd": [
    "statistics phd", "phd in statistics", "phd program in statistics", "stat phd", "stat phd program",
    "statistics phd students", "phd students in statistics", "statistics doctoral students",
  ],
  business: ["business & management", "business management"],
  finance: ["finance", "financial studies"],
  analytics: ["business analytics", "msba"],
  qmss: ["qmss", "quantitative methods in the social sciences"],
  "political-science": ["political science", "political science majors"],
  "public-policy": ["public policy", "public administration"],
  sociology: ["sociology", "sociology majors"],
  psychology: ["psychology", "psychology majors"],
  history: ["history", "history majors"],
  english: ["english", "english majors", "english literature"],
  "art-history": ["art history", "arthistory"],
  "east-asian-studies": ["east asian studies", "east asian languages and cultures"],
  biology: ["biology", "biological sciences", "biological science"],
  chemistry: ["chemistry", "chemical sciences"],
  physics: ["physics", "astronomy", "astrophysics"],
  "public-health": ["public health", "epidemiology", "health policy"],
  journalism: ["journalism", "reporting"],
  law: ["law", "legal studies"],
  education: ["education", "teaching"],
};

const DEPARTMENT_MAJOR_IDS = {
  IEOR: ["financial-engineering", "operations-research", "analytics"],
  STAT: ["statistics"],
  COMS: ["computer-science"],
  ECON: ["economics"],
  MATH: ["mathematics"],
  POLS: ["political-science"],
  SOCI: ["sociology"],
  PSYC: ["psychology"],
  HIST: ["history"],
  ENGL: ["english"],
  AHIS: ["art-history"],
  BIOL: ["biology"],
  CHEM: ["chemistry"],
  PHYS: ["physics"],
  JOUR: ["journalism"],
  EDUC: ["education"],
};

function eligibilityMetadata(section) {
  const termKey = String(state.term || "").replace(/-/g, "_").toUpperCase();
  const index = window[`COURSE_ELIGIBILITY_${termKey}`] || {};
  return index[section?.classId] || index[String(section?.callNumber || "")] || null;
}

function fullEligibilityDescription(section) {
  const metadata = eligibilityMetadata(section);
  return String(metadata?.description || section?.desc || "").trim();
}

function catalogSentenceContaining(source, pattern) {
  const sentences = String(source || "").match(/[^.!?]+[.!?]*/g) || [];
  return sentences.map((sentence) => sentence.trim()).find((sentence) => pattern.test(sentence)) || "";
}

function catalogPrerequisiteText(section) {
  const description = fullEligibilityDescription(section);
  const match = description.match(/\bPrerequisites?\s*:\s*/i);
  if (!match) return { text: "", source: "missing" };
  let value = description.slice(match.index + match[0].length).trim();
  const protectedAbbreviations = [];
  value = value.replace(/\b(?:M|B|Ph|Ed|Sc)\.(?=(?:A|S|D|Ed)\.)|\b(?:e\.g|i\.e|U\.S)\./gi, (abbreviation) => {
    const token = `\u0000${protectedAbbreviations.length}\u0000`;
    protectedAbbreviations.push([token, abbreviation]);
    return token;
  });
  const sentenceEnd = value.search(/\.\s+(?=[A-Z])/);
  if (sentenceEnd >= 0) value = value.slice(0, sentenceEnd + 1);
  for (const [token, abbreviation] of protectedAbbreviations) value = value.replace(token, abbreviation);
  return { text: value.trim(), source: "description" };
}

function catalogRestrictionEvidence(section) {
  const metadata = eligibilityMetadata(section);
  const description = fullEligibilityDescription(section);
  const restrictionPattern = /\b(?:open\s+(?:only\s+)?to|open\s+only|only\s+open|restricted|reserved|priority|enrollment\s+(?:is\s+)?limited|limited\s+to|not\s+open|not\s+available|non-majors?|majors?|students?\s+only|permission|approval|application\s+(?:is\s+)?required|instructor\s+consent|consent)\b/i;
  const evidence = [];
  const seen = new Set();
  const add = (label, value) => {
    const text = String(value || "").trim();
    const key = normalizedEligibilityText(text);
    if (!text || seen.has(key)) return;
    seen.add(key);
    evidence.push({ label, text });
  };
  if (metadata?.note) add("Note", metadata.note);
  if (metadata?.approvals) add("Approvals", metadata.approvals);
  const sentences = description.match(/[^.!?]+[.!?]*/g) || [];
  for (const sentence of sentences) {
    if (restrictionPattern.test(sentence)) add("Catalog", sentence);
  }
  return evidence;
}

function normalizedEligibilityText(value) {
  return String(value || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function hasPhrase(text, phrase) {
  const normalizedText = ` ${normalizedEligibilityText(text)} `;
  const normalizedPhrase = normalizedEligibilityText(phrase);
  return Boolean(normalizedPhrase && normalizedText.includes(` ${normalizedPhrase} `));
}

function academicRestrictionRules(section) {
  const metadata = eligibilityMetadata(section);
  const description = metadata?.description || section?.desc || "";
  const sources = [description, metadata?.note, metadata?.approvals].filter(Boolean);
  const patterns = [
    { type: "exclude", regex: /\b(?:no|not\s+open\s+to|not\s+available\s+to|not\s+eligible\s+for|excluding)\s+([^.;!?]+)/gi },
    { type: "priority", regex: /\bpriority\s+(?:(?:registration|enrollment)\s+)?(?:(?:is|given|will\s+be\s+given)\s+)?(?:to|for)\s+([^.;!?]+)/gi },
    { type: "priority", regex: /\bpriority\s+([^.;!?]+)/gi },
    { type: "include", regex: /\b(?:enrollment\s+(?:is\s+)?limited\s+to|limited\s+to)\s+([^.;!?]+)/gi },
    { type: "include", regex: /\b(?:open\s+only\s+to|only\s+open\s+to|only\s+to|only\s+for|restricted\s+to|reserved\s+for)\s+([^.;!?]+)/gi },
    { type: "include", regex: /\b(?:students?\s+must\s+have\s+declared\s+a\s+major\s+in|must\s+have\s+declared\s+a\s+major\s+in)\s+([^.;!?]+)/gi },
    { type: "include", regex: /\b(?:for|to|provide(?:s|d)?|admitted\s+to)\s+((?:M\.?A\.?|Master\s+of\s+Arts)(?:\s+students?\s+in\s+(?:the\s+)?)?(?:\s+in\s+)?Statistics(?:\s+(?:students?|program))?|students?\s+in\s+(?:the\s+)?(?:M\.?A\.?|Master\s+of\s+Arts)\s+(?:in\s+)?Statistics\s+program)\b/gi },
    { type: "include", regex: /\b(?:for|to|provide(?:s|d)?|admitted\s+to)\s+((?:Statistics|STAT)\s+(?:Ph\.?D\.?|doctoral)(?:\s+program)?\s+students?)\b/gi },
    { type: "include", regex: /\bstudents?\s+in\s+(?:the\s+)?([^.;!?]{2,120}?\s+(?:program|department|track))\s+only\b/gi },
    { type: "include", regex: /\b((?:[A-Z][A-Za-z0-9&/.-]*\s+){0,8}(?:students?|majors?|candidates?|concentrators?))\s+only\b/g },
    { type: "include", regex: /\bopen\s+to\s+([^.;!?]{2,140}?\b(?:majors?|students?|candidates?|concentrators?)\b[^.;!?]{0,40}?\bonly)\b/gi },
    { type: "include", regex: /\bopen\s+to\s+([^.;!?]{2,140}?\b(?:majors?|majoring\s+in)\b[^.;!?]{0,40})/gi },
    { type: "level", regex: /\b((?:(?:undergraduate|graduate|doctoral|Ph\.?D\.?)\s+)?students?)\s+only\b/gi },
  ];
  const rules = new Map();
  for (const source of sources) {
    for (const { type, regex } of patterns) {
      regex.lastIndex = 0;
      for (const match of source.matchAll(regex)) {
        const target = String(match[1] || "").trim().replace(/\s+/g, " ").replace(/[,;]+$/, "");
        if (!target) continue;
        const namedProgram = /\b(?:major(?:s|ing)?|program|department|track|concentration|fellows?|scholars?|candidates?)\b/i.test(target)
          || /\b(?:QMSS|IEOR|MSBA|MSFE|MSAI|OR:EMS|OR:FE|MS&E|BFO|WGSS)\b/i.test(target)
          || /\bM\.?A\.?\s+(?:(?:students?\s+in\s+)?(?:the\s+)?(?:in\s+)?)?Statistics\b|\bMaster\s+of\s+Arts\s+in\s+Statistics\b|\bStatistics\s+(?:Ph\.?D\.?|doctoral)\b/i.test(target);
        const levelOnly = /\b(?:undergraduate|graduate|doctoral|Ph\.?D\.?)\s+students?\b/i.test(target);
        if (type === "level" && !levelOnly) continue;
        if (type !== "level" && !namedProgram) continue;
        const key = `${type}:${normalizedEligibilityText(target)}`;
        if (!rules.has(key)) rules.set(key, { type, target });
      }
    }
  }
  return [...rules.values()];
}

function approvalRequirementText(section) {
  const metadata = eligibilityMetadata(section);
  const official = String(metadata?.approvals || "").trim();
  if (official && /^none\.?$/i.test(official)) return "No approval required according to this catalog export.";
  if (official) return official;
  const described = catalogSentenceContaining(
    fullEligibilityDescription(section),
    /\b(?:permission|approval|application\s+(?:is\s+)?required|instructor\s+consent|departmental\s+(?:permission|approval))\b/i,
  );
  return described || "No approval requirement is published in the current catalog export.";
}

function allowedMajorsInRestriction(rule) {
  const clause = typeof rule === "string" ? rule : rule?.target || "";
  const ids = new Set();
  for (const [id, aliases] of Object.entries(PROFILE_MAJOR_PROGRAM_ALIASES)) {
    if (aliases.some((alias) => hasPhrase(clause, alias))) ids.add(id);
  }
  for (const code of Object.keys(DEPARTMENT_MAJOR_IDS)) {
    if (new RegExp(`(^|[^A-Z0-9])${code}(?=[^A-Z0-9]|$)`, "i").test(clause)) {
      DEPARTMENT_MAJOR_IDS[code].forEach((id) => ids.add(id));
    }
  }
  if (/\b(?:MSAI|M\.S\.\s*(?:program\s+in\s+)?artificial intelligence)\b/i.test(clause)) {
    ids.add("computer-science");
    ids.add("data-science");
  }
  if (ids.has("ma-statistics") || ids.has("statistics-phd")) ids.delete("statistics");
  return ids;
}

function majorRestrictionWarning(sections, profile) {
  if (!profile?.major) return null;
  const rules = [...new Map((sections || []).flatMap(academicRestrictionRules).map((rule) => [`${rule.type}:${normalizedEligibilityText(rule.target)}`, rule])).values()];
  const mismatches = rules.filter((rule) => {
    if (rule.type === "priority") return false;
    if (rule.type === "level") {
      if (/\b(?:undergraduate)\s+students?\b/i.test(rule.target)) return profile.stage !== "undergraduate";
      if (/\b(?:graduate|doctoral|Ph\.?D\.?)\s+students?\b/i.test(rule.target)) return profile.stage !== "graduate";
      return false;
    }
    const audience = allowedMajorsInRestriction(rule);
    if (rule.type === "exclude") return audience.has(profile.major);
    return audience.size ? !audience.has(profile.major) : true;
  });
  if (!mismatches.length) return null;
  return {
    rules,
    mismatches,
    message: mismatches.some((rule) => rule.type === "exclude") ? "Your major is excluded." : "Your major may not meet the restriction.",
  };
}

function courseRegistrationWarning(sections, profile = currentProfile()) {
  if (state.school !== "columbia") return null;
  const entries = Array.isArray(sections) ? sections : [];
  if (!entries.length) return null;
  const restrictions = entries.map((section) => Array.isArray(section.openTo) ? section.openTo : []);
  const restrictedSections = restrictions.filter((allowed) => allowed.length);
  const listedGroups = [...new Set(restrictedSections.flat())];
  const groups = profile && COURSE_REGISTRATION_GROUPS[profile.stage]?.[profile.school];
  let schoolRestricted = false;
  if (restrictedSections.length) {
    schoolRestricted = restrictedSections.some((allowed) =>
      !groups?.length || !allowed.some((group) => groups.includes(group)));
  }
  const majorWarning = majorRestrictionWarning(entries, profile);
  if (!schoolRestricted && !majorWarning) return null;
  return {
    listedGroups,
    majorRestrictions: majorWarning?.rules || [...new Map(entries.flatMap(academicRestrictionRules).map((rule) => [`${rule.type}:${normalizedEligibilityText(rule.target)}`, rule])).values()],
    message: schoolRestricted && majorWarning ? "School and major restrictions may apply."
      : schoolRestricted ? "School restriction applies."
        : majorWarning?.message || "Eligibility restriction applies.",
  };
}

function cardHTML(course, opts = {}) {
  const sec = course.sections;
  const one = course.section || course.sections[0];
  const instructorEntries = [...new Map(sec.map((section) => {
    if (section.instructor && section.instructor !== "Staff") {
      return [section.instructor, { name: section.instructor, recent: false }];
    }
    if (section.instructorPrevious) {
      return [section.instructorPrevious, { name: section.instructorPrevious, recent: true }];
    }
    return null;
  }).filter(Boolean)).values()];
  const firstInstructor = instructorEntries[0];
  const instructorNameParts = firstInstructor?.name.split(/\s*;\s*/).filter(Boolean) || [];
  const primaryInstructor = instructorNameParts[0] || "";
  const additionalInstructorCount = Math.max(0, instructorNameParts.length - 1) + Math.max(0, instructorEntries.length - 1);
  const instructorText = firstInstructor
    ? `${displayInstructorName(primaryInstructor)}${additionalInstructorCount ? ` +${additionalInstructorCount}` : ""}${firstInstructor.recent ? "†" : ""}`
    : "TBA";
  const instructorTitle = firstInstructor?.recent
    ? `${displayInstructorName(firstInstructor.name)} was the most recent assigned instructor. This section is currently listed as Staff/TBA.`
    : firstInstructor
      ? "Open instructor profile"
      : "Instructor not listed for this section";
  const credits = one.pointsLabel || one.points || course.minPoints;
  const meeting = meetingParts(one);
  const daysSet = new Set(one.days || []);
  const dayList = [1, 2, 3, 4, 5, 6, 7];
  const dayStrip = `
    <div class="day-strip">
      ${dayList.map((d) => {
        const active = daysSet.has(d);
        const label = d === 4 ? "R" : DAY_MINI[d - 1][0];
        return active
          ? `<button class="day-box active" data-day-filter="${d}" title="Filter by ${DAY_NAMES[d - 1]}">${label}</button>`
          : `<span class="day-box">${label}</span>`;
      }).join("")}
    </div>`;
  const timePill = `<button class="time-chip" data-act="cal" title="Add this section to your schedule">${esc(meeting.time)}</button>`;
  const an = enrollAnalysis(course);
  const termStart = semesterStart(state.term);
  const beforeTerm = Boolean(termStart && termStart > new Date().toISOString().slice(0, 10));
  const hasEnroll = course.enrolledTotal > 0;
  const pct = course.hasCapacity && course.capacityTotal
    ? Math.min(100, Math.round((course.enrolledTotal / course.capacityTotal) * 100)) : null;
  const pctClass = pct == null ? "" : pct < 40 ? "low" : pct < 80 ? "mid" : "high";
  const arrowDown = `<svg class="drop-arrow" viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v15"/><path d="m5 13 7 7 7-7"/></svg>`;
  const arrowUp = `<svg class="drop-arrow" viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5"/><path d="m5 11 7-7 7 7"/></svg>`;
  const enrolled = hasEnroll ? course.enrolledTotal : 0;
  const capacity = course.hasCapacity ? course.capacityTotal : null;
  const openSeats = capacity != null ? Math.max(0, capacity - enrolled) : null;
  const countTip = capacity != null ? `${enrolled} enrolled · ${capacity} seats total` : `${enrolled} enrolled`;
  const fillTip = pct != null ? `${pct}% of seats filled${openSeats != null ? ` · ${openSeats} open` : ""}` : "Capacity unknown";
  let dropTip = "No post-start enrollment data for this section.";
  let dropChip = `<span class="enroll-box drop muted" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">—</span>`;
  if (state.school === "miami" && (!an || !an.hasPostStart)) {
    if (beforeTerm) {
      dropTip = "Drop-rate tracking begins after classes start. This term is still in its registration period.";
      dropChip = `<span class="enroll-box drop muted" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">Pre-term</span>`;
    } else {
      dropTip = "Miami does not publish the enrollment history needed to calculate a drop rate for this term.";
      dropChip = `<span class="enroll-box drop muted" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">N/A</span>`;
    }
  }
  if (an && an.hasPostStart) {
    if (state.school === "miami" && an.samplePoints < 2) {
      dropTip = "Drop-rate tracking needs at least two post-start enrollment snapshots.";
      dropChip = `<span class="enroll-box drop muted" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">Tracking</span>`;
    } else if (an.ended) {
      dropTip = "Enrollment reached near zero — this is likely an ended or module section.";
      dropChip = `<span class="enroll-box drop muted" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">Ended</span>`;
    } else {
      const ratePct = Math.round(an.rate * 100);
      if (ratePct > 0) {
        const dropClass = ratePct >= 25 ? "high" : ratePct >= 12 ? "mid" : "";
        dropTip = `Enrollment fell ${ratePct}% from its opening peak to ${an.complete ? "the drop deadline" : "the latest available point"}.`;
        dropChip = `<span class="enroll-box drop ${dropClass}" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">${arrowDown}${ratePct}%</span>`;
      } else if (ratePct < 0) {
        dropTip = `Enrollment grew ${Math.abs(ratePct)}% from its opening peak to ${an.complete ? "the drop deadline" : "the latest available point"}.`;
        dropChip = `<span class="enroll-box drop up" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">${arrowUp}${Math.abs(ratePct)}%</span>`;
      } else {
        dropTip = "Enrollment is unchanged from its opening peak through the measured period.";
        dropChip = `<span class="enroll-box drop flat" data-tip="${esc(dropTip)}" title="${esc(dropTip)}">0%</span>`;
      }
    }
  }
  const analyticsHTML = `${pct != null ? `<div class="enroll-bar ${pctClass}" role="progressbar" aria-label="Seats filled" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" title="${esc(fillTip)}"><span style="width:${pct}%"></span></div>` : `<div class="enroll-bar-spacer"></div>`}
          <span class="enroll-box enroll-combo" data-tip="${esc(countTip)}${pct != null ? ` · ${esc(fillTip)}` : ""}" title="${esc(countTip)}${pct != null ? ` · ${esc(fillTip)}` : ""}">
            <b>${hasEnroll ? course.enrolledTotal : "—"}</b>${course.hasCapacity && course.capacityTotal ? `<span class="enroll-capacity">/<b>${course.capacityTotal}</b></span>` : ""}

          </span>
          ${dropChip}`;
  return `
    <div class="course-card" data-code="${esc(course.code)}" data-section="${esc(one.classId || "")}">
      <span class="stamp-shape" aria-hidden="true"></span><span class="ticket-puncture" aria-hidden="true"></span><span class="course-pin" aria-hidden="true"></span>
      <div class="cc-main">
        <div class="cc-title" title="${esc(course.title)}" data-full-title="${esc(course.title)}">${esc(course.title)}</div>
        <div class="cc-code-row">
          <span class="cc-code-tags">
            <span class="cc-code">${esc(course.code)}</span>
            <span class="chip section-chip">Section ${esc(sectionLabel(one))}</span>
          </span>
        </div>
        <div class="cc-meta">
          ${firstInstructor
            ? `<button class="info-pill instructor-pill" data-instructor="${esc(primaryInstructor)}" title="${esc(instructorTitle)}"><span>${esc(instructorText)}</span></button>`
            : `<span class="info-pill instructor-pill is-missing" title="${esc(instructorTitle)}"><span>${esc(instructorText)}</span></span>`}
          ${course.culpa ? `<span class="chip warn">CULPA ${course.culpa}</span>` : ""}
          <span class="chip term">${esc(termShort(state.term))}</span>
          ${one.type ? `<span class="chip" title="${esc(titleCaseLabel(one.type))}">${esc(courseTypeShort(one.type))}</span>` : ""}
          ${credits != null && String(credits).trim() ? `<span class="chip credits" title="${esc(credits)} credits">${esc(credits)} cr</span>` : ""}
        </div>
        <div class="cc-days-row">
          ${dayStrip}
          ${timePill}
        </div>
        ${opts.reason ? `<div class="cc-reason">${esc(opts.reason)}</div>` : ""}
      </div>
      <div class="cc-bottom">
        ${analyticsHTML}
        <div class="card-add-wrap">
          <button class="card-add" type="button" aria-label="Add to…" title="Add to…"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg></button>
          <div class="card-add-menu" hidden>
            <button type="button" data-act="cal">Add to schedule</button>
          </div>
        </div>
      </div>
    </div>`;
}

let titleFitFrame = 0;
function fitCourseCardTitles() {
  cancelAnimationFrame(titleFitFrame);
  titleFitFrame = requestAnimationFrame(() => {
    document.querySelectorAll("#course-list .cc-title, #search-results .cc-title, #department-courses .cc-title").forEach((title) => {
      title.style.removeProperty("font-size");
    });
  });
}

function decorateStampCards(selector) {
  const list = $(selector);
  if (!list) return;
  const cards = [...list.querySelectorAll(":scope > .course-card")];
  if (!cards.length) return;
  const columns = getComputedStyle(list).gridTemplateColumns
    .split(/\s+/)
    .filter((track) => Number.parseFloat(track) > 0.5).length || 1;
  const lastRowStart = Math.floor((cards.length - 1) / columns) * columns;
  const lastRowColumns = cards.length - lastRowStart;
  cards.forEach((card, index) => {
    const column = index % columns;
    const rowStart = Math.floor(index / columns) * columns;
    const rowColumns = rowStart === lastRowStart ? lastRowColumns : columns;
    card.classList.toggle("stamp-edge-left", column > 0);
    card.classList.toggle("stamp-edge-right", column < rowColumns - 1);
    card.classList.toggle("stamp-edge-bottom", index + columns < cards.length);
    card.style.setProperty("--stamp-column", String(column));
  });
}

let stampResizeFrame = 0;
function scheduleStampCardLayout() {
  cancelAnimationFrame(stampResizeFrame);
  stampResizeFrame = requestAnimationFrame(() => {
    ["#course-list", "#search-results", "#department-courses"].forEach((selector) => {
      decorateStampCards(selector);
    });
  });
}

// Short section-type codes for the ticket chip (full name stays in the tooltip).
const COURSE_TYPE_SHORT = {
  LECTURE: "LEC", SEMINAR: "SEM", INDEPENDENT: "IND", WORKSHOP: "WKS", DISCUSSION: "DIS", STUDIO: "STU",
  COLLOQUIA: "COL", LANGUAGE: "LANG", INTERNSHIP: "INT", LABORATORY: "LAB", "RESEARCH SEM": "RSEM",
  "TEACHING EXP": "TEACH", RECITATION: "REC", "STUDENT TEAC": "STEACH", "FIELD WORK": "FIELD",
  "ORAL/AURAL P": "ORAL", CONVERSATION: "CONV", TUTORIAL: "TUT", PROSEMINAR: "PROSEM", REHEARSAL: "REH", PRACTICA: "PRAC",
};
function courseTypeShort(type) {
  const key = String(type || "").trim().toUpperCase();
  return COURSE_TYPE_SHORT[key] || key.split(/\s+/)[0].slice(0, 5);
}

// Browse pages: numbered pages, 24 courses each, instead of "Load more".
const BROWSE_PAGE_SIZES = [24];
function browsePageSize() {
  return 24;
}
// Page numbers to show: first, last, and a window around the current page, with gaps as "…".
function browsePageItems(current, count) {
  const pages = new Set([0, count - 1, current - 1, current, current + 1]);
  if (current <= 2) [1, 2, 3].forEach((page) => pages.add(page));
  if (current >= count - 3) [count - 4, count - 3, count - 2].forEach((page) => pages.add(page));
  const sorted = [...pages].filter((page) => page >= 0 && page < count).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((page, index) => {
    if (index && page - sorted[index - 1] > 1) items.push(null);
    items.push(page);
  });
  return items;
}
function renderBrowsePager(total, size) {
  const pager = $("#browse-pager");
  if (!pager) return;
  const count = Math.ceil(total / size);
  if (!total) { pager.hidden = true; pager.innerHTML = ""; return; }
  pager.hidden = false;
  const current = state.browsePage;
  const arrow = (dir) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${dir < 0 ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"}"/></svg>`;
  const pages = count > 1 ? `
    <div class="pager-pages">
      <button type="button" class="pager-step" data-browse-page="${current - 1}" aria-label="Previous page" ${current <= 0 ? "disabled" : ""}>${arrow(-1)}</button>
      ${browsePageItems(current, count).map((page) => page == null
        ? `<input class="pager-jump" type="text" inputmode="numeric" placeholder="…" aria-label="Go to page (1–${count})" data-page-count="${count}">`
        : `<button type="button" class="pager-num${page === current ? " is-current" : ""}" data-browse-page="${page}" ${page === current ? 'aria-current="page"' : ""}>${page + 1}</button>`).join("")}
      <button type="button" class="pager-step" data-browse-page="${current + 1}" aria-label="Next page" ${current >= count - 1 ? "disabled" : ""}>${arrow(1)}</button>
    </div>` : "";
  // No page-size choice any more: just the page numbers, centred.
  if (!pages) { pager.hidden = true; pager.innerHTML = ""; return; }
  pager.innerHTML = `
    <span class="pager-spacer" aria-hidden="true"></span>
    ${pages}
    <span class="pager-spacer" aria-hidden="true"></span>`;
}

/* Board left panel: every filter laid out open (no dropdowns), each driving state.filters through the hidden #filters options. */
let boardSideDeptQuery = "";
function boardSideOptions(key) {
  return [...document.querySelectorAll(`#filters .filter-dd[data-filter="${key}"] .filter-dd-option`)]
    .map((o) => [o.dataset.value, o.textContent.trim()]);
}
function renderBoardSideExtras(list) {
  const panel = $("#filter-panel");
  if (!panel) return;
  let box = $("#board-side-extras");
  if (!box) {
    box = document.createElement("div");
    box.id = "board-side-extras";
    box.className = "board-side-extras";
    box.innerHTML = `<div class="bse-stats"></div><div class="bse-sections"></div>
      <div class="bse-group bse-depts"><div class="bse-head"><span class="bse-label">Department</span></div>
        <input class="bse-dept-search" type="search" placeholder="Find a department" aria-label="Find a department" autocomplete="off" spellcheck="false">
        <div class="bse-dept-list"></div></div>`;
    panel.querySelector(".filter-panel-head")?.after(box);
    box.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-bse-key]");
      if (!btn) return;
      const key = btn.dataset.bseKey;
      const fallback = key === "sort" ? "default" : "all";
      const value = state.filters[key] === btn.dataset.bseValue && key !== "sort" ? fallback : btn.dataset.bseValue;
      document.querySelector(`#filters .filter-dd[data-filter="${key}"] .filter-dd-option[data-value="${CSS.escape(value)}"]`)?.click();
    });
    box.querySelector(".bse-dept-search").addEventListener("input", (e) => {
      boardSideDeptQuery = e.target.value.trim().toLowerCase();
      renderBoardSideDepts();
    });
    $("#filter-clear")?.addEventListener("click", () => {
      boardSideDeptQuery = "";
      box.querySelector(".bse-dept-search").value = "";
      renderBoardSideDepts();
    });
  }
  const f = state.filters;
  const seats = list.reduce((sum, c) => sum + (c.hasCapacity ? Math.max(0, (c.capacityTotal || 0) - (c.enrolledTotal || 0)) : 0), 0);
  box.querySelector(".bse-stats").innerHTML = `
    <div><b>${list.length.toLocaleString()}</b><span>sections</span></div>
    <div><b>${seats.toLocaleString()}</b><span>open seats</span></div>`;
  const chip = (key, value, label) => `<button type="button" class="bse-chip" data-bse-key="${key}" data-bse-value="${esc(value)}" aria-pressed="${f[key] === value}">${esc(label)}</button>`;
  const shortSort = { default: "For you", title: "Title", points: "Credits", culpa: "CULPA" };
  const levelShort = (v, label) => label.split(" ")[0];
  const group = (label, key, items, cls = "") => items.length
    ? `<div class="bse-group"><span class="bse-label">${label}</span><div class="bse-chips ${cls}">${items.map(([v, l]) => chip(key, v, l)).join("")}</div></div>` : "";
  const opts = (key) => boardSideOptions(key).filter(([v]) => v !== "all");
  box.querySelector(".bse-sections").innerHTML = [
    group("Sort", "sort", boardSideOptions("sort").map(([v, l]) => [v, shortSort[v] || l.replace("Sort: ", "")])),
    group("Level", "level", opts("level").map(([v, l]) => [v, levelShort(v, l)])),
    group("Day", "day", opts("day").filter(([v]) => Number(v) <= 5).map(([v]) => [v, "MTWRF"[Number(v) - 1]])),
    group("Mode", "method", opts("method")),
    group("Campus", "campus", opts("campus")),
  ].join("");
  const counts = new Map();
  const keep = f.dept; f.dept = "all";
  searchCourses("").forEach((c) => { if (c.deptCode && matchesFilters(c)) counts.set(c.deptCode, (counts.get(c.deptCode) || 0) + 1); });
  f.dept = keep;
  box._deptCounts = counts;
  renderBoardSideDepts();
}
function renderBoardSideDepts() {
  const box = $("#board-side-extras");
  if (!box) return;
  const f = state.filters;
  const counts = box._deptCounts || new Map();
  const names = new Map(getSections().map((c) => [c.deptCode, c.dept]));
  const q = boardSideDeptQuery;
  let rows = [...counts].sort((x, y) => y[1] - x[1]);
  if (q) rows = rows.filter(([d]) => d.toLowerCase().includes(q) || (names.get(d) || "").toLowerCase().includes(q));
  rows = rows.slice(0, q ? 40 : 8);
  if (f.dept !== "all" && !rows.some(([d]) => d === f.dept)) rows.unshift([f.dept, counts.get(f.dept) || 0]);
  const all = `<button type="button" class="bse-dept" data-bse-key="dept" data-bse-value="all" aria-pressed="${f.dept === "all"}"><span>All departments</span><em>${[...counts.values()].reduce((a, b) => a + b, 0).toLocaleString()}</em></button>`;
  box.querySelector(".bse-dept-list").innerHTML = (q ? "" : all) + rows.map(([d, n]) =>
    `<button type="button" class="bse-dept" data-bse-key="dept" data-bse-value="${esc(d)}" aria-pressed="${f.dept === d}" title="${esc(names.get(d) || d)}"><span>${esc(d)}</span><em>${n}</em></button>`).join("")
    + (q && !rows.length ? `<p class="bse-empty">No department matches</p>` : "");
}

function renderBrowse() {
  const list = searchCourses("").filter(matchesFilters);
  sortCourses(list);
  renderBoardSideExtras(list);

  const size = browsePageSize();
  const count = Math.max(1, Math.ceil(list.length / size));
  state.browsePage = Math.max(0, Math.min(count - 1, state.browsePage || 0));
  const start = state.browsePage * size;
  const slice = list.slice(start, start + size);
  $("#course-list").innerHTML = slice.map((c) => cardHTML(c)).join("");
  fitCourseCardTitles();
  scheduleStampCardLayout();
  $("#load-more").hidden = true;
  renderBrowsePager(list.length, size);
  holdBareBoard();
  if (!list.length) $("#course-list").innerHTML = `<div class="board-empty" style="grid-column:1/-1"><b>No matching courses</b><span>Try removing a filter or two.</span>${activeFilterCount() ? `<button type="button" class="board-empty-clear" onclick="document.getElementById('filter-clear')?.click()">Clear filters</button>` : ""}</div>`;
}

function searchHash() {
  const params = new URLSearchParams();
  if (state.searchQuery) params.set("q", state.searchQuery);
  if (state.searchDepartment !== "all") params.set("dept", state.searchDepartment);
  if (state.searchInstructor) params.set("instructor", state.searchInstructor);
  return params.toString();
}

function syncSearchFields() {
  const course = $("#search");
  if (course) course.value = state.searchQuery;
}

function openSearch(query = "", options = {}) {
  state.searchQuery = String(options.course ?? query ?? "").trim();
  state.searchDepartment = options.department || "all";
  state.searchInstructor = String(options.instructor || "").trim();
  state.searchPage = 0;
  syncSearchFields();
  hideSearchSuggestions();
  switchView("search", { q: state.searchQuery });
}

let searchOverviewRequestId = 0;
let searchResultsRequestId = 0;

function interpretCourseSearch(query) {
  const source = String(query || "").replace(/\s+/g, " ").trim();
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const days = new Set();
  let cleaned = source;
  let timeOfDay = "";
  let startAfter = null;
  let startBefore = null;
  let modality = "";
  let instructorRank = "";
  if (/(?:(?:最低分|评分最低|教学分最低)(?:的)?(?:老师|教师)|最差(?:的)?(?:老师|教师))(?:的)?(?:课|课程)?/i.test(source)
    || /\b(?:lowest|worst)[ -]?(?:rated|score|scoring|teacher|instructor)/i.test(source)) {
    instructorRank = "lowest";
  } else if (/(?:(?:最高分|评分最高|教学分最高)(?:的)?(?:老师|教师)|最好(?:的)?(?:老师|教师))(?:的)?(?:课|课程)?/i.test(source)
    || /\b(?:highest|best)[ -]?(?:rated|score|scoring|teacher|instructor)/i.test(source)) {
    instructorRank = "highest";
  }
  const parseClock = (hour, minute, meridiem, context = "") => {
    let value = Number(hour);
    const minuteValue = Number(minute) || 0;
    const marker = String(meridiem || "").toLowerCase();
    if (marker === "pm" || /下午|晚上|傍晚/.test(context)) {
      if (value < 12) value += 12;
    } else if (marker === "am" || /上午|早上|凌晨/.test(context)) {
      if (value === 12) value = 0;
    } else if (/中午/.test(context) && value < 11) {
      value += 12;
    }
    return value * 60 + minuteValue;
  };
  const englishTime = source.match(/\b(after|before|from|around)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (englishTime) {
    const minutes = parseClock(englishTime[2], englishTime[3], englishTime[4]);
    if (englishTime[1].toLowerCase() === "before") startBefore = minutes;
    else if (englishTime[1].toLowerCase() === "around") {
      startAfter = minutes - 60;
      startBefore = minutes + 60;
    } else startAfter = minutes;
  }
  const chineseTime = source.match(/(上午|早上|中午|下午|晚上|傍晚)?\s*(\d{1,2})(?:[:点](\d{1,2}))?\s*(?:点)?\s*(以后|之后|后|以前|之前|前)/);
  if (chineseTime) {
    const minutes = parseClock(chineseTime[2], chineseTime[3], "", chineseTime[1] || "");
    if (/前/.test(chineseTime[4])) startBefore = minutes;
    else startAfter = minutes;
  }
  if (/(?:上午|早上|早晨|morning)/i.test(source)) timeOfDay = "morning";
  else if (/(?:中午|noon)/i.test(source)) timeOfDay = "noon";
  else if (/(?:下午|afternoon)/i.test(source)) timeOfDay = "afternoon";
  else if (/(?:晚上|傍晚|evening|night)/i.test(source)) timeOfDay = "evening";
  if (/(?:线上|网课|online|remote)/i.test(source)) modality = "online";
  else if (/(?:线下|面授|in[ -]?person|on campus)/i.test(source)) modality = "in-person";
  cleaned = cleaned
    .replace(/\b(?:after|before|from|around)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, " ")
    .replace(/(?:上午|早上|中午|下午|晚上|傍晚)?\s*\d{1,2}(?:[:点]\d{1,2})?\s*(?:点)?\s*(?:以后|之后|后|以前|之前|前)/g, " ")
    .replace(/(?:上午|早上|早晨|中午|下午|晚上|傍晚|线上|网课|线下|面授)/g, " ")
    .replace(/\b(?:morning|noon|afternoon|evening|night|online|remote|in[ -]?person|on campus)\b/gi, " ");
  const chineseDays = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };
  cleaned = cleaned.replace(/(?:周|星期|礼拜)([一二三四五六日天])/g, (_, day) => {
    days.add(chineseDays[day]);
    return " ";
  });
  const englishDays = {
    sunday: 0, sun: 0,
    monday: 1, mon: 1,
    tuesday: 2, tue: 2, tues: 2,
    wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4,
    friday: 5, fri: 5,
    saturday: 6, sat: 6,
  };
  cleaned = cleaned.replace(/\b(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi, (match) => {
    const day = englishDays[match.toLowerCase()];
    if (Number.isInteger(day)) days.add(day);
    return " ";
  });
  cleaned = cleaned
    .replace(/(?:开(?:设|课)?的?课程|开的课|上课的?课程|有课的?课程|课程|上课|开课|开设)/g, " ")
    .replace(/\b(?:courses?|classes?|sections?|offered|meeting|meets?|on|during|that|which|are|is)\b/gi, " ")
    .replace(/(?:(?:最低分|评分最低|教学分最低|最高分|评分最高|教学分最高|最差|最好)(?:的)?(?:老师|教师))(?:的)?(?:课|课程)?/g, " ")
    .replace(/\b(?:lowest|worst|highest|best)[ -]?(?:rated|score|scoring|teacher|instructor)(?:'s)?\s+(?:courses?|classes?)?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    source,
    query: cleaned,
    days: [...days].sort(),
    dayLabels: [...days].sort().map((day) => dayNames[day]),
    timeOfDay,
    startAfter,
    startBefore,
    modality,
    instructorRank,
    intent: courseSearchIntent(source),
  };
}

function courseSearchIntent(source) {
  const text = String(source || "");
  const goals = [];
  const add = (id, pattern) => {
    if (pattern.test(text)) goals.push(id);
  };
  add("recommendation", /(推荐|建议|想找|想选|适合|recommend|suggest|looking for|find me)/i);
  add("comparison", /(比较|对比|区别|还是|vs\.?|versus|compare|difference)/i);
  add("light-workload", /(轻松|水课|轻松一点|作业少|难|硬课|workload|easy|light|heavy|difficult|hard)/i);
  add("instructor-quality", /(评分|教学分|口碑|好老师|差老师|rating|reviews?|best professor|worst professor)/i);
  add("schedule-fit", /(时间|周[一二三四五六日天]|星期|上午|下午|晚上|早八|晚课|时间冲突|schedule|morning|afternoon|evening|time conflict)/i);
  add("eligibility-check", /(先修|前置|prereq|restriction|限制|本专业|跨专业|major|permission|approval)/i);
  add("no-prerequisite", /(无先修|不需要先修|没有先修|免先修|no prereq(?:uisite)?s?|without prereq(?:uisite)?s?)/i);
  add("open-seats", /(有空位|还有位置|名额|满员|容易进|难抢|open seats?|available|capacity|full|waitlist)/i);
  add("career-relevance", /(职业|就业|实习|工作|求职|行业|career|job|internship|industry)/i);
  add("skills", /(技能|学会|掌握|实践|动手|项目|skill|learn|hands-on|project)/i);
  add("level", /(入门|基础|进阶|高级|研究生|本科|intro|introductory|advanced|graduate|undergraduate)/i);
  add("modality-fit", /(线上|网课|线下|面授|online|remote|in-person|hybrid)/i);
  return [...new Set(goals)];
}

function searchOverviewData(query, rows) {
  const courseMap = new Map();
  const instructors = new Set();
  const compact = (value, limit) => String(value || "").replace(/\s+/g, " ").trim().slice(0, limit);
  for (const row of rows) {
    const section = row.section || row;
    const code = String(row.code || section.code || "").trim();
    if (!code) continue;
    let course = courseMap.get(code);
    if (!course) {
      course = {
        code,
        title: String(row.title || section.title || "").trim(),
        department: String(row.dept || section.dept || "").trim(),
        sections: 0,
        instructors: new Set(),
        enrolled: 0,
        capacity: 0,
        description: "",
        prerequisites: [],
        prerequisiteText: "",
        restrictions: new Set(),
        approvals: "",
        openTo: new Set(),
      };
      courseMap.set(code, course);
    }
    course.sections += 1;
    const instructor = String(section.instructor || row.instructor || "").trim();
    if (instructor && instructor !== "Staff") {
      course.instructors.add(instructor);
      instructors.add(instructor);
    }
    const enrolled = Number(section.enrolled);
    const capacity = Number(section.capacity);
    if (Number.isFinite(enrolled)) course.enrolled += enrolled;
    if (Number.isFinite(capacity)) course.capacity += capacity;
    if (!course.description) {
      course.description = compact(section.desc || row.desc || eligibilityMetadata(section)?.description, 900);
    }
    const prereqText = compact(catalogPrerequisiteText(section)?.text, 360);
    if (!course.prerequisiteText && prereqText) course.prerequisiteText = prereqText;
    for (const group of Array.isArray(section.prereqs) ? section.prereqs : []) {
      for (const prerequisite of Array.isArray(group) ? group : [group]) {
        const value = compact(prerequisite, 80);
        if (value && !course.prerequisites.includes(value)) course.prerequisites.push(value);
      }
    }
    for (const evidence of catalogRestrictionEvidence(section)) {
      const value = compact(`${evidence.label}: ${evidence.text}`, 420);
      if (value) course.restrictions.add(value);
    }
    const approvals = compact(approvalRequirementText(section), 260);
    if (!course.approvals && approvals) course.approvals = approvals;
    for (const value of Array.isArray(section.openTo) ? section.openTo : []) {
      const openTo = compact(value, 120);
      if (openTo) course.openTo.add(openTo);
    }
  }
  const courses = [...courseMap.values()]
    .map((course) => ({
      code: course.code,
      title: course.title,
      department: course.department,
      sections: course.sections,
      instructors: [...course.instructors],
      enrolled: course.enrolled,
      capacity: course.capacity,
      description: course.description,
      prerequisites: course.prerequisites.slice(0, 20),
      prerequisiteText: course.prerequisiteText,
      restrictions: [...course.restrictions].slice(0, 8),
      approvals: course.approvals,
      openTo: [...course.openTo].slice(0, 12),
    }));
  const meetingRows = [];
  const seenMeetingCourses = new Set();
  for (const row of rows) {
    const section = row.section || row;
    const code = String(row.code || section.code || "").trim();
    if (!code || seenMeetingCourses.has(code)) continue;
    seenMeetingCourses.add(code);
    meetingRows.push(row);
    if (meetingRows.length >= 6) break;
  }
  return {
    query,
    intent: courseSearchIntent(query),
    sectionCount: rows.length,
    courseCount: courses.length,
    instructorCount: instructors.size,
    courses: courses.slice(0, 6),
    meetings: meetingRows.map((row) => {
      const section = row.section || row;
      return {
        code: String(row.code || section.code || "").trim(),
        title: String(row.title || section.title || "").trim(),
        section: String(section.section || section.sectionLabel || "").trim(),
        instructor: String(section.instructor || "").trim(),
        days: Array.isArray(section.days) ? section.days : [],
        start: String(section.startLabel || "").trim(),
        end: String(section.endLabel || "").trim(),
        enrolled: Number.isFinite(Number(section.enrolled)) ? Number(section.enrolled) : null,
        capacity: Number.isFinite(Number(section.capacity)) ? Number(section.capacity) : null,
        location: String(section.location || "").trim(),
        meeting: String(section.meetingRaw || "").trim(),
        description: compact(section.desc || row.desc || eligibilityMetadata(section)?.description, 600),
        prerequisites: Array.isArray(section.prereqs) ? section.prereqs.slice(0, 10) : [],
        prerequisiteText: compact(catalogPrerequisiteText(section)?.text, 280),
        restrictions: catalogRestrictionEvidence(section).slice(0, 5).map((item) =>
          compact(`${item.label}: ${item.text}`, 320)),
        approvals: compact(approvalRequirementText(section), 220),
        openTo: Array.isArray(section.openTo) ? section.openTo.slice(0, 10) : [],
      };
    }),
  };
}

function enrichInstructorInsights(index, data) {
  if (!index?.instructors) return data;
  const insightCache = new Map();
  const insightFor = (name) => {
    if (!name || insightCache.has(name)) return insightCache.get(name);
    const profile = index.instructors[name];
    if (!profile) {
      insightCache.set(name, null);
      return null;
    }
    const offerings = instructorOfferings(profile);
    const metrics = instructorMetrics(offerings, profile);
    const insight = {
      name,
      teachingScore: metrics.score,
      reviewRating: metrics.reviewRating,
      reviewCount: metrics.reviewCount,
      terms: metrics.terms.length,
      courses: metrics.courses.length,
      enrollments: metrics.totalEnrolled,
    };
    insightCache.set(name, insight);
    return insight;
  };
  const departmentCodes = [...new Set(data.courses
    .map((course) => departmentCodeForCourse(course.code))
    .filter(Boolean))];
  const departmentRanks = new Map();
  for (const departmentCode of departmentCodes) {
    const ranked = aggregateDepartment(index, departmentCode).instructors || [];
    departmentRanks.set(departmentCode, new Map(ranked.map((row, position) => [
      row.name,
      { rank: position + 1, total: ranked.length },
    ])));
  }
  for (const course of data.courses) {
    const departmentCode = departmentCodeForCourse(course.code);
    const rankings = departmentRanks.get(departmentCode);
    course.instructorInsights = course.instructors
      .map((name) => {
        const insight = insightFor(name);
        if (!insight) return null;
        const rank = rankings?.get(name) || null;
        return {
          ...insight,
          department: departmentCode,
          departmentRank: rank?.rank || null,
          departmentInstructorCount: rank?.total || null,
        };
      })
      .filter(Boolean);
  }
  return data;
}

function searchOverviewHTML(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").trim().split("\n");
  const blocks = [];
  let list = [];
  let bulletCount = 0;
  const flushList = () => {
    if (!list.length) return;
    blocks.push(`<ul>${list.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`);
    list = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      if (bulletCount >= 6) continue;
      bulletCount += 1;
      list.push(trimmed.replace(/^[-*]\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1").slice(0, 190));
      continue;
    }
    flushList();
    blocks.push(`<p>${esc(trimmed).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`);
  }
  flushList();
  return blocks.join("");
}

function searchOverviewThinking(label) {
  return `<div class="search-ai-thinking">
    <span class="search-ai-thinking-mark" aria-hidden="true"><i></i><i></i><i></i></span>
    <span><b>${esc(label)}</b></span>
  </div>`;
}

function searchOverviewMentionedCodes(text) {
  const codes = [];
  const seen = new Set();
  for (const match of String(text || "").matchAll(/\b([A-Z]{2,5})\s*([A-Z]?\d{3,4})\b/g)) {
    const code = `${match[1]} ${match[2]}`.trim();
    const key = code.replace(/\s+/g, "").toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    codes.push(code);
  }
  return codes;
}

function searchOverviewTable(data, preferredCodes = []) {
  const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const meetingByCode = new Map(data.meetings.map((meeting) => [
    String(meeting.code || "").replace(/\s+/g, "").toUpperCase(),
    meeting,
  ]));
  const preferredRows = preferredCodes
    .map((code) => meetingByCode.get(String(code).replace(/\s+/g, "").toUpperCase()))
    .filter(Boolean);
  const rows = (preferredRows.length ? preferredRows : data.meetings).slice(0, 6);
  if (!rows.length) return "";
  return `<div class="search-ai-table-wrap">
    <table class="search-ai-table">
      <thead><tr><th>Course</th><th>Instructor</th><th>Meeting</th><th>Enrollment</th></tr></thead>
      <tbody>${rows.map((meeting) => {
        const days = meeting.days.map((day) => weekdayLabels[Number(day)]).filter(Boolean).join("/");
        const time = [meeting.start, meeting.end].filter(Boolean).join("–");
        const course = data.courses.find((item) => item.code === meeting.code);
        const instructorInsight = course?.instructorInsights?.find((item) =>
          item.name === meeting.instructor);
        const enrollment = meeting.capacity > 0
          ? `${meeting.enrolled ?? 0} / ${meeting.capacity}`
          : meeting.meeting || "—";
        return `<tr>
          <td data-label="Course"><b>${esc(meeting.code)}</b><span>${esc(meeting.title)}</span></td>
          <td data-label="Instructor"><b>${esc(meeting.instructor || "Staff")}</b>${instructorInsight
            ? `<small>${instructorInsight.teachingScore != null ? `Teaching ${instructorInsight.teachingScore}` : "Teaching —"}${instructorInsight.reviewRating != null ? ` · Reviews ${instructorInsight.reviewRating.toFixed(1)}/5` : " · Reviews —"}${instructorInsight.departmentRank ? ` · #${instructorInsight.departmentRank} in ${esc(instructorInsight.department)}` : ""}</small>`
            : ""}</td>
          <td data-label="Meeting">${esc(days || meeting.meeting || "TBA")}${time ? `<span>${esc(time)}</span>` : ""}${meeting.location ? `<small>${esc(meeting.location)}</small>` : ""}</td>
          <td data-label="Enrollment">${esc(enrollment)}</td>
        </tr>`;
      }).join("")}</tbody>
    </table>
  </div>`;
}

function typeSearchOverviewText(container, text, requestId) {
  if (!container) return;
  const clean = String(text || "").trim().slice(0, 5000);
  if (!clean) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    container.innerHTML = searchOverviewHTML(clean);
    return;
  }
  let index = 0;
  container.innerHTML = searchOverviewHTML(clean.slice(0, 1));
  const tick = () => {
    if (requestId !== searchOverviewRequestId) return;
    index = Math.min(clean.length, index + 8);
    container.innerHTML = searchOverviewHTML(clean.slice(0, index));
    if (index < clean.length) window.setTimeout(tick, 16);
  };
  window.setTimeout(tick, 16);
}

function renderSearchOverview(query, rows, onSettled) {
  const host = $("#search-ai-overview");
  if (!host) return;
  const data = searchOverviewData(query, rows);
  if (!query || (!data.sectionCount && !isAiAssistedSearchQuery(query))) {
    host.hidden = true;
    host.innerHTML = "";
    onSettled?.();
    return;
  }
  const requestId = ++searchOverviewRequestId;
  const settle = () => {
    if (requestId === searchOverviewRequestId) onSettled?.();
  };
  const localSummary = !data.sectionCount
    ? "<p>No sections match this search directly.</p>"
    : `<p><strong>${data.sectionCount}</strong> matching ${data.sectionCount === 1 ? "section" : "sections"} across <strong>${data.courseCount}</strong> ${data.courseCount === 1 ? "course" : "courses"}${data.instructorCount ? `, taught by ${data.instructorCount} listed ${data.instructorCount === 1 ? "instructor" : "instructors"}` : ""}. The verified matching sections are listed below.</p>`;
  host.hidden = false;
  host.innerHTML = `<section class="search-ai-overview-card">
    <div class="search-ai-overview-body" data-search-ai-overview-body>${searchOverviewThinking("Understanding your search")}</div>
    <div class="search-ai-table-stage" data-search-ai-table></div>
  </section>`;
  const showTable = (overviewData, preferredCodes = []) => {
    if (requestId !== searchOverviewRequestId) return;
    const tableHost = host.querySelector("[data-search-ai-table]");
    if (!tableHost) return;
    tableHost.innerHTML = searchOverviewTable(overviewData, preferredCodes);
    requestAnimationFrame(() => tableHost.classList.add("is-visible"));
    settle();
  };
  const generate = (overviewData) => {
    const body = host.querySelector("[data-search-ai-overview-body]");
    if (body) {
      body.innerHTML = searchOverviewThinking("Comparing teaching quality and schedule fit");
    }
    const ai = window.AntivergilAI?.searchOverview;
    if (typeof ai !== "function") {
      if (body) body.innerHTML = localSummary;
      showTable(overviewData);
      return;
    }
    Promise.resolve(ai({ query, results: overviewData }))
      .then((result) => {
        if (requestId !== searchOverviewRequestId) return;
        const text = typeof result === "string" ? result : result?.text;
        if (!text) {
          if (body) body.innerHTML = localSummary;
          showTable(overviewData);
          return;
        }
        if (body) typeSearchOverviewText(body, text, requestId);
        window.setTimeout(() => showTable(overviewData, searchOverviewMentionedCodes(text)), 260);
      })
      .catch(() => {
        if (requestId !== searchOverviewRequestId) return;
        if (body) body.innerHTML = localSummary;
        showTable(overviewData);
      });
  };
  loadInstructorIndex()
    .then((index) => {
      if (requestId !== searchOverviewRequestId) return;
      generate(enrichInstructorInsights(index, data));
    })
    .catch(() => generate(data));
}

async function renderSearchResults() {
  const requestId = ++searchResultsRequestId;
  const q = String(state.searchQuery || "").trim();
  const instructor = String(state.searchInstructor || "").trim();
  const department = state.searchDepartment || "all";
  const sub = $("#search-sub");
  const listEl = $("#search-results");
  const more = $("#search-more");
  if (!listEl) return;
  listEl.hidden = true;
  if (more) more.hidden = true;
  syncSearchFields();
  const hasQuery = Boolean(q || instructor || department !== "all");
  const interpreted = interpretCourseSearch(q);
  const baseList = hasQuery
    ? searchCoursesByFields({ course: interpreted.query || q, department, instructor })
    : [];
  let list = baseList.filter((row) => {
      const section = row.section || row;
      const days = Array.isArray(row.section?.days) ? row.section.days.map(Number) : [];
      const start = Number(section.start);
      const method = String(section.method || row.method || "");
      if (interpreted.days.length && !days.some((day) => interpreted.days.includes(day))) return false;
      if (Number.isFinite(interpreted.startAfter) && (!Number.isFinite(start) || start < interpreted.startAfter)) return false;
      if (Number.isFinite(interpreted.startBefore) && (!Number.isFinite(start) || start > interpreted.startBefore)) return false;
      if (interpreted.timeOfDay === "morning" && (!Number.isFinite(start) || start >= 12 * 60)) return false;
      if (interpreted.timeOfDay === "noon" && (!Number.isFinite(start) || start < 11 * 60 || start >= 14 * 60)) return false;
      if (interpreted.timeOfDay === "afternoon" && (!Number.isFinite(start) || start < 12 * 60 || start >= 17 * 60)) return false;
      if (interpreted.timeOfDay === "evening" && (!Number.isFinite(start) || start < 17 * 60)) return false;
      if (interpreted.modality === "online" && !/online|web|remote|hybrid|asynchronous/i.test(method)) return false;
      if (interpreted.modality === "in-person" && /online|web|remote|asynchronous/i.test(method)) return false;
      return true;
    });
  if (interpreted.instructorRank && list.length) {
    try {
      const index = await loadInstructorIndex();
      if (requestId !== searchResultsRequestId) return;
      const scoreByName = new Map();
      for (const row of list) {
        const section = row.section || row;
        const name = String(section.instructor || row.instructor || "").trim();
        if (!name || name === "Staff" || scoreByName.has(name)) continue;
        const profile = index?.instructors?.[name];
        if (!profile) continue;
        const rawScore = instructorMetrics(instructorOfferings(profile), profile).score;
        if (rawScore == null) continue;
        const score = Number(rawScore);
        if (Number.isFinite(score)) scoreByName.set(name, score);
      }
      const ranked = [...scoreByName.entries()]
        .sort((left, right) => interpreted.instructorRank === "lowest"
          ? left[1] - right[1]
          : right[1] - left[1]);
      const targetInstructors = new Set(ranked.slice(0, 2).map(([name]) => name));
      if (targetInstructors.size) {
        list = list.filter((row) => {
          const section = row.section || row;
          return targetInstructors.has(String(section.instructor || row.instructor || "").trim());
        });
      }
    } catch {}
  }
  if (interpreted.intent.includes("no-prerequisite") && list.length) {
    list = list.filter((row) => {
      const section = row.section || row;
      const prerequisites = Array.isArray(section.prereqs) ? section.prereqs.flat().filter(Boolean) : [];
      return prerequisites.length === 0;
    });
  }
  if (interpreted.intent.includes("open-seats") && list.length) {
    list = [...list].sort((left, right) => {
      const a = left.section || left;
      const b = right.section || right;
      const aOpen = Number(a.capacity) - Number(a.enrolled);
      const bOpen = Number(b.capacity) - Number(b.enrolled);
      return (Number.isFinite(bOpen) ? bOpen : -Infinity) - (Number.isFinite(aOpen) ? aOpen : -Infinity);
    });
  }
  let historicalMatches = [];
  let historicalHTML = "";
  const numericQuery = String(interpreted.query || q).trim();
  if (!list.length && /^\d{3,4}$/.test(numericQuery)) {
    historicalMatches = await historicalCourseNumberMatches(numericQuery);
    if (requestId !== searchResultsRequestId) return;
    historicalHTML = await historicalMatchCardsHTML(historicalMatches);
    if (requestId !== searchResultsRequestId) return;
  }
  const aiAssisted = isAiAssistedSearchQuery(q);
  if (aiAssisted && list.length) list = diversifySearchRows(list, 18, 2);
  if (sub) {
    const labels = [];
    if (q) labels.push(`<span class="search-query">“${esc(q)}”</span>`);
    if (department !== "all") labels.push(`<span class="search-query">${esc(department)}</span>`);
    if (instructor) labels.push(`<span class="search-query">${esc(instructor)}</span>`);
    sub.innerHTML = !list.length && historicalHTML && historicalMatchCardsHTML.note
      ? `<span class="search-count">${esc(historicalMatchCardsHTML.note)}</span>`
      : !list.length && historicalMatches.length
      ? `<span class="search-count">${historicalMatches.length} past catalog match${historicalMatches.length === 1 ? "" : "es"}</span>
         <span class="search-for">for</span> ${labels.join(" · ")}`
      : hasQuery
      ? `<span class="search-count"><b>${list.length}</b> result${list.length === 1 ? "" : "s"}</span>
         <span class="search-for">${department !== "all" || instructor ? "matching" : "for"}</span> ${labels.join(" · ")}`
      : `<span class="search-hint">Search by course, department, or instructor in the top bar.</span>`;
  }
  const limit = Math.min(list.length, (state.searchPage + 1) * state.pageSize);
  let resultsRevealed = false;
  const revealResults = () => {
    if (resultsRevealed) return;
    resultsRevealed = true;
    listEl.hidden = false;
    if (more) more.hidden = limit >= list.length;
    fitCourseCardTitles();
    scheduleStampCardLayout();
  };
  const emptyMessage = historicalMatches.length
      ? historicalHTML || historicalMatchesHTML(historicalMatches)
      : '<div class="notice info" style="grid-column:1/-1">No matching courses. Try another code, title or instructor.</div>';
  listEl.innerHTML = list.slice(0, limit)
    .map((course) => cardHTML(course))
    .join("") || emptyMessage;
  // Search shows only the course cards: no AI overview above them.
  searchOverviewRequestId += 1;
  const overviewHost = $("#search-ai-overview");
  if (overviewHost) { overviewHost.hidden = true; overviewHost.innerHTML = ""; }
  revealResults();
}

const rerenderSearchForAi = () => {
  if ((document.body.dataset.view || "") === "search") renderSearchResults();
};
document.addEventListener("antivergil-ai-ready", rerenderSearchForAi);
document.addEventListener("antivergil-ai-profile-ready", rerenderSearchForAi);

function sparklineSVG(series, w = 600, h = 100, key = "s", interactive = false) {
  if (!series || series.length < 2) return "";
  const values = series.map((p) => p[1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = series.map((p, i) => [
    24 + (i * (w - 48)) / (series.length - 1),
    h - 14 - ((p[1] - min) / span) * (h - 32),
  ]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${h - 10} L ${pts[0][0].toFixed(1)} ${h - 10} Z`;
  const gid = `g-${String(key).replace(/[^A-Za-z0-9]/g, "")}-${series.length}`;
  const dots = interactive ? series.map((p, i) => `
    <circle class="spark-dot-hit" cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="9"
      fill="transparent" data-date="${esc(p[0])}" data-value="${p[1]}"></circle>
    <circle class="spark-dot" cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="2.6" fill="#426b50" pointer-events="none"></circle>
  `).join("") : "";
  const svg = `
    <svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#426b50" stop-opacity="0.20"/>
          <stop offset="1" stop-color="#426b50" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${line}" fill="none" stroke="#426b50" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
    </svg>`;
  if (!interactive) return svg;
  const fmtDate = (d) => d.slice(5).replace("-", "/");
  const midIndex = Math.floor((series.length - 1) / 2);
  const yMid = Math.round((min + max) / 2);
  return `
    <div class="spark-wrap">
      <div class="chart-y"><span>${max}</span><span>${yMid}</span><span>${min}</span></div>
      <div class="chart-col">
        ${svg}
        <div class="chart-x">
          <span>${fmtDate(series[0][0])}</span>
          <span>${fmtDate(series[midIndex][0])}</span>
          <span>${fmtDate(series[series.length - 1][0])}</span>
        </div>
      </div>
      <div class="spark-tip" hidden></div>
    </div>`;
}

function bindSparklines(root) {
  root.querySelectorAll(".spark-wrap").forEach((wrap) => {
    const tip = wrap.querySelector(".spark-tip");
    wrap.querySelectorAll(".spark-dot-hit").forEach((dot) => {
      dot.addEventListener("mouseenter", () => {
        tip.textContent = `${dot.dataset.date} · ${dot.dataset.value} enrolled`;
        tip.hidden = false;
        const wr = wrap.getBoundingClientRect();
        const dr = dot.getBoundingClientRect();
        tip.style.left = `${Math.max(8, Math.min(wr.width - 150, dr.left - wr.left - 62))}px`;
        tip.style.top = `${Math.max(4, dr.top - wr.top - 36)}px`;
      });
      dot.addEventListener("mouseleave", () => { tip.hidden = true; });
    });
  });
}

function comparisonFor(code) {
  const key = normCode(code);
  return Object.entries(TERM_DATA).flatMap(([term, rows]) => {
    const deadline = termDropDeadline(term);
    return rows.filter((r) => normCode(r.code) === key).map((s) => {
      const clipped = (s.enrollSeries || []).filter(([d]) => !deadline || d <= deadline);
      const an = clipped.length > 1 ? enrollAnalysis({ series: withZeroBaseline(clipped) }, term) : null;
      return {
        term,
        section: s,
        enrolled: s.enrolled ?? 0,
        capacity: s.capacity ?? null,
        asOf: s.enrollLastDate || null,
        points: s.points,
        instructor: s.instructor || "TBA",
        meeting: meetingsOf([s])[0] || "Time TBA",
        drop: an ? { rate: an.rate, ended: an.ended, hasPostStart: an.hasPostStart } : null,
      };
    });
  });
}

function renderComparison(comp) {
  const terms = new Set(comp.map((x) => x.term));
  if (terms.size < 2) return "";
  const max = Math.max(...comp.map((x) => x.enrolled || 0), 1);
  const years = new Map();
  for (const item of comp) {
    const year = item.term.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(item);
  }
  const groups = [...years.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => [
      year,
      items.sort((a, b) =>
        b.term.localeCompare(a.term) ||
        String(sectionLabel(a.section)).localeCompare(String(sectionLabel(b.section)))),
    ]);
  const renderRow = (x) => {
    const fill = x.capacity != null
      ? Math.min(100, Math.round(((x.enrolled || 0) / x.capacity) * 100))
      : Math.round(((x.enrolled || 0) / max) * 100);
    const tone = fill < 40 ? "low" : fill < 80 ? "mid" : "high";
    let dropLabel = `<span class="cmp-drop muted">—</span>`;
    if (x.drop && x.drop.hasPostStart) {
      if (x.drop.ended) {
        dropLabel = `<span class="cmp-drop muted">Ended</span>`;
      } else {
        const pct = Math.round(x.drop.rate * 100);
        if (pct > 0) dropLabel = `<span class="cmp-drop ${pct >= 25 ? "high" : pct >= 12 ? "mid" : ""}">↓ ${pct}%</span>`;
        else if (pct < 0) dropLabel = `<span class="cmp-drop up">↑ ${Math.abs(pct)}%</span>`;
        else dropLabel = `<span class="cmp-drop flat">0%</span>`;
      }
    }
    return `
      <div class="cmp-row">
        <div class="cmp-left">
          <span class="cmp-term">${esc(termShort(x.term))}</span>
          <span class="cmp-sec">Section ${esc(sectionLabel(x.section))}</span>
        </div>
        <div class="cmp-mid">
          <div class="cmp-bar ${tone}"><span style="width:${fill}%"></span></div>
          <b>${x.enrolled || 0}${x.capacity != null ? ` / ${x.capacity}` : ""}</b>
          ${dropLabel}
        </div>
        <div class="cmp-inst" title="${esc(x.instructor)}">${esc(displayInstructorName(x.instructor))}</div>
      </div>`;
  };
  return `
    <div class="term-compare">
      <div class="ea-head"><h3>Term comparison</h3><span>Per section</span></div>
      ${groups.map(([year, items]) => `
        <section class="cmp-year-group">
          <div class="cmp-year-heading">
            <span>${esc(year)}</span>
            <small>${items.length} section${items.length === 1 ? "" : "s"}</small>
          </div>
          <div class="cmp-list">${items.map(renderRow).join("")}</div>
        </section>`).join("")}
      <div class="daily-note">Snapshots are taken at different points in each term. Registration-phase numbers are not final.</div>
    </div>`;
}

function renderEnrollAnalysis(course, an) {
  if (!an) return "";
  if (!an.hasPostStart) {
    return `
      <div class="enroll-analysis">
        <div class="ea-head"><h3>Enrollment</h3><span>${esc(an.end.d)}</span></div>
        <div class="ea-stats">
          <div><b>Current enrolled</b><span>${an.end.e}</span></div>
          <div><b>Term</b><span>${esc(termShort(state.term))}</span></div>
        </div>
        ${sparklineSVG(course.series, 600, 100, course.code, true)}
        <p class="ea-registration-status"><strong>Registration phase</strong><span>Week 1 and 2 comparisons appear after classes start.</span></p>
      </div>`;
  }
  if (an.ended) {
    return `
      <div class="enroll-analysis">
        <div class="ea-head"><h3>Enrollment trend</h3><span>${esc(an.end.d)}</span></div>
        <div class="ea-stats">
          <div><b>Week 1</b><span>${an.week1.e}</span></div>
          <div><b>Week 2</b><span>${an.week2.e}</span></div>
          <div><b>Latest</b><span>${an.end.e}</span></div>
        </div>
        ${sparklineSVG(course.series, 600, 100, course.code, true)}
        <div class="ea-note info">
          <b>Ended / module course</b>
          <span>Latest enrollment is near or at zero, which usually means the module has ended. It is not used as a difficulty signal.</span>
        </div>
      </div>`;
  }
  return `
    <div class="enroll-analysis">
      <div class="ea-head"><h3>Post-start enrollment</h3><span>${esc(an.end.d)}</span></div>
      <div class="ea-stats">
        <div><b>Opening peak</b><span>${an.base}</span></div>
        <div><b>Week 1</b><span>${an.week1.e}</span></div>
        <div><b>Week 2</b><span>${an.week2.e}</span></div>
        <div><b>${an.complete ? "At drop deadline" : "Latest"}</b><span>${an.end.e}</span></div>
      </div>
      ${sparklineSVG(course.series, 600, 100, course.code, true)}
      <div class="ea-hint">Drop rate compares the opening 14-day peak with the drop deadline${an.complete ? "" : " or latest available point"}.</div>
    </div>`;
}

function coursePermalink(code, term, section = "") {
  const slug = normCode(code).toLowerCase().replace(/\s+/g, "-");
  const params = new URLSearchParams({ term });
  if (section) params.set("section", section);
  if (state.school === "miami") params.set("school", "oxford");
  return `/course/${encodeURIComponent(slug)}/?${params}`;
}

function vergilSectionURL(term, callNumber) {
  if (state.school === "miami") return "https://miamioh.edu/courselist";
  const [year, semester] = term.split("-");
  const index = { Spring: 1, Summer: 2, Fall: 3, Winter: 0 }[semester];
  return index && /^\d{4,6}$/.test(String(callNumber))
    ? `https://vergil.columbia.edu/vergil/class/${year}${index}/${callNumber}`
    : "https://vergil.columbia.edu/vergil/";
}

async function bindEnrollmentAlert(button, status, term, callNumber, code) {
  const cloud = window.AntivergilScheduleCloud;
  const user = authUser;
  if (!button || !status || !user || !cloud?.enabled) return;
  function display(active, ready) {
    button.disabled = false;
    button.textContent = active ? "Email alerts on" : "Follow by email";
    button.setAttribute("aria-pressed", String(active));
    status.textContent = ready ? "" : "Email delivery pending.";
  }
  function showError(error) {
    if (error.status === 401) {
      button.hidden = true;
      const reconnect = document.createElement("a");
      reconnect.className = "course-email-reconnect";
      reconnect.href = "/login/?next=" + encodeURIComponent(coursePermalink(code, term, callNumber));
      reconnect.textContent = "Sign in for email alerts";
      status.replaceChildren(reconnect);
    } else {
      status.textContent = error.message;
    }
  }
  try {
    const { watches, ready } = await cloud.courseAlerts(user);
    let active = watches.some((watch) => watch.term === term && watch.callNumber === callNumber);
    display(active, ready);
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const result = await cloud.courseAlerts(user, { term, callNumber, enabled: !active });
        active = result.enabled;
        display(active, result.ready);
      } catch (error) {
        button.disabled = false;
        showError(error);
      }
    });
  } catch (error) {
    showError(error);
  }
}

function bindCourseCommunity(host, course, section, files) {
  if (!host) return;
  const cloud = window.AntivergilScheduleCloud;
  const user = authUser;
  const code = normCode(course);
  const signIn = () => {
    if (files) {
      const next = encodeURIComponent(coursePermalink(code, state.term, section));
      host.innerHTML = `<div class="course-files-access">
        <div><strong>Sign in to access course files</strong><p>Download materials or share a PDF with other students.</p></div>
        <a class="btn primary" href="/login/?next=${next}">Sign in</a>
      </div>`;
      return;
    }
    host.innerHTML = `<a class="btn ghost" href="/login/?next=${encodeURIComponent(coursePermalink(code, state.term, section))}">Sign in to ${files ? "access files" : "join the discussion"}</a>`;
  };
  if (!cloud?.enabled || !user) { signIn(); return; }
  const call = (method, body, id) => cloud.courseCommunity(user, code, { method, body, id, files });
  const status = host.querySelector("[role=status]");
  const list = host.querySelector("[data-community-list]");
  const form = host.querySelector("form");
  const field = form.elements.entry;
  const submit = form.querySelector("[type=submit]");
  let own = null;
  let downloadUnlocked = true;
  function courseStatus(state, title, message = "", detail = "", link = null) {
    if (!files) {
      status.textContent = message || title;
      return;
    }
    status.dataset.state = state;
    status.innerHTML = `<div class="course-status-card">
      <strong>${esc(title)}</strong>
      ${message ? `<span>${esc(message)}</span>` : ""}
      ${detail ? `<small>${esc(detail)}</small>` : ""}
      ${link ? `<a href="${esc(link.href)}" target="_blank" rel="noopener">${esc(link.label)}</a>` : ""}
    </div>`;
  }
  function failure(error) {
    if (files && error.status === 401) { signIn(); return; }
    const message = error.status === 401 ? "Reconnect Google to use this section." : error.message;
    if (files) {
      const blocked = error.code === "FILE_BLOCKED";
      const restricted = error.code === "UPLOADS_MUTED";
      if (restricted) {
        courseStatus(
          "error",
          "Uploads temporarily paused",
          message,
          "Uploads and community posting resume when the restriction lifts.",
        );
      } else if (blocked) {
        courseStatus(
          "error",
          "File not uploaded",
          message,
          "",
          { href: "/guidelines/", label: "View Community Guidelines" },
        );
      } else {
        courseStatus("error", "Upload failed", message, "Nothing was added to this course.");
      }
    } else {
      status.textContent = message;
    }
    if (error.status === 401) {
      const link = document.createElement("a");
      link.href = "/login/?next=" + encodeURIComponent(coursePermalink(code, state.term, section));
      link.textContent = "Reconnect";
      status.append(" ", link);
    }
  }
  async function load() {
    const result = await call("GET");
    if (files) {
      downloadUnlocked = Number(result.points) > 0;
      list.innerHTML = result.files.map((file) => {
        const title = String(file.name || "Shared PDF").replace(/\.pdf$/i, "");
        return `<li class="course-file-item">
          <button class="course-file-download${downloadUnlocked ? "" : " is-locked"}" type="button" data-download="${esc(file.id)}" title="${downloadUnlocked ? `Download ${esc(file.name)}` : "Upload a course PDF to unlock downloads"}"${downloadUnlocked ? "" : ' disabled aria-disabled="true"'}>
            <span class="course-file-icon" aria-hidden="true">PDF</span>
            <span class="course-file-copy"><strong>${esc(title)}</strong><small>${downloadUnlocked ? "PDF document" : "Upload to unlock download"}</small></span>
          </button>
          ${file.own ? `<button class="course-file-remove" type="button" data-remove="${esc(file.id)}">Remove</button>` : ""}
        </li>`;
      }).join("") || '<li class="course-files-empty">No files shared yet</li>';
      if (!downloadUnlocked) {
        courseStatus("info", "Downloads locked", "Upload a course PDF to unlock downloads. Uploading does not consume points.");
      }
      form.hidden = false;
    } else {
      own = result.own;
      const comments = own ? [{ ...own, author: "You" }, ...result.comments] : result.comments;
      list.innerHTML = comments.map((comment, index) => {
        const stars = Number.isInteger(comment.rating) && comment.rating >= 1 && comment.rating <= 5
          ? `<span class="course-review-score" aria-label="${comment.rating} out of 5 stars">${"★".repeat(comment.rating)}${"☆".repeat(5 - comment.rating)}</span>`
          : "";
        return `<li><div class="course-review-byline"><strong>${own && index === 0 ? "You · anonymous" : "Anonymous student"}</strong>${stars}</div><p>${esc(comment.body)}</p></li>`;
      }).join("") || '<li class="course-reviews-empty"><b>No reviews yet</b><span>Be the first to share how this course went.</span></li>';
      for (const option of form.querySelectorAll('[name="rating"]')) {
        option.checked = Number(option.value) === (own ? own.rating ?? 0 : Number(readCourseRatings()[code]?.value) || 0);
      }
      if (document.activeElement !== field) field.value = own?.body || "";
      submit.textContent = own ? "Update review" : "Post review";
      form.querySelector("[data-remove]").hidden = !own;
    }
    submit.disabled = files && (!field.files.length || !fileTitle.value.trim());
  }
  const fileName = files ? form.querySelector("[data-file-name]") : null;
  const fileTitle = files ? form.querySelector("[data-file-title]") : null;
  if (files) field.addEventListener("change", () => {
    const file = field.files[0];
    status.textContent = "";
    status.removeAttribute("data-state");
    fileName.textContent = file?.name || "";
    fileName.title = file?.name || "";
    fileTitle.value = file ? file.name.replace(/\.pdf$/i, "").slice(0, 145) : "";
    submit.disabled = !file || !fileTitle.value.trim();
  });
  if (files) fileTitle.addEventListener("input", () => {
    submit.disabled = !field.files.length || !fileTitle.value.trim();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    let pointResult = null;
    try {
      if (files) {
        const file = field.files[0];
        if (!file || file.size > 1048576) throw new Error("Choose a PDF up to 1 MB.");
        const cleanTitle = fileTitle.value.trim().replace(/[\\/\x00-\x1f]/g, "-").replace(/\.pdf$/i, "").slice(0, 145).trim();
        if (!cleanTitle) throw new Error("Enter a title for this PDF.");
        courseStatus("busy", "Reviewing PDF", "Reading every page and checking community safety. No points are used.");
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("The file could not be read."));
          reader.readAsDataURL(file);
        });
        pointResult = await call("PUT", { name: `${cleanTitle}.pdf`, content: data });
        form.reset();
        fileName.textContent = "";
        fileName.title = "";
      } else {
        const rating = Number(form.elements.rating.value) || null;
        await call("PUT", { body: field.value, rating });
        setCourseRating(code, rating);
      }
      await load();
      if (files) {
        courseStatus("success", "PDF uploaded", `+1 point${Number.isFinite(pointResult?.points) ? ` · ${pointResult.points} total` : ""}.`);
      } else {
        status.textContent = "Review saved.";
      }
    } catch (error) { failure(error); submit.disabled = false; }
  });
  host.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-remove], [data-download]");
    if (!action || action.disabled) return;
    action.disabled = true;
    try {
      if (action.hasAttribute("data-remove")) {
        const pointResult = await call("DELETE", undefined, action.dataset.remove || undefined);
        if (!files) { setCourseRating(code, null); field.value = ""; }
        await load();
        if (files) {
          courseStatus("success", "File removed", `${pointResult?.reversed ? "Same-day upload reversed: −1 point. " : ""}${Number.isFinite(pointResult?.points) ? `${pointResult.points} total.` : ""}`);
        } else {
          status.textContent = "Review removed.";
        }
      } else {
        const file = await call("GET", undefined, action.dataset.download);
        const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0))], { type: "application/pdf" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch (error) { failure(error); }
    finally { action.disabled = false; }
  });
  load().catch(failure);
}

function openOxfordCourse(code, sectionId = "") {
  const sections = state.courses.filter((course) => normCode(course.code) === normCode(code));
  if (!sections.length) return;
  state.modalCourse = { code, sectionId };
  const selected = sections.find((section) => section.classId === sectionId || String(section.callNumber) === sectionId) || sections[0];
  const instructorFact = selected.instructor && selected.instructor !== "Staff"
    ? displayInstructorName(selected.instructor)
    : selected.instructorPrevious
      ? `TBA · recent: ${displayInstructorName(selected.instructorPrevious)}`
      : "TBA";
  const coursePath = coursePermalink(code, state.term, selected.callNumber || selected.classId);
  state.courseReturnPath ||= location.pathname.startsWith("/course/") ? "/board/?school=oxford" : location.pathname + location.search;
  if (location.pathname + location.search !== coursePath) history.replaceState(history.state, "", coursePath);
  const body = $("#modal-body");
  body.innerHTML = `<div class="m-folder">
    <div class="m-folder-head">
      <div class="course-code-label">${esc(normCode(code))} · Section ${esc(sectionLabel(selected))}</div>
      <h2>${esc(selected.title)}</h2>
      <div class="m-sub">${esc(selected.dept || selected.deptCode || "")} · Miami University, Oxford</div>
    </div>
    <section class="m-folder-panel" id="m-panel-overview" data-mpanel="overview">
      <div class="course-overview">
        <div class="course-overview-main">
          <div class="course-seat-summary">
            <div><b>Enrolled</b><strong>${selected.enrolled ?? "—"}</strong></div>
            <div><b>Capacity</b><strong>${selected.capacity ?? "—"}</strong></div>
            <div><b>Open seats</b><strong>${Number.isFinite(selected.enrolled) && selected.capacity > 0 ? Math.max(0, selected.capacity - selected.enrolled) : "—"}</strong></div>
          </div>
          <div class="m-desc">${esc(selected.meetingRaw || "Meeting time not published.")}</div>
        </div>
        <aside class="course-overview-side" aria-label="Section details">
          <div class="course-facts">
            <div><b>Academic term</b><strong>${esc(termLabel(state.term))}</strong></div>
            <div><b>Credits</b><strong>${esc(selected.pointsLabel || selected.points || "—")}</strong></div>
            <div><b>Delivery</b><strong>${esc(selected.method || "TBA")}</strong></div>
            <div><b>Instructor</b><strong>${esc(instructorFact)}</strong></div>
          </div>
          <div class="course-entry-links"><a href="https://miamioh.edu/courselist" target="_blank" rel="noopener">Official Course List ↗</a></div>
        </aside>
      </div>
      <section class="course-section-details" aria-label="Course sections">
        <h3 class="section-title m-folder-section-title">Sections</h3>
        <div class="course-sections-scroll"><table class="sections-table">
          <thead><tr><th>Section</th><th>CRN</th><th>Days</th><th>Time</th><th>Location</th><th>Enrolled</th></tr></thead>
          <tbody>${sections.map((section) => `<tr class="${section.classId === selected.classId ? "selected" : ""}">
            <td>${esc(sectionLabel(section) || "—")}</td>
            <td>${esc(section.callNumber || "—")}</td>
            <td>${esc((section.days || []).map((day) => DAY_MINI[day - 1]).join("/") || "TBA")}</td>
            <td>${section.start == null ? "TBA" : esc(timeRangeLabel(section.start, section.end))}</td>
            <td>${esc(cleanLocation(section.location) || "TBA")}</td>
            <td>${section.enrolled ?? "—"}${section.capacity != null ? ` / ${section.capacity}` : ""}</td>
          </tr>`).join("")}</tbody>
        </table></div>
      </section>
    </section>
    <div class="modal-actions">
      <button class="btn primary" data-addcal="${esc(code)}">Add to schedule</button>
    </div>
  </div>`;
  body.querySelector("[data-addcal]")?.addEventListener("click", () => {
    addSectionsToSchedule(code, selected.classId);
    closeModal();
  });
  body.querySelector("[data-addplan]")?.addEventListener("click", () => addToPlan(code));
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
}

function openCourse(code, sectionId = "") {
  if (!profileAllowsCourse(code)) {
    toast("This course is outside your current undergraduate/graduate course range.");
    return;
  }
  if (state.school === "miami") {
    openOxfordCourse(code, sectionId);
    return;
  }
  const locked = !authUser;
  $(".modal")?.classList.toggle("is-course-locked", locked);
  const sections = state.courses.filter((c) => normCode(c.code) === normCode(code));
  if (!sections.length) return;
  state.modalCourse = { code, sectionId };
  const c = groupByCode(sections)[0];
  const selected = sections.find((s) => s.classId === sectionId || String(s.callNumber) === sectionId) || sections[0];
  const callNumber = String(selected.callNumber || "");
  const term = state.term;
  const currentPath = location.pathname + location.search;
  const coursePath = coursePermalink(c.code, term, callNumber || selected.classId);
  state.courseReturnPath ||= location.pathname.startsWith("/course/") ? "/board/" : currentPath;
  if (currentPath !== coursePath) history.replaceState(history.state, "", coursePath);
  const selectedCard = sectionToCard(selected);
  const body = $("#modal-body");
  const catalogPrerequisites = catalogPrerequisiteText(selected);
  const structuredPrereqHTML = renderPrereqs(selected.prereqs);
  const prereqHTML = structuredPrereqHTML || (catalogPrerequisites.text
    ? `${esc(catalogPrerequisites.text)}<small>Extracted from the full Course Description because structured prerequisite entries were unavailable.</small>`
    : "None listed in the current catalog data.");
  const eligibilityWarning = courseRegistrationWarning([selected]);
  const majorRestrictionRules = academicRestrictionRules(selected);
  const restrictionEvidence = catalogRestrictionEvidence(selected);
  const openToHTML = selected.openTo?.length
    ? selected.openTo.map((school) => esc(school)).join(", ")
    : majorRestrictionRules.length
      ? majorRestrictionRules.map((rule) => esc(rule.target)).join("; ")
      : restrictionEvidence.length
        ? "See the published catalog restriction note below."
        : "Not published in the current catalog export.";
  const majorRestrictionHTML = majorRestrictionRules.length
    ? majorRestrictionRules.map((rule) => {
      const label = rule.type === "exclude" ? "Excluded"
        : rule.type === "priority" ? "Priority"
          : rule.type === "level" ? "Enrollment level"
            : "Limited to";
      const target = rule.target.replace(/\bMA STATISTICS PROGRAM STUDENTS\b/i, "M.A. Statistics students");
      return `${label}: ${esc(target)}`;
    }).join("; ")
    : restrictionEvidence.length
      ? "See the published catalog restriction note below."
      : "No major-specific restriction is published in the current catalog export.";
  const restrictionNoteHTML = restrictionEvidence.length
    ? `<details class="course-restriction-source">
        <summary>Published catalog restriction note</summary>
        <dl>${restrictionEvidence.map((entry) => `<dt>${esc(entry.label)}</dt><dd>${esc(entry.text)}</dd>`).join("")}</dl>
      </details>`
    : "";
  const approvalText = approvalRequirementText(selected);
  const description = (c.sections.find((s) => s.desc?.trim())?.desc || "")
    .trim().replace(/^Description\.\s*/i, "") || "No description available.";
  const an = enrollAnalysis(selectedCard);
  const enrollmentHistory = an ? renderEnrollAnalysis(selectedCard, an) : "";
  const termComparison = renderComparison(comparisonFor(c.code));
  const academyPanel = window.AntivergilAcademy?.panelHTML(c.code) || "";
  body.innerHTML = `
    <div class="m-folder${locked ? " course-detail-locked" : ""}">
      <div class="m-folder-tabs" role="tablist" aria-label="Course details">
        <button class="m-folder-tab active" type="button" role="tab" id="m-tab-overview" aria-controls="m-panel-overview" aria-selected="true" data-mtab="overview">Overview</button>
        <button class="m-folder-tab" type="button" role="tab" id="m-tab-materials" aria-controls="m-panel-materials" aria-selected="false" tabindex="-1" data-mtab="materials">Materials</button>
        <button class="m-folder-tab" type="button" role="tab" id="m-tab-reviews" aria-controls="m-panel-reviews" aria-selected="false" tabindex="-1" data-mtab="reviews">Reviews</button>
        ${academyPanel ? '<button class="m-folder-tab" type="button" role="tab" id="m-tab-academy" aria-controls="m-panel-academy" aria-selected="false" tabindex="-1" data-mtab="academy">Resources</button>' : ""}
      </div>
      <div class="m-folder-head">
        <div class="course-code-label">${esc(c.code)} · Section ${esc(sectionLabel(selected))}</div>
        <h2>${esc(c.title)}</h2>
        <div class="m-sub"><button class="m-dept-link" type="button" data-department="${esc(c.deptCode)}">${esc(c.dept)}</button></div>
        <div class="modal-actions">
          <button class="btn primary" data-addcal="${esc(c.code)}">Add to schedule</button>
        </div>
      </div>
      <section class="m-folder-panel" id="m-panel-overview" role="tabpanel" aria-labelledby="m-tab-overview" data-mpanel="overview" tabindex="0">
        <div class="course-overview">
          <div class="course-overview-main">
            <h3 class="ov-label">About</h3>
            <div class="m-desc">${esc(description)}</div>
          </div>
          <aside class="course-overview-side" aria-label="Section details">
            <div class="course-facts">
              <div><b>Academic term</b><strong>${esc(termLabel(term))}</strong></div>
              <div><b>Credits</b><strong>${esc(selected.pointsLabel || (selected.points ?? "—"))}</strong></div>
              <div><b>Format</b><strong>${esc([selected.type, selected.method].filter(Boolean).join(" · ") || "TBA")}</strong></div>
              <div><b>Meets</b><strong>${selected.start == null ? "TBA" : esc([(selected.days || []).map((day) => DAY_SHORT[day - 1]).join(" / "), timeRangeLabel(selected.start, selected.end)].filter(Boolean).join(" · "))}</strong></div>
              ${selected.location ? `<div><b>Location</b><strong>${esc(cleanLocation(selected.location))}</strong></div>` : ""}
              <div><b>Instructor</b>${selected.instructor ? `<button class="instructor-link" type="button" data-instructor="${esc(selected.instructor)}">${esc(selected.instructor)}</button>` : "TBA"}</div>
            </div>
            <div class="course-entry-links">
              <a href="${esc(vergilSectionURL(term, callNumber))}" target="_blank" rel="noopener">Open Vergil ↗</a>
              ${!locked && /^\d{4,6}$/.test(callNumber) ? '<button type="button" id="course-email-alert" disabled>Follow by email</button>' : ""}
            </div>
            <p id="course-email-status" role="status"></p>
          </aside>
        </div>
        <section class="ov-block" aria-label="Enrollment">
          <h3 class="ov-label">Enrollment</h3>
          <div class="ov-block-body">
            <div class="course-seat-summary">
              <div><b>Enrolled</b><strong>${selected.enrolled ?? "—"}</strong></div>
              <div><b>Capacity</b><strong>${selected.capacity ?? "—"}</strong></div>
              <div><b>Open seats</b><strong>${Number.isFinite(selected.enrolled) && selected.capacity > 0 ? Math.max(0, selected.capacity - selected.enrolled) : "—"}</strong></div>
            </div>
            ${Number.isFinite(selected.enrolled) && selected.capacity > 0 ? `<div class="course-seat-meter${selected.enrolled >= selected.capacity ? " is-full" : ""}" role="img" aria-label="${selected.enrolled} of ${selected.capacity} seats taken"><b><i style="width:${Math.min(100, Math.round(selected.enrolled / selected.capacity * 100))}%"></i></b><span>${Math.round(selected.enrolled / selected.capacity * 100)}% full</span></div>` : ""}
            ${enrollmentHistory || termComparison ? `<div class="course-overview-history">${enrollmentHistory}${termComparison}</div>` : ""}
          </div>
        </section>
        <section class="ov-block" aria-label="Requirements">
          <h3 class="ov-label">Requirements</h3>
          <div class="ov-block-body m-grid">
            <div class="m-prereq-cell"><b>Prerequisites</b>${prereqHTML}</div>
            <div class="m-prereq-cell"><b>School access (Open To)</b><span>${openToHTML}</span></div>
            <div class="m-prereq-cell"><b>Major / program restrictions</b><span>${majorRestrictionHTML}</span>${eligibilityWarning ? `<span class="course-eligibility-note is-warning"><b aria-hidden="true">!</b>${esc(eligibilityWarning.message)}</span>` : ""}${restrictionNoteHTML}<small>Catalog exports can lag behind Vergil. Confirm the current rule before enrolling.</small></div>
            <div class="m-prereq-cell"><b>Approvals required</b><span>${esc(approvalText)}</span></div>
          </div>
        </section>
        ${(() => {
          const fields = window.AntivergilScholar?.fieldsForCourse?.(c.code) || [];
          return fields.length ? `<section class="ov-block" aria-label="Research fields">
          <h3 class="ov-label">Leads into research</h3>
          <div class="ov-block-body course-research">${fields.map((f) => `<button type="button" class="course-research-link" data-scholar-field="${esc(f.id)}"><b>${esc(f.name)}</b><span>${esc(f.level)} level</span></button>`).join("")}</div>
        </section>` : "";
        })()}
        <section class="ov-block" aria-label="All sections">
          <h3 class="ov-label">All sections</h3>
          <div class="ov-block-body course-sections-scroll"><table class="sections-table">
            <thead><tr><th>Section</th><th>Instructor</th><th>Days</th><th>Time</th><th>Location</th><th>Enrolled</th></tr></thead>
            <tbody>
            ${c.sections.map((s) => `
              <tr class="${s.classId === selected.classId ? "selected" : ""}">
                <td title="${esc(s.classId || "")}"><a href="${esc(coursePermalink(c.code, term, s.callNumber || s.classId))}">${esc(sectionLabel(s) || "—")}</a> · <a href="${esc(vergilSectionURL(term, s.callNumber))}" target="_blank" rel="noopener">Vergil ↗</a></td>
                <td>${s.instructor ? `<button class="instructor-link" type="button" data-instructor="${esc(s.instructor)}">${esc(s.instructor)}</button>` : "TBA"}</td>
                <td>${esc((s.days || []).map((d) => DAY_MINI[d - 1]).join("/") || "TBA")}</td>
                <td>${s.start != null ? esc(timeRangeLabel(s.start, s.end)) : "TBA"}</td>
                <td>${s.location
                  ? (matchBuilding(s.location)
                    ? `<button class="loc-link" data-loc="${esc(s.location)}" title="${esc(cleanLocation(s.location))}">${esc(cleanLocation(s.location))}</button>`
                    : esc(cleanLocation(s.location)))
                  : "TBA"}</td>
                <td>${s.enrolled != null ? s.enrolled : "—"}${s.capacity != null ? "/" + s.capacity : ""}</td>
              </tr>`).join("")}
            </tbody>
          </table></div>
        </section>
      </section>
      ${academyPanel ? `<section class="m-folder-panel" id="m-panel-academy" role="tabpanel" aria-labelledby="m-tab-academy" data-mpanel="academy" hidden>${academyPanel}</section>` : ""}
      <section class="m-folder-panel" id="m-panel-reviews" role="tabpanel" aria-labelledby="m-tab-reviews" data-mpanel="reviews" hidden>
        <div class="course-review-layout">
          <section aria-labelledby="course-discussion-title">
            <header class="course-review-head">
              <h3 id="course-discussion-title">Course reviews</h3>
              <span>Anonymous · from Columbia students</span>
            </header>
            <div id="course-discussion">
              <ul data-community-list></ul>
              <form class="course-review-compose">
                <div class="course-review-compose-head">
                  <b>Write a review</b>
                  <fieldset class="course-review-rating"><legend class="sr-only">Rating (optional)</legend>
                    <div>${[1, 2, 3, 4, 5].map((star) => `<label><input type="radio" name="rating" value="${star}" aria-label="${star} of 5 stars"><span aria-hidden="true">★</span></label>`).join("")}
                      <label class="course-rating-none"><input type="radio" name="rating" value="0" aria-label="No rating"><span>None</span></label>
                    </div>
                  </fieldset>
                </div>
                <label for="course-comment" class="sr-only">Your comment</label>
                <textarea id="course-comment" name="entry" maxlength="1000" rows="3" required placeholder="What should other students know? Workload, teaching, exams…"></textarea>
                <div class="course-review-compose-foot">
                  <small>Published anonymously to signed-in students.</small>
                  <div class="community-actions">
                    <button class="btn ghost" type="button" data-remove hidden>Remove review</button>
                    <button class="btn primary" type="submit" disabled>Post comment</button>
                  </div>
                </div>
              </form>
              <p role="status"></p>
            </div>
          </section>
          <aside aria-label="Ratings and external reviews">
            <h4 class="course-review-aside-title">Elsewhere</h4>
            <div class="culpa-review-host" id="culpa-review-host"></div>
          </aside>
        </div>
      </section>
      <section class="m-folder-panel" id="m-panel-materials" role="tabpanel" aria-labelledby="m-tab-materials" data-mpanel="materials" hidden>
        <section class="course-file-section" aria-labelledby="course-file-title">
          <header class="course-files-header">
            <h3 id="course-file-title">Shared files</h3>
            <span>PDF · 1 MB max</span>
          </header>
          <div id="course-files">
            <form class="course-files-upload" hidden>
              <label class="course-file-title-label"><span>Display title</span><input data-file-title type="text" maxlength="145" autocomplete="off" placeholder="Enter a clear file title" required></label>
              <label class="course-file-picker">
                <span>Choose PDF</span>
                <input id="course-file" name="entry" type="file" accept=".pdf,application/pdf" aria-label="Choose PDF" required>
              </label>
              <span class="course-file-selected" data-file-name aria-live="polite" title=""></span>
              <button class="btn primary" type="submit" disabled>Upload</button>
            </form>
            <div role="status" aria-live="polite"></div>
            <ul data-community-list></ul>
          </div>
        </section>
      </section>
      ${locked ? `
        <div class="course-lock-overlay">
          <div class="course-lock-card">
            <span class="course-lock-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
            </span>
            <b>Sign in to unlock course details</b>
            <span>Enrollment history, reviews, section data, and comparisons are available to Columbia students.</span>
            <button class="btn primary course-lock-signin" type="button">Continue with Google</button>
          </div>
        </div>` : ""}
    </div>
  `;
  bindEnrollmentAlert($("#course-email-alert"), $("#course-email-status"), term, callNumber, c.code);
  if (locked) {
    body.querySelector(".course-lock-signin")?.addEventListener("click", () => {
      try {
        sessionStorage.setItem(PENDING_COURSE_KEY, JSON.stringify({ code, sectionId }));
      } catch { /* ignore storage errors */ }
      redirectToLogin();
    });
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return;
  }
  const folderTabs = [...body.querySelectorAll(".m-folder-tab")];
  const loadedCommunity = new Set();
  const selectFolderTab = (name) => {
    if ((name === "reviews" || name === "materials") && !loadedCommunity.has(name)) {
      loadedCommunity.add(name);
      bindCourseCommunity($(name === "reviews" ? "#course-discussion" : "#course-files"), c.code, callNumber, name === "materials");
      if (name === "reviews") loadCulpaReviews(c.code, selected.instructor || "");
    }
    folderTabs.forEach((tab) => {
      const active = tab.dataset.mtab === name;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    body.querySelectorAll(".m-folder-panel").forEach((panel) => {
      panel.hidden = panel.dataset.mpanel !== name;
    });
    $(".modal").scrollTop = 0;
  };
  folderTabs.forEach((tab) => tab.addEventListener("click", () => selectFolderTab(tab.dataset.mtab)));
  body.querySelector(".m-folder-tabs")?.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const current = folderTabs.findIndex((tab) => tab.classList.contains("active"));
    const next = (current + (event.key === "ArrowRight" ? 1 : -1) + folderTabs.length) % folderTabs.length;
    selectFolderTab(folderTabs[next].dataset.mtab);
    folderTabs[next].focus();
  });
  body.querySelectorAll(".instructor-link").forEach((button) => {
    button.addEventListener("click", () => {
      const instructor = button.dataset.instructor;
      closeModal();
      openInstructor(instructor);
    });
  });
  body.querySelector(".m-dept-link[data-department]")?.addEventListener("click", () => {
    const department = body.querySelector(".m-dept-link[data-department]")?.dataset.department;
    closeModal();
    openDepartment(department);
  });
  body.querySelectorAll(".prereq-link").forEach((a) =>
    a.addEventListener("click", () => openCourse(a.dataset.code)));
  body.querySelectorAll(".loc-link").forEach((btn) =>
    btn.addEventListener("click", () => showLocation(btn.dataset.loc)));
  bindSparklines(body);
  body.querySelector("[data-addcal]")?.addEventListener("click", () => {
    addSectionsToSchedule(c.code, selected.classId);
  });
  body.querySelector("[data-addplan]")?.addEventListener("click", () => {
    addToPlan(c.code);
  });
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
}

function renderCulpaReviews(data, instructor, host) {
  const searchName = String(instructor || "").trim();
  const rmpQuery = `site:ratemyprofessors.com ${searchName} Columbia`;
  const rmpLink = searchName && !/^(faculty|tba)$/i.test(searchName)
    ? `<a class="review-outlink" href="https://www.google.com/search?q=${encodeURIComponent(rmpQuery)}" target="_blank" rel="noopener" title="RateMyProfessors profile pages are unavailable; search RMP on Google">Search RateMyProfessors</a>`
    : "";
  if (!data?.ok) {
    const message = "";
    host.innerHTML = `
      <div class="culpa-empty">
        <span>${message}</span>
        ${rmpLink}
      </div>`;
    return;
  }
  const reviews = data.reviews || [];
  const rating = data.averageRating != null ? Number(data.averageRating).toFixed(1) : "—";
  const reviewDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  host.innerHTML = `
    <section class="culpa-review-card">
      <div class="culpa-review-head">
        <div>
          <span class="culpa-kicker">CULPA · Student reviews</span>
          <h3>${esc(data.courseName || data.code)}</h3>
        </div>
        <div class="culpa-review-links">
          ${rmpLink}
          <a class="review-outlink" href="https://culpa.info/course/${encodeURIComponent(data.courseId)}" target="_blank" rel="noopener">Open on CULPA</a>
        </div>
      </div>
      <div class="culpa-review-summary">
        <div><b>${rating}</b><span>average rating</span></div>
        <div><b>${Number(data.reviewCount || reviews.length).toLocaleString("en-US")}</b><span>published reviews</span></div>
      </div>
      ${reviews.length ? `<div class="culpa-review-list">
        ${reviews.slice(0, 3).map((review) => `
          <article class="culpa-review">
            <div class="culpa-review-meta">
              <span>${"★".repeat(Math.max(1, Math.min(5, Number(review.rating) || 1)))}</span>
              <b>${esc(review.professor || "CULPA reviewer")}</b>
              <time>${esc(reviewDate(review.date))}</time>
            </div>
            <p title="${esc(review.content || "")}">${esc(review.content || "")}</p>
            ${review.workload ? `<small><b>Workload</b> ${esc(review.workload)}</small>` : ""}
          </article>`).join("")}
      </div>` : `<div class="culpa-empty">No published CULPA reviews for this course yet.</div>`}
      <p class="culpa-disclaimer">CULPA is an independent student-run review site. Reviews are anecdotal and are not official Columbia course evaluations.</p>
    </section>`;
}

async function loadCulpaReviews(code, instructor) {
  const host = $("#culpa-review-host");
  if (!host) return;
  const normalized = normCode(code);
  try {
    let data = culpaReviewCache.get(normalized);
    if (!data) {
      let response = await fetch(`/api/culpa-course?code=${encodeURIComponent(normalized)}`, { cache: "no-store" });
      if (!response.ok) {
        response = await fetch("data/culpa-reviews.json", { cache: "no-store" });
        if (response.ok) {
          const cache = await response.json();
          data = cache.courses?.[normalized] || { ok: false, unavailable: true, code: normalized, reviews: [] };
        }
      } else {
        data = await response.json();
      }
      if (!data) throw new Error("CULPA reviews unavailable");
      culpaReviewCache.set(normalized, data);
    }
    if (host.isConnected) renderCulpaReviews(data, instructor, host);
  } catch (_) {
    if (host.isConnected) {
      renderCulpaReviews({ ok: false, unavailable: true }, instructor, host);
    }
  }
}

function renderPrereqs(prereqs) {
  if (!prereqs || !prereqs.length) return "";
  const groups = prereqs.map((g) => {
    const codes = (Array.isArray(g) ? g : [g]).map((x) =>
      `<span class="prereq-link" data-code="${esc(x)}">${esc(x)}</span>`);
    return codes.length > 1 ? `(${codes.join(" or ")})` : codes.join("");
  });
  return groups.join(" and ");
}

function closeModal({ restoreCoursePath = true } = {}) {
  if (restoreCoursePath && state.courseReturnPath && location.pathname.startsWith("/course/")) {
    history.replaceState(history.state, "", state.courseReturnPath);
  }
  state.courseReturnPath = null;
  $("#modal").hidden = true;
  $(".modal")?.classList.remove("is-course-locked");
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
  state.modalCourse = null;
}

/* ============================================================
 * 历史学期
 * ============================================================ */
function renderHistory() {
  const sel = $("#term-select");
  const terms = [...SEMESTERS].sort((a, b) => b.term.localeCompare(a.term));
  sel.innerHTML = terms.map((s) =>
    `<option value="${esc(s.term)}" ${s.term === state.term ? "selected" : ""}>${esc(s.term)}</option>`).join("");
  updateHistoryLinks();
}

function makeTermInfo(term) {
  return {
    term,
    custom: true,
    json: `${MIRROR_BASE}/classes/${term}.json`,
    csv: `${MIRROR_BASE}/classes/${term}.csv`,
    enrollment: `${MIRROR_BASE}/classes-enrollment/${term}.json`,
  };
}

function loadCustomTerms() {
  if (!preferenceStorageAllowed()) return;
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_TERMS_KEY) || "[]");
    for (const t of saved) {
      if (!SEMESTERS.some((s) => s.term === t)) SEMESTERS.push(makeTermInfo(t));
    }
  } catch { /* ignore malformed storage */ }
}

function persistCustomTerms() {
  if (!preferenceStorageAllowed()) {
    try { localStorage.removeItem(CUSTOM_TERMS_KEY); } catch { /* ignore */ }
    return;
  }
  const custom = SEMESTERS.filter((s) => s.custom).map((s) => s.term);
  localStorage.setItem(CUSTOM_TERMS_KEY, JSON.stringify(custom));
}

function addCustomTerm() {
  const raw = ($("#new-term").value || "").trim();
  const m = raw.match(/^(\d{4})-(spring|summer|fall)$/i);
  if (!m) {
    toast("Use a term like 2028-Fall, 2029-Spring, or 2028-Summer.");
    return;
  }
  const term = `${m[1]}-${m[2][0].toUpperCase()}${m[2].slice(1).toLowerCase()}`;
  if (!SEMESTERS.some((s) => s.term === term)) {
    SEMESTERS.push(makeTermInfo(term));
    persistCustomTerms();
  }
  renderHistory();
  $("#term-select").value = term;
  updateHistoryLinks();
  $("#new-term").value = "";
  loadTerm();
}

function updateHistoryLinks() {
  const term = $("#term-select").value;
  const info = SEMESTERS.find((s) => s.term === term);
  if (!info) return;
  $("#load-enroll").hidden = !info.enrollment;
  $("#history-links").innerHTML = `
    <a href="${esc(info.json)}" target="_blank" rel="noopener">Download JSON</a>
    <a href="${esc(info.csv)}" target="_blank" rel="noopener">Download CSV</a>
    ${info.enrollment ? `<a href="${esc(info.enrollment)}" target="_blank" rel="noopener">Enrollment data</a>` : ""}
  `;
}

async function loadTerm() {
  const term = $("#term-select").value;
  const info = SEMESTERS.find((s) => s.term === term);
  if (!info) return;
  $("#history-loading").hidden = false;
  $("#history-error").hidden = true;
  $("#history-meta").textContent = "";
  try {
    const res = await fetch(info.json);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const normalized = raw.map((rec) => normalizeRecord(rec)).filter(isInScope);
    state.courses = normalized;
    state.term = term;
    TERM_DATA[term] = normalized;
    sectionCache = null;
    restoreProfileSchedule();
    buildFilters();
    renderBrowse();
    renderTermSwitch();
    renderCalendar();
    refreshMapPins();
    $("#history-meta").textContent = `Loaded ${term}: ${normalized.length} ${FOCUS_LABEL} sections. Open Browse to search them.`;
  } catch (err) {
    $("#history-error").hidden = false;
    $("#history-error").textContent = `Load failed: ${err.message}. Check your connection or download the raw file above.`;
  } finally {
    $("#history-loading").hidden = true;
  }
}

function buildEnrollmentMap(raw, term) {
  const deadline = termDropDeadline(term);
  const map = new Map();
  for (const r of raw) {
    let entries = Object.keys(r.enrollment || {}).sort().map((date) => {
      const [a, b] = String(r.enrollment[date] || "").split("/");
      return {
        date,
        enrolled: Number.parseInt(a, 10),
        capacity: /^\d+$/.test(b || "") ? Number.parseInt(b, 10) : null,
      };
    }).filter((p) => Number.isFinite(p.enrolled));
    if (!entries.length) continue;
    if (deadline) {
      const cut = entries.filter((p) => p.date <= deadline);
      if (cut.length) entries = cut;
    }
    const lastDate = entries[entries.length - 1].date;
    const series = [];
    let lastKept = null;
    for (const p of entries) {
      if (p.enrolled <= 0) continue;
      const recent = daysBetween(p.date, lastDate) <= 42;
      if (recent || !lastKept || daysBetween(lastKept, p.date) >= 7) {
        series.push([p.date, p.enrolled]);
        lastKept = p.date;
      }
    }
    const last = entries[entries.length - 1];
    if (!series.length) series.push([last.date, last.enrolled]);
    else if (series[series.length - 1][0] !== last.date) series.push([last.date, last.enrolled]);
    map.set(r.call_number, { last, series });
  }
  return map;
}

async function loadEnrollmentForTerm() {
  const term = $("#term-select").value;
  const info = SEMESTERS.find((s) => s.term === term);
  if (!info?.enrollment) return;
  const btn = $("#load-enroll");
  btn.disabled = true;
  btn.textContent = "Loading…";
  $("#history-meta").textContent = "Loading enrollment data (may be tens of MB)…";
  try {
    const res = await fetch(info.enrollment);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const map = buildEnrollmentMap(raw, term);
    let matched = 0;
    let snapshot = "";
    for (const c of state.courses) {
      const e = map.get(c.callNumber);
      if (e) {
        c.enrolled = e.last.enrolled;
        c.capacity = e.last.capacity;
        c.enrollSeries = e.series;
        c.enrollLastDate = e.last.date;
        matched++;
        if (e.last.date > snapshot) snapshot = e.last.date;
      }
    }
    groupedCache = null;
    sectionCache = null;
    buildFilters();
    renderBrowse();
    if (labIsVisible()) renderAnalysis();
    $("#history-meta").textContent = `Merged enrollment for ${matched} sections in ${term} (updated ${snapshot || "—"}).`;
  } catch (err) {
    $("#history-meta").textContent = `Enrollment load failed: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "Load enrollment";
  }
}

function normalizeRecord(rec) {
  const WEEKDAY = { M: 1, T: 2, W: 3, H: 4, R: 4, F: 5, S: 6, U: 7 };
  const toMin = (t) => {
    if (!t || !/^\d{1,2}:\d{2}(am|pm)$/i.test(t)) return null;
    const m = t.match(/^(\d{1,2}):(\d{2})(am|pm)$/i);
    let h = Number(m[1]); const min = Number(m[2]); const ap = m[3].toLowerCase();
    if (ap === "pm" && h !== 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    return h * 60 + min;
  };
  return {
    code: rec.course_code || "",
    title: rec.course_title || "",
    subtitle: rec.course_subtitle || null,
    desc: (rec.course_descr || "").slice(0, 900),
    dept: rec.department || "",
    deptCode: rec.department_code || "",
    instructor: rec.instructor || null,
    culpa: rec.instructor_culpa_reviews_count ?? null,
    wikipedia: rec.instructor_wikipedia_link || null,
    days: [...new Set(String(rec.scheduled_days || "").toUpperCase().replace(/[^A-Z]/g, "").split("").filter((d) => WEEKDAY[d]).map((d) => WEEKDAY[d]))],
    start: toMin(rec.scheduled_time_start),
    end: toMin(rec.scheduled_time_end),
    startLabel: rec.scheduled_time_start || null,
    endLabel: rec.scheduled_time_end || null,
    location: rec.location || null,
    campus: rec.campus || null,
    method: rec.method_of_instruction || null,
    points: parseFloat(String(rec.points || "").split("-")[0]) || null,
    pointsLabel: rec.points ? String(rec.points) : null,
    prereqs: Array.isArray(rec.prerequisites) ? rec.prerequisites : [],
    callNumber: rec.call_number || null,
    enrolled: rec.enrolled ?? null,
    capacity: rec.capacity ?? null,
    enrollSeries: Array.isArray(rec.enrollSeries) ? rec.enrollSeries : null,
    enrollLastDate: rec.enrollLastDate || null,
    classId: rec.class_id || null,
    openTo: Array.isArray(rec.open_to) ? rec.open_to : [],
    type: rec.type || null,
    link: rec.link || null,
  };
}

/* ============================================================
 * 推荐
 * ============================================================ */
function renderRecommendView() {
  const depts = [...new Set(state.courses.map((c) => c.deptCode).filter(Boolean))].sort();
  if (state.recDept !== "all" && !depts.includes(state.recDept)) {
    state.recDept = depts.includes("QMSS") ? "QMSS" : "all";
  }
  const label = $("#rec-dept-label");
  if (label) label.textContent = state.recDept === "all" ? "All departments" : state.recDept;
  const menu = $("#rec-dept-menu");
  if (menu) {
    const opts = [["all", "All departments"], ...depts.map((d) => [d, d])];
    menu.innerHTML = opts.map(([v, t]) =>
      `<button type="button" role="option" data-recv="${esc(v)}" class="${state.recDept === v ? "active" : ""}" aria-selected="${state.recDept === v}">${esc(t)}</button>`).join("");
  }
  const badge = $("#rec-term-badge");
  if (badge) badge.textContent = termShort(state.term);
  const sortEl = $("#rec-sort");
  if (sortEl) {
    sortEl.innerHTML = [["score", "Best matches"], ["open", "Most open"], ["stable", "Lowest drop"]]
      .map(([k, l]) => `<button class="btn small ${state.recSort === k ? "active" : ""}" data-recsort="${k}">${l}</button>`).join("");
  }
  runRecommend();
}

function renderTaken() {
  const el = $("#rec-taken");
  if (!el) return;
  el.innerHTML = state.taken.map((t) =>
    `<span class="tag">${esc(t)} <button data-x="${esc(t)}">×</button></span>`).join("");
  el.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.taken = state.taken.filter((x) => x !== b.dataset.x);
      renderTaken();
    }));
}

function addTaken(code) {
  code = normCode(code);
  if (code && !state.taken.includes(code)) { state.taken.push(code); renderTaken(); }
}

function prereqMet(course, takenSet) {
  if (!course.prereqs || !course.prereqs.length) return true;
  return course.prereqs.every((group) => {
    const g = Array.isArray(group) ? group : [group];
    return g.some((code) => takenSet.has(normCode(code)));
  });
}

function runRecommend() {
  const dept = state.recDept;
  const rows = [];
  for (const c of getSections()) {
    if (dept !== "all" && c.deptCode !== dept) continue;
    const type = String((c.section && c.section.type) || "").toUpperCase();
    if (/DISCUSSION|RECITATION|INDEPENDENT/.test(type)) continue;
    if (c.minPoints == null || c.minPoints <= 0) continue;
    const fill = c.hasCapacity && c.capacityTotal > 0 ? c.enrolledTotal / c.capacityTotal : null;
    if (fill == null || fill >= 1) continue;
    const an = enrollAnalysis(c);
    if (an && an.ended) continue;
    const dropKnown = !!(an && an.hasPostStart && !an.lowSample);
    const dropRate = dropKnown ? an.rate : null;
    const open = Math.max(0, Math.min(1, 1 - fill));
    const stability = dropRate == null ? 0.5 : Math.max(0, Math.min(1, 1 - dropRate));
    const score = open * 0.6 + stability * 0.4;
    const openSeats = Math.max(0, (c.capacityTotal || 0) - c.enrolledTotal);
    rows.push({ c, fill, openSeats, dropRate, dropKnown, score });
  }
  if (state.recSort === "open") {
    rows.sort((a, b) => a.fill - b.fill || b.score - a.score);
  } else if (state.recSort === "stable") {
    rows.sort((a, b) => {
      const da = a.dropRate == null ? 9 : a.dropRate;
      const db = b.dropRate == null ? 9 : b.dropRate;
      return da - db || b.score - a.score;
    });
  } else {
    rows.sort((a, b) => b.score - a.score || a.fill - b.fill);
  }
  const top = rows.slice(0, 18);
  state.recResult = top.map((x) => x.c);
  const meta = $("#rec-meta");
  if (meta) meta.textContent = `${dept === "all" ? "All departments" : dept} · ${rows.length} sections with open seats · ${termShort(state.term)}`;
  const res = $("#rec-results");
  if (res) {
    res.innerHTML = top.map(({ c, fill, openSeats, dropRate, dropKnown, score }) => {
      const dropLabel = !dropKnown
        ? "drop —"
        : dropRate > 0.005
          ? `drop ${Math.round(dropRate * 100)}%`
          : dropRate < -0.005
            ? `grew ${Math.round(-dropRate * 100)}%`
            : "stable";
      return cardHTML(c, { reason: `Score ${Math.round(score * 100)} · ${openSeats} open seat${openSeats === 1 ? "" : "s"} · ${Math.round(fill * 100)}% filled · ${dropLabel}` });
    }).join("") || `<div class="notice info" style="grid-column:1/-1">No sections with open seats for ${esc(dept)} in ${esc(termShort(state.term))}.</div>`;
  }
}

/* ============================================================
 * 选课人数分析
 * ============================================================ */
let analysisSort = "drop";

const LAB_DEVELOPMENT_INDEX = {
  periods: ["F20", "S21", "F21", "S22", "F22", "S23", "F23", "S24", "F24", "S25", "F25", "S26"],
  periodNames: [
    "Fall 2020",
    "Spring 2021",
    "Fall 2021",
    "Spring 2022",
    "Fall 2022",
    "Spring 2023",
    "Fall 2023",
    "Spring 2024",
    "Fall 2024",
    "Spring 2025",
    "Fall 2025",
    "Spring 2026",
  ],
  metrics: {
    overall: {
      label: "Overall",
      note: "Core rigor leads at 40%, followed by faculty bandwidth 30%, course supply 20%, and course friction 10%.",
      scaleNote: "Relative logit · best = 1.00 · small number = raw index",
      lowerBetter: false,
    },
    supply: {
      label: "Course supply",
      note: "Course breadth, section supply, and enrollment demand.",
      scaleNote: "Relative logit · best = 1.00 · small number = raw score",
      lowerBetter: false,
    },
    faculty: {
      label: "Faculty bandwidth",
      note: "Active teachers and teaching load per active teacher-term.",
      scaleNote: "Relative logit · best = 1.00 · small number = raw score",
      lowerBetter: false,
    },
    rigor: {
      label: "Core rigor",
      note: "Required-course workload and prerequisite depth. Higher means a heavier core, not an automatic quality rating.",
      scaleNote: "Relative logit · heavier core = 1.00 · small number = raw score",
      lowerBetter: false,
    },
    friction: {
      label: "Course friction",
      note: "Drop, capacity pressure, and scheduling fragility in required courses.",
      scaleNote: "Inverted logit · smoother core = 1.00 · small number = raw score",
      lowerBetter: true,
    },
  },
  series: [
    {
      key: "qmss",
      label: "QMSS",
      color: "#2e66d1",
      values: {
        overall: [64.3, 63.9, 67.7, 65.2, 66.4, 68.4, 66.5, 69.3, 69.4, 70.4, 70.8, 73.2],
        supply: [82.8, 84.0, 84.9, 85.3, 83.7, 85.3, 84.8, 83.8, 86.2, 87.4, 86.9, 89.9],
        faculty: [71.0, 69.9, 84.7, 78.6, 77.7, 85.5, 78.8, 87.2, 90.6, 90.3, 89.0, 90.9],
        rigor: [46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0, 46.0],
        friction: [20.0, 23.0, 30.8, 38.7, 20.8, 27.6, 25.4, 20.9, 34.2, 25.8, 17.4, 4.6],
      },
      coverage: {
        overall: [0.6, 0.6, 1.0, 1.0, 0.9, 1.0, 0.9, 1.0, 0.9, 1.0, 0.9, 0.9],
        friction: [0.0, 0.0, 1.0, 1.0, 0.9, 1.0, 0.9, 1.0, 0.9, 1.0, 0.8, 0.7],
      },
    },
    {
      key: "stat",
      label: "Statistics",
      color: "#0d9697",
      values: {
        overall: [78.3, 77.6, 78.4, 78.2, 78.2, 79.4, 79.3, 81.2, 80.8, 80.7, 80.0, 80.4],
        supply: [89.9, 87.2, 89.9, 88.9, 89.9, 89.3, 89.9, 89.0, 91.1, 90.8, 93.8, 90.8],
        faculty: [97.5, 98.0, 95.4, 96.3, 98.5, 97.8, 98.2, 99.1, 98.7, 97.8, 99.0, 96.3],
        rigor: [58.3, 58.3, 58.6, 58.6, 58.3, 58.6, 58.3, 61.5, 62.1, 61.5, 58.3, 58.3],
        friction: [23.0, 26.0, 17.1, 18.9, 26.8, 12.0, 14.2, 8.7, 18.4, 14.0, 17.8, 0.0],
      },
      coverage: {
        overall: [0.5, 0.6, 0.9, 0.9, 1.0, 0.8, 0.9, 1.0, 1.0, 0.8, 0.9, 0.9],
        friction: [0.0, 0.0, 0.8, 0.8, 1.0, 0.3, 0.8, 1.0, 1.0, 0.7, 0.6, 0.7],
      },
    },
    {
      key: "econ",
      label: "Economics",
      color: "#d07a2d",
      values: {
        overall: [72.4, 69.5, 73.3, 69.2, 73.6, 67.5, 72.3, 73.0, 74.1, 70.6, 73.0, 69.4],
        supply: [71.5, 57.9, 72.3, 60.9, 73.2, 60.8, 72.7, 63.6, 74.5, 63.9, 75.0, 64.3],
        faculty: [90.2, 88.7, 92.7, 88.7, 90.2, 84.3, 90.2, 89.9, 91.2, 89.9, 91.0, 89.9],
        rigor: [60.5, 61.2, 60.5, 61.2, 59.9, 61.2, 59.9, 61.2, 59.9, 60.1, 59.9, 60.1],
        friction: [32.0, 32.0, 32.0, 40.4, 20.0, 44.3, 32.0, 12.0, 21.0, 32.0, 32.0, 45.0],
      },
      coverage: {
        overall: [0.5, 0.6, 0.6, 1.0, 1.0, 1.0, 0.5, 1.0, 1.0, 0.6, 0.6, 1.0],
        friction: [0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.0, 0.0, 1.0],
      },
    },
  ],
};
const LAB_INDEX_METRIC_ORDER = ["overall", "rigor", "faculty", "supply", "friction"];

let labIndexMetric = "rigor";
let labIndexPeriod = LAB_DEVELOPMENT_INDEX.periods.length - 1;
let labIndexRenderedPositions = null;
let labIndexAnimationFrame = 0;
let labIndexPlotWidth = 0;
let labIndexResizeObserver = null;
const LAB_INDEX_DISPLAY_FLOOR = 0.85;
const labIndexLogitRanges = new Map();

function labIndexMean(metricKey, index) {
  const values = LAB_DEVELOPMENT_INDEX.series.map((series) => series.values[metricKey][index]);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function labIndexLogitRange(metricKey) {
  if (labIndexLogitRanges.has(metricKey)) return labIndexLogitRanges.get(metricKey);
  const metric = LAB_DEVELOPMENT_INDEX.metrics[metricKey];
  const values = LAB_DEVELOPMENT_INDEX.series.flatMap((series) =>
    series.values[metricKey].map((raw) => {
      const oriented = metric.lowerBetter ? 100 - raw : raw;
      const probability = Math.max(0.01, Math.min(0.99, oriented / 100));
      return Math.log(probability / (1 - probability));
    }));
  const range = { min: Math.min(...values), max: Math.max(...values) };
  labIndexLogitRanges.set(metricKey, range);
  return range;
}

function labIndexDisplayValue(metricKey, raw) {
  const metric = LAB_DEVELOPMENT_INDEX.metrics[metricKey];
  const oriented = metric.lowerBetter ? 100 - raw : raw;
  const probability = Math.max(0.01, Math.min(0.99, oriented / 100));
  const logit = Math.log(probability / (1 - probability));
  const range = labIndexLogitRange(metricKey);
  const normalized = (logit - range.min) / Math.max(0.0001, range.max - range.min);
  return LAB_INDEX_DISPLAY_FLOOR + (1 - LAB_INDEX_DISPLAY_FLOOR) * normalized;
}

function labIndexDisplayMean(metricKey, index) {
  return LAB_DEVELOPMENT_INDEX.series.reduce(
    (sum, series) => sum + labIndexDisplayValue(metricKey, series.values[metricKey][index]),
    0,
  ) / LAB_DEVELOPMENT_INDEX.series.length;
}

function labIndexSmoothPath(points, xs) {
  if (!points.length) return "";
  if (points.length === 1) return `M${xs[0].toFixed(1)} ${points[0].toFixed(1)}`;
  let path = `M${xs[0].toFixed(1)} ${points[0].toFixed(1)}`;
  for (let index = 1; index < points.length; index += 1) {
    const midX = (xs[index - 1] + xs[index]) / 2;
    path += ` C${midX.toFixed(1)} ${points[index - 1].toFixed(1)},${midX.toFixed(1)} ${points[index].toFixed(1)},${xs[index].toFixed(1)} ${points[index].toFixed(1)}`;
  }
  return path;
}

function labIndexFormat(value) {
  return Number(value).toFixed(1);
}

function labIndexDisplayFormat(value) {
  return Number(value).toFixed(2);
}

function paintLabIndexLines(svg, positions, xs, width, height, plot) {
  const seriesLayer = svg.querySelector("[data-lab-index-lines]");
  if (!seriesLayer) return;
  const meanY = positions.mean;
  const seriesMarkup = LAB_DEVELOPMENT_INDEX.series.map((series) => {
    const ys = positions[series.key];
    if (!ys) return "";
    const dots = ys.map((y, index) => {
      const partial = (series.coverage?.[labIndexMetric]?.[index] ?? 1) < 0.7;
      return `
        <circle class="lab-index-dot${partial ? " is-partial" : ""}" cx="${xs[index].toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="${partial ? "#f0f0eb" : series.color}" stroke="${partial ? series.color : "#f0f0eb"}"/>`;
    }).join("");
    return `
      <path class="lab-index-line" d="${labIndexSmoothPath(ys, xs)}" stroke="${series.color}" data-lab-series="${series.key}"/>
      ${dots}`;
  }).join("");
  const meanDots = meanY.map((y, index) => `
    <circle class="lab-index-mean-dot" cx="${xs[index].toFixed(1)}" cy="${y.toFixed(1)}" r="2.7"/>`).join("");
  seriesLayer.innerHTML = `
    <path class="lab-index-mean-line" d="${labIndexSmoothPath(meanY, xs)}"/>
    ${meanDots}
    ${seriesMarkup}`;
}

function updateLabIndexReadout() {
  const root = $("#program-development-index");
  if (!root) return;
  const metric = LAB_DEVELOPMENT_INDEX.metrics[labIndexMetric];
  const values = root.querySelector("[data-lab-index-values]");
  const label = root.querySelector("[data-lab-index-selected-year]");
  if (label) label.textContent = LAB_DEVELOPMENT_INDEX.periodNames[labIndexPeriod];
  if (values) {
    values.innerHTML = `
      ${LAB_DEVELOPMENT_INDEX.series.map((series) => `
        <span class="lab-index-reading">
          <i style="--series-color:${series.color}"></i>
          <span>${esc(series.label)}</span>
          <b>${labIndexDisplayValue(labIndexMetric, series.values[labIndexMetric][labIndexPeriod]).toFixed(3)}</b>
          <small>${labIndexFormat(series.values[labIndexMetric][labIndexPeriod])}</small>
        </span>`).join("")}
      <span class="lab-index-reading is-mean">
        <i></i><span>Cohort mean</span><b>${labIndexDisplayMean(labIndexMetric, labIndexPeriod).toFixed(3)}</b>
        <small>${labIndexFormat(labIndexMean(labIndexMetric, labIndexPeriod))}</small>
      </span>`;
  }
  const note = root.querySelector("[data-lab-index-note]");
  if (note) note.textContent = metric.note;
  const scaleNote = root.querySelector("[data-lab-index-scale-note]");
  if (scaleNote) {
    const hasPartial = LAB_DEVELOPMENT_INDEX.series.some(
      (series) => (series.coverage?.[labIndexMetric]?.[labIndexPeriod] ?? 1) < 0.7,
    );
    scaleNote.textContent = `${metric.scaleNote}${hasPartial ? " · hollow = partial history" : ""}`;
  }
  const coverage = root.querySelector("[data-lab-index-coverage]");
  if (coverage) {
    const partial = LAB_DEVELOPMENT_INDEX.series.some(
      (series) => (series.coverage?.[labIndexMetric]?.[labIndexPeriod] ?? 1) < 0.7,
    );
    coverage.textContent = partial ? "Partial data" : "Covered";
    coverage.classList.toggle("is-partial", partial);
  }
  root.querySelectorAll("[data-lab-index-metric]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.labIndexMetric === labIndexMetric));
  });
  root.querySelectorAll("[data-lab-index-period]").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.labIndexPeriod) === labIndexPeriod));
  });
}

/** Y domain fitted to the metric's plotted values (series and mean), padded and snapped to a nice step. */
function labIndexScale(metricKey) {
  const values = [];
  LAB_DEVELOPMENT_INDEX.periods.forEach((_, index) => {
    values.push(labIndexDisplayMean(metricKey, index));
    for (const series of LAB_DEVELOPMENT_INDEX.series) values.push(labIndexDisplayValue(metricKey, series.values[metricKey][index]));
  });
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(0.04, hi - lo);
  const rough = (span * 1.3) / 4;
  const step = [0.01, 0.02, 0.025, 0.05, 0.1, 0.2, 0.25].find((candidate) => candidate >= rough) || 0.25;
  const domainMin = Math.max(0, Math.floor((lo - span * 0.15) / step) * step);
  const domainMax = Math.min(1, Math.ceil((hi + span * 0.15) / step) * step);
  const ticks = [];
  for (let tick = domainMin; tick <= domainMax + step / 2; tick += step) ticks.push(Number(tick.toFixed(4)));
  return { domainMin, domainMax: Math.max(domainMax, domainMin + step), ticks };
}

function renderLabIndexChart({ animate = false } = {}) {
  const root = $("#program-development-index");
  const plot = root?.querySelector(".lab-index-plot");
  const svg = plot?.querySelector("svg");
  if (!root || !plot || !svg) return;
  const measuredWidth = Math.round(plot.getBoundingClientRect().width);
  const measuredHeight = Math.round(plot.getBoundingClientRect().height);
  if (measuredWidth < 240) return;
  const width = measuredWidth;
  const height = measuredHeight || (width < 560 ? 244 : 292);
  const metric = LAB_DEVELOPMENT_INDEX.metrics[labIndexMetric];
  const scale = labIndexScale(labIndexMetric);
  const left = width < 520 ? 34 : 48;
  const right = 14;
  const top = 16;
  const bottom = 30;
  const chartBottom = height - bottom;
  const chartWidth = width - left - right;
  const xs = LAB_DEVELOPMENT_INDEX.periods.map((_, index) =>
    left + (chartWidth * index) / Math.max(1, LAB_DEVELOPMENT_INDEX.periods.length - 1));
  const valueToY = (value) =>
    top + ((scale.domainMax - value) / Math.max(0.0001, scale.domainMax - scale.domainMin)) * (chartBottom - top);
  const targetPositions = {
    mean: LAB_DEVELOPMENT_INDEX.periods.map((_, index) => valueToY(labIndexDisplayMean(labIndexMetric, index))),
  };
  for (const series of LAB_DEVELOPMENT_INDEX.series) {
    targetPositions[series.key] = series.values[labIndexMetric].map((value) =>
      valueToY(labIndexDisplayValue(labIndexMetric, value)));
  }

  const selectedBandX = labIndexPeriod === 0
    ? left - 10
    : (xs[labIndexPeriod - 1] + xs[labIndexPeriod]) / 2;
  const selectedBandNextX = labIndexPeriod === xs.length - 1
    ? width - right + 10
    : (xs[labIndexPeriod] + xs[labIndexPeriod + 1]) / 2;
  const tickMarkup = scale.ticks.map((tick) => {
    const y = valueToY(tick);
    return `
      <line class="lab-index-grid" x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}"/>
      <text class="lab-index-y-label" x="${left - 9}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${labIndexDisplayFormat(tick)}</text>`;
  }).join("");
  const periodMarkup = xs.map((x, index) => {
    const showLabel = width >= 620 || index === 0 || index === xs.length - 1 || index % 2 === 0;
    return `
      <line class="lab-index-year-line" x1="${x.toFixed(1)}" y1="${top}" x2="${x.toFixed(1)}" y2="${chartBottom}"/>
      ${showLabel ? `<text class="lab-index-x-label ${index === labIndexPeriod ? "is-active" : ""}" x="${x.toFixed(1)}" y="${height - 8}" text-anchor="${index === 0 ? "start" : index === xs.length - 1 ? "end" : "middle"}">${LAB_DEVELOPMENT_INDEX.periods[index]}</text>` : ""}`;
  }).join("");
  const hitMarkup = xs.map((x, index) => {
    const start = index === 0 ? left : (xs[index - 1] + x) / 2;
    const end = index === xs.length - 1 ? width - right : (x + xs[index + 1]) / 2;
    return `<rect class="lab-index-hit" data-chart-period="${index}" x="${start.toFixed(1)}" y="${top}" width="${Math.max(1, end - start).toFixed(1)}" height="${chartBottom - top}"/>`;
  }).join("");

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("aria-label", `${metric.label} development index for QMSS, Statistics, and Economics from ${LAB_DEVELOPMENT_INDEX.periodNames[0]} to ${LAB_DEVELOPMENT_INDEX.periodNames.at(-1)}. ${metric.scaleNote}.`);
  svg.innerHTML = `
    <rect class="lab-index-selected-band" x="${selectedBandX.toFixed(1)}" y="${top}" width="${Math.max(1, selectedBandNextX - selectedBandX).toFixed(1)}" height="${chartBottom - top}"/>
    ${tickMarkup}
    ${periodMarkup}
    <line class="lab-index-baseline" x1="${left}" y1="${chartBottom}" x2="${width - right}" y2="${chartBottom}"/>
    <g data-lab-index-lines></g>
    <g>${hitMarkup}</g>`;

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const canAnimate = animate && labIndexRenderedPositions && labIndexPlotWidth === width && !reducedMotion;
  const startPositions = canAnimate ? labIndexRenderedPositions : targetPositions;
  if (labIndexAnimationFrame) cancelAnimationFrame(labIndexAnimationFrame);
  const drawFrame = (progress) => {
    const eased = 1 - (1 - progress) ** 3;
    const positions = {};
    for (const key of Object.keys(targetPositions)) {
      positions[key] = targetPositions[key].map((targetY, index) => {
        const startY = startPositions[key]?.[index] ?? targetY;
        return startY + (targetY - startY) * eased;
      });
    }
    labIndexRenderedPositions = positions;
    paintLabIndexLines(svg, positions, xs, width, height, plot);
  };
  if (!canAnimate) {
    drawFrame(1);
  } else {
    const startedAt = performance.now();
    const animateFrame = (now) => {
      const progress = Math.min(1, (now - startedAt) / 380);
      drawFrame(progress);
      if (progress < 1) labIndexAnimationFrame = requestAnimationFrame(animateFrame);
    };
    labIndexAnimationFrame = requestAnimationFrame(animateFrame);
  }
  labIndexPlotWidth = width;
  updateLabIndexReadout();
  svg.querySelectorAll("[data-chart-period]").forEach((hit) => {
    const activate = () => {
      const next = Number(hit.dataset.chartPeriod);
      if (next === labIndexPeriod) return;
      labIndexPeriod = next;
      renderLabIndexChart({ animate: false });
    };
    hit.addEventListener("pointermove", activate);
    hit.addEventListener("click", activate);
  });
}

function renderProgramDevelopmentIndex() {
  const root = $("#program-development-index");
  if (!root) return;
  if (!root.dataset.ready) {
    root.dataset.ready = "true";
    root.innerHTML = `
      <section class="lab-index-chart" aria-labelledby="lab-index-title">
        <header class="lab-index-head">
          <div class="lab-index-title-block">
            <span class="lab-index-kicker">Program signal · 2020–26 · by term</span>
            <h2 id="lab-index-title">Development index</h2>
            <p data-lab-index-note></p>
          </div>
          <div class="lab-index-switch" role="group" aria-label="Choose development index metric">
            ${LAB_INDEX_METRIC_ORDER.map((key) => `
              <button type="button" data-lab-index-metric="${key}" aria-pressed="${key === labIndexMetric}">${esc(LAB_DEVELOPMENT_INDEX.metrics[key].label)}</button>`).join("")}
          </div>
        </header>
        <div class="lab-index-legend" aria-label="Program legend">
          ${LAB_DEVELOPMENT_INDEX.series.map((series) => `<span><i style="--series-color:${series.color}"></i>${esc(series.label)}</span>`).join("")}
          <span class="is-mean"><i></i>Cohort mean</span>
          <small data-lab-index-scale-note></small>
        </div>
        <div class="lab-index-plot">
          <svg role="img" preserveAspectRatio="none"></svg>
        </div>
        <footer class="lab-index-footer">
          <div class="lab-index-periods" role="group" aria-label="Choose academic term">
            ${LAB_DEVELOPMENT_INDEX.periods.map((period, index) => `
              <button type="button" data-lab-index-period="${index}" aria-pressed="${index === labIndexPeriod}" aria-label="${LAB_DEVELOPMENT_INDEX.periodNames[index]}" title="${LAB_DEVELOPMENT_INDEX.periodNames[index]}">${period}</button>`).join("")}
          </div>
          <div class="lab-index-selected">
            <span>Selected</span><b data-lab-index-selected-year></b><em data-lab-index-coverage></em>
          </div>
          <div class="lab-index-values" data-lab-index-values></div>
        </footer>
      </section>`;
    root.addEventListener("click", (event) => {
      const metricButton = event.target.closest("[data-lab-index-metric]");
      if (metricButton) {
        labIndexMetric = metricButton.dataset.labIndexMetric;
        renderLabIndexChart({ animate: true });
        return;
      }
      const periodButton = event.target.closest("[data-lab-index-period]");
      if (periodButton) {
        labIndexPeriod = Number(periodButton.dataset.labIndexPeriod);
        renderLabIndexChart({ animate: false });
      }
    });
    if ("ResizeObserver" in window) {
      labIndexResizeObserver = new ResizeObserver(() => {
        requestAnimationFrame(() => renderLabIndexChart({ animate: false }));
      });
      labIndexResizeObserver.observe(root.querySelector(".lab-index-plot"));
    }
  }
  renderLabIndexChart({ animate: false });
}

function dailyHistoryForTerm() {
  return enrollHistoryCache.get(state.term) || null;
}

/** 按需加载某个学期的选课周期日志（data/enrollment-history/<term>.js）。 */
function loadEnrollHistory(term) {
  if (enrollHistoryCache.has(term)) return Promise.resolve(enrollHistoryCache.get(term));
  if (enrollHistoryLoading.has(term)) return enrollLoadChain;
  enrollHistoryLoading.add(term);
  enrollLoadChain = enrollLoadChain.then(() => new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = `data/enrollment-history/${term}.js`;
    s.onload = () => {
      const h = window.ENROLL_HISTORY;
      if (h && h.term) enrollHistoryCache.set(h.term, h);
      enrollHistoryLoading.delete(term);
      if (h?.term === state.term) renderDataFreshness();
      resolve(enrollHistoryCache.get(term) || null);
    };
    s.onerror = () => {
      enrollHistoryLoading.delete(term);
      resolve(null);
    };
    document.head.appendChild(s);
  }));
  return enrollLoadChain;
}

function dailyMetricsHTML(metrics, lastValue) {
  const values = [
    ["Sections", metrics ? metrics.sectionCount : "—"],
    ["Total enrolled", lastValue ? lastValue.totalEnrolled : "—"],
    ["Current enrolled", metrics ? `${metrics.totalEnrolled}${metrics.totalCap ? ` / ${metrics.totalCap}` : ""}` : "—"],
    ["Net change", lastValue ? (lastValue.netChange >= 0 ? "+" : "") + lastValue.netChange : "—"],
    ["Average drop-off", metrics && metrics.averageDropOff != null ? `${metrics.averageDropOff}%` : "—"],
    ["Added", lastValue ? `+${lastValue.added}` : "—"],
    ["Sections with ≥25% drop", metrics ? metrics.highDropCount : "—"],
    ["Dropped", lastValue ? `-${lastValue.dropped}` : "—"],
  ];
  return values.map(([label, value]) => `<div><b>${label}</b><span>${value}</span></div>`).join("");
}

function combinedFlowChartSVG(points, width = 900, height = 356) {
  if (!points.length) return "";
  const left = 46;
  const right = 42;
  const barTop = 18;
  const barBottom = Math.round(height * 0.66);
  const dividerY = Math.round(height * 0.715);
  const lineTop = Math.round(height * 0.77);
  const lineBottom = Math.min(Math.round(height * 0.94), height - 22);
  const axisY = height - 6;
  const plotW = width - left - right;
  const maxFlow = Math.max(...points.flatMap((point) => [point.added, point.dropped]), 1);
  const maxTotal = Math.max(...points.map((point) => point.total), 1);
  const slot = plotW / points.length;
  const barW = Math.max(1, Math.min(10, slot * 0.3));
  const flowHeight = barBottom - barTop;
  const totalHeight = lineBottom - lineTop;
  const fmt = (n) => Number(n).toLocaleString("en-US");

  const flowGrid = [maxFlow, maxFlow / 2, 0].map((value, index) => {
    const y = barTop + (flowHeight * index) / 2;
    return `
      <line class="flow-grid-line" x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}"/>
      <text class="flow-axis-label" x="${left - 9}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmt(Math.round(value))}</text>`;
  }).join("");

  const bars = points.map((point, index) => {
    const center = left + slot * index + slot / 2;
    const addX = center - barW - 0.35;
    const dropX = center + 0.35;
    const addHeight = (point.added / maxFlow) * flowHeight;
    const dropHeight = (point.dropped / maxFlow) * flowHeight;
    return `
      <rect class="flow-bar-add" x="${addX.toFixed(1)}" y="${(barBottom - addHeight).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(point.added ? 1.5 : 0, addHeight).toFixed(1)}" rx="1.5"/>
      <rect class="flow-bar-drop" x="${dropX.toFixed(1)}" y="${(barBottom - dropHeight).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(point.dropped ? 1.5 : 0, dropHeight).toFixed(1)}" rx="1.5"/>`;
  }).join("");

  const totalSlot = plotW / Math.max(1, points.length - 1);
  const linePoints = points.map((point, index) => [
    left + totalSlot * index,
    lineTop + (1 - point.total / maxTotal) * totalHeight,
  ]);
  const linePath = linePoints.map(([x, y], index) =>
    `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${(left + plotW).toFixed(1)} ${lineBottom} L ${left} ${lineBottom} Z`;

  const labelIndexes = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const labels = [...new Set(labelIndexes)].map((index) => {
    const x = left + slot * index + slot / 2;
    return `<text class="flow-axis-label flow-date-label" x="${x.toFixed(1)}" y="${axisY}" text-anchor="${index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}">${esc(points[index].date.slice(5).replace("-", "/"))}</text>`;
  }).join("");

  const hits = points.map((point, index) => `
    <rect class="flow-hit" x="${(left + slot * index).toFixed(1)}" y="${barTop}" width="${slot.toFixed(1)}" height="${lineBottom - barTop}"
      data-date="${esc(point.date)}" data-added="${point.added}" data-dropped="${point.dropped}" data-total="${point.total}"/>`).join("");

  return `
    <svg class="flow-chart" viewBox="0 0 ${width} ${height}" role="group" tabindex="0" aria-label="Interactive daily additions, drops, and cumulative enrollment">
      ${flowGrid}
      <line class="flow-baseline" x1="${left}" y1="${barBottom}" x2="${width - right}" y2="${barBottom}"/>
      ${bars}
      <line class="flow-pane-divider" x1="${left}" y1="${dividerY}" x2="${width - right}" y2="${dividerY}"/>
      <text class="flow-axis-label flow-right-label" x="${width - right + 9}" y="${lineTop + 3}" text-anchor="start">${(maxTotal / 1000).toFixed(1)}k</text>
      <path class="enrollment-line-area" d="${areaPath}"/>
      <path class="enrollment-line" d="${linePath}"/>
      <circle class="enrollment-line-dot" cx="${linePoints.at(-1)[0].toFixed(1)}" cy="${linePoints.at(-1)[1].toFixed(1)}" r="3"/>
      ${labels}
      ${hits}
    </svg>`;
}

function bindFlowChart(root) {
  const panel = root.querySelector(".flow-panel");
  const tip = root.querySelector(".flow-tooltip");
  const chart = root.querySelector(".flow-chart");
  if (!panel || !tip || !chart) return;
  const hits = [...root.querySelectorAll(".flow-hit")];
  let pinned = null;
  let keyboardIndex = Math.max(0, hits.length - 1);

  const setActive = (hit) => {
    root.querySelectorAll(".flow-hit.active").forEach((item) => item.classList.remove("active"));
    hit?.classList.add("active");
  };
  const show = (hit) => {
    const panelRect = panel.getBoundingClientRect();
    const hitRect = hit.getBoundingClientRect();
    setActive(hit);
    tip.innerHTML = `
      <b>${esc(hit.dataset.date)}</b>
      <span><em class="up">${Number(hit.dataset.added) ? "+" : ""}${Number(hit.dataset.added).toLocaleString("en-US")}</em> added</span>
      <span><em class="down">${Number(hit.dataset.dropped) ? "−" : ""}${Number(hit.dataset.dropped).toLocaleString("en-US")}</em> dropped</span>
      <span>${Number(hit.dataset.total).toLocaleString("en-US")} enrolled</span>`;
    tip.hidden = false;
    const x = hitRect.left - panelRect.left + hitRect.width / 2;
    const y = Math.max(4, hitRect.top - panelRect.top - 4);
    tip.style.left = `${Math.max(10, Math.min(panelRect.width - 190, x - 84))}px`;
    tip.style.top = `${y}px`;
  };
  const hide = () => {
    if (pinned) {
      show(pinned);
      return;
    }
    tip.hidden = true;
    setActive(null);
  };
  const nearestHit = (clientX) => hits.reduce((best, hit) => {
    const rect = hit.getBoundingClientRect();
    const distance = Math.abs(rect.left + rect.width / 2 - clientX);
    return !best || distance < best.distance ? { hit, distance } : best;
  }, null)?.hit;

  chart.addEventListener("pointermove", (event) => {
    const hit = nearestHit(event.clientX);
    if (hit) show(hit);
  });
  chart.addEventListener("pointerleave", hide);
  chart.addEventListener("click", (event) => {
    if (event.target.closest(".flow-hit")) return;
    const hit = nearestHit(event.clientX);
    if (!hit) return;
    pinned = pinned === hit ? null : hit;
    if (pinned) show(hit);
    else hide();
  });
  chart.addEventListener("focus", () => hits[keyboardIndex] && show(hits[keyboardIndex]));
  chart.addEventListener("blur", hide);
  chart.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    keyboardIndex = Math.max(0, Math.min(hits.length - 1, keyboardIndex + (event.key === "ArrowRight" ? 1 : -1)));
    show(hits[keyboardIndex]);
  });
  hits.forEach((hit) => {
    hit.addEventListener("click", (event) => {
      event.stopPropagation();
      pinned = pinned === hit ? null : hit;
      if (pinned) show(hit);
      else hide();
    });
    hit.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pinned = pinned === hit ? null : hit;
      if (pinned) show(hit);
      else hide();
    });
  });
}

function renderDailyHistory(metrics) {
  const box = $("#analysis-daily");
  labOverview = null;
  const h = dailyHistoryForTerm();
  box.hidden = false;
  if (!h) {
    box.innerHTML = `
      <div class="daily-head">
        <div><h3>Daily add / drop log</h3></div>
      </div>
      <div class="daily-stats analysis-total-stats">${dailyMetricsHTML(metrics, null)}</div>`;
    return;
  }
  const summary = h.summary || [];
  if (!summary.length) {
    box.innerHTML = `
      <div class="daily-head">
        <div>
          <h3>Daily add / drop log</h3>
        </div>
      </div>
      <div class="daily-stats analysis-total-stats">${dailyMetricsHTML(metrics, null)}</div>`;
    return;
  }
  const last = summary[summary.length - 1];
  const deptSet = new Set();
  for (const d of summary) for (const k of Object.keys(d.depts || {})) deptSet.add(k);
  const depts = [...deptSet].sort();
  if (state.dailyDept !== "all" && !deptSet.has(state.dailyDept)) state.dailyDept = "all";
  const dept = state.dailyDept;
  const lastValue = dept === "all" ? last : last?.depts?.[dept];
  const cyclePoints = summary.map((day) => {
    const values = dept === "all" ? day : day.depts?.[dept];
    return {
      date: day.date,
      added: values?.added || 0,
      dropped: values?.dropped || 0,
      netChange: values?.netChange || 0,
      total: values?.totalEnrolled || 0,
    };
  });
  const enrolled = lastValue?.totalEnrolled || 0;
  const capacity = lastValue?.totalCapacity || 0;
  const fillPct = capacity ? Math.min(100, Math.round((enrolled / capacity) * 100)) : 0;
  const openSeats = capacity ? Math.max(0, capacity - enrolled) : null;
  const weekNet = summary.slice(-7).reduce((sum, day) => {
    const value = dept === "all" ? day : day.depts?.[dept];
    return sum + (value?.netChange || 0);
  }, 0);
  const topMoves = (h.recent?.at(-1)?.top || [])
    .filter((move) => dept === "all" || String(move.code).startsWith(`${dept} `))
    .sort((a, b) => Math.abs(b.de) - Math.abs(a.de))
    .slice(0, 3);
  labOverview = { dept, cyclePoints, fillPct, enrolled, capacity, openSeats, topMoves };
  const latestLabel = h.complete ? "Complete through" : "Latest";
  const stat = (label, value, note = "") => `
    <div class="pulse-stat">
      <span>${label}</span>
      <b>${value}</b>
      ${note ? `<small>${note}</small>` : ""}
    </div>`;
  box.innerHTML = `
    <div class="daily-head">
      <div>
        <h3>Enrollment pulse</h3>
      </div>
      <div class="daily-head-side">
        <div class="filter-dd daily-dept-dd">
          <button class="filter-dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false">
            <span class="filter-dd-label">${esc(dept === "all" ? "All departments" : dept)}</span>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="filter-dd-menu" role="listbox" hidden>
            <input class="filter-dd-input" type="text" autocomplete="off" spellcheck="false" placeholder="Type to filter…" aria-label="Filter departments" />
            <div class="filter-dd-options">
              <button class="filter-dd-option" type="button" role="option" data-dvalue="all" class="${dept === "all" ? "active" : ""}" aria-selected="${dept === "all"}">All departments</button>
              ${depts.map((d) => `<button class="filter-dd-option" type="button" role="option" data-dvalue="${esc(d)}" class="${d === dept ? "active" : ""}" aria-selected="${d === dept}">${esc(d)}</button>`).join("")}
            </div>
          </div>
        </div>
        <div class="daily-badge" title="${esc(latestLabel)} ${esc(h.complete ? h.dropDeadline : h.latestDate)}"><span class="daily-badge-prefix">${h.complete ? "Final as of" : "Updated"} </span><time datetime="${esc(h.complete ? h.dropDeadline : h.latestDate)}">${esc(labDateLabel(h.complete ? h.dropDeadline : h.latestDate))}</time></div>
      </div>
    </div>
    <div class="pulse-stats">
      ${stat("Enrolled", enrolled.toLocaleString("en-US"), capacity ? `of ${capacity.toLocaleString("en-US")} seats` : "")}
      ${stat("Seats filled", `${fillPct}%`, openSeats == null ? "" : `${openSeats.toLocaleString("en-US")} open`)}
      ${stat("7-day net", `${weekNet >= 0 ? "+" : ""}${weekNet.toLocaleString("en-US")}`)}
      ${stat("Today added", lastValue?.added ? `+${lastValue.added.toLocaleString("en-US")}` : "0")}
      ${stat("Today dropped", lastValue?.dropped ? `−${lastValue.dropped.toLocaleString("en-US")}` : "0")}
    </div>
  `;
  const dd = box.querySelector(".daily-dept-dd");
  const ddBtn = dd?.querySelector(".filter-dd-btn");
  const ddMenu = dd?.querySelector(".filter-dd-menu");
  const ddInput = dd?.querySelector(".filter-dd-input");
  ddBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const wasOpen = dd.classList.contains("open");
    closeFilterMenus();
    if (!wasOpen) {
      dd.classList.add("open");
      if (ddMenu) {
        ddMenu.hidden = false;
        dd.querySelectorAll(".filter-dd-option").forEach((option) => { option.hidden = false; });
        if (ddInput) ddInput.value = "";
        requestAnimationFrame(() => ddInput?.focus({ preventScroll: true }));
      }
      ddBtn.setAttribute("aria-expanded", "true");
    }
  });
  ddInput?.addEventListener("input", () => {
    const query = ddInput.value.trim().toLowerCase();
    dd.querySelectorAll(".filter-dd-option").forEach((option) => {
      option.hidden = !!query && !option.textContent.toLowerCase().includes(query);
    });
  });
  ddInput?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeFilterMenus();
      ddBtn?.focus();
      return;
    }
    if (e.key !== "Enter") return;
    const first = [...dd.querySelectorAll(".filter-dd-option")].find((option) => !option.hidden);
    if (!first) return;
    e.preventDefault();
    state.dailyDept = first.dataset.dvalue;
    closeFilterMenus();
    renderAnalysis();
  });
  ddMenu?.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", () => {
      state.dailyDept = b.dataset.dvalue;
      closeFilterMenus();
      renderAnalysis();
    });
  });
}

/** The Lab is open to everyone: every table, chart, CSV export and the development index.
 * The row limit and lock cards below only apply if labHasAccess() is ever gated again. */
const LAB_FREE_ROWS = 3;
function labHasAccess() {
  return true;
}

function labLockHTML(kind) {
  const [title, line] = {
    rows: ["See all courses", "Full table and CSV export for Supporters."],
    index: ["Development index", "Available to Supporters."],
    trends: ["See every department", "All departments' trends for Supporters."],
    bottle: ["See every bottleneck", "The full ranking and network for Supporters."],
    campus: ["See every building", "All buildings and the hour-by-hour map for Supporters."],
    campusMap: ["See the campus map", "Every building's peak hour and who is in class when, for Supporters."],
    instructors: ["See every instructor", "The full table and charts for Supporters."],
    factors: ["See every factor", "All traits and term trends for Supporters."],
    slots: ["See every time slot", "The full week for Supporters."],
    heat: ["See every department", "The full heatmap for Supporters."],
    fill: ["See every forecast", "All courses and their fill dates for Supporters."],
  }[kind];
  return `<div class="dc-lock dc-lock-${kind}">
    <span class="dc-lock-glyph" aria-hidden="true"><svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg></span>
    <div class="dc-lock-copy"><b>${title}</b><p>${line}</p></div>
    <a class="dc-lock-cta" href="/membership/">Become a Supporter</a>
  </div>`;
}

function applyLabAccess() {
  const content = $("#community-enrollment-root .dc-console");
  if (!content) return;
  const locked = !labHasAccess();
  content.classList.toggle("is-locked", locked);
  const index = content.querySelector(".dc-index");
  let gate = index?.querySelector(".dc-lock-index");
  if (locked && index && !gate) index.insertAdjacentHTML("afterbegin", labLockHTML("index"));
  if (!locked) gate?.remove();
}

let labOverview = null;
/** Course table sort: a column key and a direction, set from the header or the Drop-off / Enrollment presets. */
let labSort = { key: "change", dir: "desc" };
const LAB_SORT_DEFAULT_DIR = { course: "asc", latest: "desc", peak: "desc", change: "desc", enrolled: "desc" };
const LAB_SORT_VALUES = {
  course: ({ c }) => `${c.code} ${sectionLabel(c.section)}`,
  latest: ({ an }) => an.end?.e ?? -1,
  peak: ({ an }) => an.base || -1,
  change: ({ an }) => (an.hasPostStart && !an.ended ? an.rate : -Infinity),
  enrolled: ({ c }) => c.enrolledTotal,
};

function setLabSort(key) {
  labSort = labSort.key === key
    ? { key, dir: labSort.dir === "asc" ? "desc" : "asc" }
    : { key, dir: LAB_SORT_DEFAULT_DIR[key] || "desc" };
  renderAnalysis();
}
let labSelection = "";
const labRows = new Map();
let labExportItems = [];

/** "2026-12-06" → "Dec 6, 2026". */
function labDateLabel(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value || "";
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1];
  return `${month} ${Number(m[3])}, ${m[1]}`;
}

function labRowKey(c) {
  return `${c.code}|${c.section?.classId || ""}`;
}

function labNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString("en-US") : "—";
}

function labChangeHTML(an) {
  if (!an.hasPostStart) return `<span class="dc-change muted">Registration</span>`;
  if (an.ended) return `<span class="dc-change muted">Ended</span>`;
  const pct = Math.round(an.rate * 100);
  if (an.rate > 0) return `<span class="dc-change ${difficultySignal(an.rate, an.ended).tone}">−${pct}%</span>`;
  return `<span class="dc-change up">+${Math.abs(pct)}%</span>`;
}

function analysisRowHTML(c, an) {
  const key = labRowKey(c);
  return `
    <div class="analysis-row${key === labSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(key)}" data-code="${esc(c.code)}" data-section="${esc(c.section?.classId || "")}" aria-selected="${key === labSelection}">
      <div class="ar-main">
        <div class="ar-code">${esc(c.code)} <span>§${esc(sectionLabel(c.section))}</span></div>
        <div class="ar-title" title="${esc(c.title)}">${esc(c.title)}</div>
      </div>
      <div class="ar-spark">${sparklineSVG(c.series, 180, 48, c.code + "a")}</div>
      <div class="ar-num">${labNumber(an.end?.e)}</div>
      <div class="ar-num">${an.base ? labNumber(an.base) : "—"}</div>
      <div class="ar-side">${labChangeHTML(an)}</div>
    </div>`;
}

/** Chart width in SVG units matched to the panel, so text and bars are not scaled. */
function labChartWidth(panel = $("#lab-detail")) {
  const inner = panel ? panel.clientWidth - 40 : 0;
  return Math.max(300, Math.round(inner || 420));
}

/* Lab Overview (/lab/): the term at a glance, then one card per view. */
const LAB_HOME_VIEWS = [
  ["courses", "Courses", "Every section with its enrollment curve and drop-off."],
  ["fill", "Fill speed", "Which sections fill first, and a forecast to the drop deadline."],
  ["heat", "Heatmap", "Adds and drops by day across the registration period."],
  ["slots", "Times & buildings", "How full each weekday, hour and building runs."],
  ["factors", "Drop-off factors", "What goes with students dropping a course."],
  ["instructors", "Instructors", "Enrollment, fill speed and drop-off by instructor."],
  ["trends", "Trends", "How enrollment has moved from term to term."],
  ["dist", "Distributions", "The spread of class sizes, fill and drop-off."],
  ["bottle", "Bottlenecks", "Prerequisites that fill early and hold up what comes next."],
];

function renderLabHome() {
  const box = $("#community-enrollment-root .dc-home");
  if (!box) return;
  const o = labOverview;
  const items = labExportItems || [];
  const ratio = ({ c }) => (c.hasCapacity && c.capacityTotal ? c.enrolledTotal / c.capacityTotal : null);
  const withCap = items.filter((item) => ratio(item) != null);
  const full = withCap.filter((item) => ratio(item) >= 1).length;
  const nearly = withCap.filter((item) => ratio(item) >= 0.9 && ratio(item) < 1);
  const closest = nearly.slice().sort((a, b) => ratio(b) - ratio(a) || b.c.enrolledTotal - a.c.enrolledTotal).slice(0, 5);
  const scope = o && o.dept !== "all" ? o.dept : "All departments";
  const tile = (label, value, note = "") => `<div class="home-tile"><span>${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ""}</div>`;
  const signed = (n) => (n > 0 ? `+${labNumber(n)}` : n < 0 ? `−${labNumber(-n)}` : "0");
  const w = Math.max(320, Math.round((box.clientWidth || 760) * 0.58) - 40);
  const moves = (o?.topMoves || []).map((m) => `<li><span class="home-code">${esc(m.code)}</span><b class="${m.de < 0 ? "down" : "up"}">${signed(m.de)}</b><small>${labNumber(m.e)} enrolled</small></li>`).join("");
  const filling = closest.map((item) => `<li><div><span class="home-code">${esc(item.c.code)} §${esc(sectionLabel(item.c.section))}</span><em title="${esc(item.c.title)}">${esc(item.c.title)}</em></div><b>${Math.round(ratio(item) * 100)}%</b></li>`).join("");
  box.innerHTML = `
    <header class="home-head"><h2>Overview</h2><span>${esc(scope)} · ${esc(termLabel(state.term))}</span></header>
    <div class="home-tiles">
      ${tile("Enrolled", o ? labNumber(o.enrolled) : "—", o?.capacity ? `of ${labNumber(o.capacity)} seats` : "")}
      ${tile("Seats filled", o?.capacity ? `${o.fillPct}%` : "—", o?.openSeats != null ? `${labNumber(o.openSeats)} open` : "")}
      ${tile("Full sections", labNumber(full), `of ${labNumber(withCap.length)}`)}
      ${tile("Nearly full", labNumber(nearly.length), "90% or more")}
    </div>
    <div class="home-row">
      <section class="home-card home-flow">
        <div class="dc-block-head"><b>Adds vs drops</b>
          <div class="flow-legend"><span><i class="add"></i>Added</span><span><i class="drop"></i>Dropped</span><span><i class="line"></i>Enrolled</span></div>
        </div>
        ${o?.cyclePoints?.length ? combinedFlowChartSVG(o.cyclePoints, w, Math.round(w * 0.42)) : `<p class="dc-detail-note">No daily history for this term yet.</p>`}
      </section>
      <div class="home-side">
        <section class="home-card">
          <div class="dc-block-head"><b>Biggest moves today</b></div>
          ${moves ? `<ul class="home-list home-moves">${moves}</ul>` : `<p class="dc-detail-note">No changes recorded today.</p>`}
        </section>
        <section class="home-card home-link" data-home-tab="fill" role="link" tabindex="0">
          <div class="dc-block-head"><b>Closest to full</b><span>Fill speed ›</span></div>
          ${filling ? `<ul class="home-list home-filling">${filling}</ul>` : `<p class="dc-detail-note">No section is above 90% yet.</p>`}
        </section>
      </div>
    </div>
    <h3 class="home-sub">Views</h3>
    <div class="home-views">
      ${LAB_HOME_VIEWS.map(([tab, name, text]) => `<button type="button" class="home-view" data-home-tab="${tab}"><b>${name}</b><span>${text}</span></button>`).join("")}
    </div>`;
  fitLabHomeChart(box, o);
}

// Draw the overview chart at the card's real width, and as tall as the column beside it, so
// the card has no empty space under the chart. Redrawn whenever the card changes size.
let labHomeChartObserver = null;
function fitLabHomeChart(box, o) {
  labHomeChartObserver?.disconnect();
  const flow = box.querySelector(".home-flow");
  const side = box.querySelector(".home-side");
  if (!flow || !o?.cyclePoints?.length || typeof ResizeObserver !== "function") return;
  let last = "";
  const fit = () => {
    const chart = flow.querySelector(".flow-chart");
    const cw = Math.round(flow.clientWidth - 32);
    if (!chart || cw < 200) return;
    // Measured on screen (the page may be zoomed), then turned back into chart units.
    const box = flow.getBoundingClientRect();
    const plot = chart.getBoundingClientRect();
    const sideBox = side?.getBoundingClientRect();
    const besides = sideBox && Math.abs(sideBox.top - box.top) < 4;
    const k = plot.width / cw;
    const room = besides && k > 0 ? (sideBox.bottom - plot.top - 14 * (box.width / flow.offsetWidth)) / k : 0;
    const h = Math.round(Math.min(cw * 1.2, Math.max(cw * 0.42, room)));
    const key = `${cw}x${h}`;
    if (key === last) return;
    last = key;
    chart.outerHTML = combinedFlowChartSVG(o.cyclePoints, cw, h);
  };
  labHomeChartObserver = new ResizeObserver(fit);
  labHomeChartObserver.observe(flow);
  if (side) labHomeChartObserver.observe(side);
  fit();
}

function labOverviewHTML() {
  const o = labOverview;
  if (!o) return `<div class="dc-detail-empty">Daily enrollment history is not available for this term yet.</div>`;
  return `
    <div class="dc-detail-bar"><b>${esc(o.dept === "all" ? "All departments" : o.dept)}</b></div>
    <section class="dc-detail-block flow-panel">
      <div class="dc-block-head"><b>Adds vs drops</b>
        <div class="flow-legend"><span><i class="add"></i>Added</span><span><i class="drop"></i>Dropped</span><span><i class="line"></i>Enrolled</span></div>
      </div>
      ${combinedFlowChartSVG(o.cyclePoints, labChartWidth(), Math.round(labChartWidth() * 0.6))}
      <div class="flow-tooltip" hidden></div>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Seat utilization</b><span>${o.fillPct}%</span></div>
      <div class="dc-meter"><i style="width:${o.fillPct}%"></i></div>
      <dl class="dc-kv">
        <div><dt>Enrolled</dt><dd>${labNumber(o.enrolled)}</dd></div>
        <div><dt>Capacity</dt><dd>${o.capacity ? labNumber(o.capacity) : "—"}</dd></div>
        <div><dt>Open seats</dt><dd>${o.openSeats == null ? "—" : labNumber(o.openSeats)}</dd></div>
      </dl>
    </section>`;
}

function labCourseHTML({ c, an }) {
  const section = c.section || {};
  const fill = c.capacityTotal ? Math.min(100, Math.round((c.enrolledTotal / c.capacityTotal) * 100)) : null;
  const sig = an.hasPostStart ? difficultySignal(an.rate, an.ended) : null;
  const net = an.base ? an.end.e - an.base : null;
  const point = (p) => (p ? labNumber(p.e) : "—");
  const instructor = displayInstructorName(section.instructor || "");
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-lab-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(c.code)} · Section ${esc(sectionLabel(section))} · ${esc(c.deptCode || "")}</span>
      <h3>${esc(c.title)}</h3>
      ${instructor ? `<p>${esc(instructor)}</p>` : ""}
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Enrollment trend</b>${sig ? `<span class="dc-change ${an.ended ? "muted" : sig.tone}">${esc(sig.label)}</span>` : `<span class="dc-change muted">Registration</span>`}</div>
      ${sparklineSVG(c.series, labChartWidth() - 40, 170, `${c.code}d`, true) || `<p class="dc-detail-note">Not enough snapshots to draw a trend.</p>`}
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Seats</b><span>${fill == null ? "—" : `${fill}%`}</span></div>
      <div class="dc-meter"><i style="width:${fill || 0}%"></i></div>
      <dl class="dc-kv">
        <div><dt>Enrolled</dt><dd>${labNumber(c.enrolledTotal)}</dd></div>
        <div><dt>Capacity</dt><dd>${c.capacityTotal ? labNumber(c.capacityTotal) : "—"}</dd></div>
        <div><dt>Open</dt><dd>${c.capacityTotal ? labNumber(Math.max(0, c.capacityTotal - c.enrolledTotal)) : "—"}</dd></div>
      </dl>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Drop-off</b><span>${an.hasPostStart && !an.ended ? `${Math.round(an.rate * 100)}%` : "—"}</span></div>
      <dl class="dc-kv dc-kv-wide">
        <div><dt>First day</dt><dd>${point(an.start)}</dd></div>
        <div><dt>Week 1</dt><dd>${point(an.week1)}</dd></div>
        <div><dt>Week 2</dt><dd>${point(an.week2)}</dd></div>
        <div><dt>Peak</dt><dd>${an.base ? labNumber(an.base) : "—"}</dd></div>
        <div><dt>Latest</dt><dd>${point(an.end)}</dd></div>
        <div><dt>Net</dt><dd class="${net == null ? "" : net < 0 ? "down" : "up"}">${net == null ? "—" : `${net > 0 ? "+" : net < 0 ? "−" : ""}${labNumber(Math.abs(net))}`}</dd></div>
      </dl>
      <p class="dc-detail-note">Latest snapshot ${esc(an.end?.d || "—")}${an.deadline ? ` · drop deadline ${esc(an.deadline)}` : ""}</p>
    </section>
    <button class="dc-detail-open" type="button" data-lab-open>Open course page</button>`;
}

function renderLabDetail() {
  const panel = $("#lab-detail");
  if (!panel) return;
  const selected = labSelection ? labRows.get(labSelection) : null;
  if (labSelection && !selected) labSelection = "";
  panel.classList.toggle("is-course", Boolean(selected));
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? labCourseHTML(selected) : labOverviewHTML()}</div>`;
  bindFlowChart(panel);
  bindSparklines(panel);
}

function selectLabRow(key) {
  if (!$(`#analysis-list > .analysis-row[data-key="${CSS.escape(key)}"]`) && key !== labSelection) return;
  labSelection = labSelection === key ? "" : key;
  $("#analysis-list")?.querySelectorAll(".analysis-row").forEach((row) => {
    const on = row.dataset.key === labSelection;
    row.classList.toggle("is-selected", on);
    row.setAttribute("aria-selected", String(on));
  });
  renderLabDetail();
  const panel = $("#lab-detail");
  if (panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function onLabDetailClick(event) {
  if (event.target.closest("[data-lab-overview]")) {
    selectLabRow(labSelection);
    return;
  }
  if (event.target.closest("[data-lab-open]")) {
    const selected = labRows.get(labSelection);
    if (selected) openCourse(selected.c.code, selected.c.section?.classId || "");
  }
}

function exportLabTable() {
  if (!labHasAccess()) {
    toast("CSV export is a Supporter feature.");
    return;
  }
  if (!labExportItems.length) {
    toast("Nothing to export yet");
    return;
  }
  const cell = (value) => {
    const text = value == null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["Course", "Section", "Department", "Title", "Instructor", "Enrolled", "Capacity", "Peak", "Latest", "Drop-off %", "Latest snapshot"];
  const lines = labExportItems.map(({ c, an }) => [
    c.code,
    sectionLabel(c.section),
    c.deptCode,
    c.title,
    displayInstructorName(c.section?.instructor || ""),
    c.enrolledTotal,
    c.capacityTotal,
    an.base || "",
    an.end?.e ?? "",
    an.hasPostStart && !an.ended ? Math.round(an.rate * 100) : "",
    an.end?.d || "",
  ].map(cell).join(","));
  const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `antivergil-enrollment-${state.term}${state.dailyDept !== "all" ? `-${state.dailyDept}` : ""}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderAnalysis() {
  renderProgramDevelopmentIndex();
  if (!enrollHistoryCache.has(state.term)) {
    loadEnrollHistory(state.term).then(() => {
      if (labIsVisible()) renderAnalysis();
    });
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const all = getLabSections().filter((c) => {
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return false;
    if (!query) return true;
    const section = c.section;
    return [
      c.code, c.title, c.dept, c.deptCode,
      sectionLabel(section), section.instructor || "",
      section.classId || "", section.callNumber || "",
    ].join(" ").toLowerCase().includes(query);
  });
  const items = all.map((c) => ({ c, an: enrollAnalysis(c) })).filter((x) => x.an);
  const post = items.filter((x) => x.an.hasPostStart && !x.an.ended && !x.an.lowSample);
  const high = post.filter((x) => x.an.rate >= 0.25).length;
  const avg = post.length ? post.reduce((a, x) => a + x.an.rate, 0) / post.length : 0;
  const totalEnrolled = all.reduce((a, c) => a + c.enrolledTotal, 0);
  const totalCap = all.reduce((a, c) => a + c.capacityTotal, 0);

  renderDailyHistory({
    sectionCount: all.length,
    totalEnrolled,
    totalCap,
    averageDropOff: post.length ? Math.round(avg * 100) : null,
    highDropCount: high,
  });
  placeEnrollmentContentFilters();

  const hasPost = post.length > 0;
  const sortRoot = $("#analysis-sort");
  if (sortRoot) {
    const preset = labSort.dir === "desc" ? { change: "drop", enrolled: "enroll" }[labSort.key] : "";
    sortRoot.innerHTML = [["drop", "Drop-off"], ["enroll", "Enrollment"]]
      .map(([k, label]) => `<button class="btn small ${preset === k ? "active" : ""}" data-sort="${k}" aria-pressed="${preset === k}">${label}</button>`).join("");
  }

  const sorted = [...(hasPost ? post : items)];
  const sortValue = LAB_SORT_VALUES[labSort.key] || LAB_SORT_VALUES.change;
  const sign = labSort.dir === "asc" ? 1 : -1;
  sorted.sort((a, b) => {
    const x = sortValue(a);
    const y = sortValue(b);
    const order = typeof x === "string" ? x.localeCompare(y) : x - y;
    return order * sign || b.c.enrolledTotal - a.c.enrolledTotal;
  });
  document.querySelectorAll("[data-lab-sort]").forEach((button) => {
    const on = button.dataset.labSort === labSort.key;
    button.classList.toggle("is-sorted", on);
    button.dataset.dir = on ? labSort.dir : "";
    button.closest("[role=columnheader]")?.setAttribute("aria-sort", on ? (labSort.dir === "asc" ? "ascending" : "descending") : "none");
  });
  labExportItems = sorted;
  labRows.clear();
  (labHasAccess() ? sorted : sorted.slice(0, LAB_FREE_ROWS)).forEach((item) => labRows.set(labRowKey(item.c), item));
  const access = labHasAccess();
  const visible = sorted.slice(0, access ? 80 : LAB_FREE_ROWS);
  const teaser = access ? [] : sorted.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  if (!access && labSelection && !visible.some(({ c }) => labRowKey(c) === labSelection)) labSelection = "";
  $("#analysis-list").innerHTML = (visible.map(({ c, an }) => analysisRowHTML(c, an)).join("")
    || `<div class="notice info">No data available.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(({ c, an }) => analysisRowHTML(c, an)).join("")}</div>${labLockHTML("rows")}` : "");
  const count = $("#lab-row-count");
  if (count) count.textContent = sorted.length > visible.length ? `${visible.length} of ${sorted.length.toLocaleString("en-US")} rows` : `${sorted.length} rows`;
  applyLabAccess();
  renderLabDetail();
  const labTab = $("#community-enrollment-root .dc-console")?.dataset.dcTab;
  if (labTab === "home") renderLabHome();
  if (labTab === "fill") renderLabFill();
  if (labTab === "fill") renderLabForecast();
  if (labTab === "heat") renderLabHeat();
  if (labTab === "slots") renderLabSlots();
  if (labTab === "factors") renderLabFactors();
  if (labTab === "instructors") renderLabInstructors();
  if (labTab === "trends") renderLabTrends();
  if (labTab === "dist") renderLabDist();
  if (labTab === "bottle") renderLabBottlenecks();
  if (labTab === "slots") renderLabCampus();
}

/* ============================================================
 * Lab · Campus: a white massing model of the campus (data/campus-lab.json, built by
 * build-campus-lab.mjs) with this term's classes standing on it: students, seats and fill per
 * building, and how many students are in class there at a chosen weekday and time.
 * ============================================================ */
let campusLab = null;
let campusLabPromise = null;
let campusStatsCache = null;
let labCampusArea = "ms";
let labCampusMetric = "peak";
let labCampusView = 0;
let labCampusSelection = "";
let labCampusTime = { day: 2, slot: 4 };
let labCampusTimer = null;
/** Map zoom: screen = base x k + (x, y), in SVG pixels. */
let labCampusZoom = { k: 1, x: 0, y: 0 };
let labCampusDrag = null;
const CAMPUS_SLOT0 = 8 * 60;
const CAMPUS_SLOT = 30;
const CAMPUS_SLOTS = 28;
const CAMPUS_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const CAMPUS_METRICS = {
  peak: { label: "Peak hour", short: "at peak hour" },
  students: { label: "Students", short: "students" },
  seats: { label: "Seats", short: "seats" },
  fill: { label: "Seats filled", short: "filled" },
  now: { label: "In class at…", short: "in class" },
};

function loadCampusLab() {
  if (campusLab) return Promise.resolve(campusLab);
  campusLabPromise ||= fetch("data/campus-lab.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      const areas = {};
      for (const [key, area] of Object.entries(data.areas)) {
        areas[key] = {
          key,
          label: area.label,
          box: area.box,
          buildings: area.buildings.map(([id, name, height, flat]) => {
            const ring = [];
            for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
            return { id, name, height, ring };
          }),
          roads: (area.roads || []).map(([name, kind, flat]) => {
            const line = [];
            for (let i = 0; i < flat.length; i += 2) line.push([flat[i], flat[i + 1]]);
            return { name, kind, line };
          }),
        };
      }
      const placeOf = new Map();
      for (const [key, place] of Object.entries(data.places)) place.ids.forEach((id) => placeOf.set(id, key));
      campusLab = { areas, places: data.places, rules: data.rules.map(([source, key]) => [new RegExp(source, "i"), key]), placeOf };
      return campusLab;
    })
    .catch(() => null);
  return campusLabPromise;
}

function campusPlaceFor(location) {
  const first = String(location || "").split(",")[0];
  if (!first.trim()) return null;
  return campusLab.rules.find(([re]) => re.test(first))?.[1] || null;
}

const campusSlotLabel = (slot) => {
  const minutes = CAMPUS_SLOT0 + slot * CAMPUS_SLOT;
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};

/** Per teaching building, this term and department: sections, students, seats, and students in class per weekday half hour. */
function campusStats() {
  const dept = state.dailyDept;
  if (campusStatsCache && campusStatsCache.src === state.courses && campusStatsCache.dept === dept) return campusStatsCache;
  const places = new Map();
  const total = new Float64Array(5 * CAMPUS_SLOTS);
  let unmapped = 0;
  let sections = 0;
  for (const row of state.courses || []) {
    const code = String(row.code || "").trim();
    if (!code || (dept !== "all" && code.split(/\s+/)[0].toUpperCase() !== dept)) continue;
    sections += 1;
    const key = campusPlaceFor(row.location);
    if (!key) {
      unmapped += 1;
      continue;
    }
    const meta = campusLab.places[key];
    let p = places.get(key);
    if (!p) {
      p = { key, label: meta.label, area: meta.area, sections: 0, students: 0, seats: 0, filledStudents: 0, full: 0, capped: 0, depts: new Map(), rows: [], grid: new Float64Array(5 * CAMPUS_SLOTS) };
      places.set(key, p);
    }
    const enrolled = Number(row.enrolled) || 0;
    const capacity = Number(row.capacity) || 0;
    p.sections += 1;
    p.students += enrolled;
    if (capacity > 0) {
      p.seats += capacity;
      p.filledStudents += Math.min(enrolled, capacity);
    }
    if (capacity >= 5) {
      p.capped += 1;
      if (enrolled >= capacity) p.full += 1;
    }
    const d = code.split(/\s+/)[0].toUpperCase();
    p.depts.set(d, (p.depts.get(d) || 0) + enrolled);
    p.rows.push(row);
    if (row.start != null && row.end != null && enrolled) {
      const first = Math.max(0, Math.floor((row.start - CAMPUS_SLOT0) / CAMPUS_SLOT));
      const last = Math.min(CAMPUS_SLOTS - 1, Math.ceil((row.end - CAMPUS_SLOT0) / CAMPUS_SLOT) - 1);
      for (const day of row.days || []) {
        if (day < 1 || day > 5) continue;
        for (let s = first; s <= last; s += 1) {
          p.grid[(day - 1) * CAMPUS_SLOTS + s] += enrolled;
          total[(day - 1) * CAMPUS_SLOTS + s] += enrolled;
        }
      }
    }
  }
  places.forEach((p) => {
    p.fill = p.seats ? p.filledStudents / p.seats : null;
    // Peak: the half hour of the week with the most students in class here at once.
    let at = 0;
    p.grid.forEach((v, i) => { if (v > p.grid[at]) at = i; });
    p.peak = p.grid[at];
    p.peakDay = Math.floor(at / CAMPUS_SLOTS) + 1;
    p.peakSlot = at % CAMPUS_SLOTS;
  });
  campusStatsCache = { src: state.courses, dept, places, total, unmapped, sections };
  return campusStatsCache;
}

function campusValue(p, metric = labCampusMetric) {
  if (!p) return 0;
  if (metric === "now") return p.grid[(labCampusTime.day - 1) * CAMPUS_SLOTS + labCampusTime.slot];
  if (metric === "fill") return p.fill ?? 0;
  if (metric === "peak") return p.peak || 0;
  return p[metric] || 0;
}

function campusFormat(value, metric = labCampusMetric) {
  if (metric === "fill") return `${Math.round(value * 100)}%`;
  return labNumber(Math.round(value));
}

/** White to deep indigo. */
function campusColor(t, lift = 0) {
  const k = Math.max(0, Math.min(1, t)) * (1 - lift);
  // Flat blue: pale sky, through mid blue, to a clean royal blue.
  const stops = [[239, 246, 255], [147, 197, 253], [37, 99, 235]];
  const f = k * 2;
  const [p, q] = f < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  const r = f < 1 ? f : f - 1;
  return `rgb(${p.map((c, i) => Math.round(c + (q[i] - c) * r)).join(", ")})`;
}

function campusScale(list, metric) {
  if (metric === "fill") return (v) => (v - 0.4) / 0.6;
  if (metric === "now" || metric === "peak") {
    const peak = Math.max(1, ...list.map((p) => Math.max(...p.grid)));
    return (v) => Math.sqrt(v / peak);
  }
  const max = Math.max(1, ...list.map((p) => campusValue(p, metric)));
  return (v) => Math.sqrt(v / max);
}

/** Styles for the flattened city image. */
const CAMPUS_IMAGE_CSS = `.cp-ground{fill:#e6e7ea}.cp-road{fill:none;stroke:#f6f6f7;stroke-linecap:round;stroke-linejoin:round}.cp-road.k1{stroke:#f1f1f3}
.cp-road-name{fill:#8a8f98;font:italic 500 9.5px Inter,"Segoe UI",system-ui,sans-serif;text-anchor:middle;letter-spacing:.02em;paint-order:stroke;stroke:#f6f6f7;stroke-width:2px}
.cp-win{fill:url(#cp-win-p);stroke:none}.cp-wall{stroke:rgba(51,65,85,.22);stroke-width:.35;stroke-linejoin:round}.cp-roof{stroke:rgba(51,65,85,.25);stroke-width:.35;stroke-linejoin:round}
.cp-shadow{fill:#1e293b;opacity:.13}`;

/** Heat ramp for the massing: white, lavender, indigo, deep indigo. shade < 1 darkens (walls). */
function campusHeat(t, shade = 1) {
  const stops = [[0, [255, 255, 255]], [0.22, [224, 236, 255]], [0.5, [147, 197, 253]], [0.78, [59, 130, 246]], [1, [29, 78, 216]]];
  const k = Math.max(0, Math.min(1, t));
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < k) i += 1;
  const [ka, ca] = stops[i - 1];
  const [kb, cb] = stops[i];
  const f = (k - ka) / (kb - ka || 1);
  return `rgb(${ca.map((c, j) => Math.round((c + (cb[j] - c) * f) * shade)).join(", ")})`;
}

function campusMapSVG(stats, w) {
  const area = campusLab.areas[labCampusArea];
  // Fit the view to the core of campus: teaching buildings between the 10th and 90th percentile
  // of position on each axis; outliers may run past the edge (the city carries on around them).
  const teaching = area.buildings.filter((b) => campusLab.placeOf.has(b.id));
  const centre = (b) => b.ring.reduce((sum, q) => [sum[0] + q[0] / b.ring.length, sum[1] + q[1] / b.ring.length], [0, 0]);
  const cu = teaching.map((b) => centre(b)[0]).sort((a, b) => a - b);
  const cv = teaching.map((b) => centre(b)[1]).sort((a, b) => a - b);
  const q = (list, f) => list[Math.max(0, Math.min(list.length - 1, Math.round(f * (list.length - 1))))];
  // With callout columns at the sides, fit every teaching building so none sits under a card.
  const core = teaching.length > 8 && w < 640 ? teaching.filter((b) => {
    const [cx, cy] = centre(b);
    return cx >= q(cu, 0.1) && cx <= q(cu, 0.9) && cy >= q(cv, 0.1) && cy <= q(cv, 0.9);
  }) : teaching;
  const shown = core.length ? core : teaching;
  const us = shown.flatMap((b) => b.ring.map((q2) => q2[0]));
  const vs = shown.flatMap((b) => b.ring.map((q2) => q2[1]));
  const TILT = 0.6;
  const ZK = 0.9;
  const metric = labCampusMetric;
  const places = [...stats.places.values()].filter((p) => p.area === labCampusArea);
  const scale = campusScale(places, metric);
  const heatOf = (p) => (p && campusValue(p) > 0 ? Math.max(0.06, Math.min(1, scale(campusValue(p)))) : 0);
  const M = 26;
  const [u0, v0, u1, v1] = [Math.min(...us) - M, Math.min(...vs) - M, Math.max(...us) + M, Math.max(...vs) + M];
  const pad = 18;
  const maxH = Math.max(400, Math.min(760, (window.innerHeight || 800) * 0.74));
  // Callout columns: cards exactly this wide, and the model kept clear of them.
  const CARD_W = 146;
  const gutter = w >= 640 ? CARD_W + 16 : 0;
  const headroom = 70;
  // Try a few viewing angles (a quarter turn apart per "Turn") and keep the one that draws the model largest.
  const fitAt = (deg) => {
    const angle = (deg * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rot = ([u, v]) => [u * cos - v * sin, u * sin + v * cos];
    const plateR = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(rot);
    const minX = Math.min(...plateR.map((p) => p[0]));
    const maxX = Math.max(...plateR.map((p) => p[0]));
    const minY = Math.min(...plateR.map((p) => p[1]));
    const maxY = Math.max(...plateR.map((p) => p[1]));
    let riseK = 0;
    for (const bl of shown) for (const q of bl.ring) riseK = Math.max(riseK, bl.height * ZK - (maxY - rot(q)[1]) * TILT);
    const sc = Math.min((w - pad * 2 - gutter * 2) / (maxX - minX), (maxH - pad * 2 - headroom) / (riseK + (maxY - minY) * TILT));
    return { rot, plateR, minX, maxX, minY, maxY, riseK, s: sc };
  };
  const fit = [-80, -66, -52, -38, -24, -10].map((deg) => fitAt(deg + labCampusView * 90)).sort((x, y) => y.s - x.s)[0];
  const { rot, plateR, minX, maxX, minY, maxY, riseK, s } = fit;
  const left = (w - (maxX - minX) * s) / 2;
  const modelH = headroom + Math.max(0, riseK * s) + (maxY - minY) * TILT * s + pad * 2;
  const h = Math.round(Math.max(modelH, gutter ? maxH : 0));
  const top = (h - modelH) / 2 + pad + headroom + Math.max(0, riseK * s);
  const Z = labCampusZoom;
  const screen = ([x, y], z = 0) => [(left + (x - minX) * s) * Z.k + Z.x, (top + (maxY - y) * TILT * s - z * ZK * s) * Z.k + Z.y];
  const sk = s * Z.k;
  const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const ringArea = (ring) => ring.reduce((sum, q, j) => sum + q[0] * ring[(j + 1) % ring.length][1] - ring[(j + 1) % ring.length][0] * q[1], 0);

  // Ground: the city floor, street ribbons, and one name per street along its longest visible run.
  let ground = `<rect class="cp-ground" x="0" y="0" width="${w}" height="${h}"/>`;
  const ROAD_W = { 3: 20, 2: 12, 1: 7 };
  const roadLabels = new Map();
  for (const road of area.roads) {
    const line = road.line.map((q) => screen(rot(q)));
    ground += `<polyline class="cp-road k${road.kind}" points="${pts(line)}" style="stroke-width:${(ROAD_W[road.kind] * sk).toFixed(1)}"/>`;
    for (let i = 1; i < line.length; i += 1) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const len = Math.hypot(bx - ax, by - ay);
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      if (mx < 40 || mx > w - 40 || my < 70 || my > h - 20) continue;
      const best = roadLabels.get(road.name);
      if (!best || len > best.len) roadLabels.set(road.name, { len, mx, my, deg: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI });
    }
  }
  let roadText = "";
  for (const [name, l] of roadLabels) {
    if (l.len < name.length * 5.5) continue;
    const deg = l.deg > 90 ? l.deg - 180 : l.deg < -90 ? l.deg + 180 : l.deg;
    roadText += `<text class="cp-road-name" transform="translate(${l.mx.toFixed(1)} ${l.my.toFixed(1)}) rotate(${deg.toFixed(1)})" dy="3">${esc(name)}</text>`;
  }
  ground += roadText;

  // Every building in the area: the teaching ones carry data, the rest are the city around them.
  const near = 75;
  const anchors = teaching.map(centre);
  const context = area.buildings.filter((bl) => campusLab.placeOf.has(bl.id) || (() => {
    const [x, y] = centre(bl);
    return anchors.some(([ax, ay]) => Math.abs(ax - x) < near && Math.abs(ay - y) < near);
  })());
  const items = context.map((b) => {
    const ring = b.ring.map(rot);
    const base = ring.map((q2) => screen(q2));
    const lift = b.height * ZK * sk;
    if (base.every(([x]) => x < -4) || base.every(([x]) => x > w + 4) || base.every(([, y]) => y - lift > h + 4) || base.every(([, y]) => y < -40)) return null;
    const c = ring.reduce((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length], [0, 0]);
    return { b, ring, c, key: campusLab.placeOf.get(b.id) || "", size: Math.abs(ringArea(ring)) };
  }).filter(Boolean);
  const mainOf = new Map();
  for (const item of items) {
    if (!item.key) continue;
    const prev = mainOf.get(item.key);
    if (!prev || item.size > prev.size) mainOf.set(item.key, item);
  }

  // Heat glow on the ground under each building.
  let halos = "";
  for (const [key, item] of mainOf) {
    const t = heatOf(stats.places.get(key));
    if (!t) continue;
    const r = (22 + 70 * t) * sk;
    const [cx, cy] = screen(item.c);
    halos += `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * TILT).toFixed(1)}" fill="url(#cp-halo)" opacity="${(0.25 + 0.75 * t).toFixed(2)}"/>`;
  }

  // Window grid about one storey high, never so small it turns to noise.
  const winH = Math.max(4.2, 3.6 * ZK * sk);
  const winW = winH * 0.82;

  // Soft cast shadows toward the north-east, one blurred layer.
  const SUN = rot([0.5, 0.7]);
  let shadows = "";
  for (const { b, ring } of items) {
    const off = (q) => [q[0] + SUN[0] * b.height, q[1] + SUN[1] * b.height];
    shadows += `<polygon points="${pts(ring.map(off).map((q) => screen(q)))}"/>`;
    for (let j = 0; j < ring.length; j += 1) {
      const a = ring[j];
      const c = ring[(j + 1) % ring.length];
      shadows += `<polygon points="${pts([screen(a), screen(c), screen(off(c)), screen(off(a))])}"/>`;
    }
  }

  // Buildings far to near, tinted by their value.
  items.sort((a, b) => b.c[1] - a.c[1]);
  const ranked = places.filter((p) => campusValue(p) > 0).sort((a, b) => campusValue(b) - campusValue(a));
  const labelled = new Set(ranked.slice(0, 3).map((p) => p.key));
  if (labCampusSelection) labelled.add(labCampusSelection);
  const labels = [];
  let body = "";
  let hits = "";
  for (const item of items) {
    const { b, ring, key } = item;
    const p = stats.places.get(key);
    const t = heatOf(p);
    const dir = ringArea(ring) > 0 ? 1 : -1;
    const z = b.height;
    // Context greys: a steady light grey, a few buildings darker, as in a printed city model.
    const tone = 222 - ((Math.abs(b.id) * 2654435761) % 97 < 14 ? 52 : (Math.abs(b.id) * 40503) % 22);
    const grey = (k) => { const v = Math.max(0, Math.min(250, Math.round(tone * k))); return `rgb(${v}, ${v}, ${Math.min(252, v + 3)})`; };
    let walls = "";
    const hitQuads = [];
    for (let j = 0; j < ring.length; j += 1) {
      const a = ring[j];
      const c = ring[(j + 1) % ring.length];
      const nx = (c[1] - a[1]) * dir;
      const ny = -(c[0] - a[0]) * dir;
      if (ny >= 0) continue;
      const quad = pts([screen(a), screen(c), screen(c, z), screen(a, z)]);
      if (key) hitQuads.push(quad);
      const fillWall = key ? campusHeat(Math.max(t, 0.08) * 0.92, nx < 0 ? 0.95 : 0.84) : grey(nx < 0 ? 1 : 0.86);
      walls += `<polygon class="cp-wall" points="${quad}" style="fill:${fillWall}"/><polygon class="cp-win" points="${quad}"/>`;
    }
    if (!key) {
      body += `<g class="cp-bldg">${walls}<polygon class="cp-roof" points="${pts(ring.map((q) => screen(q, z)))}" style="fill:${grey(1.05)}"/></g>`;
      continue;
    }
    const roofPts = pts(ring.map((q) => screen(q, z)));
    body += `<g>${walls}<polygon class="cp-roof" points="${roofPts}" style="fill:${campusHeat(Math.max(t, 0.08))}"/></g>`;
    hits += `<g class="cp-hit${key === labCampusSelection ? " is-selected" : ""}" data-campus="${esc(key)}">${hitQuads.map((qd) => `<polygon points="${qd}"/>`).join("")}<polygon points="${roofPts}"/></g>`;
    if (mainOf.get(key) === item && p && campusValue(p) > 0) {
      const [lx, ly] = screen(item.c, z);
      if (lx < 4 || lx > w - 4 || ly < 4 || ly > h - 4) continue;
      labels.push({ key, x: lx, y: ly, t, named: labelled.has(key), name: p.label, value: campusFormat(campusValue(p)), when: metric === "peak" ? `${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : "" });
    }
  }

  // Callouts in two side columns, each card level with its building where it can be, tied to the
  // roof by an elbow leader; the model stays clear in the middle.
  const ch = 30;
  const gap = 4;
  const minTop = 60;
  const perSide = w < 640 ? 2 : Math.max(3, Math.floor((h - minTop - 8) / (ch + gap)));
  const all = labels.map((l) => ({ ...l, line2: l.when ? `${l.value} · ${l.when}` : l.value }));
  const midX = all.length ? [...all].sort((a, b) => a.x - b.x)[Math.floor(all.length / 2)].x : w / 2;
  const sides = { left: [], right: [] };
  for (const l of all) sides[l.x < midX ? "left" : "right"].push(l);
  let chips = "";
  for (const [side, list] of Object.entries(sides)) {
    const keep = [...list].sort((a, b) => (a.key === labCampusSelection ? -1 : b.key === labCampusSelection ? 1 : b.t - a.t)).slice(0, perSide).sort((a, b) => a.y - b.y);
    if (!keep.length) continue;
    const cw = gutter ? CARD_W : Math.min(176, Math.max(...keep.map((l) => Math.max(l.name.length * 5.7, l.line2.length * 6.1))) + 20);
    const maxChars = Math.floor((cw - 20) / 5.6);
    keep.forEach((l) => { l.short = l.name.length > maxChars ? `${l.name.slice(0, maxChars - 1).trimEnd()}…` : l.name; });
    // Stack downward from each card's ideal height, then pull back up if the column runs off the bottom.
    let y = minTop;
    for (const l of keep) {
      l.cy = Math.max(y, l.y - ch / 2);
      y = l.cy + ch + gap;
    }
    let limit = h - 8 - ch;
    for (let i = keep.length - 1; i >= 0; i -= 1) {
      keep[i].cy = Math.min(keep[i].cy, limit);
      limit = keep[i].cy - ch - gap;
    }
    for (const l of keep) {
      const x0 = side === "left" ? 8 : w - cw - 8;
      const edge = side === "left" ? x0 + cw : x0;
      const my = l.cy + ch / 2;
      const elbow = side === "left" ? Math.min(l.x - 8, edge + 18) : Math.max(l.x + 8, edge - 18);
      chips += `<g class="cp-chip${l.key === labCampusSelection ? " is-selected" : ""}" data-campus="${esc(l.key)}">
        <polyline points="${edge.toFixed(1)},${my.toFixed(1)} ${elbow.toFixed(1)},${my.toFixed(1)} ${l.x.toFixed(1)},${l.y.toFixed(1)}"/><circle cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="2.2"/>
        <rect x="${x0.toFixed(1)}" y="${l.cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch}" rx="7"/>
        <rect class="bar" x="${(x0 + 6).toFixed(1)}" y="${(l.cy + 6).toFixed(1)}" width="3" height="${ch - 12}" rx="1.5" style="fill:${campusHeat(Math.max(0.35, l.t))}"/>
        <text x="${(x0 + 14).toFixed(1)}" y="${(l.cy + 12.5).toFixed(1)}"><tspan class="n">${esc(l.short)}</tspan><title>${esc(l.name)}</title><tspan class="v" x="${(x0 + 14).toFixed(1)}" dy="12">${esc(l.line2)}</tspan></text>
      </g>`;
    }
  }

  const total = metric === "peak"
    ? (() => { const g = new Float64Array(5 * CAMPUS_SLOTS); places.forEach((p) => p.grid.forEach((v, i) => { g[i] += v; })); return Math.max(0, ...g); })()
    : places.reduce((sum, p) => sum + campusValue(p), 0);
  const big = metric === "fill"
    ? campusFormat(places.reduce((a, p) => a + p.filledStudents, 0) / Math.max(1, places.reduce((a, p) => a + p.seats, 0)))
    : labNumber(Math.round(total));
  const unit = metric === "peak" ? "in class at the busiest half hour"
    : metric === "now" ? `in class · ${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}`
    : CAMPUS_METRICS[metric].short;
  const headline = `<g class="cp-headline"><text x="${pad + 4}" y="${pad + 12}"><tspan class="k">${esc(area.label)}</tspan><tspan class="v" x="${pad + 4}" dy="24">${big}</tspan><tspan class="u" dx="8">${esc(unit)}</tspan></text></g>`;
  const defs = `<defs>
    <pattern id="cp-win-p" width="${winW.toFixed(2)}" height="${winH.toFixed(2)}" patternUnits="userSpaceOnUse"><rect x="${(winW * 0.22).toFixed(2)}" y="${(winH * 0.2).toFixed(2)}" width="${(winW * 0.5).toFixed(2)}" height="${(winH * 0.55).toFixed(2)}" fill="#1e293b" fill-opacity=".2"/></pattern>
    <radialGradient id="cp-halo"><stop offset="0" stop-color="#3b82f6" stop-opacity=".42"/><stop offset=".5" stop-color="#60a5fa" stop-opacity=".14"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0"/></radialGradient>
    <linearGradient id="cp-ao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a" stop-opacity="0"/><stop offset=".7" stop-color="#0f172a" stop-opacity=".03"/><stop offset="1" stop-color="#0f172a" stop-opacity=".13"/></linearGradient>
    <filter id="cp-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${Math.max(1.5, 2.6 * Z.k).toFixed(1)}"/></filter>
    <filter id="cp-soft" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="10"/></filter>
  </defs>`;
  const image = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><style>${CAMPUS_IMAGE_CSS}</style>${defs}${ground}${halos}<g class="cp-shadow" filter="url(#cp-blur)">${shadows}</g>${body}</svg>`;
  const overlay = `<svg class="cp-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Massing model of ${esc(area.label)}, buildings shaded by ${esc(CAMPUS_METRICS[metric].short)}"><g class="cp-world">${hits}${chips}</g>${headline}</svg>`;
  return `<div class="cp-canvas"><img class="cp-img" alt="" width="${w}" height="${h}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(image)}">${overlay}</div>`;
}

function campusWeekSVG(grid, w, clickable) {
  const left = 30;
  const topPad = 16;
  const cw = (w - left) / CAMPUS_SLOTS;
  const ch = 14;
  const max = Math.max(1, ...grid);
  let out = "";
  for (let d = 0; d < 5; d += 1) {
    out += `<text class="cp-wk-day" x="0" y="${topPad + d * (ch + 2) + 10.5}">${CAMPUS_DAYS[d]}</text>`;
    for (let s = 0; s < CAMPUS_SLOTS; s += 1) {
      const v = grid[d * CAMPUS_SLOTS + s];
      const on = labCampusMetric === "now" && labCampusTime.day === d + 1 && labCampusTime.slot === s;
      out += `<rect class="cp-wk${on ? " on" : ""}" x="${(left + s * cw + 0.5).toFixed(1)}" y="${topPad + d * (ch + 2)}" width="${Math.max(1, cw - 1).toFixed(1)}" height="${ch}" rx="1" style="fill:${v ? campusColor(0.08 + 0.92 * Math.sqrt(v / max)) : "#f6f7f9"}"${clickable ? ` data-campus-time="${d + 1}|${s}"` : ""}><title>${CAMPUS_DAYS[d]} ${campusSlotLabel(s)}: ${labNumber(Math.round(v))} in class</title></rect>`;
    }
  }
  for (let s = 0; s <= CAMPUS_SLOTS; s += 4) out += `<text class="cp-wk-hour" x="${(left + s * cw).toFixed(1)}" y="10">${campusSlotLabel(s).replace(":00", "")}</text>`;
  return `<svg class="cp-week" viewBox="0 0 ${w} ${topPad + 5 * (ch + 2)}" width="100%" role="img" aria-label="Students in class by weekday and time">${out}</svg>`;
}

function campusPeaks(grid, count = 3) {
  return [...grid].map((v, i) => ({ v, day: Math.floor(i / CAMPUS_SLOTS) + 1, slot: i % CAMPUS_SLOTS }))
    .sort((a, b) => b.v - a.v)
    .filter((x, i, list) => x.v > 0 && !list.slice(0, i).some((y) => y.day === x.day && Math.abs(y.slot - x.slot) < 3))
    .slice(0, count);
}

function campusRowHTML(p, max) {
  const t = campusScale([], "fill")(p.fill ?? 0);
  return `<div class="cp-row${p.key === labCampusSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(p.key)}" aria-selected="${p.key === labCampusSelection}">
    <div class="ar-main"><div class="ar-title">${esc(p.label)}</div><div class="ar-code">${esc([...p.depts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d).join(" · "))}</div></div>
    <div class="instr-num"><b>${labNumber(Math.round(p.peak || 0))}</b><small>${p.peak ? `${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : ""}</small></div>
    <div class="instr-num"><b>${labNumber(p.students)}</b><small>${labNumber(p.seats)} seats</small></div>
    <div class="bn-score"><i><b style="width:${Math.min(100, Math.round((p.fill ?? 0) * 100))}%;background:${campusColor(0.3 + 0.7 * Math.max(0, t))}"></b></i><em>${p.fill == null ? "—" : `${Math.round(p.fill * 100)}%`}</em></div>
  </div>`;
}

const CAMPUS_WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Every section placed in a building, in week order, with when, where and who. */
function campusCourseRows(p) {
  return p.rows.map((row) => {
    const days = String(row.days ?? "").split(/[^0-9]+/).map(Number).filter((d) => d >= 1 && d <= 7);
    const start = row.start === "" || row.start == null ? null : Number(row.start);
    const time = start == null ? "" : `${row.startLabel || ""}–${row.endLabel || ""}`;
    const room = String(row.location || "").split(",")[0].trim();
    const sec = String(row.classId || "").split("-").pop();
    const sub = [room, row.instructor].filter(Boolean).join(" · ");
    return {
      code: String(row.code || ""),
      title: String(row.title || ""),
      sec: sec ? ` §${sec}` : "",
      when: days.length ? `${days.map((d) => CAMPUS_WEEKDAYS[d]).join(" ")}${time ? `
${time}` : ""}` : "TBA",
      sub,
      enrolled: Number(row.enrolled) || 0,
      capacity: Number(row.capacity) || 0,
      sort: (days[0] ?? 9) * 2000 + (start ?? 1999),
      q: `${row.code} ${row.title} ${sub}`.toLowerCase(),
    };
  }).sort((x, y) => x.sort - y.sort || x.code.localeCompare(y.code));
}

function campusDeptBarsHTML(p) {
  const list = [...p.depts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = Math.max(1, ...list.map(([, v]) => v));
  return `<div class="slot-bars">${list.map(([dept, v]) => `<div class="slot-bar"><span>${esc(dept)}</span><i><b style="width:${(v / max) * 100}%;background:${campusColor(0.75)}"></b></i><em>${labNumber(v)}</em></div>`).join("")}</div>`;
}

function campusDetailHTML(stats, w) {
  const access = labHasAccess();
  const p = labCampusSelection ? stats.places.get(labCampusSelection) : null;
  if (p) {
    const courses = campusCourseRows(p);
    const peaks = campusPeaks(p.grid, 3);
    return `
      <div class="dc-detail-bar">
        <button class="dc-detail-back" type="button" data-campus-overview>
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
        </button>
      </div>
      <div class="dc-detail-head">
        <span class="dc-detail-kicker">${esc(campusLab.areas[p.area]?.label || "")} · ${esc(termLabel(state.term))}</span>
        <h3>${esc(p.label)}</h3>
      </div>
      <div class="cp-stats">
        <div><b>${labNumber(Math.round(p.peak || 0))}</b><small>at peak${p.peak ? `, ${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : ""}</small></div>
        <div><b>${labNumber(p.students)}</b><small>students · ${labNumber(p.sections)} sections</small></div>
        <div><b>${p.fill == null ? "—" : `${Math.round(p.fill * 100)}%`}</b><small>seats filled</small></div>
        <div><b>${p.capped ? `${p.full}/${p.capped}` : "—"}</b><small>sections full</small></div>
      </div>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>Students in class, by time</b></div>
        ${campusWeekSVG(p.grid, w, access)}
        ${peaks.length ? `<p class="dc-detail-note">Busiest: ${peaks.map((x) => `${CAMPUS_DAYS[x.day - 1]} ${campusSlotLabel(x.slot)} (${labNumber(Math.round(x.v))})`).join(", ")}.</p>` : ""}
      </section>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>Departments here</b><span>students</span></div>
        ${campusDeptBarsHTML(p)}
      </section>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>All classes here</b><span>${labNumber(courses.length)} · by meeting time</span></div>
        ${courses.length > 8 ? `<input class="cp-course-filter" type="search" placeholder="Filter by code, title, instructor or room" aria-label="Filter classes in this building">` : ""}
        <div class="cp-courses">${courses.map((x) => `<button type="button" class="cp-course" data-campus-course="${esc(x.code)}" data-q="${esc(x.q)}">
          <span class="cp-course-when">${esc(x.when)}</span>
          <span class="cp-course-main"><b>${esc(x.code)}<small>${esc(x.sec)}</small></b><span>${esc(x.title)}</span><small>${esc(x.sub)}</small></span>
          <span class="cp-course-num"><b>${labNumber(x.enrolled)}</b><small>${x.capacity ? `of ${labNumber(x.capacity)}` : "no cap"}</small></span>
        </button>`).join("")}</div>
        <p class="cp-course-empty" hidden>No class matches.</p>
      </section>`;
  }
  const area = campusLab.areas[labCampusArea];
  const here = [...stats.places.values()].filter((x) => x.area === labCampusArea);
  const grid = new Float64Array(5 * CAMPUS_SLOTS);
  here.forEach((x) => x.grid.forEach((v, i) => { grid[i] += v; }));
  const students = here.reduce((sum, x) => sum + x.students, 0);
  const seats = here.reduce((sum, x) => sum + x.seats, 0);
  const filled = here.reduce((sum, x) => sum + x.filledStudents, 0);
  const peaks = campusPeaks(grid, 3);
  const peak = peaks[0];
  const atPeak = peak ? here.map((x) => [x, x.grid[(peak.day - 1) * CAMPUS_SLOTS + peak.slot]]).sort((a, b) => b[1] - a[1])[0] : null;
  return `
    <div class="dc-detail-bar"><b>${esc(area.label)}</b></div>
    <div class="cp-stats">
      <div><b>${labNumber(here.length)}</b><small>buildings</small></div>
      <div><b>${labNumber(here.reduce((sum, x) => sum + x.sections, 0))}</b><small>sections</small></div>
      <div><b>${labNumber(students)}</b><small>students</small></div>
      <div><b>${seats ? `${Math.round((filled / seats) * 100)}%` : "—"}</b><small>seats filled</small></div>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Students in class, by time</b>${access ? `<span>click a cell for the map</span>` : ""}</div>
      ${campusWeekSVG(grid, w, access)}
      ${peak ? `<p class="dc-detail-note">Rush hour is ${CAMPUS_DAYS[peak.day - 1]} at ${campusSlotLabel(peak.slot)}, with ${labNumber(Math.round(peak.v))} students in class here${atPeak && atPeak[1] ? `, ${labNumber(Math.round(atPeak[1]))} of them in ${esc(atPeak[0].label)}` : ""}.${peaks.length > 1 ? ` Next: ${peaks.slice(1).map((x) => `${CAMPUS_DAYS[x.day - 1]} ${campusSlotLabel(x.slot)}`).join(", ")}.` : ""}</p>` : ""}
    </section>
    <section class="dc-detail-block">
      <p class="dc-detail-note">Each class is placed by the first room listed for it; ${labNumber(stats.unmapped)} of ${labNumber(stats.sections)} sections have no room yet, are online or meet outside these two campuses. Students = enrollment right now; a class counts for every half hour it meets. Peak hour = the half hour of the week with the most students in class in that building at once, worked out from every section's days and times. Only buildings with classes are drawn. Footprints and heights from OpenStreetMap and NYC building data; the International Affairs Building is drawn as an approximate block.</p>
    </section>`;
}

function renderLabCampus() {
  const root = $("#community-enrollment-root .dc-campus");
  if (!root) return;
  const mapBox = root.querySelector(".cp-map");
  const list = root.querySelector(".cp-list");
  const panel = root.querySelector(".cp-detail");
  if (!campusLab) {
    mapBox.innerHTML = `<div class="dc-detail-empty">Loading campus model…</div>`;
    loadCampusLab().then((data) => {
      if (data) renderLabCampus();
      else mapBox.innerHTML = `<div class="dc-detail-empty">The campus model is not available.</div>`;
    });
    return;
  }
  const access = labHasAccess();
  if (!access && labCampusMetric === "now") labCampusMetric = "students";
  const stats = campusStats();
  root.querySelectorAll("[data-campus-area]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.campusArea === labCampusArea)));
  root.querySelectorAll("[data-campus-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.campusMetric === labCampusMetric)));
  root.classList.toggle("is-now", labCampusMetric === "now");
  root.classList.toggle("is-locked", !access);
  const timeBar = root.querySelector(".cp-time");
  timeBar.querySelectorAll("[data-campus-day]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.campusDay) === labCampusTime.day)));
  const range = timeBar.querySelector("input[type=range]");
  range.value = String(labCampusTime.slot);
  const here = [...stats.places.values()].filter((p) => p.area === labCampusArea);
  const nowTotal = here.reduce((sum, p) => sum + campusValue(p, "now"), 0);
  timeBar.querySelector("[data-campus-clock]").innerHTML = `<b>${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}</b> · ${labNumber(Math.round(nowTotal))} students in class`;
  timeBar.querySelector("[data-campus-play]").setAttribute("aria-pressed", String(Boolean(labCampusTimer)));
  const w = Math.max(300, Math.round(mapBox.clientWidth || 760));
  mapBox.classList.toggle("is-locked", !access);
  if (!access) {
    // Supporters only: a blurred glimpse of the city, without labels, hover, zoom or selection.
    labCampusZoom = { k: 1, x: 0, y: 0 };
    mapBox.innerHTML = `<div class="cp-map-glimpse" aria-hidden="true" inert>${campusMapSVG(stats, w)}</div>${labLockHTML("campusMap")}`;
    mapBox.querySelector(".cp-svg")?.remove();
  } else mapBox.innerHTML = campusMapSVG(stats, w) + `<div class="cp-tip" hidden></div>
    <div class="cp-zoom" role="group" aria-label="Zoom">
      <button type="button" data-campus-zoom="in" title="Zoom in" aria-label="Zoom in">+</button>
      <button type="button" data-campus-zoom="out" title="Zoom out" aria-label="Zoom out"${labCampusZoom.k <= 1 ? " disabled" : ""}>−</button>
      ${labCampusZoom.k > 1 ? `<button type="button" data-campus-zoom="reset" title="Show the whole campus">Reset</button>` : ""}
    </div>`;
  mapBox.classList.toggle("is-zoomed", labCampusZoom.k > 1);
  const sample = [0, 0.5, 1];
  const legendValue = (t) => {
    if (labCampusMetric === "fill") return `${Math.round((0.4 + t * 0.6) * 100)}%`;
    const max = labCampusMetric === "now" || labCampusMetric === "peak" ? Math.max(1, ...here.map((p) => Math.max(...p.grid))) : Math.max(1, ...here.map((p) => campusValue(p)));
    return labNumber(Math.round(max * t * t));
  };
  root.querySelector(".cp-legend").innerHTML = `<span>${legendValue(0)}</span><i style="background:linear-gradient(90deg, ${[0.06, 0.3, 0.55, 0.8, 1].map((t) => campusHeat(t)).join(", ")})"></i><span>${legendValue(1)}</span><em>Building colour: ${esc(CAMPUS_METRICS[labCampusMetric].short)} · double-click or pinch to zoom</em>`;
  // Ranked buildings on this campus.
  const ranked = here.sort((a, b) => campusValue(b) - campusValue(a) || b.students - a.students);
  root.querySelector("[data-cp-count]")?.setAttribute("title", "");
  const visible = access ? ranked : ranked.slice(0, LAB_FREE_ROWS);
  const teaser = access ? [] : ranked.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 4);
  if (labCampusSelection && !visible.some((p) => p.key === labCampusSelection)) labCampusSelection = "";
  list.innerHTML = (visible.map((p) => campusRowHTML(p)).join("") || `<div class="notice info">No classes with a room on this campus.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map((p) => campusRowHTML(p)).join("")}</div>${labLockHTML("campus")}` : "");
  const count = root.querySelector("[data-cp-count]");
  if (count) count.textContent = String(ranked.length);
  panel.innerHTML = `<div class="dc-detail-inner">${campusDetailHTML(stats, labChartWidth(panel))}</div>`;
}

function selectLabCampus(key) {
  if (!campusLab) return;
  if (!labHasAccess() && !$("#community-enrollment-root .cp-list")?.querySelector(`.cp-row[data-key="${CSS.escape(key)}"]`)) return;
  labCampusSelection = labCampusSelection === key ? "" : key;
  renderLabCampus();
  const panel = $("#community-enrollment-root .cp-detail");
  if (labCampusSelection && panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function zoomLabCampus(factor, cx, cy) {
  const svg = $("#community-enrollment-root .cp-svg");
  if (!svg) return;
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  const z = labCampusZoom;
  const k = Math.max(1, Math.min(6, z.k * factor));
  const px = cx ?? w / 2;
  const py = cy ?? h / 2;
  labCampusZoom = k === 1 ? { k: 1, x: 0, y: 0 } : { k, x: px - ((px - z.x) * k) / z.k, y: py - ((py - z.y) * k) / z.k };
  clampLabCampusPan(w, h);
  renderLabCampus();
}

function clampLabCampusPan(w, h) {
  const z = labCampusZoom;
  z.x = Math.min(0, Math.max(w - w * z.k, z.x));
  z.y = Math.min(0, Math.max(h - h * z.k, z.y));
}

function stopLabCampusPlay() {
  if (labCampusTimer) clearInterval(labCampusTimer);
  labCampusTimer = null;
}

function bindLabCampus(root) {
  root.addEventListener("click", (event) => {
    const area = event.target.closest("[data-campus-area]");
    if (area) {
      labCampusArea = area.dataset.campusArea;
      labCampusSelection = "";
      labCampusZoom = { k: 1, x: 0, y: 0 };
      return renderLabCampus();
    }
    const metric = event.target.closest("[data-campus-metric]");
    if (metric) {
      if (metric.dataset.campusMetric === "now" && !labHasAccess()) return;
      labCampusMetric = metric.dataset.campusMetric;
      if (labCampusMetric !== "now") stopLabCampusPlay();
      return renderLabCampus();
    }
    const zoom = event.target.closest("[data-campus-zoom]");
    if (zoom) {
      if (zoom.dataset.campusZoom === "reset") {
        labCampusZoom = { k: 1, x: 0, y: 0 };
        return renderLabCampus();
      }
      return zoomLabCampus(zoom.dataset.campusZoom === "in" ? 1.6 : 1 / 1.6);
    }
    if (labCampusDrag?.moved) return;
    if (event.target.closest("[data-campus-rotate]")) {
      labCampusView = (labCampusView + 1) % 4;
      labCampusZoom = { k: 1, x: 0, y: 0 };
      return renderLabCampus();
    }
    const day = event.target.closest("[data-campus-day]");
    if (day) {
      labCampusTime.day = Number(day.dataset.campusDay);
      return renderLabCampus();
    }
    if (event.target.closest("[data-campus-play]")) {
      if (labCampusTimer) stopLabCampusPlay();
      else {
        labCampusTimer = setInterval(() => {
          const content = $("#community-enrollment-root .dc-console");
          if (content?.dataset.dcTab !== "slots" || labCampusMetric !== "now") return stopLabCampusPlay();
          labCampusTime.slot += 1;
          if (labCampusTime.slot >= CAMPUS_SLOTS) {
            labCampusTime.slot = 0;
            labCampusTime.day = (labCampusTime.day % 5) + 1;
          }
          renderLabCampus();
        }, 650);
      }
      return renderLabCampus();
    }
    const cell = event.target.closest("[data-campus-time]");
    if (cell && labHasAccess()) {
      const [d, s] = cell.dataset.campusTime.split("|").map(Number);
      labCampusTime = { day: d, slot: s };
      labCampusMetric = "now";
      return renderLabCampus();
    }
    const course = event.target.closest("[data-campus-course]");
    if (course) return openCourse(course.dataset.campusCourse);
    if (event.target.closest("[data-campus-overview]")) return selectLabCampus(labCampusSelection);
    const row = event.target.closest(".cp-row");
    if (row && !row.closest(".dc-teaser")) return selectLabCampus(row.dataset.key);
    const building = event.target.closest("[data-campus]");
    if (building) return selectLabCampus(building.dataset.campus);
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches(".cp-course-filter")) {
      const q = event.target.value.trim().toLowerCase();
      const block = event.target.closest(".dc-detail-block");
      let shown = 0;
      block.querySelectorAll(".cp-course").forEach((el) => {
        const hit = !q || el.dataset.q.includes(q);
        el.hidden = !hit;
        shown += hit;
      });
      block.querySelector(".cp-course-empty").hidden = shown > 0;
      return;
    }
    if (!event.target.matches(".cp-time input[type=range]")) return;
    labCampusTime.slot = Number(event.target.value);
    renderLabCampus();
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".cp-row");
    if (!row) return;
    if (event.key === "Enter") selectLabCampus(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("cp-row")) {
        next.focus();
        selectLabCampus(next.dataset.key);
      }
    }
  });
  const mapBox = root.querySelector(".cp-map");
  const svgPoint = (event) => {
    const svg = mapBox.querySelector(".cp-svg");
    const box = svg.getBoundingClientRect();
    const w = Number(svg.getAttribute("width")) || box.width;
    return [((event.clientX - box.left) * w) / box.width, ((event.clientY - box.top) * w) / box.width, w / box.width];
  };
  // Pinch (or Ctrl + wheel) zooms at the pointer; plain wheel keeps scrolling the page.
  mapBox.addEventListener("wheel", (event) => {
    if (!event.ctrlKey || !mapBox.querySelector(".cp-svg")) return;
    event.preventDefault();
    const [x, y] = svgPoint(event);
    zoomLabCampus(Math.exp(-event.deltaY * 0.01), x, y);
  }, { passive: false });
  mapBox.addEventListener("dblclick", (event) => {
    if (!mapBox.querySelector(".cp-svg") || event.target.closest(".cp-zoom")) return;
    const [x, y] = svgPoint(event);
    zoomLabCampus(event.shiftKey ? 1 / 1.8 : 1.8, x, y);
  });
  mapBox.addEventListener("pointerdown", (event) => {
    if (labCampusZoom.k <= 1 || event.button !== 0 || event.target.closest(".cp-zoom")) return;
    const [, , ratio] = svgPoint(event);
    labCampusDrag = { x: event.clientX, y: event.clientY, zx: labCampusZoom.x, zy: labCampusZoom.y, ratio, moved: false };
  });
  window.addEventListener("pointermove", (event) => {
    if (!labCampusDrag) return;
    const dx = (event.clientX - labCampusDrag.x) * labCampusDrag.ratio;
    const dy = (event.clientY - labCampusDrag.y) * labCampusDrag.ratio;
    if (!labCampusDrag.moved && Math.hypot(dx, dy) < 4) return;
    labCampusDrag.moved = true;
    mapBox.classList.add("is-dragging");
    labCampusZoom.x = labCampusDrag.zx + dx;
    labCampusZoom.y = labCampusDrag.zy + dy;
    const svg = mapBox.querySelector(".cp-svg");
    const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
    clampLabCampusPan(w, h);
    const canvas = mapBox.querySelector(".cp-canvas");
    if (canvas) canvas.style.transform = `translate(${((labCampusZoom.x - labCampusDrag.zx) / labCampusDrag.ratio).toFixed(1)}px, ${((labCampusZoom.y - labCampusDrag.zy) / labCampusDrag.ratio).toFixed(1)}px)`;
  });
  window.addEventListener("pointerup", () => {
    if (!labCampusDrag) return;
    mapBox.classList.remove("is-dragging");
    if (labCampusDrag.moved) {
      labCampusDrag.moved = false;
      renderLabCampus();
      labCampusDrag.moved = true;
    }
    // Let the click that ends a drag see it, then forget it.
    setTimeout(() => { labCampusDrag = null; }, 0);
  });
  mapBox.addEventListener("pointermove", (event) => {
    if (labCampusDrag?.moved) return;
    const tip = mapBox.querySelector(".cp-tip");
    if (!tip || !campusStatsCache) return;
    const target = event.target.closest("[data-campus]");
    const p = target ? campusStatsCache.places.get(target.dataset.campus) : null;
    if ((p?.key || "") !== mapBox.dataset.hover) {
      mapBox.dataset.hover = p?.key || "";
      mapBox.querySelectorAll(".cp-hit.is-hover, .cp-chip.is-hover").forEach((g) => g.classList.remove("is-hover"));
      if (p) mapBox.querySelectorAll(`.cp-hit[data-campus="${CSS.escape(p.key)}"], .cp-chip[data-campus="${CSS.escape(p.key)}"]`).forEach((g) => g.classList.add("is-hover"));
    }
    if (!p) {
      tip.hidden = true;
      return;
    }
    const box = mapBox.getBoundingClientRect();
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(p.label)}</b><span>${labNumber(p.sections)} sections · ${labNumber(p.students)} students${p.fill == null ? "" : ` · ${Math.round(p.fill * 100)}% filled`}</span>${labCampusMetric === "now" ? `<span>${labNumber(Math.round(campusValue(p, "now")))} in class ${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}</span>` : ""}`;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    tip.style.left = `${Math.min(box.width - 220, Math.max(4, x + 14))}px`;
    tip.style.top = `${Math.max(4, y - 56)}px`;
  });
  mapBox.addEventListener("pointerleave", () => {
    const tip = mapBox.querySelector(".cp-tip");
    if (tip) tip.hidden = true;
    mapBox.dataset.hover = "";
    mapBox.querySelectorAll(".cp-hit.is-hover, .cp-chip.is-hover").forEach((g) => g.classList.remove("is-hover"));
  });
}

/* ============================================================
 * Lab · Bottlenecks: prerequisite courses that many others depend on and that fill early
 * (data/bottlenecks.json, built by build-bottlenecks.mjs), as a ranked table and a network.
 * ============================================================ */
let bottleData = null;
let bottlePromise = null;
let labBottleSelection = "";
const labBottleRows = new Map();

function loadBottlenecks() {
  if (bottleData) return Promise.resolve(bottleData);
  bottlePromise ||= fetch("data/bottlenecks.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      const nodes = new Map(Object.entries(data.nodes).map(([code, [title, dept, reach, direct, n, f, day, score]]) => [code, { code, title, dept, reach, direct, n, f, day, score }]));
      const out = new Map();
      const into = new Map();
      for (const [from, to] of data.edges) {
        if (!out.has(from)) out.set(from, []);
        if (!into.has(to)) into.set(to, []);
        out.get(from).push(to);
        into.get(to).push(from);
      }
      bottleData = { terms: data.terms, nodes, edges: data.edges, out, into };
      return bottleData;
    })
    .catch(() => null);
  return bottlePromise;
}

function bottleDescendants(code) {
  const seen = new Set();
  const stack = [code];
  while (stack.length) {
    for (const next of bottleData.out.get(stack.pop()) || []) {
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
}

function bottleColor(score) {
  if (score == null) return "#ffffff";
  const t = Math.max(0, Math.min(1, score / 80));
  const mix = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${mix(253, 196)}, ${mix(232, 88)}, ${mix(216, 29)})`;
}

/** Courses to draw: the selection's chain, a department, or the top bottlenecks and what they unlock. */
function bottleGraphNodes(ranked) {
  const pick = new Set();
  if (labBottleSelection) {
    pick.add(labBottleSelection);
    (bottleData.into.get(labBottleSelection) || []).forEach((code) => pick.add(code));
    for (const code of bottleDescendants(labBottleSelection)) {
      if (pick.size >= 90) break;
      pick.add(code);
    }
    return pick;
  }
  const seeds = ranked.slice(0, state.dailyDept === "all" ? 18 : 30);
  seeds.forEach(({ code }) => pick.add(code));
  for (const { code } of seeds) {
    for (const next of bottleData.out.get(code) || []) {
      if (pick.size >= 110) break;
      pick.add(next);
    }
  }
  return pick;
}

/**
 * Prerequisite graph as columns read left to right: prerequisites, then what they unlock. Every course
 * drawn is labelled; links are soft curves. The overview pairs the top bottlenecks with the courses they
 * unlock; a selected course sits in the middle between what it requires and what it unlocks.
 * Hovering a course (bindLabBottlenecks) lights up its links and names it under the chart.
 */
function bottleGraphSVG(ranked, w) {
  const ROW = 18;
  const TOP = 30;
  const info = (code) => bottleData.nodes.get(code);
  const radius = (n) => (n?.score == null ? 3.2 : 3.4 + Math.min(1, n.score / 80) * 3.6);
  const yAt = (i, len, span) => TOP + (i + 0.5) * (span / Math.max(1, len));
  const dot = (code, x, y, side, extra = "") => {
    const n = info(code);
    const r = radius(n);
    const tx = side === "left" ? x - r - 6 : side === "right" ? x + r + 6 : x;
    const ty = side === "top" ? y - r - 6 : y + 3.5;
    const anchor = side === "left" ? "end" : side === "right" ? "start" : "middle";
    return `<g class="bn-node${code === labBottleSelection ? " is-selected" : ""}${n?.score == null ? " no-score" : ""}${extra}" data-bn="${esc(code)}">
      <circle class="bn-hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${bottleColor(n?.score)}"/>
      <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" style="text-anchor:${anchor}">${esc(code)}</text>
      <title>${esc(code)} · ${esc(n?.title || "")}${n?.score != null ? ` · score ${n.score}` : ""} · needed by ${n?.reach || 0}</title>
    </g>`;
  };
  const curve = (a, b, p, q, on) => {
    const mx = (p.x + q.x) / 2;
    return `<path class="bn-edge${on ? " on" : ""}" data-a="${esc(a)}" data-b="${esc(b)}" d="M${p.x.toFixed(1)} ${p.y.toFixed(1)} C${mx.toFixed(1)} ${p.y.toFixed(1)} ${mx.toFixed(1)} ${q.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}"/>`;
  };
  const head = (x, anchor, text) => `<text class="bn-col" x="${x.toFixed(1)}" y="12" style="text-anchor:${anchor}">${text}</text>`;
  const foot = (x, y, text, anchor = "start") => `<text class="bn-more" x="${x.toFixed(1)}" y="${y.toFixed(1)}" style="text-anchor:${anchor}">${text}</text>`;
  const svg = (h, body) => `<svg class="bn-graph" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Prerequisite network">${body}</svg>
    <div class="bn-readout" data-bn-readout>Hover a course to trace its links; click one to follow its chain.</div>`;
  const none = `<p class="dc-detail-note">No prerequisite links to draw here.</p>`;

  if (labBottleSelection) {
    const sel = labBottleSelection;
    const requires = (bottleData.into.get(sel) || []).slice(0, 14);
    const outAll = [...(bottleData.out.get(sel) || [])].sort((a, b) => (info(b)?.reach || 0) - (info(a)?.reach || 0) || a.localeCompare(b));
    const unlocks = outAll.slice(0, 20);
    const more = outAll.length - unlocks.length;
    const deeper = Math.max(0, bottleDescendants(sel).size - outAll.length);
    if (!requires.length && !unlocks.length) return none;
    const notes = [more > 0 ? `+${more} more` : "", deeper > 0 ? `${deeper} more further down the chain` : ""].filter(Boolean);
    const rows = Math.max(requires.length, unlocks.length, 1);
    const span = rows * ROW;
    const h = TOP + span + (notes.length ? notes.length * 14 + 8 : 6);
    const xL = w * 0.3;
    const xM = w * 0.5;
    const xR = w * 0.7;
    const mid = { x: xM, y: TOP + span / 2 };
    const L = requires.map((code, i) => ({ code, x: xL, y: yAt(i, requires.length, span) }));
    const R = unlocks.map((code, i) => ({ code, x: xR, y: yAt(i, unlocks.length, span) }));
    const body = (requires.length ? head(xL, "end", "Requires") : "") + (unlocks.length ? head(xR, "start", "Unlocks") : "")
      + L.map((p) => curve(p.code, sel, p, mid, true)).join("") + R.map((q) => curve(sel, q.code, mid, q, true)).join("")
      + L.map((p) => dot(p.code, p.x, p.y, "left")).join("") + R.map((q) => dot(q.code, q.x, q.y, "right")).join("")
      + dot(sel, mid.x, mid.y, "top")
      + notes.map((t, i) => foot(w - 4, TOP + span + 14 + i * 14, t, "end")).join("");
    return svg(Math.round(h), body);
  }

  const seeds = ranked.slice(0, state.dailyDept === "all" ? 12 : 16).map((n) => n.code);
  const seedSet = new Set(seeds);
  const hits = new Map();
  seeds.forEach((code, i) => (bottleData.out.get(code) || []).forEach((next) => {
    if (seedSet.has(next)) return;
    const hit = hits.get(next) || { n: 0, sum: 0 };
    hit.n += 1;
    hit.sum += i;
    hits.set(next, hit);
  }));
  if (!hits.size) return none;
  const ordered = [...hits.entries()].sort((a, b) => b[1].n - a[1].n || (info(b[0])?.reach || 0) - (info(a[0])?.reach || 0) || a[0].localeCompare(b[0]));
  const more = Math.max(0, ordered.length - 24);
  // Keep the 24 most shared, then order them by the average row of their prerequisites so links cross less.
  const unlocks = ordered.slice(0, 24).sort((a, b) => a[1].sum / a[1].n - b[1].sum / b[1].n).map(([code]) => code);
  const rows = Math.max(seeds.length, unlocks.length);
  const span = rows * ROW;
  const h = TOP + span + (more ? 22 : 6);
  const xA = w * 0.36;
  const xB = w * 0.62;
  const A = new Map(seeds.map((code, i) => [code, { x: xA, y: yAt(i, seeds.length, span) }]));
  const B = new Map(unlocks.map((code, i) => [code, { x: xB, y: yAt(i, unlocks.length, span) }]));
  let edges = "";
  for (const code of seeds) for (const next of bottleData.out.get(code) || []) if (B.has(next)) edges += curve(code, next, A.get(code), B.get(next), false);
  const body = head(xA, "end", "Bottleneck") + head(xB, "start", "Unlocks") + edges
    + seeds.map((code) => dot(code, A.get(code).x, A.get(code).y, "left")).join("")
    + unlocks.map((code) => dot(code, B.get(code).x, B.get(code).y, "right")).join("")
    + (more ? foot(xB - 4, TOP + span + 14, `+${more} more courses`) : "");
  return svg(Math.round(h), body);
}

function bottleRowHTML(node) {
  const width = node.score == null ? 0 : Math.min(100, node.score);
  return `<div class="bn-row${node.code === labBottleSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(node.code)}" aria-selected="${node.code === labBottleSelection}">
    <div class="ar-main"><div class="ar-code">${esc(node.code)}</div><div class="ar-title" title="${esc(node.title)}">${esc(node.title)}</div></div>
    <div class="instr-num"><b>${labNumber(node.reach)}</b><small>${node.direct} direct</small></div>
    <div class="instr-num"><b>${node.n ? `${node.f} of ${node.n}` : "—"}</b><small>${node.day == null ? "" : `usually day ${node.day}`}</small></div>
    <div class="bn-score"><i><b style="width:${width}%;background:${bottleColor(node.score)}"></b></i><em>${node.score ?? "—"}</em></div>
  </div>`;
}

function bottleDetailHTML(node, ranked, w) {
  const needs = (bottleData.into.get(node.code) || []).map((code) => bottleData.nodes.get(code)).filter(Boolean);
  const unlocks = (bottleData.out.get(node.code) || []).map((code) => bottleData.nodes.get(code)).filter(Boolean).sort((a, b) => b.reach - a.reach);
  const link = (n) => `<button type="button" class="slot-item" data-bn-pick="${esc(n.code)}"><span><span><b>${esc(n.code)}</b></span><small>${esc(n.title)}</small></span><span class="slot-item-num">${n.score == null ? "" : `score ${n.score}`}</span></button>`;
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-bn-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(node.code)} · ${esc(node.dept)}${node.score != null ? ` · score ${node.score}` : ""}</span>
      <h3>${esc(node.title)}</h3>
      <p>${labNumber(node.reach)} course${node.reach === 1 ? "" : "s"} list it as a prerequisite, directly or through a chain.${node.n ? ` ${node.f} of ${node.n} past sections filled${node.day == null ? "" : `, usually by day ${node.day} of registration`}.` : ""}</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>What it unlocks</b><span>highlighted</span></div>
      ${bottleGraphSVG(ranked, w)}
    </section>
    ${unlocks.length ? `<section class="dc-detail-block"><div class="dc-block-head"><b>Required for</b><span>${unlocks.length}</span></div><div class="slot-list">${unlocks.slice(0, 12).map(link).join("")}</div></section>` : ""}
    ${needs.length ? `<section class="dc-detail-block"><div class="dc-block-head"><b>Requires</b></div><div class="slot-list">${needs.map(link).join("")}</div></section>` : ""}
    <button class="dc-detail-open" type="button" data-bn-open>Open course page</button>`;
}

function renderLabBottlenecks() {
  const root = $("#community-enrollment-root .dc-bottle");
  if (!root) return;
  const list = root.querySelector(".bn-list");
  const panel = root.querySelector(".bn-detail");
  if (!bottleData) {
    list.innerHTML = `<div class="dc-detail-empty">Loading prerequisite network…</div>`;
    loadBottlenecks().then((data) => {
      if (data) renderLabBottlenecks();
      else list.innerHTML = `<div class="dc-detail-empty">Prerequisite data is not available.</div>`;
    });
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const dept = state.dailyDept;
  const ranked = [...bottleData.nodes.values()]
    .filter((node) => node.reach > 0 && node.score != null && (dept === "all" || node.dept === dept))
    .sort((a, b) => b.score - a.score || b.reach - a.reach);
  const rows = ranked.filter((node) => !query || `${node.code} ${node.title}`.toLowerCase().includes(query));
  const access = labHasAccess();
  const visible = rows.slice(0, access ? 100 : LAB_FREE_ROWS);
  const teaser = access ? [] : rows.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labBottleRows.clear();
  visible.forEach((node) => labBottleRows.set(node.code, node));
  if (labBottleSelection && !access && !labBottleRows.has(labBottleSelection)) labBottleSelection = "";
  list.innerHTML = (visible.map(bottleRowHTML).join("") || `<div class="notice info">No prerequisite courses with fill history here.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(bottleRowHTML).join("")}</div>${labLockHTML("bottle")}` : "");
  const count = root.querySelector("[data-bn-count]");
  if (count) count.textContent = rows.length > visible.length ? `${visible.length} of ${rows.length}` : `${rows.length}`;
  const w = labChartWidth(panel);
  const selected = labBottleSelection ? bottleData.nodes.get(labBottleSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? bottleDetailHTML(selected, ranked, w) : `
    <div class="dc-detail-bar"><b>${esc(dept === "all" ? "All departments" : dept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Prerequisite network</b>
        <div class="flow-legend"><span><i class="bn-key low"></i>Low</span><span><i class="bn-key high"></i>High score</span><span><i class="bn-key none"></i>No fill history</span></div>
      </div>
      ${access ? bottleGraphSVG(ranked, w) : `<div class="instr-scatter-lock">${labLockHTML("bottle")}</div>`}
      <p class="dc-detail-note">Bigger, darker dots have a higher bottleneck score. ${dept === "all" ? "Showing the top bottlenecks and what they unlock; pick a department or a course to see more." : ""}</p>
    </section>
    <section class="dc-detail-block">
      <p class="dc-detail-note">Score = how many courses depend on it (directly or through a chain) × how often and how early it filled in past terms. Built from the prerequisites listed in ${esc(termLabel(bottleData.terms[0]))} to ${esc(termLabel(bottleData.terms.at(-1)))}; many courses list their prerequisites only in the description, so the network is incomplete.</p>
    </section>`}</div>`;
}

function selectLabBottle(code) {
  if (!bottleData?.nodes.has(code)) return;
  if (!labHasAccess() && !labBottleRows.has(code)) return;
  labBottleSelection = labBottleSelection === code ? "" : code;
  renderLabBottlenecks();
  const panel = $("#community-enrollment-root .bn-detail");
  if (labBottleSelection && panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabBottlenecks(root) {
  // Hovering a course in the graph lights up its links and neighbours and names it under the chart.
  const readoutDefault = "Hover a course to trace its links; click one to follow its chain.";
  const clearHover = (svg) => {
    svg.classList.remove("is-hovering");
    svg.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
    const box = svg.parentElement?.querySelector("[data-bn-readout]");
    if (box) box.textContent = readoutDefault;
  };
  root.addEventListener("mouseover", (event) => {
    const svg = event.target.closest(".bn-graph");
    if (!svg) return;
    const g = event.target.closest("[data-bn]");
    if (!g) return clearHover(svg);
    const code = g.dataset.bn;
    svg.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
    svg.classList.add("is-hovering");
    g.classList.add("hot");
    svg.querySelectorAll(".bn-edge").forEach((edge) => {
      if (edge.dataset.a !== code && edge.dataset.b !== code) return;
      edge.classList.add("hot");
      const other = edge.dataset.a === code ? edge.dataset.b : edge.dataset.a;
      svg.querySelector(`[data-bn="${CSS.escape(other)}"]`)?.classList.add("hot");
    });
    const box = svg.parentElement?.querySelector("[data-bn-readout]");
    const n = bottleData?.nodes.get(code);
    if (box && n) box.innerHTML = `<b>${esc(code)}</b> ${esc(n.title || "")}<span>${n.score != null ? `Score ${n.score} · ` : ""}needed by ${labNumber(n.reach || 0)} course${n.reach === 1 ? "" : "s"}</span>`;
  });
  root.addEventListener("mouseout", (event) => {
    const svg = event.target.closest(".bn-graph");
    if (svg && !svg.contains(event.relatedTarget)) clearHover(svg);
  });
  root.addEventListener("click", (event) => {
    const row = event.target.closest(".bn-row");
    if (row && !row.closest(".dc-teaser")) return selectLabBottle(row.dataset.key);
    const node = event.target.closest("[data-bn]");
    if (node) return selectLabBottle(node.dataset.bn);
    const pick = event.target.closest("[data-bn-pick]");
    if (pick) return selectLabBottle(pick.dataset.bnPick);
    if (event.target.closest("[data-bn-overview]")) return selectLabBottle(labBottleSelection);
    if (event.target.closest("[data-bn-open]") && labBottleSelection) openCourse(labBottleSelection);
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".bn-row");
    if (!row) return;
    if (event.key === "Enter") openCourse(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("bn-row")) {
        next.focus();
        selectLabBottle(next.dataset.key);
      }
    }
  });
}

/* ============================================================
 * Lab · Trends: sections, courses, new courses and seats per department over the years
 * (data/trends.json, built by build-trends.mjs), as a grid of small line charts.
 * ============================================================ */
let trendsData = null;
let trendsPromise = null;
let labTrendMetric = "u";
let labTrendSort = "growth";
let labTrendArchive = false;
const TREND_FREE = 6;
const TREND_METRICS = { s: "Sections", u: "Courses", n: "New courses", c: "Seats" };

function loadTrends() {
  if (trendsData) return Promise.resolve(trendsData);
  trendsPromise ||= fetch("data/trends.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (trendsData = data))
    .catch(() => null);
  return trendsPromise;
}

const trendShort = (term) => term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, y, s) => `${s[0]}${y}`);

/** Indexes to plot: tracked terms, optionally the archive before them; "new" skips the first tracked term. */
function trendRange(metric) {
  const start = trendsData.terms.indexOf(trendsData.firstTracked);
  const from = metric === "c" ? start : labTrendArchive ? 0 : metric === "n" ? start + 1 : start;
  return { start, from, to: trendsData.terms.length - 1 };
}

/** Change between the latest Fall and the earliest tracked Fall (same season, so no Spring/Fall swing). */
function trendChange(series, metric) {
  const terms = trendsData.terms;
  const start = terms.indexOf(trendsData.firstTracked) + (metric === "n" ? 1 : 0);
  const falls = terms.map((term, i) => (i >= start && term.endsWith("Fall") ? i : -1)).filter((i) => i >= 0);
  if (falls.length < 2) return null;
  const a = series[falls[0]];
  const b = series[falls.at(-1)];
  if (a == null || b == null) return null;
  return { from: terms[falls[0]], to: terms[falls.at(-1)], a, b, pct: a ? (b - a) / a : null };
}

function trendLineSVG(series, metric, w, h, { big = false } = {}) {
  const { start, from, to } = trendRange(metric);
  const idx = [];
  for (let i = from; i <= to; i += 1) if (series[i] != null) idx.push(i);
  if (idx.length < 2) return `<svg class="trend-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"></svg>`;
  const values = idx.map((i) => series[i]);
  const trackedValues = idx.filter((i) => i >= start).map((i) => series[i]);
  const max = Math.max(1, ...(labTrendArchive ? trackedValues.concat(values.map((v) => Math.min(v, Math.max(...trackedValues) * 1.6))) : values));
  const pad = big ? { l: 4, r: 4, t: 8, b: 4 } : { l: 2, r: 2, t: 4, b: 4 };
  const x = (i) => pad.l + ((i - from) / Math.max(1, to - from)) * (w - pad.l - pad.r);
  const y = (v) => h - pad.b - (Math.min(v, max) / max) * (h - pad.t - pad.b);
  const seg = (list) => list.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(series[i]).toFixed(1)}`).join(" ");
  const archive = idx.filter((i) => i < start);
  const tracked = idx.filter((i) => i >= start);
  const terms = trendsData.terms;
  const area = tracked.length > 1 ? `${seg(tracked)} L${x(tracked.at(-1)).toFixed(1)} ${h - pad.b} L${x(tracked[0]).toFixed(1)} ${h - pad.b} Z` : "";
  return `<svg class="trend-svg${big ? " big" : ""}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">
    ${archive.length ? `<path class="trend-archive" d="${seg(archive.concat(tracked.slice(0, 1)))}"/><line class="trend-split" x1="${x(start).toFixed(1)}" x2="${x(start).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/>` : ""}
    ${area ? `<path class="trend-area" d="${area}"/>` : ""}
    <path class="trend-line" d="${seg(tracked)}"/>
    <circle class="trend-dot" cx="${x(tracked.at(-1)).toFixed(1)}" cy="${y(series[tracked.at(-1)]).toFixed(1)}" r="${big ? 3.5 : 2.5}"/>
  </svg>${big ? `<span class="trend-axis"><i>${esc(termLabel(terms[idx[0]]))}</i><i>${esc(termLabel(terms[idx.at(-1)]))}</i></span>` : ""}`;
}

function trendSinceHTML(change) {
  return change ? `${esc(termLabel(change.from))} → ${esc(termLabel(change.to))}: ${labNumber(change.a)} → ${labNumber(change.b)}` : "";
}

function trendChangeHTML(change) {
  if (!change || change.pct == null) return `<span class="trend-chg muted">—</span>`;
  const pct = Math.round(change.pct * 100);
  const tone = pct > 5 ? "up" : pct < -5 ? "down" : "flat";
  return `<span class="trend-chg ${tone}" title="${esc(termLabel(change.from))} ${labNumber(change.a)} → ${esc(termLabel(change.to))} ${labNumber(change.b)}">${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%</span>`;
}

function trendThemeCardHTML(key) {
  const theme = trendsData.themes[key];
  const series = theme.u;
  const change = trendChange(series, "u");
  const latest = series.at(-1);
  const examples = theme.top.slice().reverse().find((list) => list.length) || [];
  return `<section class="trend-theme">
    <div class="trend-theme-head"><span>${esc(theme.label)}</span>${trendChangeHTML(change)}</div>
    <b>${labNumber(latest)} courses</b>
    <small>in ${esc(termLabel(trendsData.terms.at(-1)))}${change ? ` · ${trendSinceHTML(change)}` : ""}</small>
    ${trendLineSVG(series, "u", 320, 84, { big: true })}
    ${examples.length ? `<p>New: ${examples.map((title) => esc(title)).join(" · ")}</p>` : ""}
  </section>`;
}

function renderLabTrends() {
  const root = $("#community-enrollment-root .dc-trends");
  if (!root) return;
  const body = root.querySelector(".trend-body");
  if (!trendsData) {
    body.innerHTML = `<div class="dc-detail-empty">Loading course history…</div>`;
    loadTrends().then((data) => {
      if (data) renderLabTrends();
      else body.innerHTML = `<div class="dc-detail-empty">Course history is not available.</div>`;
    });
    return;
  }
  const metric = labTrendMetric;
  root.querySelectorAll("[data-trend-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.trendMetric === metric)));
  root.querySelectorAll("[data-trend-sort]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.trendSort === labTrendSort)));
  const archiveToggle = root.querySelector("[data-trend-archive]");
  if (archiveToggle) {
    archiveToggle.checked = labTrendArchive;
    archiveToggle.disabled = metric === "c";
  }
  const access = labHasAccess();
  const cards = Object.entries(trendsData.depts).map(([dept, d]) => {
    const series = d[metric];
    const change = trendChange(series, metric);
    return { dept, name: trendsData.names[dept] || dept, series, change, latest: series.at(-1), size: Math.max(...d.u) };
  }).filter((card) => card.size >= 3);
  const pinned = state.dailyDept !== "all" ? state.dailyDept : "";
  cards.sort((a, b) => {
    if (a.dept === pinned) return -1;
    if (b.dept === pinned) return 1;
    if (labTrendSort === "growth") {
      const rank = (card) => (card.change?.pct == null ? -Infinity : card.change.a >= 10 ? card.change.pct : card.change.pct - 1000);
      return rank(b) - rank(a);
    }
    if (labTrendSort === "size") return (b.latest || 0) - (a.latest || 0);
    return a.dept.localeCompare(b.dept);
  });
  const allChange = trendChange(trendsData.all[metric], metric);
  const terms = trendsData.terms;
  body.innerHTML = `
    <div class="trend-themes">
      <section class="trend-theme">
        <div class="trend-theme-head"><span>All departments · ${esc(TREND_METRICS[metric])}</span>${trendChangeHTML(allChange)}</div>
        <b>${labNumber(trendsData.all[metric].at(-1))}</b>
        <small>in ${esc(termLabel(terms.at(-1)))}${allChange ? ` · ${trendSinceHTML(allChange)}` : ""}</small>
        ${trendLineSVG(trendsData.all[metric], metric, 320, 84, { big: true })}
      </section>
      ${trendThemeCardHTML("ai")}
      ${trendThemeCardHTML("data")}
    </div>
    <div class="trend-grid">
      ${cards.map((card, i) => `<button type="button" class="trend-card${card.dept === pinned ? " is-pinned" : ""}${!access && i >= TREND_FREE ? " is-locked" : ""}" data-trend-dept="${esc(card.dept)}" title="${esc(card.name)}"${!access && i >= TREND_FREE ? ' tabindex="-1" aria-hidden="true"' : ""}>
        <span class="trend-card-head"><b>${esc(card.dept)}</b>${trendChangeHTML(card.change)}</span>
        <small>${esc(card.name)}</small>
        ${trendLineSVG(card.series, metric, 160, 40)}
        <span class="trend-card-foot"><em>${card.latest == null ? "—" : labNumber(card.latest)}</em><i>${esc(trendShort(terms.at(-1)))}</i></span>
      </button>${!access && i === TREND_FREE - 1 ? `<div class="trend-lock">${labLockHTML("trends")}</div>` : ""}`).join("")}
    </div>
    <p class="factor-foot">Fastest growing ranks departments that started with at least 10 first; smaller ones follow. Change compares ${esc(termLabel(allChange?.from || trendsData.firstTracked))} with ${esc(termLabel(allChange?.to || terms.at(-1)))} (Fall to Fall, so the Spring/Fall swing does not count). Tracked since ${esc(termLabel(trendsData.firstTracked))}: the same departments every term.${labTrendArchive && metric !== "c" ? " The faint line before it is an older archive whose coverage varies a lot from term to term; read its shape, not its level." : ""} Topic counts match course titles, so they are approximate.</p>`;
}

function bindLabTrends(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-trend-metric]");
    const sort = event.target.closest("[data-trend-sort]");
    if (metric) labTrendMetric = metric.dataset.trendMetric;
    if (sort) labTrendSort = sort.dataset.trendSort;
    if (metric || sort) renderLabTrends();
  });
  root.addEventListener("change", (event) => {
    if (!event.target.matches("[data-trend-archive]")) return;
    labTrendArchive = event.target.checked;
    renderLabTrends();
  });
}

/* ============================================================
 * Lab · Instructors: compare instructors by how full their courses get, how fast they fill and
 * how many students drop (data/instructor-lab.json, built by build-instructor-lab.mjs).
 * ============================================================ */
let instructorLab = null;
let instructorLabPromise = null;
let labInstrSort = { key: "enrolled", dir: "desc" };
let labInstrSelection = "";
const labInstrRows = new Map();
const INSTR_SORT_DEFAULT = { name: "asc", offerings: "desc", enrolled: "desc", fill: "desc", fillDay: "asc", drop: "desc" };

function loadInstructorLab() {
  if (instructorLab) return Promise.resolve(instructorLab);
  instructorLabPromise ||= fetch("data/instructor-lab.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      instructorLab = {
        terms: data.terms,
        rows: data.rows.map(([name, dept, depts, offerings, terms, enrolled, capacity, full, capped, fillDay, drop, dropN, codes, perTerm]) => ({
          name, dept, depts, offerings, terms, enrolled, capacity, full, capped, fillDay, drop, dropN, codes, perTerm,
          fill: capacity ? enrolled / capacity : null,
          hay: `${name} ${depts.join(" ")} ${codes.map(([code]) => code).join(" ")}`.toLowerCase(),
        })),
      };
      return instructorLab;
    })
    .catch(() => null);
  return instructorLabPromise;
}

const INSTR_SORT_VALUES = {
  name: (r) => r.name,
  offerings: (r) => r.offerings,
  enrolled: (r) => r.enrolled,
  fill: (r) => r.fill ?? -1,
  fillDay: (r) => (r.fillDay == null ? Infinity : r.fillDay),
  drop: (r) => (r.drop == null || r.dropN < 2 ? -Infinity : r.drop),
};

function instrTermBarsSVG(r, w, h) {
  const terms = instructorLab.terms;
  const byIndex = new Map(r.perTerm.map(([i, e, d]) => [i, { e, d }]));
  const max = Math.max(1, ...r.perTerm.map(([, e]) => e));
  const bw = w / terms.length;
  return `<svg class="instr-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${terms.map((_, i) => {
    const cell = byIndex.get(i);
    const bh = cell ? Math.max(2, (cell.e / max) * (h - 2)) : 1;
    return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" class="${cell ? "" : "off"}"/>`;
  }).join("")}</svg>`;
}

function instrDropText(r) {
  if (r.drop == null) return `<span class="dc-change muted">—</span>`;
  const tone = r.dropN < 2 ? "muted" : r.drop >= 0.2 ? "high" : r.drop >= 0.1 ? "mid" : "low";
  return `<span class="instr-drop ${tone}">${(r.drop * 100).toFixed(1)}%</span><small>${r.dropN} offering${r.dropN === 1 ? "" : "s"}</small>`;
}

function instrRowHTML(r) {
  const key = r.name;
  return `
    <div class="instr-row${key === labInstrSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(key)}" aria-selected="${key === labInstrSelection}">
      <div class="ar-main">
        <div class="ar-title" title="${esc(r.name)}">${esc(r.name)}</div>
        <div class="ar-code">${esc(r.depts.slice(0, 3).join(" · "))}<span> · ${esc(r.codes.slice(0, 2).map(([code]) => code).join(", "))}</span></div>
      </div>
      <div class="instr-trend">${instrTermBarsSVG(r, 120, 26)}</div>
      <div class="instr-num"><b>${labNumber(r.offerings)}</b><small>${r.terms} term${r.terms === 1 ? "" : "s"}</small></div>
      <div class="instr-num"><b>${r.fill == null ? "—" : `${Math.round(r.fill * 100)}%`}</b><small>${r.capped ? `${r.full} of ${r.capped} full` : ""}</small></div>
      <div class="instr-num"><b>${r.fillDay == null ? "—" : `Day ${Math.round(r.fillDay)}`}</b><small>${r.fillDay == null ? "" : "median"}</small></div>
      <div class="instr-num">${instrDropText(r)}</div>
    </div>`;
}

/** Overview: every instructor as a dot, seats filled against drop-off. */
function instrScatterSVG(rows, w, h) {
  const pts = rows.filter((r) => r.fill != null && r.drop != null && r.dropN >= 2);
  const pad = { l: 38, r: 10, t: 10, b: 28 };
  const yMax = Math.max(0.3, Math.min(1, Math.ceil((Math.max(0, ...pts.map((r) => r.drop)) + 0.02) * 10) / 10));
  const sx = (v) => pad.l + Math.min(1.2, v) / 1.2 * (w - pad.l - pad.r);
  const sy = (v) => h - pad.b - (Math.min(v, yMax) / yMax) * (h - pad.t - pad.b);
  const maxE = Math.max(1, ...pts.map((r) => r.enrolled));
  const grid = [0, yMax / 2, yMax].map((v) => `<g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 6}" y="${(sy(v) + 3.5).toFixed(1)}">${Math.round(v * 100)}%</text></g>`).join("");
  const xt = [0, 0.5, 1].map((v) => `<text class="fill-xtick" x="${sx(v).toFixed(1)}" y="${h - 8}">${Math.round(v * 100)}%</text>`).join("");
  return `<svg class="fill-chart instr-scatter" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Seats filled against drop-off, one dot per instructor">
    ${grid}<line class="instr-cap" x1="${sx(1).toFixed(1)}" x2="${sx(1).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/>
    ${pts.map((r) => `<circle data-instr="${esc(r.name)}" cx="${sx(r.fill).toFixed(1)}" cy="${sy(r.drop).toFixed(1)}" r="${(2 + Math.sqrt(r.enrolled / maxE) * 7).toFixed(1)}"${r.name === labInstrSelection ? ' class="on"' : ""}><title>${esc(r.name)} · ${Math.round(r.fill * 100)}% filled · ${(r.drop * 100).toFixed(1)}% drop-off</title></circle>`).join("")}
    ${xt}
  </svg>`;
}

function instrOverviewHTML(rows, access) {
  const withDrop = rows.filter((r) => r.drop != null && r.dropN >= 2).map((r) => r.drop).sort((a, b) => a - b);
  const mid = withDrop.length ? withDrop[Math.floor(withDrop.length / 2)] : null;
  const days = rows.filter((r) => r.fillDay != null).map((r) => r.fillDay).sort((a, b) => a - b);
  const w = labChartWidth($("#community-enrollment-root .instr-detail"));
  return `
    <div class="dc-detail-bar"><b>${esc(state.dailyDept === "all" ? "All departments" : state.dailyDept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Seats filled vs drop-off</b><span>dot size: enrollments</span></div>
      ${access ? instrScatterSVG(rows, w, Math.round(w * 0.62)) : `<div class="instr-scatter-lock">${labLockHTML("instructors")}</div>`}
      <p class="dc-detail-note">One dot per instructor with drop-off data for at least 2 offerings. Right of the line: courses over capacity on average.</p>
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Instructors</dt><dd>${labNumber(rows.length)}</dd></div>
        <div><dt>Median drop-off</dt><dd>${mid == null ? "—" : `${(mid * 100).toFixed(1)}%`}</dd></div>
        <div><dt>Median fill day</dt><dd>${days.length ? `Day ${Math.round(days[Math.floor(days.length / 2)])}` : "—"}</dd></div>
      </dl>
      <p class="dc-detail-note">${esc(termLabel(instructorLab.terms[0]))} to ${esc(termLabel(instructorLab.terms.at(-1)))}. Drop-off depends on the course as much as the teacher; compare instructors within the same courses.</p>
    </section>`;
}

function instrTermChartSVG(r, w, h) {
  const terms = instructorLab.terms;
  const byIndex = new Map(r.perTerm.map(([i, e, d]) => [i, { e, d }]));
  const pad = { l: 34, r: 34, t: 10, b: 24 };
  const max = Math.max(1, ...r.perTerm.map(([, e]) => e));
  const dMax = Math.max(0.2, ...r.perTerm.map(([, , d]) => d || 0));
  const bw = (w - pad.l - pad.r) / terms.length;
  const y = (v) => h - pad.b - (v / max) * (h - pad.t - pad.b);
  const yd = (v) => h - pad.b - (v / dMax) * (h - pad.t - pad.b);
  const bars = terms.map((_, i) => {
    const cell = byIndex.get(i);
    if (!cell) return "";
    return `<rect class="instr-bar" x="${(pad.l + i * bw + 2).toFixed(1)}" y="${y(cell.e).toFixed(1)}" width="${Math.max(2, bw - 4).toFixed(1)}" height="${(h - pad.b - y(cell.e)).toFixed(1)}" rx="2"><title>${esc(termLabel(terms[i]))}: ${labNumber(cell.e)} enrolled${cell.d == null ? "" : `, ${(cell.d * 100).toFixed(1)}% drop-off`}</title></rect>`;
  }).join("");
  const line = terms.map((_, i) => byIndex.get(i)?.d).map((d, i) => (d == null ? null : [pad.l + i * bw + bw / 2, yd(d)])).filter(Boolean);
  const path = line.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const labels = terms.map((term, i) => (i % 2 === 0 || terms.length < 8 ? `<text class="fill-xtick" x="${(pad.l + i * bw + bw / 2).toFixed(1)}" y="${h - 8}">${esc(term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, yy, s) => `${s[0]}${yy}`))}</text>` : "")).join("");
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Enrollment and drop-off by term">
    <g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${y(0)}" y2="${y(0)}"/><text x="${pad.l - 6}" y="${(y(max) + 3.5).toFixed(1)}">${labNumber(max)}</text></g>
    <text class="instr-axis-r" x="${w - pad.r + 6}" y="${(yd(dMax) + 3.5).toFixed(1)}">${Math.round(dMax * 100)}%</text>
    ${bars}
    ${path ? `<path class="instr-drop-line" d="${path}"/>${line.map((p) => `<circle class="instr-drop-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>`).join("")}` : ""}
    ${labels}
  </svg>`;
}

function instrDetailHTML(r) {
  const w = labChartWidth($("#community-enrollment-root .instr-detail"));
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-instr-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(r.depts.join(" · "))}</span>
      <h3>${esc(r.name)}</h3>
      <p>${labNumber(r.offerings)} course offerings over ${r.terms} term${r.terms === 1 ? "" : "s"}.</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>By term</b>
        <div class="flow-legend"><span><i class="bar"></i>Enrolled</span><span><i class="drop"></i>Drop-off</span></div>
      </div>
      ${instrTermChartSVG(r, w, Math.round(w * 0.5))}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Enrollments</dt><dd>${labNumber(r.enrolled)}</dd></div>
        <div><dt>Seats filled</dt><dd>${r.fill == null ? "—" : `${Math.round(r.fill * 100)}%`}</dd></div>
        <div><dt>Reached capacity</dt><dd>${r.capped ? `${r.full} of ${r.capped}` : "—"}</dd></div>
        <div><dt>Median fill day</dt><dd>${r.fillDay == null ? "—" : `Day ${Math.round(r.fillDay)}`}</dd></div>
        <div><dt>Drop-off</dt><dd>${r.drop == null ? "—" : `${(r.drop * 100).toFixed(1)}%`}</dd></div>
        <div><dt>Offerings measured</dt><dd>${labNumber(r.dropN)}</dd></div>
      </dl>
      <p class="dc-detail-note">Fill day counts days from when registration opened to the first snapshot at capacity. Drop-off is weighted by class size.</p>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Most taught</b></div>
      <div class="slot-list">${r.codes.map(([code, count]) => `
        <button type="button" class="slot-item" data-instr-course="${esc(code)}"><span><span><b>${esc(code)}</b></span></span><span class="slot-item-num">${count} term${count === 1 ? "" : "s"}</span></button>`).join("")}</div>
    </section>
    <button class="dc-detail-open" type="button" data-instr-profile>Open full profile</button>`;
}

function renderLabInstructors() {
  const root = $("#community-enrollment-root .dc-instr");
  if (!root) return;
  const list = root.querySelector(".instr-list");
  const panel = root.querySelector(".instr-detail");
  if (!instructorLab) {
    list.innerHTML = `<div class="dc-detail-empty">Loading instructor history…</div>`;
    loadInstructorLab().then((data) => {
      if (data) renderLabInstructors();
      else list.innerHTML = `<div class="dc-detail-empty">Instructor history is not available.</div>`;
    });
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const dept = state.dailyDept;
  const inDept = instructorLab.rows.filter((r) => dept === "all" || r.depts.includes(dept));
  const rows = inDept.filter((r) => !query || r.hay.includes(query));
  const value = INSTR_SORT_VALUES[labInstrSort.key];
  const sign = labInstrSort.dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    const order = typeof x === "string" ? x.localeCompare(y) : x === y ? 0 : x > y ? 1 : -1;
    return order * sign || b.enrolled - a.enrolled;
  });
  root.querySelectorAll("[data-instr-sort]").forEach((button) => {
    const on = button.dataset.instrSort === labInstrSort.key;
    button.classList.toggle("is-sorted", on);
    button.dataset.dir = on ? labInstrSort.dir : "";
    button.closest("[role=columnheader]")?.setAttribute("aria-sort", on ? (labInstrSort.dir === "asc" ? "ascending" : "descending") : "none");
  });
  const access = labHasAccess();
  const visible = rows.slice(0, access ? 100 : LAB_FREE_ROWS);
  const teaser = access ? [] : rows.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labInstrRows.clear();
  visible.forEach((r) => labInstrRows.set(r.name, r));
  if (labInstrSelection && !labInstrRows.has(labInstrSelection)) labInstrSelection = "";
  list.innerHTML = (visible.map(instrRowHTML).join("") || `<div class="notice info">No instructors match.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(instrRowHTML).join("")}</div>${labLockHTML("instructors")}` : "");
  const count = root.querySelector("[data-instr-count]");
  if (count) count.textContent = rows.length > visible.length ? `${visible.length} of ${rows.length.toLocaleString("en-US")}` : `${rows.length.toLocaleString("en-US")}`;
  const selected = labInstrSelection ? labInstrRows.get(labInstrSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? instrDetailHTML(selected) : instrOverviewHTML(inDept, access)}</div>`;
}

function selectLabInstructor(key) {
  if (!labInstrRows.has(key) && key !== labInstrSelection) return;
  labInstrSelection = labInstrSelection === key ? "" : key;
  renderLabInstructors();
  const panel = $("#community-enrollment-root .instr-detail");
  if (panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabInstructors(root) {
  root.addEventListener("click", (event) => {
    const sort = event.target.closest("[data-instr-sort]");
    if (sort) {
      const key = sort.dataset.instrSort;
      labInstrSort = labInstrSort.key === key ? { key, dir: labInstrSort.dir === "asc" ? "desc" : "asc" } : { key, dir: INSTR_SORT_DEFAULT[key] || "desc" };
      renderLabInstructors();
      return;
    }
    const row = event.target.closest(".instr-row");
    if (row && !row.closest(".dc-teaser")) {
      selectLabInstructor(row.dataset.key);
      return;
    }
    const dot = event.target.closest("circle[data-instr]");
    if (dot && labInstrRows.has(dot.dataset.instr)) {
      selectLabInstructor(dot.dataset.instr);
      return;
    }
    if (event.target.closest("[data-instr-overview]")) selectLabInstructor(labInstrSelection);
    if (event.target.closest("[data-instr-profile]") && labInstrSelection) openInstructor(labInstrSelection);
    const course = event.target.closest("[data-instr-course]");
    if (course) openCourse(course.dataset.instrCourse);
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".instr-row");
    if (!row) return;
    if (event.key === "Enter") openInstructor(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("instr-row")) {
        next.focus();
        selectLabInstructor(next.dataset.key);
      }
    }
  });
}

/* ============================================================
 * Lab · Drop-off factors: which course traits go with higher drop-off, pooled over past terms
 * (data/drop-factors.json, built by build-drop-factors.mjs). Associations, not causes.
 * ============================================================ */
let dropFactors = null;
let dropFactorsPromise = null;
const FACTOR_MIN_GROUP = 20;
const FACTOR_FREE = 2;
const FACTOR_INFO = {
  time: { label: "Start time", order: ["Before 10am", "10am–noon", "Noon–2pm", "2–4pm", "4–6pm", "6pm or later", "No set time"] },
  days: { label: "Meetings per week", order: ["1 day a week", "2 days a week", "3+ days a week", "No set days"] },
  level: { label: "Course level", order: ["1000s", "2000s", "3000s", "4000s", "5000+", "Other"] },
  points: { label: "Credits", order: ["0 points", "1–2.5 points", "3 points", "4 points", "5+ points"] },
  size: { label: "Class size", order: ["Up to 20 seats", "21–40", "41–80", "81–150", "Over 150"] },
  type: { label: "Section type", order: ["Lecture", "Seminar", "Language", "Lab", "Discussion", "Recitation", "Other"] },
  culpa: { label: "CULPA rating", order: ["Below 3", "3–3.9", "4–4.4", "4.5 and up", "No CULPA rating"] },
};

function loadDropFactors() {
  if (dropFactors) return Promise.resolve(dropFactors);
  dropFactorsPromise ||= fetch("data/drop-factors.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (dropFactors = data))
    .catch(() => null);
  return dropFactorsPromise;
}

/** Share of the variation in drop-off that a grouping accounts for, adjusted for its number of groups. */
function factorEffect(n, k, ssb, sst) {
  if (!sst || n <= k) return 0;
  return Math.max(0, 1 - (1 - ssb / sst) * ((n - 1) / (n - k)));
}

function factorSummary(key, groups) {
  // CULPA compares rated offerings only; it is left out when too few can be matched to a rating.
  const entries = Object.entries(groups).filter(([name]) => key !== "culpa" || name !== "No CULPA rating");
  const tooFew = key === "culpa" && entries.reduce((sum, [, g]) => sum + g[0], 0) < 200;
  const n = entries.reduce((sum, [, g]) => sum + g[0], 0);
  const total = entries.reduce((sum, [, g]) => sum + g[1], 0);
  const sumSq = entries.reduce((sum, [, g]) => sum + g[2], 0);
  const mean = n ? total / n : 0;
  const ssb = entries.reduce((sum, [, g]) => sum + g[0] * (g[1] / g[0] - mean) ** 2, 0);
  const sst = sumSq - n * mean * mean;
  const order = FACTOR_INFO[key]?.order || [];
  const rows = entries.map(([name, [count, sum, sq]]) => {
    const m = sum / count;
    const sd = Math.sqrt(Math.max(0, sq / count - m * m));
    return { name, n: count, mean: m, ci: count > 1 ? (1.96 * sd) / Math.sqrt(count) : 0 };
  }).sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99));
  const shown = tooFew ? [] : rows.filter((row) => row.n >= FACTOR_MIN_GROUP);
  const ranked = [...shown].sort((a, b) => b.mean - a.mean);
  return { key, label: FACTOR_INFO[key]?.label || key, n, mean, effect: factorEffect(n, entries.length, ssb, sst), rows, shown, high: ranked[0], low: ranked.at(-1) };
}

function factorCardHTML(f, overall, max) {
  const x = (v) => `${Math.min(100, (v / max) * 100).toFixed(1)}%`;
  const hidden = f.rows.length - f.shown.length;
  const body = f.shown.length < 2
    ? `<p class="dc-detail-note">Not enough data: only ${labNumber(f.n)} offering${f.n === 1 ? "" : "s"} can be matched to an instructor rating with at least 3 CULPA reviews.</p>`
    : `<div class="factor-rows">${f.shown.map((row) => `
        <div class="factor-row">
          <span title="${esc(row.name)}">${esc(row.name)}</span>
          <i class="factor-track"><b style="width:${x(row.mean)}"></b><s style="left:${x(Math.max(0, row.mean - row.ci))};width:calc(${x(Math.min(max, row.mean + row.ci))} - ${x(Math.max(0, row.mean - row.ci))})"></s><u style="left:${x(overall)}"></u></i>
          <em>${(row.mean * 100).toFixed(1)}%</em>
          <small>${labNumber(row.n)}</small>
        </div>`).join("")}</div>
      ${hidden ? `<p class="dc-detail-note">${hidden} group${hidden === 1 ? "" : "s"} with fewer than ${FACTOR_MIN_GROUP} offerings not shown.</p>` : ""}`;
  return `<section class="factor-card">
    <div class="factor-card-head"><b>${esc(f.label)}</b><span>${f.shown.length < 2 ? "—" : `${(f.effect * 100).toFixed(1)}% of variation`}</span></div>
    ${body}
  </section>`;
}

function renderLabFactors() {
  const root = $("#community-enrollment-root .dc-factors");
  if (!root) return;
  if (!dropFactors) {
    root.innerHTML = `<div class="dc-detail-empty">Loading drop-off history…</div>`;
    loadDropFactors().then((data) => {
      if (data) renderLabFactors();
      else root.innerHTML = `<div class="dc-detail-empty">Drop-off history is not available.</div>`;
    });
    return;
  }
  const dept = state.dailyDept;
  const scope = dept !== "all" && dropFactors.depts[dept] ? dropFactors.depts[dept] : dropFactors.all;
  const fallback = dept !== "all" && !dropFactors.depts[dept];
  const overall = Object.values(scope.terms).reduce((s, t) => s + t[1], 0) / (scope.n || 1);
  const summaries = Object.entries(scope.factors).map(([key, groups]) => factorSummary(key, groups));
  const [n, k, ssb, sst] = scope.instructor;
  const instructor = { key: "instructor", label: "Instructor", effect: factorEffect(n, k, ssb, sst), groups: k };
  const usable = summaries.filter((f) => f.shown.length >= 2);
  const ranking = [...usable, instructor].sort((a, b) => b.effect - a.effect);
  const top = Math.max(...ranking.map((f) => f.effect), 0.01);
  const max = Math.max(0.05, ...usable.flatMap((f) => f.shown.map((r) => r.mean + r.ci))) * 1.05;
  const access = labHasAccess();
  // Traits with too little data get one line under the cards instead of an empty card of their own.
  const cards = [...usable].sort((a, b) => b.effect - a.effect);
  const leftOut = summaries.filter((f) => f.shown.length < 2);
  const termRows = Object.entries(scope.terms).sort(([a], [b]) => dropFactors.terms.indexOf(a) - dropFactors.terms.indexOf(b));
  const termMax = Math.max(...termRows.map(([, [c, s]]) => s / c), 0.01);
  const first = dropFactors.terms[0];
  const last = dropFactors.terms.at(-1);

  root.innerHTML = `
    <div class="heat-insights factor-insights">
      <div class="heat-insight"><span>Average drop-off</span><b>${(overall * 100).toFixed(1)}%</b><small>${labNumber(scope.n)} course offerings, ${esc(termLabel(first))} to ${esc(termLabel(last))}${fallback ? ` · ${esc(dept)} has too few, showing all departments` : dept !== "all" ? ` · ${esc(dept)}` : ""}</small></div>
      ${ranking[0] && ranking[0].effect >= 0.02
        ? `<div class="heat-insight"><span>Strongest link</span><b>${esc(ranking[0].label)}</b><small>accounts for ${(ranking[0].effect * 100).toFixed(1)}% of the variation in drop-off</small></div>`
        : `<div class="heat-insight"><span>Strongest link</span><b>No clear link</b><small>No single trait accounts for more than ${((ranking[0]?.effect || 0) * 100).toFixed(1)}% of the variation here.</small></div>`}
      <div class="heat-insight"><span>Read with care</span><b>Related, not causes</b><small>Factors overlap: large lectures are also 3-point, mid-level courses. Each bar compares averages one trait at a time.</small></div>
    </div>
    <div class="factor-layout">
      <section class="factor-rank">
        <div class="dc-block-head"><b>Which traits go with drop-off</b><span>Variation explained</span></div>
        ${ranking.map((f, i) => `<div class="factor-rank-row${!access && i >= 3 ? " is-locked" : ""}">
          <span>${esc(f.label)}</span>
          <i><b style="width:${((f.effect / top) * 100).toFixed(1)}%"></b></i>
          <em>${(f.effect * 100).toFixed(1)}%</em>
          <small>${f.key === "instructor" ? `${labNumber(f.groups)} instructors` : f.high && f.low ? `${esc(f.high.name)} ${(f.high.mean * 100).toFixed(0)}% · ${esc(f.low.name)} ${(f.low.mean * 100).toFixed(0)}%` : ""}</small>
        </div>`).join("")}
        <p class="dc-detail-note">Share of the differences in drop-off between offerings that each trait accounts for on its own, adjusted for how many groups it has. Instructor is high partly because each instructor teaches only a few courses.</p>
        <div class="dc-block-head factor-terms-head"><b>By term</b></div>
        <div class="factor-terms${access ? "" : " is-locked"}">${termRows.map(([term, [c, s]]) => `<div title="${esc(termLabel(term))}: ${(s / c * 100).toFixed(1)}% over ${labNumber(c)} offerings"><i style="height:${((s / c / termMax) * 100).toFixed(1)}%"></i><span>${esc(term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, y, season) => `${season[0]}${y}`))}</span></div>`).join("")}</div>
      </section>
      <div class="factor-cards">
        ${cards.map((f, i) => `<div class="${!access && i >= FACTOR_FREE ? "is-locked" : ""}">${factorCardHTML(f, overall, max)}</div>`).join("")}
        ${access ? "" : `<div class="factor-lock">${labLockHTML("factors")}</div>`}
        ${leftOut.length ? `<p class="factor-left-out">${leftOut.map((f) => `<b>${esc(f.label)}</b> is left out: ${f.key === "culpa" ? `only ${labNumber(f.n)} offering${f.n === 1 ? "" : "s"} can be matched to an instructor rating with at least 3 CULPA reviews.` : "too few offerings in each group."}`).join(" ")}</p>` : ""}
      </div>
    </div>
    <p class="factor-foot">Drop-off is the fall from peak enrollment in the first two weeks of classes to the last snapshot before the drop deadline, for offerings with at least ${dropFactors.minBase} students. Bars show the average; the grey band is a 95% range for that average; the tick marks the overall average.</p>`;
}

/* ============================================================
 * Lab · Time slots: fill rate, share full and drop-off by weekday × start hour.
 * ============================================================ */
let labSlotMetric = "fill";
let labSlotSelection = "";
const SLOT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const SLOT_COLS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat–Sun"]];
const SLOT_MIN_N = 4;
const SLOT_FREE_ROWS = 3;
const SLOT_METRICS = {
  fill: { label: "Seats filled", tone: [37, 99, 235] },
  full: { label: "Sections full", tone: [17, 24, 39] },
  drop: { label: "Drop-off", tone: [220, 38, 38] },
  count: { label: "Sections", tone: [100, 116, 139] },
};

function slotHourLabel(hour) {
  const h = hour % 12 || 12;
  return `${h}${hour < 12 ? "am" : "pm"}`;
}

/** Group the term's sections into weekday × start-hour cells. */
function slotCells() {
  const cells = new Map();
  const add = (key, item) => {
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  };
  const all = [];
  getLabSections().forEach((c) => {
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return;
    const s = c.section || {};
    if (s.start == null || !s.days?.length || (c.capacityTotal || 0) < 5) return;
    const hour = Math.max(8, Math.min(20, Math.floor(s.start / 60)));
    const an = enrollAnalysis(c);
    const item = {
      c,
      hour,
      fill: Math.min(1.5, c.enrolledTotal / c.capacityTotal),
      full: c.enrolledTotal >= c.capacityTotal,
      drop: an && an.hasPostStart && !an.ended && !an.lowSample ? an.rate : null,
    };
    all.push(item);
    const cols = new Set(s.days.map((d) => (d >= 6 ? 6 : d)));
    cols.forEach((col) => add(`${col}|${hour}`, item));
  });
  return { cells, all };
}

function slotStats(items) {
  const enrolled = items.reduce((sum, x) => sum + x.c.enrolledTotal, 0);
  const capacity = items.reduce((sum, x) => sum + x.c.capacityTotal, 0);
  const drops = items.filter((x) => x.drop != null);
  return {
    n: items.length,
    fill: capacity ? enrolled / capacity : null,
    full: items.length ? items.filter((x) => x.full).length / items.length : null,
    drop: drops.length >= SLOT_MIN_N ? drops.reduce((sum, x) => sum + x.drop, 0) / drops.length : null,
    dropN: drops.length,
    count: items.length,
  };
}

function slotFormat(metric, value) {
  if (value == null) return "—";
  if (metric === "count") return labNumber(value);
  return `${Math.round(value * 100)}%`;
}

function slotInsightsHTML(all) {
  const early = all.filter((x) => x.hour < 10);
  const rest = all.filter((x) => x.hour >= 10);
  const e = slotStats(early);
  const r = slotStats(rest);
  const line = (metric, label) => (e[metric] == null || r[metric] == null ? "" : `<small>${label}: <b>${slotFormat(metric, e[metric])}</b> before 10am vs <b>${slotFormat(metric, r[metric])}</b> later</small>`);
  return { e, r, html: `
    <div class="heat-insight"><span>Classes before 10am</span><b>${labNumber(early.length)} sections</b>${line("fill", "Seats filled")}${line("drop", "Drop-off") || `<small>Drop-off appears once classes have started.</small>`}</div>` };
}

function slotDetailHTML(cells, all) {
  const [col, hour] = labSlotSelection.split("|").map(Number);
  const items = cells.get(labSlotSelection) || [];
  const s = slotStats(items);
  const colName = SLOT_COLS.find(([key]) => key === col)?.[1] || "";
  const top = [...items].sort((a, b) => b.c.enrolledTotal - a.c.enrolledTotal).slice(0, 8);
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-slot-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(termLabel(state.term))}${state.dailyDept !== "all" ? ` · ${esc(state.dailyDept)}` : ""}</span>
      <h3>${esc(colName)} · ${esc(slotHourLabel(hour))}–${esc(slotHourLabel(hour + 1))}</h3>
      <p>${labNumber(s.n)} section${s.n === 1 ? "" : "s"} start in this hour.</p>
    </div>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Seats filled</dt><dd>${slotFormat("fill", s.fill)}</dd></div>
        <div><dt>Sections full</dt><dd>${slotFormat("full", s.full)}</dd></div>
        <div><dt>Drop-off</dt><dd>${slotFormat("drop", s.drop)}</dd></div>
      </dl>
      <p class="dc-detail-note">Compared with ${slotFormat("fill", slotStats(all).fill)} seats filled across all time slots.</p>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Largest sections</b></div>
      <div class="slot-list">${top.map(({ c, full }) => `
        <button type="button" class="slot-item" data-slot-open="${esc(c.code)}" data-slot-section="${esc(c.section?.classId || "")}">
          <span><span><b>${esc(c.code)}</b> <em>§${esc(sectionLabel(c.section))}</em></span><small>${esc(c.title)}</small></span>
          <span class="slot-item-num${full ? " full" : ""}">${labNumber(c.enrolledTotal)} / ${labNumber(c.capacityTotal)}</span>
        </button>`).join("") || `<p class="dc-detail-note">No sections.</p>`}</div>
    </section>`;
}

function slotOverviewHTML(all, early) {
  const s = slotStats(all);
  return `
    <div class="dc-detail-bar"><b>${esc(state.dailyDept === "all" ? "All departments" : state.dailyDept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>By start hour</b><span>${esc(SLOT_METRICS[labSlotMetric].label)}</span></div>
      ${slotHourBarsHTML(all)}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Sections</dt><dd>${labNumber(s.n)}</dd></div>
        <div><dt>Seats filled</dt><dd>${slotFormat("fill", s.fill)}</dd></div>
        <div><dt>Drop-off</dt><dd>${slotFormat("drop", s.drop)}</dd></div>
      </dl>
      <p class="dc-detail-note">Each section counts once per meeting day, by the hour it starts. Cells with fewer than ${SLOT_MIN_N} sections are left blank. These are associations, not causes: early slots also differ in level and department.</p>
    </section>`;
}

/** One bar per start hour for the chosen measure, all weekdays together. */
function slotHourBarsHTML(all) {
  const metric = labSlotMetric;
  const rows = SLOT_HOURS.map((hour) => ({ hour, s: slotStats(all.filter((x) => x.hour === hour)) }));
  const values = rows.map(({ s }) => s[metric]).filter((v) => v != null);
  const max = Math.max(...values, metric === "count" ? 1 : 0.01);
  const access = labHasAccess();
  return `<div class="slot-bars">${rows.map(({ hour, s }, index) => {
    const v = s[metric];
    return `<div class="slot-bar${v == null || s.n < SLOT_MIN_N ? " empty" : ""}${!access && index >= SLOT_FREE_ROWS ? " is-locked" : ""}"><span>${esc(slotHourLabel(hour))}</span><i><b style="width:${v == null ? 0 : Math.round((v / max) * 100)}%" data-metric="${metric}"></b></i><em>${s.n < SLOT_MIN_N ? "—" : slotFormat(metric, v)}</em></div>`;
  }).join("")}</div>`;
}

function renderLabSlots() {
  const root = $("#community-enrollment-root .dc-slots");
  if (!root) return;
  const { cells, all } = slotCells();
  const metric = labSlotMetric;
  root.querySelectorAll("[data-slot-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.slotMetric === metric)));
  const stats = new Map([...cells].map(([key, items]) => [key, slotStats(items)]));
  // Colour range from the 5th to the 95th percentile, so one thin outlier cell does not wash out the rest.
  const values = [...stats.values()].filter((s) => s.n >= SLOT_MIN_N).map((s) => s[metric]).filter((v) => v != null).sort((a, b) => a - b);
  const pick = (q) => (values.length ? values[Math.min(values.length - 1, Math.max(0, Math.round(q * (values.length - 1))))] : 0);
  const lo = metric === "count" ? 0 : pick(0.05);
  const hi = Math.max(pick(0.95), lo + 0.01);
  const [r, g, b] = SLOT_METRICS[metric].tone;
  const color = (v) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
    const mix = (x) => Math.round(246 + (x - 246) * (0.08 + 0.92 * t));
    return { bg: `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`, ink: t > 0.55 ? "#fff" : "#111827" };
  };
  const access = labHasAccess();
  const insight = slotInsightsHTML(all);
  root.querySelector(".slot-insights").innerHTML = insight.html + slotRankHTML(stats, metric);
  const grid = root.querySelector(".slot-grid");
  grid.innerHTML = `<span class="slot-corner"></span>${SLOT_COLS.map(([, name]) => `<span class="slot-col">${esc(name)}</span>`).join("")}`
    + SLOT_HOURS.map((hour, row) => {
      const locked = !access && row >= SLOT_FREE_ROWS;
      return `<span class="slot-row${locked ? " is-locked" : ""}">${esc(slotHourLabel(hour))}</span>` + SLOT_COLS.map(([col]) => {
        const key = `${col}|${hour}`;
        const s = stats.get(key);
        if (!s || s.n < SLOT_MIN_N || s[metric] == null) return `<span class="slot-cell empty${locked ? " is-locked" : ""}" title="${s ? `${s.n} section${s.n === 1 ? "" : "s"}` : "No sections"}"></span>`;
        const { bg, ink } = color(s[metric]);
        return `<button type="button" class="slot-cell${key === labSlotSelection ? " is-selected" : ""}${locked ? " is-locked" : ""}" data-slot="${key}" style="background:${bg};color:${ink}" ${locked ? "tabindex=\"-1\" aria-hidden=\"true\"" : ""}>
          <b>${slotFormat(metric, s[metric])}</b><small>${labNumber(s.n)}</small></button>`;
      }).join("");
    }).join("");
  root.querySelector(".slot-legend").innerHTML = `<span>${slotFormat(metric, lo)}</span><i style="background:linear-gradient(90deg, ${color(lo).bg}, ${color(hi).bg})"></i><span>${slotFormat(metric, hi)}</span><em>Small number: sections</em>`;
  root.querySelector(".slot-lock").innerHTML = access ? "" : labLockHTML("slots");
  root.classList.toggle("is-locked", !access);
  if (labSlotSelection && (!cells.has(labSlotSelection) || (!access && SLOT_HOURS.indexOf(Number(labSlotSelection.split("|")[1])) >= SLOT_FREE_ROWS))) labSlotSelection = "";
  root.querySelector(".dc-detail").innerHTML = `<div class="dc-detail-inner">${labSlotSelection ? slotDetailHTML(cells, all) : slotOverviewHTML(all)}</div>`;
}

function slotRankHTML(stats, metric) {
  // Highest / lowest only among slots with enough sections to mean something.
  const ranked = [...stats].filter(([, s]) => s.n >= 15 && s[metric] != null).sort((a, b) => b[1][metric] - a[1][metric]);
  const name = ([key]) => {
    const [col, hour] = key.split("|").map(Number);
    return `${SLOT_COLS.find(([k]) => k === col)?.[1]} ${slotHourLabel(hour)}`;
  };
  const card = (label, entry) => `<div class="heat-insight"><span>${label}</span>${entry ? `<b>${esc(name(entry))}</b><small>${esc(SLOT_METRICS[metric].label)} ${slotFormat(metric, entry[1][metric])} · ${labNumber(entry[1].n)} sections</small>` : "<b>—</b>"}</div>`;
  return card(metric === "drop" ? "Most drop-off" : "Highest", ranked[0]) + card(metric === "drop" ? "Least drop-off" : "Lowest", ranked.at(-1));
}

function bindLabSlots(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-slot-metric]");
    if (metric) {
      labSlotMetric = metric.dataset.slotMetric;
      renderLabSlots();
      return;
    }
    const cell = event.target.closest(".slot-cell[data-slot]");
    if (cell && !cell.classList.contains("is-locked")) {
      labSlotSelection = labSlotSelection === cell.dataset.slot ? "" : cell.dataset.slot;
      renderLabSlots();
      if (labSlotSelection && window.matchMedia("(max-width: 980px)").matches) root.querySelector(".dc-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (event.target.closest("[data-slot-overview]")) {
      labSlotSelection = "";
      renderLabSlots();
      return;
    }
    const open = event.target.closest("[data-slot-open]");
    if (open) openCourse(open.dataset.slotOpen, open.dataset.slotSection || "");
  });
}

/* ============================================================
 * Lab · Heatmap: adds and drops per department per day, from the term's daily history.
 * ============================================================ */
let labHeatMetric = "added";
let labHeatScale = "count";
const HEAT_ROW = 18;
const HEAT_FREE_DEPTS = 3;
const HEAT_COLORS = { added: [232, 112, 47], dropped: [215, 48, 66] };
let labHeatState = null;

function heatValue(entry, metric) {
  if (!entry) return 0;
  if (metric === "net") return (entry.added || 0) - (entry.dropped || 0);
  return entry[metric] || 0;
}

/** Rows of the heatmap: All first, the selected department next, then departments by activity. */
function heatRows(history, metric, scale) {
  const days = history.days || [];
  const depts = new Set();
  days.forEach((day) => Object.keys(day.depts || {}).forEach((dept) => depts.add(dept)));
  const toRow = (key, pick) => {
    const values = days.map((day) => {
      const entry = pick(day);
      const raw = heatValue(entry, metric);
      if (scale === "count") return raw;
      const enrolled = entry?.totalEnrolled || 0;
      return enrolled >= 50 ? (raw / enrolled) * 100 : 0;
    });
    const total = days.reduce((sum, day) => sum + heatValue(pick(day), metric), 0);
    const enrolled = pick(days.at(-1))?.totalEnrolled || 0;
    return { key, values, total, enrolled };
  };
  const all = toRow("ALL", (day) => day);
  const rows = [...depts].map((dept) => toRow(dept, (day) => day.depts?.[dept]))
    .filter((row) => row.enrolled >= (scale === "count" ? 1 : 50));
  rows.sort((a, b) => (scale === "count" ? Math.abs(b.total) - Math.abs(a.total) : Math.abs(b.total) / (b.enrolled || 1) - Math.abs(a.total) / (a.enrolled || 1)));
  const pinned = state.dailyDept !== "all" ? rows.findIndex((row) => row.key === state.dailyDept) : -1;
  if (pinned > 0) rows.unshift(...rows.splice(pinned, 1));
  return [all, ...rows];
}

/** Robust top of a value list: the 98th percentile of non-zero magnitudes. */
function heatTop(values) {
  const list = values.map(Math.abs).filter((v) => v > 0).sort((a, b) => a - b);
  if (!list.length) return 1;
  return list[Math.min(list.length - 1, Math.floor(list.length * 0.98))] || list.at(-1);
}

/** Registration waves, the post-start drop wave and the department where drops gather most. */
function heatInsights(history, opening) {
  const days = history.days || [];
  const start = opening ? days.findIndex((day) => day.date >= opening) : 0;
  const adds = days.map((day) => day.added || 0);
  const peaks = [];
  [...adds.keys()].filter((i) => i >= Math.max(0, start)).sort((a, b) => adds[b] - adds[a]).forEach((i) => {
    if (peaks.length < 3 && adds[i] > 0 && peaks.every((p) => Math.abs(p - i) >= 2)) peaks.push(i);
  });
  peaks.sort((a, b) => a - b);
  const classes = history.classesStart;
  const deadline = history.dropDeadline;
  const after = days.filter((day) => classes && day.date >= classes && (!deadline || day.date <= deadline));
  const dropsAfter = after.reduce((sum, day) => sum + (day.dropped || 0), 0);
  const dropsAll = days.filter((day) => !opening || day.date >= opening).reduce((sum, day) => sum + (day.dropped || 0), 0);
  const dropPeak = after.reduce((best, day) => (!best || day.dropped > best.dropped ? day : best), null);
  const deptDrops = new Map();
  days.forEach((day) => {
    if (opening && day.date < opening) return;
    Object.entries(day.depts || {}).forEach(([dept, entry]) => deptDrops.set(dept, (deptDrops.get(dept) || 0) + (entry.dropped || 0)));
  });
  const last = days.at(-1)?.depts || {};
  const rated = [...deptDrops].map(([dept, drops]) => ({ dept, drops, enrolled: last[dept]?.totalEnrolled || 0 }))
    .filter((d) => d.enrolled >= 300)
    .map((d) => ({ ...d, rate: (d.drops / d.enrolled) * 100 }))
    .sort((a, b) => b.rate - a.rate);
  return {
    peaks: peaks.map((i) => ({ date: days[i].date, added: days[i].added })),
    classesStarted: Boolean(after.length),
    dropsAfter,
    dropShare: dropsAll ? Math.round((dropsAfter / dropsAll) * 100) : null,
    dropPeak,
    topDrop: rated[0] || null,
  };
}

function heatInsightsHTML(info) {
  const peaks = info.peaks.length
    ? info.peaks.map((p) => `<b>${esc(fillShortDate(p.date))}</b><small>+${labNumber(p.added)}</small>`).join("")
    : `<b>—</b>`;
  const wave = info.classesStarted
    ? `<b>${info.dropShare == null ? "—" : `${info.dropShare}%`}</b><small>of drops came after classes began${info.dropPeak ? `; most on ${esc(fillShortDate(info.dropPeak.date))} (−${labNumber(info.dropPeak.dropped)})` : ""}</small>`
    : `<b>Not yet</b><small>Classes have not started this term</small>`;
  const top = info.topDrop
    ? `<b>${esc(info.topDrop.dept)}</b><small>${info.topDrop.rate.toFixed(1)} drops per 100 enrolled (${labNumber(info.topDrop.drops)} drops)</small>`
    : `<b>—</b>`;
  return `
    <div class="heat-insight"><span>Busiest add days</span><div class="heat-peaks">${peaks}</div></div>
    <div class="heat-insight"><span>Drop wave</span>${wave}</div>
    <div class="heat-insight"><span>Most drops for its size</span>${top}</div>`;
}

function heatColor(value, top, metric) {
  if (!value) return "rgba(118, 118, 128, 0.07)";
  const t = Math.min(1, Math.sqrt(Math.abs(value) / top));
  const [r, g, b] = metric === "net" ? (value > 0 ? HEAT_COLORS.added : HEAT_COLORS.dropped) : HEAT_COLORS[metric];
  const mix = (c) => Math.round(246 + (c - 246) * (0.14 + 0.86 * t));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function renderLabHeat() {
  const root = $("#community-enrollment-root .dc-heat");
  if (!root) return;
  // The page's history file keeps one record per day in summary (the JSON build calls it days).
  const loaded = dailyHistoryForTerm();
  const history = loaded ? { ...loaded, days: loaded.summary || loaded.days || [] } : null;
  const body = root.querySelector(".heat-body");
  if (!history && !enrollHistoryCache.has(state.term)) {
    const term = state.term;
    body.innerHTML = `<div class="dc-detail-empty">Loading daily history…</div>`;
    loadEnrollHistory(term).then(() => {
      if (state.term === term && enrollHistoryCache.has(term) && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "heat") renderLabHeat();
    });
    return;
  }
  if (!history?.days?.length) {
    body.innerHTML = `<div class="dc-detail-empty">Daily history for ${esc(termLabel(state.term))} is not available yet.</div>`;
    root.querySelector(".heat-insights").innerHTML = "";
    return;
  }
  if (!fillModel) loadFillModel().then((model) => model && renderLabHeat());
  const opening = fillModel?.terms?.[state.term]?.opening || history.registrationStart;
  root.querySelector(".heat-insights").innerHTML = heatInsightsHTML(heatInsights(history, opening));
  root.querySelectorAll("[data-heat-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.heatMetric === labHeatMetric)));
  root.querySelectorAll("[data-heat-scale]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.heatScale === labHeatScale)));

  const days = history.days;
  const rows = heatRows(history, labHeatMetric, labHeatScale);
  const access = labHasAccess();
  const shown = access ? rows.length : Math.min(rows.length, 1 + HEAT_FREE_DEPTS);
  const locked = access ? 0 : Math.min(rows.length - shown, 6);
  const drawn = shown + locked;
  const topAll = heatTop(rows[0].values);
  const topDept = heatTop(rows.slice(1).flatMap((row) => row.values));

  const labelW = 64;
  const totalW = 64;
  const width = (body.clientWidth || 800) - 32;
  const cell = Math.max(3, (width - labelW - totalW - 4) / days.length);
  const plotW = Math.round(cell * days.length);
  const plotH = drawn * HEAT_ROW;
  const fmt = (v) => (labHeatScale === "count" ? labNumber(Math.round(v)) : v.toFixed(1));
  const sign = labHeatMetric === "dropped" ? "−" : "";
  const totalText = (row) => labHeatScale === "count"
    ? `${row.total > 0 && labHeatMetric === "net" ? "+" : row.total < 0 ? "−" : sign}${labNumber(Math.abs(row.total))}`
    : `${((Math.abs(row.total) / (row.enrolled || 1)) * 100).toFixed(1)}`;

  // Date axis: a label at the start of each week, plus term milestones.
  const stepDays = Math.max(7, Math.ceil(56 / cell / 7) * 7);
  const ticks = days.map((day, i) => (i % stepDays === 0 ? `<span style="left:${(i * cell).toFixed(1)}px">${esc(fillShortDate(day.date))}</span>` : "")).join("");
  const markIndex = (date) => (date ? days.findIndex((day) => day.date >= date) : -1);
  const marks = [[opening, "Opened"], [history.classesStart, "Classes"], [history.dropDeadline, "Drop deadline"]]
    .map(([date, label]) => [markIndex(date), label])
    .filter(([i]) => i > 0)
    .map(([i, label]) => `<i class="heat-mark${i > days.length * 0.85 ? " is-end" : ""}" style="left:${(i * cell).toFixed(1)}px"><em>${label}</em></i>`).join("");

  body.innerHTML = `
    <div class="heat-grid" style="--heat-label:${labelW}px; --heat-total:${totalW}px; --heat-plot:${plotW}px">
      <div class="heat-head"><span>Department</span><div class="heat-marks">${marks}</div><span>${labHeatScale === "count" ? "Total" : "Per 100"}</span></div>
      <div class="heat-labels">${rows.slice(0, drawn).map((row, i) => `<span class="${i === 0 ? "is-all" : ""}${row.key === state.dailyDept ? " is-pinned" : ""}" title="${esc(row.key)}">${esc(row.key === "ALL" ? "All" : row.key)}</span>`).join("")}</div>
      <div class="heat-plot"><canvas width="${plotW}" height="${plotH}"></canvas>${marks.replace(/<em>.*?<\/em>/g, "")}<div class="heat-tip" hidden></div></div>
      <div class="heat-totals">${rows.slice(0, drawn).map((row) => `<span>${totalText(row)}</span>`).join("")}</div>
      <div class="heat-axis">${ticks}</div>
      ${locked ? `<div class="heat-veil" style="top:${38 + shown * HEAT_ROW}px; height:${locked * HEAT_ROW}px"></div>` : ""}
    </div>
    ${locked ? labLockHTML("heat") : ""}`;

  const canvas = body.querySelector("canvas");
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(plotW * ratio);
  canvas.height = Math.round(plotH * ratio);
  canvas.style.width = `${plotW}px`;
  canvas.style.height = `${plotH}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  rows.slice(0, drawn).forEach((row, r) => {
    const top = r === 0 ? topAll : topDept;
    row.values.forEach((value, c) => {
      ctx.fillStyle = heatColor(value, top, labHeatMetric);
      const w = Math.max(1, cell - (cell > 5 ? 2 : 0));
      if (cell > 5 && ctx.roundRect) { ctx.beginPath(); ctx.roundRect(c * cell, r * HEAT_ROW + 2, w, HEAT_ROW - 4, 3); ctx.fill(); }
      else ctx.fillRect(c * cell, r * HEAT_ROW + 1, w, HEAT_ROW - 2);
    });
    if (r === 0) {
      ctx.fillStyle = "rgba(40, 36, 28, 0.08)";
      ctx.fillRect(0, HEAT_ROW - 0.5, plotW, 1);
    }
  });
  labHeatState = { rows, days, cell, shown, fmt };

  const legendTop = root.querySelector("[data-heat-legend-max]");
  if (legendTop) legendTop.textContent = `${labHeatMetric === "net" ? "±" : ""}${fmt(topDept)}${labHeatScale === "count" ? "" : " per 100"}`;
  root.querySelector(".heat-legend-ramp")?.setAttribute("data-metric", labHeatMetric);
}

function bindLabHeat(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-heat-metric]");
    const scale = event.target.closest("[data-heat-scale]");
    if (metric) labHeatMetric = metric.dataset.heatMetric;
    if (scale) labHeatScale = scale.dataset.heatScale;
    if (metric || scale) renderLabHeat();
  });
  root.addEventListener("mousemove", (event) => {
    const canvas = event.target.closest("canvas");
    const tip = root.querySelector(".heat-tip");
    if (!tip) return;
    if (!canvas || !labHeatState) {
      tip.hidden = true;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { rows, days, cell, shown } = labHeatState;
    const r = Math.floor(y / HEAT_ROW);
    const c = Math.floor(x / cell);
    if (r < 0 || r >= shown || c < 0 || c >= days.length) {
      tip.hidden = true;
      return;
    }
    const row = rows[r];
    const day = days[c];
    const entry = row.key === "ALL" ? day : day.depts?.[row.key];
    tip.innerHTML = `<b>${esc(row.key === "ALL" ? "All departments" : row.key)} · ${esc(labDateLabel(day.date))}</b>
      <span class="add">+${labNumber(entry?.added || 0)} added</span><span class="drop">−${labNumber(entry?.dropped || 0)} dropped</span>
      <span>${labNumber(entry?.totalEnrolled || 0)} enrolled</span>`;
    tip.hidden = false;
    const left = Math.min(x + 12, rect.width - tip.offsetWidth - 4);
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${r * HEAT_ROW + HEAT_ROW + 4}px`;
  });
  root.addEventListener("mouseleave", () => {
    const tip = root.querySelector(".heat-tip");
    if (tip) tip.hidden = true;
  });
  if ("ResizeObserver" in window) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - lastWidth) < 8) return;
      const first = !lastWidth;
      lastWidth = width;
      if (!first && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "heat") requestAnimationFrame(renderLabHeat);
    }).observe(root.querySelector(".heat-body"));
  }
}

/* ============================================================
 * Lab · Fill speed: how fast each section is filling compared with the same course in
 * past terms (data/fill-model.json, built by build-fill-model.mjs).
 * ============================================================ */
let fillModel = null;
let fillModelPromise = null;
let labFillSelection = "";
const labFillRows = new Map();
const FILL_RARE = 0.3;
const FILL_MIN_CAPACITY = 5;

function loadFillModel() {
  if (fillModel) return Promise.resolve(fillModel);
  fillModelPromise ||= fetch("data/fill-model.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((model) => (fillModel = model))
    .catch(() => null);
  return fillModelPromise;
}

const fillDayNumber = (date) => Math.round(Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) / 86400000);
function fillDateFromDay(day) {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
function fillShortDate(value) {
  return labDateLabel(value).replace(/, \d{4}$/, "");
}

/** Where the current term stands: its opening day, the latest data day and the day offset. */
function fillTermContext() {
  const info = fillModel?.terms?.[state.term];
  if (!info) return null;
  const history = dailyHistoryForTerm();
  const latest = history?.lastDataDate || history?.days?.at(-1)?.date
    || getLabSections().reduce((max, c) => (c.enrollLastDate && c.enrollLastDate > max ? c.enrollLastDate : max), "");
  if (!latest) return null;
  const today = fillDayNumber(latest) - fillDayNumber(info.opening);
  return {
    ...info,
    latest,
    today,
    classesOffset: info.classesStart ? fillDayNumber(info.classesStart) - fillDayNumber(info.opening) : null,
    deadlineOffset: info.dropDeadline ? fillDayNumber(info.dropDeadline) - fillDayNumber(info.opening) : null,
    model: fillModel.seasons?.[info.season] || null,
  };
}

/** Value of a grid curve (percent) at a day offset, linearly interpolated. */
function fillCurveAt(curve, offset) {
  const grid = fillModel.grid;
  if (offset <= grid[0]) return curve[0];
  for (let i = 1; i < grid.length; i += 1) {
    if (offset <= grid[i]) {
      const t = (offset - grid[i - 1]) / (grid[i] - grid[i - 1]);
      return curve[i - 1] + t * (curve[i] - curve[i - 1]);
    }
  }
  return curve.at(-1);
}

/** First day offset at which a curve (percent) reaches a level, or null. */
function fillCurveReach(curve, level) {
  const grid = fillModel.grid;
  if (curve[0] >= level) return 0;
  for (let i = 1; i < grid.length; i += 1) {
    if (curve[i] >= level) {
      const span = curve[i] - curve[i - 1] || 1;
      return grid[i - 1] + ((level - curve[i - 1]) / span) * (grid[i] - grid[i - 1]);
    }
  }
  return null;
}

/** Forecast for one section: status, fill ratio, history and an estimated fill date. */
function fillForecast(c, ctx) {
  const capacity = c.capacityTotal || 0;
  const ratio = capacity ? c.enrolledTotal / capacity : null;
  const entry = ctx.model?.courses?.[c.code] || null;
  const history = entry ? { n: entry[0], f: entry[1], day: entry[2], curve: entry.slice(3) } : null;
  const base = { ratio, history, eta: null, etaDay: null, pace: "", rank: 5 };
  if (!capacity || capacity < FILL_MIN_CAPACITY) return { ...base, status: "nocap", label: "No seat limit", rank: 6 };
  if (ratio >= 1) return { ...base, status: "full", label: "Full", rank: 0 };
  if (ctx.complete) return { ...base, status: "closed", label: "Did not fill", rank: 4 };
  if (!history) return { ...base, status: "new", label: "No history", rank: 5 };
  const pct = ratio * 100;
  const expected = fillCurveAt(history.curve, Math.max(0, ctx.today));
  const gap = pct - expected;
  const pace = gap > 10 ? "ahead" : gap < -10 ? "behind" : "even";
  if (history.f / history.n < FILL_RARE || history.day == null) {
    return { ...base, status: "rare", label: "Rarely fills", pace, rank: 3 };
  }
  let remaining;
  let basis = "history";
  if (ctx.today < history.day) {
    // Still before the usual fill day: read the section's position off the course's typical
    // curve and add the typical time left to fill.
    const reached = fillCurveReach(history.curve, pct);
    const position = reached == null ? history.day : Math.min(reached, history.day);
    remaining = Math.max(1, Math.round(history.day - position));
    // Temper it with the section's own pace this past week, when it has one.
    const velocity = fillVelocity(c);
    if (velocity > 0.05) {
      const byPace = (capacity - c.enrolledTotal) / velocity;
      remaining = Math.max(1, Math.round(Math.sqrt(remaining * byPace)));
      basis = "blend";
    }
  } else {
    // Past the usual fill day and still open: the section's own adds over the last week decide.
    const velocity = fillVelocity(c);
    if (velocity <= 0.05) return { ...base, status: "stalled", label: "Stalled", pace, rank: 2 };
    remaining = Math.max(1, Math.ceil((capacity - c.enrolledTotal) / velocity));
    basis = "pace";
  }
  const etaDay = ctx.today + remaining;
  if (ctx.deadlineOffset != null && etaDay > ctx.deadlineOffset) return { ...base, status: "rare", label: "Unlikely to fill", pace, rank: 3 };
  const eta = fillDateFromDay(fillDayNumber(ctx.opening) + etaDay);
  return { ...base, status: "eta", label: fillShortDate(eta), eta, etaDay, pace, remaining, basis, rank: 1 };
}

/** Average seats taken per day over the section's last 7 days of snapshots. */
function fillVelocity(c) {
  const series = c.series || [];
  const last = series.at(-1);
  if (!last) return 0;
  const cutoff = fillDayNumber(last[0]) - 7;
  const earlier = [...series].reverse().find(([date]) => fillDayNumber(date) <= cutoff) || series[0];
  const days = Math.max(1, fillDayNumber(last[0]) - fillDayNumber(earlier[0]));
  return (last[1] - earlier[1]) / days;
}

function fillConfidence(history) {
  if (!history) return "";
  return history.n >= 6 ? "high" : history.n >= 3 ? "medium" : "low";
}

function fillRowHTML(item) {
  const { c, f } = item;
  const key = labRowKey(c);
  const pct = f.ratio == null ? null : Math.round(f.ratio * 100);
  const width = pct == null ? 0 : Math.min(100, pct);
  const tone = f.status === "full" ? "full" : f.status === "eta" && f.remaining <= 7 ? "soon" : "";
  const usually = f.history
    ? f.history.f
      ? `<b>${f.history.day == null ? "—" : `Day ${f.history.day}`}</b><small>${f.history.f} of ${f.history.n} filled</small>`
      : `<b>Never</b><small>0 of ${f.history.n} filled</small>`
    : `<b>—</b><small>New course</small>`;
  const pace = f.pace ? `<span class="fill-pace ${f.pace}">${{ ahead: "Ahead", behind: "Behind", even: "On pace" }[f.pace]}</span>` : `<span class="fill-pace none">—</span>`;
  return `
    <div class="fill-row${key === labFillSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(key)}" aria-selected="${key === labFillSelection}">
      <div class="ar-main">
        <div class="ar-code">${esc(c.code)} <span>§${esc(sectionLabel(c.section))}</span></div>
        <div class="ar-title" title="${esc(c.title)}">${esc(c.title)}</div>
      </div>
      <div class="fill-now ${tone}"><span class="fill-bar"><i style="width:${width}%"></i></span><b>${pct == null ? "—" : `${pct}%`}</b><small>${labNumber(c.enrolledTotal)}${c.capacityTotal ? ` / ${labNumber(c.capacityTotal)}` : ""}</small></div>
      <div class="fill-usual">${usually}</div>
      <div class="fill-pace-cell">${pace}</div>
      <div class="fill-eta ${f.status} ${tone}">${f.status === "eta" ? `<b>${esc(f.label)}</b><small>in ~${f.remaining} day${f.remaining === 1 ? "" : "s"}</small>` : `<b>${esc(f.label)}</b>`}</div>
    </div>`;
}

/** Share of sections full by day since registration opened: past terms faint, this term bold. */
function fillDeptChartSVG(ctx, dept, w, h) {
  const series = ctx.model?.depts?.[dept] || {};
  const grid = fillModel.grid;
  const xMax = Math.max(28, Math.min(grid.at(-1), ctx.deadlineOffset || 112));
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const sx = (d) => pad.l + Math.sqrt(Math.max(0, d) / xMax) * (w - pad.l - pad.r);
  const past = Object.entries(series).filter(([term]) => term !== state.term && fillModel.terms[term]?.complete);
  const current = series[state.term] || null;
  const values = [...past.flatMap(([, list]) => list), ...(current || [])].filter((v) => v != null);
  const top = Math.max(10, Math.ceil(Math.max(0, ...values) / 10) * 10);
  const sy = (v) => h - pad.b - (v / top) * (h - pad.t - pad.b);
  const path = (list, limit = xMax) => list
    .map((v, i) => (v == null || grid[i] > limit ? null : [sx(grid[i]), sy(v)]))
    .filter(Boolean)
    .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const ticksY = [0, top / 2, top].map((v) => `<g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(sy(v) + 3.5).toFixed(1)}">${Math.round(v)}%</text></g>`).join("");
  const ticksX = (w < 460 ? [0, 14, 28, 56, 84] : [0, 7, 14, 28, 56, 84]).filter((d) => d <= xMax).map((d) => `<text class="fill-xtick" x="${sx(d).toFixed(1)}" y="${h - 8}">${d ? `Day ${d}` : "Open"}</text>`).join("");
  const marker = (offset, label, cls) => (offset != null && offset >= 0 && offset <= xMax
    ? `<g class="fill-marker ${cls}"><line x1="${sx(offset).toFixed(1)}" x2="${sx(offset).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/><text x="${(sx(offset) + 4).toFixed(1)}" y="${pad.t + 10}">${label}</text></g>`
    : "");
  // This term: grid points up to today, then today's live value.
  let currentPath = "";
  let currentDot = "";
  if (current && !ctx.complete) {
    const pts = current.map((v, i) => (v == null || grid[i] > ctx.today ? null : [grid[i], v])).filter(Boolean);
    if (ctx.today >= 0) pts.push([Math.min(ctx.today, xMax), ctx.liveShare ?? pts.at(-1)?.[1] ?? 0]);
    currentPath = pts.map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(" ");
    const last = pts.at(-1);
    if (last) currentDot = `<circle class="fill-now-dot" cx="${sx(last[0]).toFixed(1)}" cy="${sy(last[1]).toFixed(1)}" r="3.5"/>`;
  } else if (current) {
    currentPath = path(current);
  }
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Share of sections full by day since registration opened">
    ${ticksY}
    ${marker(ctx.classesOffset, "Classes", "classes")}
    ${!ctx.complete ? marker(ctx.today, "Today", "today") : ""}
    ${past.map(([term]) => `<path class="fill-past" d="${path(series[term])}"><title>${esc(termLabel(term))}</title></path>`).join("")}
    ${currentPath ? `<path class="fill-current" d="${currentPath}"/>` : ""}
    ${currentDot}
    ${ticksX}
  </svg>`;
}

/** One course: its typical fill curve against this section today. */
function fillCourseChartSVG(item, ctx, w, h) {
  const { c, f } = item;
  const grid = fillModel.grid;
  const xMax = Math.max(28, Math.min(grid.at(-1), ctx.deadlineOffset || 112));
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const sx = (d) => pad.l + Math.sqrt(Math.max(0, d) / xMax) * (w - pad.l - pad.r);
  const pct = f.ratio == null ? 0 : f.ratio * 100;
  const top = Math.max(100, Math.ceil(Math.max(pct, ...(f.history?.curve || [0])) / 25) * 25);
  const sy = (v) => h - pad.b - (Math.min(v, top) / top) * (h - pad.t - pad.b);
  const ticksY = [0, 50, 100].map((v) => `<g class="fill-ytick${v === 100 ? " cap" : ""}"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(sy(v) + 3.5).toFixed(1)}">${v}%</text></g>`).join("");
  const ticksX = (w < 460 ? [0, 14, 28, 56, 84] : [0, 7, 14, 28, 56, 84]).filter((d) => d <= xMax).map((d) => `<text class="fill-xtick" x="${sx(d).toFixed(1)}" y="${h - 8}">${d ? `Day ${d}` : "Open"}</text>`).join("");
  const typical = f.history
    ? f.history.curve.map((v, i) => (grid[i] > xMax ? null : `${sx(grid[i]).toFixed(1)} ${sy(v).toFixed(1)}`)).filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p}`).join(" ")
    : "";
  // This section: its own snapshots placed on the same day axis.
  const opening = fillDayNumber(ctx.opening);
  const own = (c.series || [])
    .map(([date, n]) => [fillDayNumber(date) - opening, c.capacityTotal ? (n / c.capacityTotal) * 100 : 0])
    .filter(([d]) => d >= 0 && d <= xMax);
  const ownPath = own.map(([d, v], i) => `${i ? "L" : "M"}${sx(d).toFixed(1)} ${sy(v).toFixed(1)}`).join(" ");
  const last = own.at(-1);
  const eta = f.status === "eta" && f.etaDay <= xMax
    ? `<g class="fill-eta-mark"><line x1="${sx(f.etaDay).toFixed(1)}" x2="${sx(f.etaDay).toFixed(1)}" y1="${sy(100).toFixed(1)}" y2="${h - pad.b}"/><circle cx="${sx(f.etaDay).toFixed(1)}" cy="${sy(100).toFixed(1)}" r="3.5"/></g>`
    : "";
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Fill ratio by day since registration opened">
    ${ticksY}
    ${!ctx.complete && ctx.today >= 0 && ctx.today <= xMax ? `<g class="fill-marker today"><line x1="${sx(ctx.today).toFixed(1)}" x2="${sx(ctx.today).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/><text x="${(sx(ctx.today) + 4).toFixed(1)}" y="${pad.t + 10}">Today</text></g>` : ""}
    ${typical ? `<path class="fill-typical" d="${typical}"/>` : ""}
    ${ownPath ? `<path class="fill-current" d="${ownPath}"/>` : ""}
    ${last ? `<circle class="fill-now-dot" cx="${sx(last[0]).toFixed(1)}" cy="${sy(last[1]).toFixed(1)}" r="3.5"/>` : ""}
    ${eta}
    ${ticksX}
  </svg>`;
}

function fillOverviewHTML(ctx, items) {
  const dept = state.dailyDept === "all" ? "ALL" : state.dailyDept;
  const withCap = items.filter(({ f }) => f.status !== "nocap");
  const full = withCap.filter(({ f }) => f.status === "full").length;
  const week = withCap.filter(({ f }) => f.status === "eta" && f.etaDay - ctx.today <= 7).length;
  const ahead = withCap.filter(({ f }) => f.pace === "ahead").length;
  const w = labChartWidth($("#community-enrollment-root .fill-detail"));
  return `
    <div class="dc-detail-bar"><b>${esc(dept === "ALL" ? "All departments" : dept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Sections full</b>
        <div class="flow-legend"><span><i class="line"></i>${esc(termLabel(state.term))}</span><span><i class="past"></i>Past ${esc(ctx.season)} terms</span></div>
      </div>
      ${fillDeptChartSVG(ctx, dept, w, Math.round(w * 0.56))}
      <p class="dc-detail-note">Share of sections at capacity, by days since registration opened.</p>
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Full now</dt><dd>${labNumber(full)}</dd></div>
        <div><dt>Likely full in 7 days</dt><dd>${labNumber(week)}</dd></div>
        <div><dt>Ahead of pace</dt><dd>${labNumber(ahead)}</dd></div>
      </dl>
      <p class="dc-detail-note">${ctx.complete ? `Final data for ${esc(termLabel(state.term))}.` : `Day ${ctx.today} of registration · data as of ${esc(labDateLabel(ctx.latest))}.`}</p>
    </section>`;
}

function fillCourseHTML(item, ctx) {
  const { c, f } = item;
  const w = labChartWidth($("#community-enrollment-root .fill-detail"));
  const conf = fillConfidence(f.history);
  const pct = f.ratio == null ? "—" : `${Math.round(f.ratio * 100)}%`;
  const headline = {
    full: "This section is full.",
    eta: `Likely full around ${labDateLabel(f.eta)}.`,
    rare: f.history && f.history.f / f.history.n >= FILL_RARE ? "Unlikely to fill before the drop deadline at its current pace." : "This course rarely fills.",
    stalled: "Past its usual fill day, with no new seats taken in the last week.",
    new: "No past terms to compare with.",
    closed: "Registration has ended without filling.",
    nocap: "No seat limit is listed.",
  }[f.status];
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-fill-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(c.code)} · Section ${esc(sectionLabel(c.section))} · ${esc(c.deptCode || "")}</span>
      <h3>${esc(c.title)}</h3>
      <p>${esc(headline)}</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Fill ratio</b>
        <div class="flow-legend"><span><i class="line"></i>This section</span>${f.history ? `<span><i class="typical"></i>Typical ${esc(ctx.season)}</span>` : ""}</div>
      </div>
      ${fillCourseChartSVG(item, ctx, w, Math.round(w * 0.56))}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Filled now</dt><dd>${pct}</dd></div>
        <div><dt>Open seats</dt><dd>${c.capacityTotal ? labNumber(Math.max(0, c.capacityTotal - c.enrolledTotal)) : "—"}</dd></div>
        <div><dt>Pace</dt><dd class="${f.pace === "ahead" ? "down" : f.pace === "behind" ? "up" : ""}">${f.pace ? { ahead: "Ahead", behind: "Behind", even: "On pace" }[f.pace] : "—"}</dd></div>
        <div><dt>Past sections</dt><dd>${f.history ? labNumber(f.history.n) : "—"}</dd></div>
        <div><dt>Filled before</dt><dd>${f.history ? `${f.history.f} of ${f.history.n}` : "—"}</dd></div>
        <div><dt>Usually fills</dt><dd>${f.history?.day != null && f.history.f ? `Day ${f.history.day}` : "—"}</dd></div>
      </dl>
      <p class="dc-detail-note">${f.basis === "pace" ? "Forecast from this section's adds over the last 7 days, since it is past its usual fill day. " : f.basis === "blend" ? "Combines the course's usual fill day with this section's adds over the last 7 days. " : ""}${f.history ? `Based on ${f.history.n} section${f.history.n === 1 ? "" : "s"} in past ${esc(ctx.season)} terms · ${conf} confidence. A forecast, not a guarantee.` : "Forecasts appear once a course has run in a past term."}</p>
    </section>
    <button class="dc-detail-open" type="button" data-fill-open>Open course page</button>`;
}

/* ---------- Lab · Distributions: a ridgeline of how full (or how big) every section is, by group ----------
   Each ridge is a kernel density estimate of one group's sections: Gaussian kernel, Silverman's
   bandwidth, reflected at the lower edge so the curve does not leak below 0.
   Ridges are scaled to their own peak so shapes compare; the median, the middle half (IQR) and a
   rug of every section sit on each baseline. Lower ridges are drawn in front of higher ones. */
let labDistMeasure = "fill";
let labDistGroup = "dept";
let labDistDrawn = "";
let labDistRows = [];
const DIST_MIN_N = 12;
const DIST_MAX_ROWS = 16;
const DIST_FILL_MAX = 1.25;
const DIST_TIMES = [[600, "Before 10am"], [720, "10am–noon"], [840, "Noon–2pm"], [960, "2–4pm"], [1080, "4–6pm"], [1e9, "6pm or later"]];

function distQuantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function distGroupMode() {
  return labDistGroup === "dept" && state.dailyDept !== "all" ? "level" : labDistGroup;
}

function distGroupOf(c, mode) {
  if (mode === "level") {
    const level = c.level || levelOf(c.code);
    if (level >= 5000) return ["5000+", "Graduate", 5];
    if (level >= 1000) return [`${Math.floor(level / 1000)}000s`, ["Intro", "Intermediate", "Advanced", "Undergrad + grad"][Math.floor(level / 1000) - 1], Math.floor(level / 1000)];
    return ["Other", "Unnumbered", 6];
  }
  if (mode === "time") {
    const start = c.section?.start;
    if (start == null) return ["TBA", "No set time", 7];
    const index = DIST_TIMES.findIndex(([end]) => start < end);
    return [DIST_TIMES[index][1], "", index];
  }
  const subject = c.code.split(/\s+/)[0].toUpperCase();
  return [subject, String(c.dept || "").replace(/\s*\([^)]*\)\s*$/, ""), 0];
}

function distValue(c) {
  return labDistMeasure === "fill" ? Math.min(DIST_FILL_MAX, c.enrolledTotal / c.capacityTotal) : Math.log10(c.enrolledTotal);
}

function distStats(items, lo, hi) {
  const values = items.map((x) => x.v).sort((a, b) => a - b);
  const n = values.length;
  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  let m2 = 0, m3 = 0, m4 = 0;
  values.forEach((v) => { const d = v - mean; m2 += d * d; m3 += d * d * d; m4 += d * d * d * d; });
  m2 /= n; m3 /= n; m4 /= n;
  const sd = Math.sqrt(m2);
  const q1 = distQuantile(values, 0.25);
  const med = distQuantile(values, 0.5);
  const q3 = distQuantile(values, 0.75);
  // Sarle's bimodality coefficient: above 5/9 suggests two humps rather than one.
  const skew = m2 ? m3 / m2 ** 1.5 : 0;
  const kurt = m2 ? m4 / (m2 * m2) - 3 : 0;
  const bc = n > 3 ? (skew * skew + 1) / (kurt + (3 * (n - 1) ** 2) / ((n - 2) * (n - 3))) : null;
  const spread = Math.min(sd, (q3 - q1) / 1.34) || sd || 0.1;
  const h = Math.max(labDistMeasure === "fill" ? 0.022 : 0.05, 0.9 * spread * n ** -0.2);
  const steps = 140;
  const density = new Float64Array(steps + 1);
  const cut = 4 * h;
  values.forEach((v) => {
    [v, 2 * lo - v].forEach((center) => {
      const from = Math.max(0, Math.floor(((center - cut - lo) / (hi - lo)) * steps));
      const to = Math.min(steps, Math.ceil(((center + cut - lo) / (hi - lo)) * steps));
      for (let i = from; i <= to; i += 1) {
        const z = (lo + ((hi - lo) * i) / steps - center) / h;
        density[i] += Math.exp(-0.5 * z * z);
      }
    });
  });
  const peak = Math.max(...density) || 1;
  return { n, values, mean, sd, q1, med, q3, bc, h, density: [...density].map((d) => d / peak), full: items.filter((x) => x.c.enrolledTotal >= x.c.capacityTotal).length };
}

function distFormat(v, short = false) {
  if (v == null) return "—";
  if (labDistMeasure === "fill") return `${Math.round(v * 100)}%${!short && v >= DIST_FILL_MAX ? "+" : ""}`;
  const people = 10 ** v;
  return people >= 100 ? labNumber(Math.round(people)) : people >= 10 ? String(Math.round(people)) : people.toFixed(1).replace(/\.0$/, "");
}

function distRows() {
  const mode = distGroupMode();
  const items = getLabSections().filter((c) => {
    if ((c.capacityTotal || 0) < 5) return false;
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return false;
    return labDistMeasure === "fill" || c.enrolledTotal >= 1;
  }).map((c) => ({ c, v: distValue(c), g: distGroupOf(c, mode) }));
  if (items.length < DIST_MIN_N) return { items, rows: [], mode, lo: 0, hi: 1 };
  const lo = 0;
  const hi = labDistMeasure === "fill" ? DIST_FILL_MAX : Math.max(2, Math.ceil(Math.max(...items.map((x) => x.v)) * 2) / 2);
  const groups = new Map();
  items.forEach((x) => {
    if (!groups.has(x.g[0])) groups.set(x.g[0], { key: x.g[0], name: x.g[1], order: x.g[2], items: [] });
    groups.get(x.g[0]).items.push(x);
  });
  let rows = [...groups.values()].filter((g) => g.items.length >= DIST_MIN_N);
  if (mode === "dept") rows = rows.sort((a, b) => b.items.length - a.items.length).slice(0, DIST_MAX_ROWS);
  rows.forEach((row) => Object.assign(row, distStats(row.items, lo, hi)));
  if (mode === "dept") rows.sort((a, b) => b.med - a.med || b.n - a.n);
  else rows.sort((a, b) => a.order - b.order);
  const all = { key: "All", name: state.dailyDept !== "all" ? `All ${state.dailyDept} sections` : "All sections", items, all: true, ...distStats(items, lo, hi) };
  return { items, rows: [all, ...rows], mode, lo, hi, shown: rows.length };
}

function distTicks(lo, hi) {
  if (labDistMeasure === "fill") return [0, 0.25, 0.5, 0.75, 1, 1.25].map((v) => [v, v === 1.25 ? "125%+" : `${v * 100}%`]);
  const ticks = [];
  for (let p = 0; p <= hi + 1e-9; p += 1) {
    ticks.push([p, labNumber(10 ** p)]);
    if (p + Math.log10(3) <= hi + 1e-9) ticks.push([p + Math.log10(3), labNumber(3 * 10 ** p)]);
  }
  return ticks.filter(([v]) => v >= lo);
}

function distSVG(model, width, animate) {
  const { rows, lo, hi } = model;
  const narrow = width < 640;
  const L = narrow ? 64 : 200;
  const R = narrow ? 46 : 112;
  const step = narrow ? 30 : 34;
  const amp = step * 1.75;
  const top = amp - step + 26;
  const height = top + rows.length * step + 40;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (width - L - R);
  const base = (i) => top + (i + 1) * step;
  const fillStops = labDistMeasure === "fill"
    ? [[0, "#eef2ff"], [0.4, "#c7d2fe"], [0.64, "#93c5fd"], [0.8, "#1d4ed8"], [0.8, "#fb923c"], [1, "#c2410c"]]
    : [[0, "#ecfeff"], [0.35, "#a5f3fc"], [0.65, "#38bdf8"], [1, "#1e3a8a"]];
  const ticks = distTicks(lo, hi);
  const xs = rows[0].density.map((_, i) => x(lo + ((hi - lo) * i) / (rows[0].density.length - 1)));
  const rowSVG = (row, i) => {
    const y = base(i);
    const pts = row.density.map((d, k) => `${xs[k].toFixed(1)},${(y - d * amp).toFixed(1)}`);
    const line = `M${pts.join("L")}`;
    const area = `M${xs[0].toFixed(1)},${y}L${pts.join("L")}L${xs.at(-1).toFixed(1)},${y}Z`;
    const at = (v) => {
      const t = ((v - lo) / (hi - lo)) * (row.density.length - 1);
      const k = Math.min(row.density.length - 2, Math.floor(t));
      return row.density[k] + (row.density[k + 1] - row.density[k]) * (t - k);
    };
    const rug = row.values.length > 400 ? row.values.filter((_, k) => k % Math.ceil(row.values.length / 400) === 0) : row.values;
    const aria = `${row.all ? row.name : `${row.key}${row.name ? ` ${row.name}` : ""}`}: ${labNumber(row.n)} sections, median ${distFormat(row.med)}, middle half ${distFormat(row.q1)} to ${distFormat(row.q3)}`;
    return `<g class="dist-row${row.all ? " is-all" : ""}" data-dist-row="${i}" tabindex="0" role="listitem" aria-label="${esc(aria)}" style="--i:${i}">
      <rect class="dist-hit" x="0" y="${y - step}" width="${width}" height="${step}"/>
      <g class="dist-ridge">
        <path class="dist-area" d="${area}"/>
        <path class="dist-line" d="${line}"/>
        <path class="dist-rug" d="${rug.map((v) => `M${x(v).toFixed(1)},${y - 4}v3.5`).join("")}"/>
        <line class="dist-iqr" x1="${x(row.q1).toFixed(1)}" x2="${x(row.q3).toFixed(1)}" y1="${y - 0.5}" y2="${y - 0.5}"/>
        <line class="dist-med" x1="${x(row.med).toFixed(1)}" x2="${x(row.med).toFixed(1)}" y1="${y}" y2="${(y - at(row.med) * amp).toFixed(1)}"/>
        <circle class="dist-med-dot" cx="${x(row.med).toFixed(1)}" cy="${y - 0.5}" r="3"/>
      </g>
      <text class="dist-label" x="${narrow ? 0 : 0}" y="${y - 5}"><tspan class="dist-key">${esc(narrow ? row.key : row.all ? row.name : row.key)}</tspan>${!narrow && !row.all && row.name ? `<tspan class="dist-name" dx="7">${esc(row.name.length > 21 ? `${row.name.slice(0, 20)}…` : row.name)}</tspan>` : ""}</text>
      <text class="dist-stat" x="${width}" y="${y - 5}" text-anchor="end"><tspan class="dist-stat-med">${esc(distFormat(row.med))}</tspan>${narrow ? "" : `<tspan class="dist-stat-n" dx="8">n=${labNumber(row.n)}</tspan>`}</text>
    </g>`;
  };
  return `<svg class="dist-svg${animate ? " is-entering" : ""}" data-hi="${hi}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="list" aria-label="Distribution of ${labDistMeasure === "fill" ? "seats filled" : "class size"} by group">
    <defs><linearGradient id="dist-grad" gradientUnits="userSpaceOnUse" x1="${x(lo)}" x2="${x(hi)}" y1="0" y2="0">${fillStops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <g class="dist-grid">${ticks.map(([v]) => `<line x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${top - amp + step - 6}" y2="${height - 30}"/>`).join("")}</g>
    ${rows.map(rowSVG).join("")}
    ${labDistMeasure === "fill" ? `<g class="dist-cap"><line x1="${x(1).toFixed(1)}" x2="${x(1).toFixed(1)}" y1="${top - amp + step - 10}" y2="${height - 30}"/><text x="${x(1).toFixed(1)}" y="${top - amp + step - 16}" text-anchor="middle">Capacity</text></g>` : ""}
    <g class="dist-axis">${ticks.map(([v, t]) => `<text x="${x(v).toFixed(1)}" y="${height - 12}" text-anchor="middle">${esc(t)}</text>`).join("")}</g>
    <line class="dist-cross" x1="0" x2="0" y1="${top - amp + step - 6}" y2="${height - 30}"/>
  </svg>
  <div class="dist-tip" hidden></div>`;
}

function distInsightsHTML(model) {
  const all = model.rows[0];
  if (!all) return "";
  const cell = (label, value, note) => `<div class="heat-insight"><span>${esc(label)}</span><b>${value}</b><small>${note}</small></div>`;
  const ranked = model.rows.slice(1);
  const topRow = ranked.slice().sort((a, b) => b.med - a.med)[0];
  const lowRow = ranked.slice().sort((a, b) => a.med - b.med)[0];
  const shape = all.bc == null ? "—" : all.bc > 5 / 9 ? "Two humps" : "One hump";
  const shapeNote = all.bc == null ? "" : `Bimodality coefficient ${all.bc.toFixed(2)}. ${all.bc > 5 / 9
    ? labDistMeasure === "fill" ? "Sections split into ones that fill and ones that stay half empty." : "Small seminars and big lectures form two separate clusters."
    : "Above 0.56 would point to two separate clusters."}`;
  if (labDistMeasure === "fill") {
    return cell("Typical section", `${distFormat(all.med)} full`, `Middle half of sections: ${distFormat(all.q1)} to ${distFormat(all.q3)}.`)
      + cell("At or over capacity", `${Math.round((all.full / all.n) * 100)}%`, `${labNumber(all.full)} of ${labNumber(all.n)} sections.${topRow && lowRow && topRow !== lowRow ? ` Fullest: ${esc(topRow.key)} (median ${distFormat(topRow.med)}); emptiest: ${esc(lowRow.key)} (${distFormat(lowRow.med)}).` : ""}`)
      + cell("Shape", shape, shapeNote);
  }
  return cell("Typical class", `${distFormat(all.med)} students`, `Middle half of sections: ${distFormat(all.q1)} to ${distFormat(all.q3)} students.`)
    + cell("Biggest classes", topRow ? esc(topRow.key) : "—", topRow ? `Median ${distFormat(topRow.med)} students${lowRow && lowRow !== topRow ? `; smallest: ${esc(lowRow.key)} (${distFormat(lowRow.med)}).` : "."}` : "")
    + cell("Shape", shape, shapeNote);
}

function renderLabDist({ animate } = {}) {
  const root = $("#community-enrollment-root .dc-dist");
  if (!root) return;
  root.querySelectorAll("[data-dist-measure]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.distMeasure === labDistMeasure)));
  const mode = distGroupMode();
  root.querySelectorAll("[data-dist-group]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.distGroup === mode));
    b.disabled = b.dataset.distGroup === "dept" && state.dailyDept !== "all";
  });
  const body = root.querySelector(".dist-body");
  const model = distRows();
  labDistRows = model.rows;
  root.querySelector(".dist-insights").innerHTML = distInsightsHTML(model);
  if (!model.rows.length) {
    body.innerHTML = `<div class="notice info">Not enough sections with capacity data to draw a distribution.</div>`;
    root.querySelector(".dist-note").textContent = "";
    return;
  }
  const key = [state.term, state.dailyDept, labDistMeasure, mode].join("|");
  const enter = animate ?? key !== labDistDrawn;
  labDistDrawn = key;
  const width = Math.max(300, Math.floor(body.clientWidth || 900));
  body.innerHTML = distSVG(model, width, enter && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  body.dataset.width = width;
  const groupWord = { dept: "department", level: "course level", time: "start time" }[mode];
  root.querySelector(".dist-note").textContent = `Each ridge is a kernel density estimate of one ${groupWord}'s sections (Gaussian kernel, Silverman bandwidth), scaled to its own peak so shapes compare. The dark bar on each baseline is the middle half (25th–75th percentile), the dot and line the median, the ticks individual sections. ${labDistMeasure === "fill" ? "Seats filled = enrolled ÷ capacity right now; over-full sections are drawn at 125%." : "Class size = students enrolled right now, on a log scale; sections with nobody enrolled yet are left out."} Sections with a capacity under 5 are left out${mode === "dept" ? `; the ${model.shown} largest departments with at least ${DIST_MIN_N} sections are shown, fullest first` : `; groups with fewer than ${DIST_MIN_N} sections are hidden`}.`;
}

function distTipAt(root, rowIndex, clientX) {
  const svg = root.querySelector(".dist-svg");
  const tip = root.querySelector(".dist-tip");
  const row = labDistRows[rowIndex];
  if (!svg || !tip || !row) return;
  const box = svg.getBoundingClientRect();
  const width = Number(svg.getAttribute("width"));
  const narrow = width < 640;
  const L = narrow ? 64 : 200;
  const R = narrow ? 46 : 112;
  const lo = 0;
  const hi = Number(svg.dataset.hi) || DIST_FILL_MAX;
  const px = clientX == null ? L + ((row.med - lo) / (hi - lo)) * (width - L - R) : Math.max(L, Math.min(width - R, clientX - box.left));
  const v = lo + ((px - L) / (width - L - R)) * (hi - lo);
  let best = row.items[0];
  row.items.forEach((item) => { if (Math.abs(item.v - v) < Math.abs(best.v - v)) best = item; });
  const below = row.values.filter((x) => x <= v).length;
  svg.querySelectorAll(".dist-row").forEach((g) => g.classList.toggle("is-on", Number(g.dataset.distRow) === rowIndex));
  svg.classList.add("is-hovering");
  const cross = svg.querySelector(".dist-cross");
  cross.setAttribute("x1", px.toFixed(1));
  cross.setAttribute("x2", px.toFixed(1));
  const c = best.c;
  tip.innerHTML = `<b>${esc(row.all ? row.name : row.key)}</b><span>${Math.round((below / row.n) * 100)}% of sections at or below ${esc(distFormat(v))}</span><em>Nearest: <strong>${esc(c.code)}</strong> ${esc(c.title || "")}</em><i>${labNumber(c.enrolledTotal)} / ${labNumber(c.capacityTotal)} seats · click to open</i>`;
  tip.hidden = false;
  tip.dataset.code = c.code;
  tip.dataset.section = c.section?.classId || "";
  const bodyBox = root.querySelector(".dist-body").getBoundingClientRect();
  const rowBox = svg.querySelector(`[data-dist-row="${rowIndex}"] .dist-hit`).getBoundingClientRect();
  const tipWidth = tip.offsetWidth;
  const left = Math.max(4, Math.min(bodyBox.width - tipWidth - 4, box.left - bodyBox.left + px - tipWidth / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${rowBox.top - bodyBox.top - tip.offsetHeight - 8}px`;
}

function distTipOff(root) {
  root.querySelector(".dist-svg")?.classList.remove("is-hovering");
  root.querySelectorAll(".dist-row.is-on").forEach((g) => g.classList.remove("is-on"));
  const tip = root.querySelector(".dist-tip");
  if (tip) tip.hidden = true;
}

function bindLabDist(root) {
  root.addEventListener("click", (event) => {
    const measure = event.target.closest("[data-dist-measure]");
    if (measure) {
      labDistMeasure = measure.dataset.distMeasure;
      renderLabDist();
      return;
    }
    const group = event.target.closest("[data-dist-group]");
    if (group && !group.disabled) {
      labDistGroup = group.dataset.distGroup;
      renderLabDist();
      return;
    }
    const row = event.target.closest(".dist-row");
    const tip = root.querySelector(".dist-tip");
    if (row && tip && !tip.hidden && tip.dataset.code) openCourse(tip.dataset.code, tip.dataset.section || "");
  });
  root.addEventListener("pointermove", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (!row) return distTipOff(root);
    distTipAt(root, Number(row.dataset.distRow), event.clientX);
  });
  root.addEventListener("pointerleave", () => distTipOff(root));
  root.addEventListener("focusin", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (row) distTipAt(root, Number(row.dataset.distRow), null);
  });
  root.addEventListener("focusout", () => distTipOff(root));
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (!row) return;
    if (event.key === "Enter" && root.querySelector(".dist-tip")?.dataset.code) {
      const tip = root.querySelector(".dist-tip");
      openCourse(tip.dataset.code, tip.dataset.section || "");
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      root.querySelector(`[data-dist-row="${Number(row.dataset.distRow) + (event.key === "ArrowDown" ? 1 : -1)}"]`)?.focus();
    }
  });
  if ("ResizeObserver" in window) {
    let last = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - last) < 8) return;
      const first = !last;
      last = width;
      if (!first && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "dist") requestAnimationFrame(() => renderLabDist({ animate: false }));
    }).observe(root.querySelector(".dist-body"));
  }
}

/* ---------- Lab · Fill speed · Forecast: machine-learned enrollment forecast for the term in progress ----------
   data/forecast-model.json, built by build-forecast-model.mjs: gradient-boosted trees trained on
   past terms' daily enrollment curves, with backtested (split-conformal) ranges, isotonic-calibrated
   chances of filling and out-of-sample diagnostics. Drawn at the top of the Fill speed tab. */
let forecastModel = null;
let forecastModelPromise = null;
let labForecastDrawn = "";

function loadForecastModel() {
  if (forecastModel) return Promise.resolve(forecastModel);
  forecastModelPromise ||= fetch("data/forecast-model.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((model) => (forecastModel = model))
    .catch(() => null);
  return forecastModelPromise;
}

function forecastDate(day, long = false) {
  const date = fillDateFromDay(fillDayNumber(forecastModel.opening) + day);
  return long ? labDateLabel(date) : fillShortDate(date);
}

function forecastSeries() {
  const dept = state.dailyDept !== "all" && forecastModel.depts[state.dailyDept] ? state.dailyDept : "ALL";
  return { dept, ...forecastModel.depts[dept] };
}

function forecastSectionRow(id) {
  const row = forecastModel?.sections?.[id];
  if (!row) return null;
  const [code, enrolled, capacity, cLow, cMid, cHigh, low, mid, high, chance] = row;
  return { id, code, enrolled, capacity, cLow, cMid, cHigh, low, mid, high, chance };
}

function forecastSections() {
  return Object.keys(forecastModel.sections).map(forecastSectionRow)
    .filter((s) => state.dailyDept === "all" || s.code.split(/\s+/)[0].toUpperCase() === state.dailyDept);
}

const fcPct = (v) => `${Math.round(v * 100)}%`;

function forecastFanSVG(series, width) {
  const m = forecastModel;
  const narrow = width < 560;
  const height = narrow ? 230 : 290;
  const pad = { l: narrow ? 40 : 52, r: narrow ? 12 : 20, t: 26, b: 28 };
  const lastDays = series.last ? series.last.length - 1 : 0;
  const xMax = Math.max(m.dropDeadline, lastDays);
  const values = [...series.actual, ...series.fan.flatMap((f) => f.slice(1)), ...(series.last || [])];
  const yMax = Math.max(1, ...values) * 1.06;
  const step = [1, 2, 5].flatMap((k) => [1, 10, 100, 1000, 10000, 100000].map((p) => k * p)).sort((a, b) => a - b).find((s) => yMax / s <= 5) || 100000;
  const top = Math.ceil(yMax / step) * step;
  const x = (d) => pad.l + (d / xMax) * (width - pad.l - pad.r);
  const y = (v) => pad.t + (1 - v / top) * (height - pad.t - pad.b);
  const line = (points) => points.map(([d, v], i) => `${i ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const today = m.today;
  const now = series.actual[today];
  const fan = [[today, now, now, now, now, now], ...series.fan];
  const band = (lo, hi) => `${line(fan.map((f) => [f[0], f[lo]]))}${fan.slice().reverse().map((f) => `L${x(f[0]).toFixed(1)},${y(f[hi]).toFixed(1)}`).join("")}Z`;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  const marks = [[today, "Today"], [m.classesStart, narrow ? "Classes" : "Classes start"], [m.dropDeadline, narrow ? "Drop" : "Drop deadline"]];
  const end = series.fan.at(-1);
  const fmt = (v) => (v >= 1000 ? `${labNumber(Math.round(v / 100) / 10)}k` : labNumber(v));
  return `<svg class="fc-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Enrollment so far and forecast to the drop deadline: ${labNumber(end[3])} expected, 80% range ${labNumber(end[1])} to ${labNumber(end[5])}." data-xmax="${xMax}" data-l="${pad.l}" data-r="${pad.r}">
    <g class="fc-grid">${ticks.map((v) => `<line x1="${pad.l}" x2="${width - pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`).join("")}</g>
    <g class="fc-marks">${marks.map(([d, label], i) => `<line x1="${x(d).toFixed(1)}" x2="${x(d).toFixed(1)}" y1="${pad.t - 8}" y2="${height - pad.b}"/><text x="${x(d).toFixed(1)}" y="${pad.t - 12}" text-anchor="${i === 2 ? "end" : i === 0 ? "start" : "middle"}">${label}</text>`).join("")}</g>
    ${series.last ? `<path class="fc-last" d="${line(series.last.map((v, d) => [d, v]))}"/>` : ""}
    <path class="fc-band80 fc-grow" d="${band(1, 5)}"/>
    <path class="fc-band50 fc-grow" d="${band(2, 4)}"/>
    <path class="fc-mid fc-grow" d="${line(fan.map((f) => [f[0], f[3]]))}"/>
    <path class="fc-actual" d="${line(series.actual.map((v, d) => [d, v]))}"/>
    <circle class="fc-now" cx="${x(today).toFixed(1)}" cy="${y(now).toFixed(1)}" r="4"/>
    <circle class="fc-end fc-grow" cx="${x(end[0]).toFixed(1)}" cy="${y(end[3]).toFixed(1)}" r="3.5"/>
    <text class="fc-end-label fc-grow" x="${(x(end[0]) - 6).toFixed(1)}" y="${(y(end[5]) - 6).toFixed(1)}" text-anchor="end">${labNumber(end[3])}</text>
    <g class="fc-axis">${[0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(k * xMax)).map((d, i) => `<text x="${x(d).toFixed(1)}" y="${height - 8}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${esc(forecastDate(d))}</text>`).join("")}</g>
    <line class="fc-cross" x1="0" x2="0" y1="${pad.t}" y2="${height - pad.b}"/>
  </svg>
  <div class="fc-tip" hidden></div>`;
}

function forecastImportanceHTML() {
  const list = forecastModel.importance.slice(0, 9);
  const max = list[0]?.[2] || 1;
  return `<div class="dc-block-head"><b>What the model weighs</b><span>share of split gain</span></div>
    <div class="fc-imp">${list.map(([, label, share]) => `<div class="fc-imp-row" title="${esc(label)}"><span>${esc(label)}</span><i><b style="width:${Math.round((share / max) * 100)}%"></b></i><em>${Math.round(share * 100)}%</em></div>`).join("")}</div>`;
}

/** Forest plot: each department's expected growth to the drop deadline with its 80% range. */
function forecastOutlookHTML(width) {
  const m = forecastModel;
  const sizes = new Map();
  Object.values(m.sections).forEach(([code]) => { const d = code.split(/\s+/)[0].toUpperCase(); sizes.set(d, (sizes.get(d) || 0) + 1); });
  const rows = Object.entries(m.depts).filter(([d, s]) => d !== "ALL" && s.actual[m.today] >= 150)
    .sort((a, b) => (sizes.get(b[0]) || 0) - (sizes.get(a[0]) || 0)).slice(0, 14)
    .map(([d, s]) => { const now = s.actual[m.today]; const e = s.fan.at(-1); return { d, lo: e[1] / now - 1, mid: e[3] / now - 1, hi: e[5] / now - 1 }; })
    .sort((a, b) => b.mid - a.mid);
  if (!rows.length) return "";
  const all = m.depts.ALL;
  const allMid = all.fan.at(-1)[3] / all.actual[m.today] - 1;
  const lo = Math.min(0, ...rows.map((r) => r.lo));
  const hi = Math.max(0.05, ...rows.map((r) => r.hi));
  const L = 52, R = 44, rowH = 20, top = 8;
  const height = top + rows.length * rowH + 22;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (width - L - R);
  const ticks = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1].filter((v) => v >= lo && v <= hi);
  return `<div class="dc-block-head"><b>Department outlook</b><span>growth to drop deadline · 80% range</span></div>
    <svg class="fc-mini fc-forest" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="list" aria-label="Expected growth by department">
      ${ticks.map((v) => `<line class="fc-mini-grid" x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${top}" y2="${height - 20}"/><text class="fc-mini-axis" x="${x(v).toFixed(1)}" y="${height - 6}" text-anchor="middle">${v ? `+${fcPct(v)}` : "0"}</text>`).join("")}
      <line class="fc-forest-all" x1="${x(allMid).toFixed(1)}" x2="${x(allMid).toFixed(1)}" y1="${top}" y2="${height - 20}"><title>All sections: +${fcPct(allMid)}</title></line>
      ${rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const selected = state.dailyDept === r.d;
        return `<g class="fc-forest-row${selected ? " is-on" : ""}" role="listitem" tabindex="0" data-fc-dept="${esc(r.d)}" aria-label="${esc(`${r.d}: ${r.mid >= 0 ? "+" : ""}${fcPct(r.mid)} expected, ${fcPct(r.lo)} to ${fcPct(r.hi)}`)}">
          <rect x="0" y="${cy - rowH / 2}" width="${width}" height="${rowH}"/>
          <text class="fc-forest-key" x="0" y="${cy + 4}">${esc(r.d)}</text>
          <line class="fc-forest-ci" x1="${x(r.lo).toFixed(1)}" x2="${x(r.hi).toFixed(1)}" y1="${cy}" y2="${cy}"/>
          <circle class="fc-forest-dot" cx="${x(r.mid).toFixed(1)}" cy="${cy}" r="4"/>
          <text class="fc-forest-val" x="${width}" y="${cy + 4}" text-anchor="end">${r.mid >= 0 ? "+" : ""}${fcPct(r.mid)}</text>
        </g>`;
      }).join("")}
    </svg>
    <p class="fc-mini-note">Dashed line: all sections (+${fcPct(allMid)}). Click a department to focus on it.</p>`;
}

/** Grouped bars: average miss per section at the drop deadline, by stage of registration. */
function forecastAccuracyHTML(width) {
  const phases = forecastModel.backtest.byPhase;
  const series = [["model", "This model"], ["seasonal", "Same fill as last year"], ["naive", "No change from today"]];
  const max = Math.max(...phases.flatMap((p) => series.map(([k]) => p[k])));
  const L = 74, R = 34, groupH = 40, top = 4;
  const height = top + phases.length * groupH + 4;
  const x = (v) => L + (v / max) * (width - L - R);
  return `<div class="dc-block-head"><b>Accuracy by stage</b><span>avg. miss per section, students</span></div>
    <svg class="fc-mini" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(phases.map((p) => `${p.label}: model ${p.model.toFixed(1)}, last year ${p.seasonal.toFixed(1)}, no change ${p.naive.toFixed(1)}`).join("; "))}">
      ${phases.map((p, i) => {
        const y0 = top + i * groupH;
        return `<text class="fc-acc-label" x="0" y="${y0 + 20}">${esc(p.label)}</text>` + series.map(([k], j) => `<rect class="fc-acc-bar is-${k}" x="${L}" y="${y0 + 4 + j * 11}" width="${(x(p[k]) - L).toFixed(1)}" height="8" rx="2"/><text class="fc-mini-axis" x="${(x(p[k]) + 4).toFixed(1)}" y="${y0 + 11 + j * 11}">${p[k].toFixed(1)}</text>`).join("");
      }).join("")}
    </svg>
    <div class="fc-legend">${series.map(([k, label]) => `<span><i class="is-${k}"></i>${esc(label)}</span>`).join("")}</div>`;
}

/** Reliability diagram: predicted chance of filling against how often those sections really filled. */
function forecastCalibrationHTML(width) {
  const d = forecastModel.diagnostics;
  if (!d?.reliability?.length) return "";
  const size = Math.min(width, 230);
  const pad = 26;
  const s = (v) => pad + v * (size - pad - 8);
  const y = (v) => size - pad - v * (size - pad - 8);
  const maxN = Math.max(...d.reliability.map((r) => r[2]));
  const dot = (cls) => ([p, o, n]) => `<circle class="${cls}" cx="${s(p).toFixed(1)}" cy="${y(o).toFixed(1)}" r="${(2.5 + 6 * Math.sqrt(n / maxN)).toFixed(1)}"><title>${fcPct(p)} predicted → ${fcPct(o)} filled (${labNumber(n)} forecasts)</title></circle>`;
  const path = (list) => list.map(([p, o], i) => `${i ? "L" : "M"}${s(p).toFixed(1)},${y(o).toFixed(1)}`).join("");
  const skill = d.brier && d.brierBase ? Math.round((1 - d.brier / d.brierBase) * 100) : null;
  return `<div class="dc-block-head"><b>Are the chances honest?</b><span>reliability, out of sample</span></div>
    <div class="fc-calib">
      <svg class="fc-mini" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Predicted chance of filling against the share that filled.">
        ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<line class="fc-mini-grid" x1="${s(v)}" x2="${s(v)}" y1="${y(0)}" y2="${y(1)}"/><line class="fc-mini-grid" x1="${s(0)}" x2="${s(1)}" y1="${y(v)}" y2="${y(v)}"/><text class="fc-mini-axis" x="${s(v)}" y="${size - 10}" text-anchor="middle">${fcPct(v)}</text><text class="fc-mini-axis" x="${pad - 5}" y="${y(v) + 3}" text-anchor="end">${v ? fcPct(v) : ""}</text>`).join("")}
        <line class="fc-diag" x1="${s(0)}" y1="${y(0)}" x2="${s(1)}" y2="${y(1)}"/>
        ${d.reliabilityRaw ? `<path class="fc-calib-raw" d="${path(d.reliabilityRaw)}"/>${d.reliabilityRaw.map(dot("fc-calib-raw-dot")).join("")}` : ""}
        <path class="fc-calib-line" d="${path(d.reliability)}"/>${d.reliability.map(dot("fc-calib-dot")).join("")}
      </svg>
      <div class="fc-calib-side">
        <p><b>${skill != null ? `${skill}%` : "—"}</b> better Brier score than guessing the average fill rate.</p>
        <div class="fc-legend fc-legend-col"><span><i class="is-model"></i>Calibrated (isotonic)</span><span><i class="is-raw"></i>Raw model</span><span><i class="is-diag"></i>Perfect</span></div>
        <p class="fc-mini-note">Dots on the diagonal mean a “30%” really fills 3 times in 10. Few forecasts go above 50%, so those points are rougher.</p>
      </div>
    </div>`;
}

/** Predicted vs actual at the drop deadline, for forecasts made at this point of registration. */
function forecastFitHTML(width) {
  const fit = forecastModel.diagnostics?.fit;
  if (!fit?.points?.length) return "";
  const size = Math.min(width, 260);
  const height = Math.round(size * 0.86);
  const pad = 30;
  const max = Math.max(...fit.points.flatMap(([p, a]) => [p, a]));
  const lmax = Math.log10(max + 1);
  const x = (v) => pad + (Math.log10(v + 1) / lmax) * (size - pad - 8);
  const y = (v) => height - pad + 6 - (Math.log10(v + 1) / lmax) * (height - pad - 4);
  const ticks = [0, 10, 100, 1000].filter((v) => v <= max);
  return `<div class="dc-block-head"><b>Forecast vs. what happened</b><span>R² ${fit.r2 != null ? fit.r2.toFixed(2) : "—"} · log scale</span></div>
    <svg class="fc-mini" viewBox="0 0 ${size} ${height}" width="${size}" height="${height}" role="img" aria-label="Forecast against actual enrollment at the drop deadline, ${labNumber(fit.n)} backtest forecasts made around day ${fit.stage}; R squared ${fit.r2}.">
      ${ticks.map((v) => `<line class="fc-mini-grid" x1="${x(v)}" x2="${x(v)}" y1="${y(0)}" y2="${y(max)}"/><line class="fc-mini-grid" x1="${x(0)}" x2="${x(max)}" y1="${y(v)}" y2="${y(v)}"/><text class="fc-mini-axis" x="${x(v)}" y="${height - 8}" text-anchor="middle">${labNumber(v)}</text><text class="fc-mini-axis" x="${pad - 5}" y="${y(v) + 3}" text-anchor="end">${v ? labNumber(v) : ""}</text>`).join("")}
      <line class="fc-diag" x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}"/>
      ${fit.points.map(([p, a, c]) => `<circle class="fc-fit-dot${a >= c ? " is-full" : ""}" cx="${x(p).toFixed(1)}" cy="${y(a).toFixed(1)}" r="2"/>`).join("")}
    </svg>
    <p class="fc-mini-note">Each dot is one section in ${esc(forecastModel.backtest.terms.map(termLabel).join(" or "))}, forecast around day ${fit.stage} like today: across = forecast, up = actual. <span class="fc-fit-key"></span> ended full.</p>`;
}

function renderLabForecast() {
  const root = $("#community-enrollment-root .dc-forecast");
  if (!root) return;
  if (!forecastModel) {
    root.querySelector(".fc-main").innerHTML = `<div class="dc-detail-empty">Loading the forecast model…</div>`;
    loadForecastModel().then((model) => {
      if (model) {
        renderLabForecast();
        if ($("#community-enrollment-root .dc-console")?.dataset.dcTab === "fill") renderLabFillDetail();
      } else root.hidden = true;
    });
    return;
  }
  const m = forecastModel;
  // The model forecasts one term: the one in progress. Other terms keep the plain Fill speed view.
  root.hidden = state.term !== m.term;
  if (root.hidden) return;
  const series = forecastSeries();
  const end = series.fan.at(-1);
  const now = series.actual[m.today];
  const sections = forecastSections();
  const open = sections.filter((s) => s.enrolled < s.capacity);
  const expectedToFill = Math.round(open.reduce((sum, s) => sum + s.chance / 100, 0));
  const bt = m.backtest.atDropDeadline;
  const better = (a, b) => Math.round((1 - a / b) * 100);
  const scope = series.dept === "ALL" ? "all sections" : series.dept;
  root.querySelector(".fc-insights").innerHTML = `
    <div class="heat-insight"><span>Expected at the drop deadline · ${esc(scope)}</span><b>${labNumber(end[3])} <small class="fc-chg${end[3] < now ? " is-down" : ""}">${end[3] >= now ? "+" : ""}${Math.round((end[3] / Math.max(1, now) - 1) * 100)}%</small></b><small>80% range ${labNumber(end[1])}–${labNumber(end[5])}, from ${labNumber(now)} on ${esc(forecastDate(m.today))}.</small></div>
    <div class="heat-insight"><span>Backtested accuracy</span><b>±${bt.model.toFixed(1)} students</b><small>Average miss per section at the drop deadline: ${better(bt.model, bt.naive)}% smaller than assuming no change, ${better(bt.model, bt.seasonal)}% smaller than last year's fill. 80% ranges held ${Math.round(m.backtest.coverage80 * 100)}% of outcomes.</small></div>
    <div class="heat-insight"><span>More sections expected to fill</span><b>≈${labNumber(expectedToFill)}</b><small>Sum of the calibrated chances for the ${labNumber(open.length)} sections not full yet; ${labNumber(sections.length - open.length)} already full.</small></div>`;
  const main = root.querySelector(".fc-main");
  const width = Math.max(300, Math.floor(main.clientWidth - (window.matchMedia("(max-width: 720px)").matches ? 24 : 40) || 700));
  const key = [m.term, series.dept].join("|");
  const animate = key !== labForecastDrawn && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  labForecastDrawn = key;
  main.innerHTML = `<div class="dc-block-head"><b>${esc(series.dept === "ALL" ? "Enrollment forecast · all sections" : `Enrollment forecast · ${series.dept}`)}</b><span><i class="fc-key fc-key-actual"></i>So far <i class="fc-key fc-key-fan"></i>Forecast, 50% / 80% ranges${series.last ? ` <i class="fc-key fc-key-last"></i>${esc(termLabel(m.lastTerm.term))}` : ""}</span></div>
    <div class="fc-chart${animate ? " is-entering" : ""}">${forecastFanSVG(series, width)}</div>`;
  root.querySelector(".fc-side").innerHTML = forecastImportanceHTML();
  const checks = root.querySelector(".fc-checks");
  checks.innerHTML = `<section class="fc-check" data-fc-check="outlook"></section><section class="fc-check" data-fc-check="accuracy"></section><section class="fc-check" data-fc-check="calib"></section><section class="fc-check" data-fc-check="fit"></section>`;
  const inner = (el) => Math.max(220, Math.floor(el.clientWidth - 32));
  checks.querySelector('[data-fc-check="outlook"]').innerHTML = forecastOutlookHTML(inner(checks.querySelector('[data-fc-check="outlook"]')));
  checks.querySelector('[data-fc-check="accuracy"]').innerHTML = forecastAccuracyHTML(inner(checks.querySelector('[data-fc-check="accuracy"]')));
  checks.querySelector('[data-fc-check="calib"]').innerHTML = forecastCalibrationHTML(inner(checks.querySelector('[data-fc-check="calib"]')));
  checks.querySelector('[data-fc-check="fit"]').innerHTML = forecastFitHTML(inner(checks.querySelector('[data-fc-check="fit"]')));
  root.querySelector(".fc-note").textContent = `How the forecast works: a gradient-boosted tree model (${m.method.trees} trees, depth ${m.method.depth}) learned from the daily enrollment curves of ${m.trainedOn.length} past terms (${termLabel(m.trainedOn[0])} to ${termLabel(m.trainedOn.at(-1))}) how much a section still grows between any two days of registration. It looks at the section's fill and recent adds, how far ahead it is forecasting, and how the same course, department and whole term were doing at this point ${m.lastTerm ? `in ${termLabel(m.lastTerm.term)}` : "last year"}. Ranges come from its misses when it forecast ${m.backtest.terms.map(termLabel).join(" and ")} using only earlier terms; chances of filling are recalibrated on those misses. Department and term totals add up every section's expected count. Data through ${forecastDate(m.today, true)}. A forecast, not a guarantee.`;
}

/** The model's view of one section, for the Fill speed detail panel. */
function forecastSectionHTML(c) {
  if (!forecastModel || state.term !== forecastModel.term) return "";
  const s = forecastSectionRow(String(c.section?.callNumber || ""));
  if (!s) return "";
  const top = Math.max(s.capacity, s.high, s.cHigh, s.enrolled) * 1.1 || 1;
  const pct = (v) => `${Math.min(100, (v / top) * 100).toFixed(1)}%`;
  const bar = (lo, mid, hi, label) => `<div class="fc-sec-row"><span>${label}</span><span class="fc-range" aria-hidden="true"><i class="fc-range-band" style="left:${pct(lo)};width:calc(${pct(hi)} - ${pct(lo)})"></i><i class="fc-range-cap" style="left:${pct(s.capacity)}"></i><i class="fc-range-now" style="left:${pct(s.enrolled)}"></i><i class="fc-range-mid" style="left:${pct(mid)}"></i></span><em>${labNumber(mid)} <small>${labNumber(lo)}–${labNumber(hi)}</small></em></div>`;
  const full = s.enrolled >= s.capacity;
  return `<section class="dc-detail-block fc-sec">
    <div class="dc-block-head"><b>Model forecast</b><span>80% range</span></div>
    ${bar(s.cLow, s.cMid, s.cHigh, "Classes start")}
    ${bar(s.low, s.mid, s.high, "Drop deadline")}
    <div class="fc-sec-foot"><span><i class="fc-dot-now"></i>Now ${labNumber(s.enrolled)}</span><span><i class="fc-dot-cap"></i>Capacity ${labNumber(s.capacity)}</span><b class="${full ? "" : s.chance >= 50 ? "is-likely" : ""}">${full ? "Full now" : `${s.chance}% chance of being full at the drop deadline`}</b></div>
  </section>`;
}

/** The overview panel's ranking: sections the model thinks are most likely to fill next. */
function forecastNextHTML() {
  if (!forecastModel || state.term !== forecastModel.term) return "";
  const byCall = new Map(getLabSections().map((c) => [String(c.section?.callNumber || ""), c]));
  const list = forecastSections().filter((s) => s.enrolled < s.capacity && s.chance >= 15).sort((a, b) => b.chance - a.chance || (b.mid - b.enrolled) - (a.mid - a.enrolled)).slice(0, 8);
  if (!list.length) return "";
  return `<section class="dc-detail-block"><div class="dc-block-head"><b>Likely full at the drop deadline</b><span>model chance, not full yet</span></div>
    <div class="slot-list">${list.map((s) => `<button type="button" class="slot-item" data-fc-open="${esc(s.code)}" data-fc-section="${esc(byCall.get(s.id)?.section?.classId || "")}"><span><span><b>${esc(s.code)}</b>${byCall.get(s.id)?.title ? ` ${esc(byCall.get(s.id).title)}` : ""}</span></span><span class="slot-item-num">${s.chance}%</span></button>`).join("")}</div>
  </section>`;
}

function forecastTip(root, clientX) {
  const svg = root.querySelector(".fc-svg");
  const tip = root.querySelector(".fc-tip");
  if (!svg || !tip || !forecastModel) return;
  const m = forecastModel;
  const series = forecastSeries();
  const box = svg.getBoundingClientRect();
  const width = Number(svg.getAttribute("width"));
  const l = Number(svg.dataset.l), r = Number(svg.dataset.r), xMax = Number(svg.dataset.xmax);
  const px = Math.max(l, Math.min(width - r, ((clientX - box.left) / box.width) * width));
  const day = Math.round(((px - l) / (width - l - r)) * xMax);
  let html = `<b>${esc(forecastDate(day, true))}</b><span>Day ${day} of registration</span>`;
  if (day <= m.today) html += `<em>Enrolled: <strong>${labNumber(series.actual[Math.min(day, series.actual.length - 1)])}</strong></em>`;
  else if (day <= m.dropDeadline) {
    const fan = [[m.today, ...Array(5).fill(series.actual[m.today])], ...series.fan];
    const k = Math.max(1, fan.findIndex((f) => f[0] >= day));
    const a = fan[k - 1], b = fan[k];
    const t = b[0] === a[0] ? 1 : (day - a[0]) / (b[0] - a[0]);
    const at = (j) => Math.round(a[j] + (b[j] - a[j]) * t);
    html += `<em>Expected: <strong>${labNumber(at(3))}</strong></em><i>50%: ${labNumber(at(2))}–${labNumber(at(4))} · 80%: ${labNumber(at(1))}–${labNumber(at(5))}</i>`;
  }
  if (series.last && day < series.last.length) html += `<i>${esc(termLabel(m.lastTerm.term))}, same day: ${labNumber(series.last[day])}</i>`;
  tip.innerHTML = html;
  tip.hidden = false;
  svg.classList.add("is-hovering");
  const cross = svg.querySelector(".fc-cross");
  cross.setAttribute("x1", px.toFixed(1));
  cross.setAttribute("x2", px.toFixed(1));
  const chart = root.querySelector(".fc-chart").getBoundingClientRect();
  const left = (px / width) * box.width + box.left - chart.left;
  tip.style.left = `${Math.max(4, Math.min(chart.width - tip.offsetWidth - 4, left + 12))}px`;
  tip.style.top = "30px";
}

function forecastFocusDept(dept) {
  const option = $(`#community-enrollment-root .daily-dept-dd [data-dvalue="${CSS.escape(state.dailyDept === dept ? "all" : dept)}"]`);
  if (option) option.click();
}

function bindLabForecast(root) {
  root.addEventListener("click", (event) => {
    const dept = event.target.closest("[data-fc-dept]");
    if (dept) forecastFocusDept(dept.dataset.fcDept);
  });
  root.addEventListener("keydown", (event) => {
    const dept = event.target.closest?.("[data-fc-dept]");
    if (dept && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      forecastFocusDept(dept.dataset.fcDept);
    }
  });
  root.addEventListener("pointermove", (event) => {
    if (event.target.closest?.(".fc-svg")) forecastTip(root, event.clientX);
    else if (!root.querySelector(".fc-tip")?.hidden) {
      root.querySelector(".fc-tip").hidden = true;
      root.querySelector(".fc-svg")?.classList.remove("is-hovering");
    }
  });
  root.addEventListener("pointerleave", () => {
    const tip = root.querySelector(".fc-tip");
    if (tip) tip.hidden = true;
    root.querySelector(".fc-svg")?.classList.remove("is-hovering");
  });
  if ("ResizeObserver" in window) {
    let last = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - last) < 8) return;
      const first = !last;
      last = width;
      if (!first && forecastModel && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "fill") requestAnimationFrame(renderLabForecast);
    }).observe(root);
  }
}

let fillItems = [];
function renderLabFill() {
  const root = $("#community-enrollment-root .dc-fill");
  if (!root) return;
  const list = root.querySelector(".fill-list");
  const panel = root.querySelector(".fill-detail");
  if (!fillModel) {
    list.innerHTML = `<div class="dc-detail-empty">Loading fill history…</div>`;
    panel.innerHTML = "";
    loadFillModel().then((model) => {
      if (model) renderLabFill();
      else list.innerHTML = `<div class="dc-detail-empty">Fill history is not available.</div>`;
    });
    return;
  }
  const ctx = fillTermContext();
  if (!ctx || !ctx.model) {
    list.innerHTML = `<div class="dc-detail-empty">Fill forecasts are not available for ${esc(termLabel(state.term))}.</div>`;
    panel.innerHTML = "";
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const sections = getLabSections().filter((c) => {
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return false;
    if (!query) return true;
    return [c.code, c.title, c.deptCode, sectionLabel(c.section), c.section.instructor || ""].join(" ").toLowerCase().includes(query);
  });
  const items = sections.map((c) => ({ c, f: fillForecast(c, ctx) }));
  const capped = items.filter(({ c }) => (c.capacityTotal || 0) >= FILL_MIN_CAPACITY);
  ctx.liveShare = capped.length ? Math.round((capped.filter(({ f }) => f.status === "full").length / capped.length) * 1000) / 10 : null;
  // Soonest to fill first; full sections after the forecasts, then the rest by how full they are.
  const order = { eta: 0, full: 1, stalled: 2, rare: 2, closed: 2, new: 3, nocap: 4 };
  items.sort((a, b) => (order[a.f.status] - order[b.f.status])
    || ((a.f.etaDay ?? 0) - (b.f.etaDay ?? 0))
    || ((b.f.ratio ?? 0) - (a.f.ratio ?? 0))
    || b.c.enrolledTotal - a.c.enrolledTotal);
  fillItems = items;
  const access = labHasAccess();
  const visible = items.slice(0, access ? 80 : LAB_FREE_ROWS);
  const teaser = access ? [] : items.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labFillRows.clear();
  visible.forEach((item) => labFillRows.set(labRowKey(item.c), item));
  if (labFillSelection && !labFillRows.has(labFillSelection)) labFillSelection = "";
  list.innerHTML = (visible.map(fillRowHTML).join("") || `<div class="notice info">No sections match.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(fillRowHTML).join("")}</div>${labLockHTML("fill")}` : "");
  const count = root.querySelector("[data-fill-count]");
  if (count) count.textContent = items.length > visible.length ? `${visible.length} of ${items.length.toLocaleString("en-US")} rows` : `${items.length} rows`;
  renderLabFillDetail(ctx, items);
}

function renderLabFillDetail(ctx = fillTermContext(), items = fillItems) {
  const panel = $("#community-enrollment-root .fill-detail");
  if (!panel || !ctx) return;
  const selected = labFillSelection ? labFillRows.get(labFillSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? fillCourseHTML(selected, ctx) : fillOverviewHTML(ctx, items)}${selected ? forecastSectionHTML(selected.c) : forecastNextHTML()}</div>`;
}

function selectLabFillRow(key) {
  if (!labFillRows.has(key) && key !== labFillSelection) return;
  labFillSelection = labFillSelection === key ? "" : key;
  $("#community-enrollment-root .fill-list")?.querySelectorAll(".fill-row").forEach((row) => {
    const on = row.dataset.key === labFillSelection;
    row.classList.toggle("is-selected", on);
    row.setAttribute("aria-selected", String(on));
  });
  renderLabFillDetail();
  const panel = $("#community-enrollment-root .fill-detail");
  if (panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabFill(root) {
  const list = root.querySelector(".fill-list");
  list.addEventListener("click", (event) => {
    const row = event.target.closest(".fill-row");
    if (row && !row.closest(".dc-teaser")) selectLabFillRow(row.dataset.key);
  });
  list.addEventListener("dblclick", (event) => {
    const item = labFillRows.get(event.target.closest(".fill-row")?.dataset.key);
    if (item) openCourse(item.c.code, item.c.section?.classId || "");
  });
  list.addEventListener("keydown", (event) => {
    const row = event.target.closest(".fill-row");
    if (!row) return;
    if (event.key === "Enter") {
      const item = labFillRows.get(row.dataset.key);
      if (item) openCourse(item.c.code, item.c.section?.classId || "");
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("fill-row")) {
        next.focus();
        selectLabFillRow(next.dataset.key);
      }
    }
  });
  if ("ResizeObserver" in window) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - lastWidth) < 8) return;
      const first = !lastWidth;
      lastWidth = width;
      if (!first && fillModel) requestAnimationFrame(() => renderLabFillDetail());
    }).observe(root.querySelector(".fill-detail"));
  }
  root.querySelector(".fill-detail").addEventListener("click", (event) => {
    if (event.target.closest("[data-fill-overview]")) selectLabFillRow(labFillSelection);
    if (event.target.closest("[data-fill-open]")) {
      const item = labFillRows.get(labFillSelection);
      if (item) openCourse(item.c.code, item.c.section?.classId || "");
    }
    const next = event.target.closest("[data-fc-open]");
    if (next) openCourse(next.dataset.fcOpen, next.dataset.fcSection || "");
  });
}

/* ============================================================
 * 教师档案
 * ============================================================ */
function loadInstructorIndex() {
  if (instructorIndexCache) return Promise.resolve(instructorIndexCache);
  if (instructorIndexPromise) return instructorIndexPromise;
  instructorIndexPromise = fetch("data/instructors.json", { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`Instructor index unavailable (${response.status})`);
      return response.json();
    })
    .then((data) => {
      instructorIndexCache = data;
      return data;
    })
    .catch((error) => {
      instructorIndexPromise = null;
      throw error;
    });
  return instructorIndexPromise;
}

function openInstructor(name) {
  const instructor = String(name || "").trim();
  if (!instructor) return;
  const currentView = document.body.dataset.view || "browse";
  if (currentView !== "instructor") {
    state.instructorReturn = {
      view: currentView,
      q: state.searchQuery,
      dept: state.searchDepartment,
      instructor: state.searchInstructor,
    };
  }
  state.instructorName = instructor;
  switchView("instructor");
}

function openDepartment(code) {
  const department = String(code || "").trim().toUpperCase();
  if (!department) return;
  const currentView = document.body.dataset.view || "browse";
  if (currentView !== "department") state.departmentReturn = currentView;
  state.departmentCode = department;
  state.departmentInstructorsExpanded = false;
  switchView("department");
}

function leaveDepartment() {
  const destination = state.departmentReturn;
  state.departmentReturn = null;
  switchView(destination && destination !== "department" ? destination : "browse");
}

function leaveInstructorProfile() {
  const destination = state.instructorReturn;
  state.instructorReturn = null;
  if (destination?.view === "search") {
    state.searchQuery = destination.q || "";
    state.searchDepartment = destination.dept || "all";
    state.searchInstructor = destination.instructor || "";
    syncSearchFields();
    switchView("search");
    return;
  }
  switchView(destination?.view && destination.view !== "instructor" ? destination.view : "browse");
}

function instructorOfferings(profile) {
  return (profile?.o || []).map((row) => ({
    term: row[0],
    code: row[1],
    title: row[2],
    enrolled: row[3] == null ? null : Number(row[3]),
    capacity: Number(row[4]) || 0,
    dropRate: row[5] == null ? null : Number(row[5]),
    points: Number(row[6]) || 0,
    sections: Number(row[7]) || 1,
    schedule: row[8] || "Time TBA",
    dropBase: Number(row[9]) || 0,
    dropComplete: row[10] === 1,
    archive: row[11] || null,
  })).filter((row) => profileAllowsCourse(row.code))
    .sort((a, b) => b.term.localeCompare(a.term) || a.code.localeCompare(b.code));
}

function instructorTeachingRows(offerings) {
  const teaching = offerings.filter((row) =>
    row.points > 0 &&
    !/independent|fieldwork|practica|research|recitation/i.test(row.title) &&
    !/GR(?:5999|8001|8101)/i.test(row.code));
  return teaching.length ? teaching : offerings;
}

function instructorMetrics(offerings, profile) {
  const teachingHistory = instructorTeachingRows(offerings);
  const teaching = teachingHistory.filter((row) => row.enrolled !== 0);
  const reportedTeaching = teaching.filter((row) =>
    Number.isFinite(row.enrolled) && row.enrolled > 0);
  const latestTerm = offerings[0]?.term || state.term;
  const completed = reportedTeaching.filter((row) =>
    row.term !== latestTerm && row.dropRate != null && row.dropBase >= 10);
  const totalEnrolled = reportedTeaching.reduce((sum, row) => sum + row.enrolled, 0);
  const totalCapacity = reportedTeaching.reduce((sum, row) => sum + row.capacity, 0);
  const avgFill = totalCapacity ? totalEnrolled / totalCapacity : 0;
  const dropBase = completed.reduce((sum, row) => sum + row.dropBase, 0);
  const avgDrop = dropBase
    ? completed.reduce((sum, row) => sum + row.dropRate * row.dropBase, 0) / dropBase
    : null;
  const terms = [...new Set(teaching.map((row) => row.term))];
  const courses = [...new Set(teaching.map((row) => row.code))];
  const departments = [...new Set(profile?.d || [])];
  const avgEnrollment = reportedTeaching.length ? totalEnrolled / reportedTeaching.length : 0;
  const reviewRating = Array.isArray(profile?.r) ? Number(profile.r[0]) : null;
  const reviewCount = Array.isArray(profile?.r) ? Number(profile.r[1]) : 0;
  const breadthScore = Math.max(0, Math.min(100, 65 + Math.max(0, courses.length - 1) * 5));
  const experienceScore = terms.length
    ? Math.max(0, Math.min(100, 60 + Math.max(0, terms.length - 1) * 4))
    : 0;
  const classSizeScore = avgEnrollment > 0
    ? Math.max(0, Math.min(100, 30 + Math.log1p(avgEnrollment) / Math.log1p(100) * 70))
    : 0;
  const axes = [
    { key: "popularity", label: "Demand", value: Math.max(0, Math.min(100, avgFill * 100)) },
    { key: "stability", label: "Retention", value: avgDrop == null ? 65 : Math.max(0, Math.min(100, (1 - Math.min(.35, avgDrop) / .35) * 100)) },
    { key: "experience", label: "Experience", value: experienceScore },
    { key: "breadth", label: "Breadth", value: breadthScore },
    { key: "scale", label: "Class size", value: classSizeScore },
  ];
  if (reviewRating != null) {
    axes.push({ key: "rating", label: "Reviews", value: Math.max(0, Math.min(100, reviewRating / 5 * 100)) });
  }
  const weights = {
    stability: .3,
    popularity: .25,
    experience: .22,
    breadth: .08,
    scale: .08,
    rating: .07,
  };
  const weighted = axes.reduce((sum, axis) => sum + axis.value * weights[axis.key], 0);
  const weightSum = axes.reduce((sum, axis) => sum + weights[axis.key], 0);
  return {
    teaching,
    reportedTeaching,
    completed,
    totalEnrolled,
    totalCapacity,
    avgFill,
    avgDrop,
    avgEnrollment,
    terms,
    courses,
    departments,
    reviewRating,
    reviewCount,
    axes,
    score: reportedTeaching.length ? Math.round(weighted / weightSum) : null,
  };
}

function departmentCodeForCourse(code) {
  return normCode(code).split(/\s+/)[0] || "";
}

function aggregateDepartment(index, departmentCode) {
  const courses = new Map();
  const instructors = [];
  for (const [name, profile] of Object.entries(index.instructors || {})) {
    const allOfferings = instructorOfferings(profile);
    const offerings = allOfferings.filter((row) =>
      departmentCodeForCourse(row.code) === departmentCode);
    if (!offerings.length) continue;
    const metrics = instructorMetrics(allOfferings, profile);
    if (metrics.score != null) {
      instructors.push({
        name,
        score: metrics.score,
        courses: metrics.courses.length,
        terms: metrics.terms.length,
        enrolled: metrics.totalEnrolled,
        drop: metrics.avgDrop,
        reviews: metrics.reviewCount,
      });
    }
    for (const row of offerings) {
      const code = normCode(row.code);
      const current = courses.get(code) || {
        code,
        title: row.title,
        terms: new Set(),
        totals: new Set(),
        enrolled: 0,
        capacity: 0,
        dropBase: 0,
        dropWeighted: 0,
        latestTerm: row.term,
      };
      current.terms.add(row.term);
      current.totals.add(row.instructor || name);
      if (row.term > current.latestTerm) {
        current.latestTerm = row.term;
        current.title = row.title || current.title;
      }
      if (Number.isFinite(row.enrolled) && row.enrolled > 0) current.enrolled += row.enrolled;
      if (Number.isFinite(row.capacity) && row.capacity > 0) current.capacity += row.capacity;
      if (row.dropRate != null && row.dropBase >= 10) {
        current.dropBase += row.dropBase;
        current.dropWeighted += row.dropRate * row.dropBase;
      }
      courses.set(code, current);
    }
  }
  const courseRows = [...courses.values()].filter((row) => profileAllowsCourse(row.code)).map((row) => ({
    ...row,
    drop: row.dropBase ? row.dropWeighted / row.dropBase : null,
    instructors: row.totals.size,
  }));
  instructors.sort((a, b) =>
    b.score - a.score || b.enrolled - a.enrolled || a.name.localeCompare(b.name));
  return {
    courses: courseRows,
    instructors,
  };
}

let schoolRankingCache = null;

function schoolRankings(index) {
  if (schoolRankingCache?.generatedAt === index.generatedAt) return schoolRankingCache;
  const instructors = [];
  const courses = new Map();
  for (const [name, profile] of Object.entries(index.instructors || {})) {
    const offerings = instructorOfferings(profile);
    if (!offerings.length) continue;
    const metrics = instructorMetrics(offerings, profile);
    if (metrics.score != null && metrics.reportedTeaching.length &&
        !/^(faculty|staff|tba|to be announced|not available)$/i.test(name.trim())) {
      instructors.push({
        name,
        score: metrics.score,
        courses: metrics.courses.length,
        terms: metrics.terms.length,
        enrolled: metrics.totalEnrolled,
        drop: metrics.avgDrop,
        reviewRating: metrics.reviewRating,
        reviewCount: metrics.reviewCount,
      });
    }
    for (const row of offerings) {
      const code = normCode(row.code);
      const current = courses.get(code) || {
        code,
        title: row.title,
        terms: new Set(),
        totals: new Set(),
        enrolled: 0,
        capacity: 0,
        dropBase: 0,
        dropWeighted: 0,
        latestTerm: row.term,
      };
      current.terms.add(row.term);
      current.totals.add(name);
      if (row.term > current.latestTerm) {
        current.latestTerm = row.term;
        current.title = row.title || current.title;
      }
      if (Number.isFinite(row.enrolled) && row.enrolled > 0) current.enrolled += row.enrolled;
      if (Number.isFinite(row.capacity) && row.capacity > 0) current.capacity += row.capacity;
      if (row.dropRate != null && row.dropBase >= 10) {
        current.dropBase += row.dropBase;
        current.dropWeighted += row.dropRate * row.dropBase;
      }
      courses.set(code, current);
    }
  }
  const courseRows = [...courses.values()].map((row) => ({
    ...row,
    drop: row.dropBase ? row.dropWeighted / row.dropBase : null,
    instructors: row.totals.size,
  }));
  instructors.sort((a, b) =>
    b.score - a.score || b.enrolled - a.enrolled || a.name.localeCompare(b.name));
  schoolRankingCache = {
    generatedAt: index.generatedAt,
    instructors,
    courseCount: courseRows.length,
    mostEnrolled: [...courseRows]
      .filter((row) => row.enrolled > 0)
      .sort((a, b) => b.enrolled - a.enrolled || a.code.localeCompare(b.code))
      .slice(0, 8),
    lowestDrop: [...courseRows]
      .filter((row) =>
        row.drop != null &&
        row.dropBase >= 20 &&
        row.enrolled >= 40 &&
        !/independent|fieldwork|practica|research|recitation|\brec\b|mentored/i.test(row.title) &&
        !/^RESI\b/i.test(row.code) &&
        !/GR(?:5999|8001|8101)/i.test(row.code))
      .sort((a, b) => a.drop - b.drop || b.enrolled - a.enrolled || a.code.localeCompare(b.code))
      .slice(0, 8),
  };
  return schoolRankingCache;
}

function rankingInstructorRowsHTML(rows, mode) {
  if (!rows.length) return `<div class="dept-empty">No instructors match this ranking.</div>`;
  return `
    <div class="school-rank-head" aria-hidden="true">
      <span>Rank</span><span>Instructor</span><span>Measure</span><span>Result</span>
    </div>
    ${rows.map((row, index) => {
      const review = mode === "reviews";
      const retention = mode === "drop";
      const value = review
        ? `${row.reviewRating.toFixed(1)} / 5`
        : retention
          ? `${(row.drop * 100).toFixed(1)}%`
          : row.score;
      const width = review
        ? row.reviewRating / 5 * 100
        : retention
          ? Math.max(3, (1 - Math.min(.35, row.drop) / .35) * 100)
          : row.score;
      return `
        <button class="school-rank-row" type="button" data-instructor="${esc(row.name)}">
          <span class="school-rank-index">${String(index + 1).padStart(2, "0")}</span>
          <span class="school-rank-person">
            <b>${esc(row.name)}</b>
            <span>${row.courses} course${row.courses === 1 ? "" : "s"} · ${row.terms} term${row.terms === 1 ? "" : "s"}${row.reviewCount ? ` · ${row.reviewCount} review${row.reviewCount === 1 ? "" : "s"}` : ""}</span>
          </span>
          <span class="school-rank-meter"><i style="width:${Math.max(3, width)}%"></i></span>
          <span class="school-rank-result ${instructorScoreTone(row.score)}">${esc(value)}</span>
        </button>`;
    }).join("")}`;
}

function rankingInstructorList() {
  const data = schoolRankingCache;
  if (!data) return "";
  const query = normalizeSearchText(state.rankingsQuery);
  let rows = data.instructors.filter((row) => !query || normalizeSearchText(row.name).includes(query));
  if (state.rankingsMode === "reviews") {
    rows = rows.filter((row) => row.reviewRating != null && row.reviewCount > 0)
      .sort((a, b) => b.reviewRating - a.reviewRating || b.reviewCount - a.reviewCount || a.name.localeCompare(b.name));
  } else if (state.rankingsMode === "drop") {
    rows = rows.filter((row) => row.drop != null)
      .sort((a, b) => a.drop - b.drop || b.score - a.score || a.name.localeCompare(b.name));
  } else {
    rows.sort((a, b) => b.score - a.score || b.enrolled - a.enrolled || a.name.localeCompare(b.name));
  }
  const total = rows.length;
  const visible = rows.slice(0, state.rankingsLimit);
  return `${rankingInstructorRowsHTML(visible, state.rankingsMode)}
    ${total > visible.length ? `
      <div class="school-rank-more">
        <span>${visible.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}</span>
        <button type="button" data-ranking-more>Show ${Math.min(100, total - visible.length)} more</button>
      </div>` : ""}`;
}

function renderRankings() {
  const host = $("#rankings-page");
  if (!host) return;
  host.innerHTML = `
    <div class="instructor-loading">
      <span></span><b>Building campus rankings</b>
      <small>Comparing instructors and courses across all available terms…</small>
    </div>`;
  loadInstructorIndex().then((index) => {
    if ($("#view-rankings").hidden) return;
    const data = schoolRankings(index);
    const ratedCourses = Object.keys(readCourseRatings()).length;
    host.innerHTML = `
      <header class="rankings-hero">
        <div>
          <span class="dept-kicker">Campus-wide dossier · ${index.terms.length} terms</span>
          <h1>Columbia<br>leaderboard</h1>
          <p>Instructor scores, popular courses, and the classes students keep.</p>
        </div>
        <div class="rankings-stats">
          <div><b>${data.instructors.length.toLocaleString("en-US")}</b><span>ranked teachers</span></div>
          <div><b>${data.courseCount.toLocaleString("en-US")}</b><span>course records</span></div>
          <div><b>${ratedCourses.toLocaleString("en-US")}</b><span>your ratings</span></div>
        </div>
      </header>
      <section class="school-ranking-panel">
        <div class="rankings-toolbar">
          <div>
            <span class="dept-kicker">All departments</span>
            <h2>Instructor leaderboard</h2>
          </div>
          <div class="rankings-controls">
            <input class="rankings-search" id="rankings-search" type="search" placeholder="Find an instructor…" value="${esc(state.rankingsQuery)}" />
            <div class="rankings-modes" role="group" aria-label="Instructor ranking method">
              <button type="button" data-ranking-mode="score" class="${state.rankingsMode === "score" ? "active" : ""}">Overall</button>
              <button type="button" data-ranking-mode="reviews" class="${state.rankingsMode === "reviews" ? "active" : ""}">Reviews</button>
              <button type="button" data-ranking-mode="drop" class="${state.rankingsMode === "drop" ? "active" : ""}">Lowest drop</button>
            </div>
          </div>
        </div>
        <div id="school-instructor-list" class="school-instructor-list">${rankingInstructorList()}</div>
      </section>
      <div class="dept-section-head">
        <div><span>Across every department</span><h2>Course leaderboard</h2></div>
        <p>Ranked using reported enrollment and post-start drop history.</p>
      </div>
      <div class="dept-course-rank-grid">
        <section class="dept-rank-panel">
          <div class="dept-rank-title"><h3>Most enrolled</h3><span>All available terms</span></div>
          ${departmentCourseRankHTML(data.mostEnrolled, "enrollment")}
        </section>
        <section class="dept-rank-panel">
          <div class="dept-rank-title"><h3>Lowest drop</h3><span>Drop base ≥20 · 40 enrolled</span></div>
          ${departmentCourseRankHTML(data.lowestDrop, "drop")}
        </section>
      </div>`;
    const refreshList = () => {
      const list = $("#school-instructor-list");
      list.innerHTML = rankingInstructorList();
      list.scrollTop = 0;
    };
    $("#school-instructor-list")?.addEventListener("click", (event) => {
      const more = event.target.closest("[data-ranking-more]");
      if (more) {
        state.rankingsLimit += 100;
        refreshList();
        return;
      }
      const button = event.target.closest("[data-instructor]");
      if (button) openInstructor(button.dataset.instructor);
    });
    host.querySelectorAll("[data-ranking-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.rankingsMode = button.dataset.rankingMode;
        state.rankingsLimit = 100;
        host.querySelectorAll("[data-ranking-mode]").forEach((item) =>
          item.classList.toggle("active", item.dataset.rankingMode === state.rankingsMode));
        refreshList();
      });
    });
    $("#rankings-search")?.addEventListener("input", (event) => {
      state.rankingsQuery = event.target.value;
      state.rankingsLimit = 100;
      refreshList();
    });
  }).catch((error) => {
    host.innerHTML = `<div class="notice error"><b>Campus ranking unavailable.</b><span>${esc(error.message)}</span></div>`;
  });
}

function departmentCourseRankHTML(rows, mode) {
  if (!rows.length) {
    return `<div class="dept-empty">No verified ${mode === "drop" ? "drop history" : "enrollment records"} yet.</div>`;
  }
  return rows.map((row, index) => `
    <div class="dept-course-rank">
      <span class="dept-rank-index">${String(index + 1).padStart(2, "0")}</span>
      <div class="dept-rank-main">
        <b>${esc(row.code)}</b>
        <strong>${esc(row.title)}</strong>
        <span>${row.terms.size} term${row.terms.size === 1 ? "" : "s"}${row.instructors ? ` · ${row.instructors} instructor${row.instructors === 1 ? "" : "s"}` : ""}${mode === "drop" ? ` · ${row.dropBase.toLocaleString("en-US")} drop base` : ""}</span>
      </div>
      <div class="dept-rank-value ${mode}">
        <b>${mode === "drop" ? `${(row.drop * 100).toFixed(1)}%` : row.enrolled.toLocaleString("en-US")}</b>
        <span>${mode === "drop" ? "drop" : "enrolled"}</span>
      </div>
    </div>`).join("");
}

function departmentProfessorHTML(rows, expanded = false) {
  if (!rows.length) return `<div class="dept-empty">Ranking is still being built.</div>`;
  const visibleRows = expanded ? rows : rows.slice(0, 5);
  return `
    <div class="dept-prof-head" aria-hidden="true">
      <span>Rank</span><span>Instructor</span><span>Scale</span><span>Score</span>
    </div>
    ${visibleRows.map((row, index) => `
      <button class="dept-prof-row" type="button" data-instructor="${esc(row.name)}">
        <span class="dept-prof-rank">${String(index + 1).padStart(2, "0")}</span>
        <span class="dept-prof-identity">
          <b>${esc(row.name)}</b>
          <span>${row.courses} course${row.courses === 1 ? "" : "s"} · ${row.terms} term${row.terms === 1 ? "" : "s"}${row.reviews ? ` · ${row.reviews} review${row.reviews === 1 ? "" : "s"}` : ""}</span>
        </span>
        <span class="dept-prof-scale"><i style="width:${Math.max(4, row.score)}%"></i></span>
        <span class="dept-prof-score ${instructorScoreTone(row.score)}">${row.score}</span>
      </button>`).join("")}`;
}

function departmentCourseRowsHTML(courses) {
  if (!courses.length) return `<div class="dept-empty">No current-term courses are available.</div>`;
  return `
    <div class="dept-course-table-head" aria-hidden="true">
      <span>Course</span><span>Instructor</span><span>Schedule</span><span>Enrollment</span>
    </div>
    ${courses.map((course) => {
      const section = course.sections[0];
      const instructors = [...new Set(course.sections.map((item) => item.instructor).filter(Boolean))];
      const meeting = meetingParts(section);
      const days = (section.days || []).map((day) => DAY_MINI[day - 1]).join("/") || "TBA";
      const instructorLabel = instructors.length
        ? `${instructors.slice(0, 2).join(", ")}${instructors.length > 2 ? ` +${instructors.length - 2}` : ""}`
        : "Staff";
      const fill = course.hasCapacity && course.capacityTotal
        ? Math.round(course.enrolledTotal / course.capacityTotal * 100)
        : null;
      return `
        <button class="dept-course-row" type="button" data-course="${esc(course.code)}" data-section="${esc(section.classId || "")}">
          <span class="dept-course-code">${esc(course.code)}</span>
          <span class="dept-course-main">
            <b>${esc(course.title)}</b>
            <span>${esc(instructorLabel)}<i>${course.sections.length} section${course.sections.length === 1 ? "" : "s"}</i></span>
          </span>
          <span class="dept-course-schedule">
            <b>${esc(days)} · ${esc(meeting.time)}</b>
            <span>${esc(section.type || section.method || "Course")}</span>
          </span>
          <span class="dept-course-enrollment">
            <b>${course.enrolledTotal || "—"}${course.hasCapacity && course.capacityTotal ? ` / ${course.capacityTotal}` : ""}</b>
            <span>${fill == null ? "seats" : `${fill}% filled`}</span>
          </span>
        </button>`;
    }).join("")}`;
}

function renderDepartmentProfile() {
  const host = $("#department-page");
  if (!host) return;
  const departmentCode = String(state.departmentCode || "").trim().toUpperCase();
  if (!departmentCode) {
    host.innerHTML = `<div class="notice info"><b>Choose a department first.</b><button class="btn small ghost" data-dept-back>Back to browse</button></div>`;
    host.querySelectorAll("[data-dept-back]").forEach((button) => {
      button.addEventListener("click", leaveDepartment);
    });
    return;
  }
  const currentCourses = getGrouped()
    .filter((course) => course.deptCode === departmentCode)
    .sort((a, b) => a.code.localeCompare(b.code));
  const departmentName = currentCourses[0]?.dept || departmentCode;
  host.innerHTML = `
    <div class="instructor-loading">
      <span></span>
      <b>Building ${esc(departmentCode)} department dossier</b>
      <small>Ranking courses and instructors across all available terms…</small>
    </div>`;
  loadInstructorIndex().then((index) => {
    if (state.departmentCode !== departmentCode || $("#view-department").hidden) return;
    const aggregate = aggregateDepartment(index, departmentCode);
    if (!currentCourses.length && !aggregate.courses.length) {
      host.innerHTML = `<div class="notice info"><b>Department not found.</b><span>No courses are available for “${esc(departmentCode)}”.</span><button class="btn small ghost" data-dept-back>Back to browse</button></div>`;
      host.querySelectorAll("[data-dept-back]").forEach((button) => {
        button.addEventListener("click", leaveDepartment);
      });
      return;
    }
    const currentSections = currentCourses.reduce((sum, course) => sum + course.sections.length, 0);
    const currentEnrollment = currentCourses.reduce((sum, course) => sum + (course.enrolledTotal || 0), 0);
    const instructorCount = aggregate.instructors.length;
    host.innerHTML = `
      <header class="dept-hero">
        <div class="dept-hero-main">
          <span class="dept-kicker">Department dossier · ${esc(termShort(state.term))}</span>
          <h1>${esc(departmentCode)}</h1>
          <p>${esc(departmentName)}</p>
        </div>
        <div class="dept-hero-metrics">
          <div><b>${currentCourses.length}</b><span>courses this term</span></div>
          <div><b>${currentSections}</b><span>sections</span></div>
          <div><b>${currentEnrollment.toLocaleString("en-US")}</b><span>students enrolled</span></div>
        </div>
      </header>
      <section class="dept-prof-panel">
        <div class="dept-section-head compact">
          <div><span>Faculty index</span><h2>Ranking</h2></div>
          <div class="dept-ranking-actions">
            <p>${instructorCount.toLocaleString("en-US")} instructors teaching in ${esc(departmentCode)}.</p>
            ${instructorCount > 5 ? `<button class="dept-ranking-toggle" type="button" data-dept-instructor-toggle aria-expanded="${state.departmentInstructorsExpanded}">${state.departmentInstructorsExpanded ? "Collapse" : `Show all ${instructorCount}`}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>` : ""}
          </div>
        </div>
        <div id="dept-instructor-list">${departmentProfessorHTML(aggregate.instructors, state.departmentInstructorsExpanded)}</div>
      </section>
      <section class="dept-term-panel">
        <div class="dept-section-head compact">
          <div><span>${esc(termShort(state.term))}</span><h2>All courses this term</h2></div>
          <p>${currentCourses.length} courses · ${currentSections} sections</p>
        </div>
        <div id="department-courses" class="dept-course-table">
          ${departmentCourseRowsHTML(currentCourses)}
        </div>
      </section>`;
    host.querySelectorAll("[data-dept-back]").forEach((button) => {
      button.addEventListener("click", leaveDepartment);
    });
    host.querySelector(".dept-prof-panel")?.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-dept-instructor-toggle]");
      if (toggle) {
        state.departmentInstructorsExpanded = !state.departmentInstructorsExpanded;
        host.querySelector("#dept-instructor-list").innerHTML =
          departmentProfessorHTML(aggregate.instructors, state.departmentInstructorsExpanded);
        toggle.setAttribute("aria-expanded", String(state.departmentInstructorsExpanded));
        toggle.innerHTML = `${state.departmentInstructorsExpanded ? "Collapse" : `Show all ${instructorCount}`}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>`;
        return;
      }
      const instructor = event.target.closest(".dept-prof-row[data-instructor]");
      if (instructor) openInstructor(instructor.dataset.instructor);
    });
    host.querySelectorAll(".dept-course-row[data-course]").forEach((row) => {
      row.addEventListener("click", () => openCourse(row.dataset.course, row.dataset.section));
    });
  }).catch((error) => {
    host.innerHTML = `<div class="notice error"><b>Department data unavailable.</b><span>${esc(error.message)}</span><button class="btn small ghost" data-dept-back>Back to browse</button></div>`;
    host.querySelectorAll("[data-dept-back]").forEach((button) => {
      button.addEventListener("click", leaveDepartment);
    });
  });
}

function instructorScoreTone(score) {
  if (!Number.isFinite(score)) return "unrated";
  if (score >= 82) return "excellent";
  if (score >= 68) return "strong";
  if (score >= 52) return "steady";
  return "developing";
}

function radarChartSVG(axes, size = 420) {
  if (!axes.length) return "";
  const center = size / 2;
  const radius = size * .31;
  const angleFor = (index) => -Math.PI / 2 + (Math.PI * 2 * index) / axes.length;
  const pointFor = (index, ratio) => [
    center + Math.cos(angleFor(index)) * radius * ratio,
    center + Math.sin(angleFor(index)) * radius * ratio,
  ];
  const polygon = (ratio) => axes.map((_, index) => pointFor(index, ratio).map((n) => n.toFixed(1)).join(",")).join(" ");
  const levels = [.25, .5, .75, 1].map((ratio) =>
    `<polygon class="prof-radar-grid" points="${polygon(ratio)}"/>`).join("");
  const spokes = axes.map((_, index) => {
    const [x, y] = pointFor(index, 1);
    return `<line class="prof-radar-spoke" x1="${center}" y1="${center}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join("");
  const dataPoints = axes.map((axis, index) =>
    pointFor(index, Math.max(.06, Math.min(1, axis.value / 100)))) ;
  const dataPolygon = dataPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const points = dataPoints.map(([x, y], index) => {
    const axis = axes[index];
    const angle = angleFor(index);
    const unitX = Math.cos(angle);
    const unitY = Math.sin(angle);
    const anchor = unitX > .45 ? "end" : unitX < -.45 ? "start" : "middle";
    const labelAnchor = unitX > .45 ? "start" : unitX < -.45 ? "end" : "middle";
    const scoreX = x + unitX * 18;
    const scoreY = y + unitY * 18;
    const labelAngle = Math.abs(unitY) < .05
      ? angle
      : angle + (unitY < 0 ? (angle < 0 ? -1 : 1) : (angle < Math.PI / 2 ? 1 : -1)) * (Math.PI / 15);
    const labelX = center + Math.cos(labelAngle) * (radius + 34);
    const labelY = center + Math.sin(labelAngle) * (radius + 34);
    const value = Math.round(axis.value);
    return `
      <circle class="prof-radar-marker" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8"/>
      <text class="prof-radar-axis-label" x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${labelAnchor}" dominant-baseline="middle">${esc(axis.label)}</text>
      <text class="prof-radar-axis-score" x="${scoreX.toFixed(1)}" y="${scoreY.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle">${value}</text>`;
  }).join("");
  return `
    <svg class="prof-radar-chart" viewBox="0 0 ${size} ${size}" role="img" aria-label="Instructor score breakdown radar chart">
      ${levels}${spokes}
      <polygon class="prof-radar-area" points="${dataPolygon}"/>
      ${points}
    </svg>`;
}

function termChartSVG(offerings) {
  const grouped = new Map();
  for (const row of offerings) {
    const current = grouped.get(row.term) || { term: row.term, enrolled: 0, capacity: 0, dropBase: 0, dropWeighted: 0 };
    current.enrolled += row.enrolled;
    current.capacity += row.capacity;
    if (row.dropRate != null && row.dropBase) {
      current.dropBase += row.dropBase;
      current.dropWeighted += row.dropRate * row.dropBase;
    }
    grouped.set(row.term, current);
  }
  const rows = [...grouped.values()]
    .map((row) => ({ ...row, fill: row.capacity ? row.enrolled / row.capacity : null, drop: row.dropBase ? row.dropWeighted / row.dropBase : null }))
    .sort((a, b) => a.term.localeCompare(b.term));
  if (!rows.length) return "";
  const width = 900;
  // Wide and short, so the chart keeps a sensible height at any page width.
  const height = 300;
  const left = 54;
  const right = 48;
  const top = 28;
  const bottom = 42;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const maxEnrolled = Math.max(...rows.map((row) => row.enrolled), 1);
  const slot = plotW / rows.length;
  const barW = Math.max(12, Math.min(34, slot * .48));
  const grid = [0, .5, 1].map((ratio) => {
    const y = top + plotH * ratio;
    return `<line class="prof-chart-grid" x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"/>`;
  }).join("");
  const bars = rows.map((row, index) => {
    const x = left + slot * index + slot / 2 - barW / 2;
    const h = row.enrolled / maxEnrolled * plotH;
    const tone = row.drop == null ? "pre" : row.drop >= .2 ? "risk" : row.drop >= .1 ? "watch" : "stable";
    return `<rect class="prof-chart-bar ${tone}" x="${x.toFixed(1)}" y="${(top + plotH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2"><title>${esc(row.term)} · ${row.enrolled} enrolled</title></rect>`;
  }).join("");
  const dropPoints = rows.map((row, index) => {
    if (row.drop == null) return null;
    return [left + slot * index + slot / 2, top + Math.min(.5, row.drop) / .5 * plotH];
  });
  const dropPaths = [];
  let currentPath = [];
  dropPoints.forEach((point) => {
    if (!point) {
      if (currentPath.length > 1) dropPaths.push(currentPath.join(" "));
      currentPath = [];
      return;
    }
    const [x, y] = point;
    currentPath.push(`${currentPath.length ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
  });
  if (currentPath.length > 1) dropPaths.push(currentPath.join(" "));
  const labels = rows.map((row, index) => {
    const x = left + slot * index + slot / 2;
    const [year, season] = row.term.split("-");
    const label = `${season[0]}'${year.slice(-2)}`;
    return `<text class="prof-chart-label" x="${x.toFixed(1)}" y="${height - 14}" text-anchor="middle">${esc(label)}</text>`;
  }).join("");
  return `
    <svg class="prof-term-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Enrollment and drop-rate history by term">
      ${grid}
      ${bars}
      ${dropPaths.map((path) => `<path class="prof-drop-line" d="${path}"/>`).join("")}
      ${rows.map((row, index) => {
        const point = dropPoints[index];
        return point
          ? `<circle class="prof-drop-dot" cx="${point[0].toFixed(1)}" cy="${point[1].toFixed(1)}" r="3"><title>${esc(row.term)} · ${(row.drop * 100).toFixed(1)}% drop</title></circle>`
          : "";
      }).join("")}
      ${labels}
      <text class="prof-chart-axis-label" x="${left}" y="16">Enrollment</text>
      <text class="prof-chart-axis-label prof-chart-axis-right" x="${width - right}" y="16" text-anchor="end">Drop line · 0–50%</text>
    </svg>`;
}

function instructorCourseBarsHTML(offerings) {
  const byCourse = new Map();
  for (const row of offerings) {
    const current = byCourse.get(row.code) || {
      code: row.code,
      title: row.title,
      total: 0,
      terms: new Set(),
      dropBase: 0,
      dropWeighted: 0,
    };
    current.total += row.enrolled;
    current.terms.add(row.term);
    if (row.dropRate != null && row.dropBase) {
      current.dropBase += row.dropBase;
      current.dropWeighted += row.dropRate * row.dropBase;
    }
    byCourse.set(row.code, current);
  }
  const rows = [...byCourse.values()]
    .map((row) => ({ ...row, drop: row.dropBase ? row.dropWeighted / row.dropBase : null }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);
  const max = Math.max(...rows.map((row) => row.total), 1);
  return `
    <div class="prof-course-bar-head" aria-hidden="true">
      <span>Course</span><span>Teaching volume</span>
      <span class="prof-course-bar-head-stats"><i>Enrolled</i><i>Terms</i><i>Drop</i></span>
    </div>
    ${rows.map((row) => `
    <div class="prof-course-bar-row">
      <div class="prof-course-bar-label"><b>${esc(row.code)}</b><strong>${esc(row.title)}</strong></div>
      <div class="prof-course-bar-track"><i class="${row.drop == null ? "pre" : row.drop >= .2 ? "risk" : row.drop >= .1 ? "watch" : "stable"}" style="width:${Math.max(2, row.total / max * 100)}%"></i></div>
      <div class="prof-course-bar-stat">
        <b class="prof-stat-enrollment">${row.total.toLocaleString("en-US")}</b>
        <span class="prof-stat-term">${row.terms.size}</span>
        <span class="prof-stat-drop ${row.drop == null ? "pending" : row.drop >= .2 ? "risk" : row.drop >= .1 ? "watch" : "stable"}">${row.drop == null ? "—" : `${(row.drop * 100).toFixed(1)}%`}</span>
      </div>
    </div>`).join("")}`;
}

function instructorHistoryHTML(offerings) {
  const byTerm = new Map();
  for (const row of offerings) {
    if (!byTerm.has(row.term)) byTerm.set(row.term, []);
    byTerm.get(row.term).push(row);
  }
  return [...byTerm.entries()].map(([term, rows]) => `
    <section class="prof-term-group">
      <div class="prof-term-head"><b>${esc(termShort(term))}</b><span>${rows.length} offering${rows.length === 1 ? "" : "s"}</span></div>
      <div class="prof-offering-list">
        ${rows.map((row) => `
          <details class="prof-offering${term === state.term ? " current" : ""}" data-course="${esc(row.code)}" data-term="${esc(term)}">
            <summary class="prof-offering-summary">
              <span class="prof-offering-code">${esc(row.code)}</span>
              <span class="prof-offering-main"><b>${esc(row.title)}</b></span>
              <svg class="prof-offering-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
            </summary>
            <div class="prof-offering-details">
              <div class="prof-offering-detail"><span>Enrollment</span><b${row.enrolled == null ? ` title="Enrollment count is not in the public dataset"` : ""}>${row.enrolled == null ? "Not reported" : `${row.enrolled}${row.capacity ? ` / ${row.capacity}` : ""}`}</b></div>
              <div class="prof-offering-detail"><span>Drop rate</span><b class="${row.dropRate != null && row.dropRate >= .2 ? "warn" : ""}">${row.dropRate == null ? "—" : `${(row.dropRate * 100).toFixed(1)}%`}</b></div>
              <div class="prof-offering-detail"><span>Credits</span><b>${row.points || "—"}</b></div>
              <div class="prof-offering-detail"><span>Sections</span><b>${row.sections || "—"}</b></div>
              <div class="prof-offering-detail is-schedule"><span>Schedule</span><b>${esc(row.schedule || "Time TBA")}</b></div>
              ${row.archive ? `<a class="prof-archive-link" href="${esc(row.archive)}" target="_blank" rel="noopener">Archived course record ↗</a>` : ""}
              ${term === state.term ? `<button class="prof-offering-open" type="button" data-prof-course-open="${esc(row.code)}">Open course details</button>` : ""}
            </div>
          </details>`).join("")}
      </div>
    </section>`).join("");
}

function renderInstructorProfile() {
  const host = $("#instructor-page");
  if (!host) return;
  const requested = state.instructorName;
  host.innerHTML = `<div class="instructor-loading"><span></span><b>Building instructor dossier</b><small>Loading all available course history…</small></div>`;
  loadInstructorIndex().then((index) => {
    if (!state.instructorName || $("#view-instructor").hidden) return;
    const profiles = index.instructors || {};
    let canonical = Object.prototype.hasOwnProperty.call(profiles, state.instructorName) ? state.instructorName : null;
    if (!canonical) {
      const needle = normalizeSearchText(state.instructorName);
      canonical = Object.keys(profiles).find((name) => normalizeSearchText(name) === needle) || null;
    }
    if (!canonical) {
      host.innerHTML = `<div class="notice info"><b>Instructor not found.</b><span>No teaching history is available for “${esc(state.instructorName)}”.</span><button class="btn small ghost" data-prof-back>Back</button></div>`;
      host.querySelector("[data-prof-back]")?.addEventListener("click", leaveInstructorProfile);
      return;
    }
    state.instructorName = canonical;
    const profile = profiles[canonical];
    const offerings = instructorOfferings(profile);
    const metrics = instructorMetrics(offerings, profile);
    const scoreTone = instructorScoreTone(metrics.score);
    const latest = offerings[0];
    const instructorDepartments = [...new Set(offerings.map((row) => departmentCodeForCourse(row.code)).filter(Boolean))];
    const primaryDepartment = metrics.departments[0] || "Columbia University";
    const otherDepartments = metrics.departments.slice(1);
    const departmentExtras = otherDepartments.length
      ? `<details class="prof-department-more"><summary aria-label="Show ${otherDepartments.length} more affiliations">+${otherDepartments.length}</summary><div class="prof-department-menu">${otherDepartments.map((department) => `<span>${esc(department)}</span>`).join("")}</div></details>`
      : "";
    const reviewTag = metrics.reviewRating == null
      ? ""
      : `<span class="is-review"><b>${metrics.reviewRating.toFixed(1)} / 5</b><small>${metrics.reviewCount} reviews</small></span>`;
    const dropTone = metrics.avgDrop == null ? "pending" : metrics.avgDrop <= .1 ? "good" : metrics.avgDrop <= .2 ? "mid" : "high";
    host.innerHTML = `
      <header class="prof-hero">
        <div class="prof-identity">
          <div class="prof-dept-line"><button class="prof-department" type="button" data-department="${esc(instructorDepartments[0] || "")}">${esc(primaryDepartment)} ↗</button>${departmentExtras}</div>
          <h1>${esc(canonical)}</h1>
        </div>
        <div class="prof-score ${scoreTone}${metrics.score == null ? " is-unrated" : ""}" style="--score-target:${metrics.score || 0}%" tabindex="0" aria-label="Instructor score ${metrics.score == null ? "not available" : metrics.score}; hover or focus to view the radar breakdown">
          <b>${metrics.score == null ? "NEW" : metrics.score}</b>
          <div class="prof-score-popover">
            ${radarChartSVG(metrics.axes)}
          </div>
        </div>
        <div class="prof-identity-tags${metrics.reviewRating == null ? "" : " has-review"}" aria-label="Instructor summary">
          <span class="is-courses"><b>${metrics.courses.length}</b><small>Courses</small></span>
          <span class="is-terms"><b>${metrics.terms.length}</b><small>Terms</small></span>
          <span class="is-enrollment"><b>${metrics.totalEnrolled.toLocaleString("en-US")}</b><small>Enrollments</small></span>
          <span class="is-drop-${dropTone}"><b>${metrics.avgDrop == null ? "—" : `${(metrics.avgDrop * 100).toFixed(1)}%`}</b><small>${metrics.avgDrop == null ? "Drop history pending" : "Weighted drop"}</small></span>
          ${reviewTag}
        </div>
      </header>
      <div class="prof-dashboard">
        <section class="prof-panel prof-trend-panel">
          <div class="prof-panel-head">
            <div><h2>Enrollment &amp; drop history</h2></div>
            <div class="prof-chart-key"><span><i class="bar"></i>Enrollment</span><span><i class="line"></i>Drop rate</span></div>
          </div>
          ${termChartSVG(metrics.reportedTeaching)}
        </section>
        <section class="prof-panel prof-course-panel">
          <div class="prof-panel-head"><div><h2>Most-taught courses</h2></div></div>
          <div class="prof-course-bars">${instructorCourseBarsHTML(metrics.reportedTeaching)}</div>
        </section>
      </div>
      <section class="prof-history">
        <div class="prof-panel-head"><div><h2>Every available course</h2></div></div>
        ${instructorHistoryHTML(offerings)}
      </section>`;
    host.querySelectorAll("[data-prof-course-open]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openCourse(button.dataset.profCourseOpen);
      });
    });
    host.querySelector(".prof-department[data-department]")?.addEventListener("click", (event) => {
      openDepartment(event.currentTarget.dataset.department);
    });
  }).catch((error) => {
    host.innerHTML = `<div class="notice error"><b>Instructor history unavailable.</b><span>${esc(error.message)}</span><button class="btn small ghost" data-prof-back>Back</button></div>`;
    host.querySelector("[data-prof-back]")?.addEventListener("click", leaveInstructorProfile);
  });
}

/* ============================================================
 * 规划 / 建模
 * ============================================================ */
const TEMPLATES = {
  "IEOR (sample)": {
    totalCredits: 124,
    required: ["IEOR E3658", "IEOR E3608", "IEOR E4004", "IEOR E4106", "IEOR E4100", "IEOR E4212"],
  },
  "Business (sample)": {
    totalCredits: 124,
    required: ["ACCT B5001", "FINC B5300", "DROM B5100", "BUEC B5200", "BUSI UN3021"],
  },
  "IEOR + Business (sample)": {
    totalCredits: 124,
    required: ["IEOR E3658", "IEOR E4004", "FINC B5300", "DROM B5100", "ACCT B5001"],
  },
  "QMSS / GSAS (sample)": {
    totalCredits: 124,
    required: ["QMSS GR5010", "QMSS GR5015", "STAT GR5203", "STAT GR5204", "STAT GR5205"],
  },
};

function renderPlanner() {
  renderPlanTemplateMenu();
  const buckets = $("#plan-buckets");
  buckets.innerHTML = state.planBuckets.map((b, i) => `
    <div class="bucket">
      <h4>Semester ${i + 1}${i === state.planTarget ? " · target" : ""}</h4>
      <div class="b-sum">${b.length} courses · ${bucketCredits(b)} credits</div>
      ${b.map((code) => `<div class="bucket-item"><b>${esc(code)}</b><button data-rm="${i}" data-code="${esc(code)}">×</button></div>`).join("")}
      <button class="btn small ghost" data-set="${i}">Set as target</button>
    </div>`).join("");
  buckets.querySelectorAll("[data-set]").forEach((b) =>
    b.addEventListener("click", () => { state.planTarget = Number(b.dataset.set); renderPlanner(); }));
  buckets.querySelectorAll("[data-rm]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number(b.dataset.rm);
      state.planBuckets[i] = state.planBuckets[i].filter((x) => x !== b.dataset.code);
      renderPlanner();
    }));
  renderProgress();
}

function renderPlanTemplateMenu() {
  const keys = Object.keys(TEMPLATES);
  if (!TEMPLATES[state.planTemplate]) state.planTemplate = keys[0];
  const label = $("#plan-template-label");
  if (label) label.textContent = state.planTemplate;
  const menu = $("#plan-template-menu");
  if (menu) {
    menu.innerHTML = keys.map((k) =>
      `<button type="button" role="option" data-plan-template="${esc(k)}" class="${state.planTemplate === k ? "active" : ""}" aria-selected="${state.planTemplate === k}">${esc(k)}</button>`).join("");
  }
}

function setPlanTemplateMenuOpen(open) {
  const menu = $("#plan-template-menu");
  const btn = $("#plan-template-btn");
  if (!menu || !btn) return;
  clearTimeout(window._planTplTimer);
  if (open) {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("open"));
    btn.setAttribute("aria-expanded", "true");
  } else {
    menu.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    window._planTplTimer = setTimeout(() => {
      if (!menu.classList.contains("open")) menu.hidden = true;
    }, 160);
  }
}

function bucketCredits(bucket) {
  const byCode = getGrouped();
  let sum = 0;
  for (const code of bucket) {
    const c = byCode.find((x) => x.code === code);
    sum += c ? (c.minPoints || 0) : 0;
  }
  return sum;
}

function openPlanReceiptPreview() {
  const byCode = new Map(getGrouped().map((course) => [normCode(course.code), course]));
  const semesters = state.planBuckets.map((bucket, index) => {
    const items = bucket.map((code) => {
      const course = byCode.get(normCode(code));
      return {
        code: normCode(code),
        title: course?.title || "Course not in current data",
        credits: Number(course?.minPoints) || 0,
      };
    });
    return {
      number: index + 1,
      items,
      credits: items.reduce((sum, item) => sum + item.credits, 0),
    };
  }).filter((semester) => semester.items.length);

  if (!semesters.length) {
    toast("Add courses to your plan first.");
    return;
  }

  const totalCourses = semesters.reduce((sum, semester) => sum + semester.items.length, 0);
  const totalCredits = semesters.reduce((sum, semester) => sum + semester.credits, 0);
  const issuedAt = new Date();
  const issuedLabel = issuedAt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const dateKey = [
    issuedAt.getFullYear(),
    String(issuedAt.getMonth() + 1).padStart(2, "0"),
    String(issuedAt.getDate()).padStart(2, "0"),
  ].join("");
  const receiptId = `AV-${dateKey}-${String(totalCourses).padStart(2, "0")}`;
  const semesterMarkup = semesters.map((semester) => `
    <section class="receipt-section">
      <div class="receipt-section-head">
        <b>SEMESTER ${semester.number}</b>
        <span>${semester.items.length} ${semester.items.length === 1 ? "COURSE" : "COURSES"}</span>
      </div>
      ${semester.items.map((item) => `
        <div class="receipt-line">
          <div>
            <b>${esc(item.code)}</b>
            <span>${esc(item.title)}</span>
          </div>
          <em>${item.credits ? `${esc(item.credits)} CR` : "— CR"}</em>
        </div>`).join("")}
      <div class="receipt-subtotal"><span>SEMESTER CREDITS</span><b>${esc(semester.credits)}</b></div>
    </section>`).join("");

  $("#modal-body").innerHTML = `
    <div class="receipt-preview">
      <div class="receipt-machine">
        <div class="receipt-slot" aria-hidden="true"><span></span></div>
        <div class="receipt-output">
          <article class="receipt-sheet" id="plan-receipt-sheet" aria-label="Course plan receipt">
            <div class="receipt-brand">ANTIVERGIL</div>
            <h2 class="receipt-title">COURSE PLAN RECEIPT</h2>
            <p class="receipt-tagline">Columbia University planning tool</p>
            <div class="receipt-rule"></div>
            <div class="receipt-meta">
              <div><span>RECEIPT</span><b>${esc(receiptId)}</b></div>
              <div><span>ISSUED</span><b>${esc(issuedLabel)}</b></div>
              <div><span>TEMPLATE</span><b>${esc(state.planTemplate)}</b></div>
              <div><span>TERM CONTEXT</span><b>${esc(termShort(state.term))}</b></div>
            </div>
            <div class="receipt-rule dashed"></div>
            <div class="receipt-items">${semesterMarkup}</div>
            <div class="receipt-rule dashed"></div>
            <div class="receipt-totals">
              <div><span>TOTAL COURSES</span><b>${totalCourses}</b></div>
              <div><span>TOTAL CREDITS</span><b>${totalCredits}</b></div>
              <div><span>SEMESTERS USED</span><b>${semesters.length}</b></div>
            </div>
            <div class="receipt-thanks">THANK YOU FOR PLANNING AHEAD.</div>
            <div class="receipt-barcode" aria-hidden="true"></div>
            <div class="receipt-code">${esc(receiptId)}</div>
            <p class="receipt-fineprint">Planning receipt only. Not an official Columbia registration, bill, or transcript.</p>
          </article>
        </div>
      </div>
      <div class="receipt-preview-actions">
        <button class="btn small ghost" id="receipt-close" type="button">Close</button>
        <button class="btn small primary" id="receipt-print" type="button">Print receipt</button>
      </div>
    </div>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  $("#receipt-close")?.addEventListener("click", closeModal);
  $("#receipt-print")?.addEventListener("click", () => window.print());
}

function renderProgress() {
  const tpl = TEMPLATES[state.planTemplate] || Object.values(TEMPLATES)[0];
  const planned = state.planBuckets.flat().map(normCode);
  const doneSet = new Set([...state.taken.map(normCode), ...planned]);
  const credits = state.planBuckets.reduce((acc, b) => acc + bucketCredits(b), 0);
  const requiredDone = tpl.required.filter((r) => doneSet.has(normCode(r)));
  const pct = Math.min(100, Math.round((credits / tpl.totalCredits) * 100));
  $("#plan-progress").innerHTML = `
    <div class="progress-row">
      <div class="pr-top"><span>Total credits (planned ${credits} / ${tpl.totalCredits})</span><b>${pct}%</b></div>
      <div class="bar"><span style="width:${pct}%"></span></div>
    </div>
    <div class="progress-row">
      <div class="pr-top"><span>Required courses (${requiredDone.length} / ${tpl.required.length})</span><b>${tpl.required.length ? Math.round(requiredDone.length / tpl.required.length * 100) : 0}%</b></div>
      <div class="bar"><span style="width:${tpl.required.length ? requiredDone.length / tpl.required.length * 100 : 0}%"></span></div>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-top:10px">⚠️ Sample template, not official degree requirements. Credits are estimated from this dataset.</div>
  `;
}

function addToPlan(code) {
  code = normCode(code);
  if (!code) return;
  if (!state.planBuckets[state.planTarget].includes(code)) {
    state.planBuckets[state.planTarget].push(code);
    toast(`Added to Semester ${state.planTarget + 1}`);
  } else {
    toast("This course is already in that semester.");
  }
}

/* 先修课依赖图 */
function resolveCourse(code) {
  const k = normCode(code);
  const visibleCourses = state.courses.filter((c) => profileAllowsCourse(c.code));
  const exact = visibleCourses.find((c) => normCode(c.code) === k);
  if (exact) return exact;
  const compact = k.replace(/\s+/g, "");
  const compactHit = visibleCourses.find((c) => normCode(c.code).replace(/\s+/g, "") === compact);
  if (compactHit) return compactHit;
  const m = compact.match(/^([A-Z]{2,4})(\d{3,4})$/);
  if (m) {
    const letters = m[1], num = m[2];
    return visibleCourses.find((c) => {
      const cn = normCode(c.code);
      return cn.replace(/\s+/g, "").endsWith(num) && cn.split(/\s+/)[0].includes(letters);
    }) || null;
  }
  return null;
}

let prereqIndexCache = null;
const graphMemory = new Map();

function getPrereqIndex() {
  if (prereqIndexCache && prereqIndexCache.src === state.courses) return prereqIndexCache;
  const prereqs = new Map();
  const dependents = new Map();
  for (const c of state.courses) {
    const code = normCode(c.code);
    const list = new Set();
    for (const group of c.prereqs || []) {
      for (const p of (Array.isArray(group) ? group : [group])) {
        const raw = normCode(typeof p === "string" ? p : (p && (p.code || p.course)) || "");
        if (!raw) continue;
        const rec = resolveCourse(raw);
        list.add(rec ? normCode(rec.code) : raw);
      }
    }
    if (!list.size) continue;
    prereqs.set(code, list);
    for (const pc of list) {
      if (!dependents.has(pc)) dependents.set(pc, new Set());
      dependents.get(pc).add(code);
    }
  }
  prereqIndexCache = { src: state.courses, prereqs, dependents };
  return prereqIndexCache;
}

function graphKey(rootCode) {
  return [state.term, normCode(rootCode), [...state.taken].sort().join(","), state.planBuckets.flat().sort().join(",")].join("|");
}

function buildGraph(rootCode, maxUp = 4, maxDown = 2) {
  const key = graphKey(rootCode);
  if (graphMemory.has(key)) return graphMemory.get(key);
  const root = normCode(rootCode);
  const idx = getPrereqIndex();
  const nodes = new Map();
  const rootRec = resolveCourse(root);
  nodes.set(root, { code: root, level: 0, found: !!rootRec, title: rootRec ? rootRec.title : null });

  let frontier = [root];
  const seenUp = new Set([root]);
  for (let d = 1; d <= maxUp; d++) {
    const next = [];
    for (const code of frontier) {
      for (const p of idx.prereqs.get(code) || []) {
        if (seenUp.has(p)) continue;
        seenUp.add(p);
        const r = resolveCourse(p);
        nodes.set(p, { code: p, level: -d, found: !!r, title: r ? r.title : null });
        next.push(p);
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  frontier = [root];
  const seenDown = new Set([root]);
  for (let d = 1; d <= maxDown; d++) {
    const next = [];
    for (const code of frontier) {
      for (const dep of idx.dependents.get(code) || []) {
        if (seenDown.has(dep)) continue;
        seenDown.add(dep);
        const r = resolveCourse(dep);
        nodes.set(dep, { code: dep, level: d, found: !!r, title: r ? r.title : null });
        next.push(dep);
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  if (graphMemory.size > 20) graphMemory.delete(graphMemory.keys().next().value);
  graphMemory.set(key, nodes);
  return nodes;
}

function drawGraph(rootCode) {
  const nodes = buildGraph(rootCode);
  const holder = $("#graph-holder");
  if (!nodes.size) { holder.innerHTML = `<div class="notice info">Course not found in the dataset.</div>`; return; }

  const levels = new Map();
  for (const n of nodes.values()) {
    if (!levels.has(n.level)) levels.set(n.level, []);
    levels.get(n.level).push(n);
  }
  const levelKeys = [...levels.keys()].sort((a, b) => a - b);
  const minLevel = Math.min(...levelKeys);
  const maxLevel = Math.max(...levelKeys);
  const maxItems = Math.max(1, ...levelKeys.map((l) => levels.get(l).length));
  const xGap = 214, yGap = 84, pad = 30, nodeW = 152, nodeH = 40;
  const positions = new Map();
  for (const lv of levelKeys) {
    const items = levels.get(lv);
    const offset = ((maxItems - items.length) * yGap) / 2;
    items.forEach((n, i) => {
      positions.set(n.code, { x: pad + (lv - minLevel) * xGap, y: pad + offset + i * yGap });
    });
  }

  const idx = getPrereqIndex();
  const takenSet = new Set(state.taken.map(normCode));
  const plannedSet = new Set(state.planBuckets.flat().map(normCode));
  const rootKey = normCode(rootCode);

  let edges = "";
  for (const n of nodes.values()) {
    const from = positions.get(n.code);
    if (!from) continue;
    for (const p of idx.prereqs.get(n.code) || []) {
      const to = positions.get(p);
      if (!to) continue;
      edges += `<path d="M ${to.x + nodeW} ${to.y} C ${to.x + nodeW + 36} ${to.y}, ${from.x - 36} ${from.y}, ${from.x} ${from.y}" fill="none" stroke="#9db4d6" stroke-width="1.5" marker-end="url(#arrow)"/>`;
    }
  }

  let circles = "";
  for (const n of nodes.values()) {
    const p = positions.get(n.code);
    let fill = "#c9d4e5";
    let sub = "#eef2f8";
    if (n.code === rootKey) fill = "#012169";
    else if (takenSet.has(n.code)) fill = "#1a7f37";
    else if (plannedSet.has(n.code)) fill = "#0a84ff";
    else if (n.found) fill = "#1d4f91";
    if (!n.found) sub = "#7c8798";
    const label = n.title ? (n.title.length > 18 ? n.title.slice(0, 18) + "…" : n.title) : n.code;
    circles += `
      <g transform="translate(${p.x},${p.y})">
        <rect x="0" y="-20" width="${nodeW}" height="${nodeH}" rx="10" fill="${fill}"></rect>
        <text x="12" y="-2" fill="#fff" font-size="11" font-weight="700">${esc(n.code)}</text>
        <text x="12" y="12" fill="${sub}" font-size="10">${esc(label)}</text>
      </g>`;
  }

  const width = pad * 2 + (maxLevel - minLevel) * xGap + nodeW;
  const height = pad * 2 + Math.max(1, maxItems - 1) * yGap + nodeH;
  holder.innerHTML = `
    <div class="graph-scroll">
      <svg width="${width}" height="${Math.max(height, 140)}" viewBox="0 0 ${width} ${Math.max(height, 140)}">
        <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#9db4d6"/></marker></defs>
        ${edges}${circles}
      </svg>
    </div>
    <div class="graph-axis">← Prerequisites (上级)　·　Course　·　Dependents (下级) →</div>
    <div class="graph-legend">
      <span><i style="background:#012169"></i>This course</span>
      <span><i style="background:#1a7f37"></i>Taken</span>
      <span><i style="background:#0a84ff"></i>Planned</span>
      <span><i style="background:#1d4f91"></i>Prerequisite</span>
      <span><i style="background:#c9d4e5"></i>Not in catalog</span>
    </div>`;
}

/* ============================================================
 * 日历
 * ============================================================ */
const CALENDAR_EVENTS_KEY = "cu-calendar-events-v1";
const CALENDAR_VISIBILITY_KEY = "cu-calendar-hidden-sources-v1";
// The grid covers the whole day; it scrolls, opening just before the first event (see below).
const CALENDAR_START_HOUR = 0;
const CALENDAR_END_HOUR = 24;
const CALENDAR_START_MINUTES = CALENDAR_START_HOUR * 60;
const CALENDAR_END_MINUTES = CALENDAR_END_HOUR * 60;
const CALENDAR_VISIBLE_HOURS = CALENDAR_END_HOUR - CALENDAR_START_HOUR;
const CALENDAR_SOURCES = [
  { id: "courses", label: "Courses", color: "#1a73e8", group: "my" },
  { id: "study", label: "Study sessions", color: "#0f9d58", group: "my" },
  { id: "tasks", label: "Tasks", color: "#7b61ff", group: "my" },
  { id: "personal", label: "Personal", color: "#e8710a", group: "my" },
  { id: "holidays", label: "US holidays", color: "#138a72", group: "other" },
  { id: "academic", label: "Academic calendar", color: "#64748b", group: "other" },
  { id: "google", label: "Google Calendar", color: "#2d7775", group: "other" },
];
const CALENDAR_SOURCE_MAP = new Map(CALENDAR_SOURCES.map((source) => [source.id, source]));
const CALENDAR_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const CALENDAR_WEEKDAYS_MINI = ["S", "M", "T", "W", "T", "F", "S"];
const CALENDAR_COURSE_COLORS = [
  "#2f6690",
  "#3f7d62",
  "#b3742b",
  "#8c5b88",
  "#3f7f86",
  "#b24e4e",
  "#657b3f",
  "#5b67a6",
];
const CALENDAR_ACADEMIC_DATES = [
  { date: "2026-11-25", title: "Thanksgiving break begins" },
  { date: "2026-12-14", title: "Last day of fall classes" },
  { date: "2026-12-15", title: "Reading period begins" },
  { date: "2026-12-18", title: "Fall final examinations begin" },
  { date: "2027-01-19", title: "Spring classes begin" },
];

function calendarUid(prefix = "event") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function calendarDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function calendarFromKey(key) {
  const [year, month, day] = String(key).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function calendarAddDays(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

function calendarStartOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function calendarSameDay(a, b) {
  return calendarDateKey(a) === calendarDateKey(b);
}

function calendarMonthLabel(date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function calendarNthWeekday(year, month, weekday, nth) {
  const first = new Date(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month, 1 + offset + (nth - 1) * 7);
}

function calendarHolidayEventsForYear(year) {
  const thanksgiving = calendarNthWeekday(year, 10, 4, 4);
  const events = [
    { date: calendarDateKey(thanksgiving), title: "Thanksgiving Day" },
    { date: calendarDateKey(calendarAddDays(thanksgiving, 1)), title: "Day after Thanksgiving" },
    { date: `${year}-12-25`, title: "Christmas Day" },
    { date: `${year}-07-04`, title: "Independence Day" },
    { date: `${year}-01-01`, title: "New Year's Day" },
  ];
  return events.map((event) => ({
    ...event,
    id: `holiday-${event.date}-${event.title.replace(/\s+/g, "-").toLowerCase()}`,
    kind: "holiday",
    source: "holidays",
    start: null,
    end: null,
    allDay: true,
    location: "",
    notes: "University holiday calendar",
  }));
}

function calendarAcademicEventsForYear(year) {
  return CALENDAR_ACADEMIC_DATES
    .filter((event) => event.date.startsWith(`${year}-`))
    .map((event) => ({
      ...event,
      id: `academic-${event.date}-${event.title.replace(/\s+/g, "-").toLowerCase()}`,
      kind: "academic",
      source: "academic",
      start: null,
      end: null,
      allDay: true,
      location: "",
      notes: "Columbia academic calendar",
    }));
}

function defaultCalendarEvents() {
  const week = calendarStartOfWeek(new Date());
  const at = (offset, start, end, source, title, location = "") => ({
    id: calendarUid(source),
    title,
    source,
    date: calendarDateKey(calendarAddDays(week, offset)),
    start,
    end,
    allDay: false,
    location,
    notes: "",
  });
  return [
    at(1, 9 * 60, 10 * 60 + 30, "study", "Deep work · Butler 4", "Butler Library"),
    at(2, 14 * 60, 15 * 60, "tasks", "Problem set review", "IEOR study room"),
    at(3, 18 * 60 + 30, 20 * 60, "personal", "Dinner with study group", "Morningside Heights"),
  ];
}

function calendarEventsKey() {
  return authUser?.sub ? CALENDAR_EVENTS_KEY + ":" + authUser.sub : CALENDAR_EVENTS_KEY;
}

function loadCalendarEvents() {
  try {
    const raw = localStorage.getItem(calendarEventsKey());
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  const seeded = authUser?.sub ? [] : defaultCalendarEvents();
  cacheCalendarEvents(seeded);
  return seeded;
}

function legacyCalendarEvents() {
  try {
    if (localStorage.getItem(CALENDAR_EVENTS_KEY + ":imported")) return [];
    const events = JSON.parse(localStorage.getItem(CALENDAR_EVENTS_KEY) || "[]");
    const exampleTitles = ["Deep work · Butler 4", "Problem set review", "Dinner with study group"];
    return Array.isArray(events) ? events.filter((event) => event?.id && !exampleTitles.includes(event.title)) : [];
  } catch { return []; }
}

function importLegacyCalendarEvents() {
  if (!authUser?.sub) return;
  initializeCalendarState();
  const existing = new Set(state.calendarEvents.map((event) => event.id));
  const added = legacyCalendarEvents().filter((event) => !existing.has(event.id));
  state.calendarEvents = [...state.calendarEvents, ...added];
  if (saveCalendarEvents()) {
    localStorage.setItem(CALENDAR_EVENTS_KEY + ":imported", "true");
    renderCalendar();
  }
}

function cacheCalendarEvents(events) {
  try { localStorage.setItem(calendarEventsKey(), JSON.stringify(events)); } catch {}
}

function saveCalendarEvents(events = state.calendarEvents) {
  const user = authUser;
  const cloud = window.AntivergilScheduleCloud;
  if (!user?.sub || !cloud?.enabled) {
    cacheCalendarEvents(events);
    return true;
  }
  const before = loadCalendarEvents();
  const revision = ++cloudScheduleRevision;
  showCloudScheduleStatus("pending");
  try {
    const sync = cloud.updateCalendar(user, before, events);
    cacheCalendarEvents(events);
    sync.then(
      (result) => applyCloudSchedules(user, result, revision, true),
      (error) => {
        if (authUser?.sub === user.sub && cloudScheduleRevision === revision) {
          showCloudScheduleStatus(error.status === 401 ? "signIn" : "failed");
        }
      },
    );
    return true;
  } catch {
    showCloudScheduleStatus("failed");
    return false;
  }
}

function loadCalendarVisibility() {
  if (!preferenceStorageAllowed()) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(CALENDAR_VISIBILITY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCalendarVisibility() {
  if (!preferenceStorageAllowed()) {
    try { localStorage.removeItem(CALENDAR_VISIBILITY_KEY); } catch { /* ignore */ }
    return;
  }
  try { localStorage.setItem(CALENDAR_VISIBILITY_KEY, JSON.stringify(state.calendarHiddenSources || [])); } catch {}
}

function initializeCalendarState() {
  if (!state.calendarSelected) state.calendarSelected = defaultCalendarDateForTerm(state.term);
  state.calendarSelected.setHours(0, 0, 0, 0);
  if (!state.calendarMiniMonth) state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
  if (!Array.isArray(state.calendarEvents)) state.calendarEvents = loadCalendarEvents();
  if (!Array.isArray(state.calendarHiddenSources)) {
    state.calendarHiddenSources = loadCalendarVisibility().filter((id) => id !== "holidays" && id !== "academic");
  }
}

function calendarSourceVisible(sourceId) {
  // While the orb has wiped the calendar, only its WORK!!! blocks (on Tasks) show.
  if (orbPrankActive()) return sourceId === "tasks";
  return !(state.calendarHiddenSources || []).includes(sourceId);
}

function calendarSourceFor(sourceId) {
  return CALENDAR_SOURCE_MAP.get(sourceId) || CALENDAR_SOURCES[0];
}

function calendarEventColor(event) {
  if (event.kind !== "course") return calendarSourceFor(event.source).color;
  const code = normCode(event.courseCode || event.title);
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) {
    hash = ((hash * 31) + code.charCodeAt(index)) >>> 0;
  }
  return CALENDAR_COURSE_COLORS[hash % CALENDAR_COURSE_COLORS.length];
}

const CALENDAR_REPEAT_OPTIONS = [
  ["", "Does not repeat"],
  ["daily", "Every day"],
  ["weekdays", "Every weekday (Mon–Fri)"],
  ["weekly", "Every week"],
  ["biweekly", "Every 2 weeks"],
];
const CALENDAR_REMINDER_OPTIONS = [
  ["", "No reminder"],
  ["0", "At start time"],
  ["5", "5 minutes before"],
  ["10", "10 minutes before"],
  ["15", "15 minutes before"],
  ["30", "30 minutes before"],
  ["60", "1 hour before"],
  ["1440", "1 day before"],
];
const CALENDAR_CLASS_REMINDER_KEY = "cu-calendar-class-reminder";
const CALENDAR_REMINDERS_FIRED_KEY = "cu-calendar-reminders-fired";

function calendarDayDiff(fromKey, toKey) {
  return Math.round((calendarFromKey(toKey) - calendarFromKey(fromKey)) / 86400000);
}

function calendarRepeatLabel(repeat) {
  if (!repeat?.freq) return "";
  const label = CALENDAR_REPEAT_OPTIONS.find(([value]) => value === repeat.freq)?.[1] || "Repeats";
  if (!repeat.until) return label;
  return `${label} until ${calendarFromKey(repeat.until).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

// Whether a stored event (one-off or repeating) happens on the given day.
function calendarOccursOn(event, key) {
  const freq = event.repeat?.freq;
  if (!freq) return event.date === key;
  if (key < event.date) return false;
  if (event.repeat.until && key > event.repeat.until) return false;
  if ((event.exceptions || []).includes(key)) return false;
  const diff = calendarDayDiff(event.date, key);
  if (freq === "daily") return true;
  if (freq === "weekdays") {
    const day = calendarFromKey(key).getDay();
    return day !== 0 && day !== 6;
  }
  if (freq === "weekly") return diff % 7 === 0;
  if (freq === "biweekly") return diff % 14 === 0;
  return event.date === key;
}

// A block on the calendar. Occurrences of a repeating event get the id "seriesId@date".
function calendarOccurrence(event, key) {
  if (!event.repeat?.freq) return { ...event, kind: "custom" };
  return { ...event, kind: "custom", id: `${event.id}@${key}`, seriesId: event.id, date: key };
}

function calendarSeriesFor(id) {
  const [seriesId, date] = String(id || "").split("@");
  const series = (state.calendarEvents || []).find((event) => event.id === seriesId);
  return series ? { series, date: date || null } : null;
}

// The stored event behind a calendar block. An occurrence of a repeating event is split
// off its series first, so moving or resizing it changes that one day only.
function calendarEditableEvent(id) {
  const found = calendarSeriesFor(id);
  if (!found) return null;
  const { series, date } = found;
  if (!date || !series.repeat?.freq) return series;
  series.exceptions = [...new Set([...(series.exceptions || []), date])];
  const single = { ...series, id: calendarUid(series.source), date, googleEventId: null };
  delete single.repeat;
  delete single.exceptions;
  state.calendarEvents.push(single);
  return single;
}

// Save the given events to Google Calendar in the background when it is connected.
function calendarGoogleSync(...items) {
  if (!state.googleCalendarConnected || !googleCalendarTokenValid()) return;
  for (const item of items) {
    if (!item) continue;
    pushCalendarEventToGoogle(item)
      .then((synced) => {
        const current = state.calendarEvents.find((event) => event.id === item.id);
        if (current && current.googleEventId !== synced.googleEventId) {
          current.googleEventId = synced.googleEventId;
          saveCalendarEvents();
        }
      })
      .catch((error) => toast(`Saved here · Google sync failed: ${error.message}`));
  }
}

function calendarTermEndKey(term) {
  const m = String(term || "").match(/^(\d{4})-(\w+)$/);
  if (!m) return null;
  const known = CALENDAR_ACADEMIC_DATES.find((event) => event.date.startsWith(`${m[1]}-`)
    && event.title.toLowerCase() === `last day of ${m[2].toLowerCase()} classes`);
  if (known) return known.date;
  const start = calendarTermStartKey(term);
  if (!start) return null;
  return calendarDateKey(calendarAddDays(calendarFromKey(start), /summer/i.test(m[2]) ? 41 : 104));
}

function calendarAllEventsInRange(start, end, { ignoreQuery = false } = {}) {
  initializeCalendarState();
  const events = [];
  const last = calendarAddDays(end, -1);
  for (let cursor = new Date(start); cursor <= last; cursor = calendarAddDays(cursor, 1)) {
    const key = calendarDateKey(cursor);
    const dayNumber = cursor.getDay() === 0 ? 7 : cursor.getDay();
    if (calendarSourceVisible("courses")) {
      const courseStartKey = calendarTermStartKey(state.term);
      if (!courseStartKey || key >= courseStartKey) {
        for (const section of state.schedule) {
          if (section.start == null || !(section.days || []).includes(dayNumber)) continue;
          events.push({
            id: `course-${section.classId}-${key}`,
            kind: "course",
            source: "courses",
            title: `${section.code} · ${section.title}`,
            date: key,
            start: section.start,
            end: section.end || section.start + 60,
            allDay: false,
            location: cleanLocation(section.location) || "",
            notes: section.instructor || "",
            courseCode: section.code,
            sectionId: section.classId,
          });
        }
      }
    }
    for (const event of state.calendarEvents) {
      if (calendarSourceVisible(event.source) && calendarOccursOn(event, key)) {
        events.push(calendarOccurrence(event, key));
      }
    }
    if (calendarSourceVisible("google")) {
      for (const event of state.googleCalendarEvents || []) {
        if (event.date === key) events.push(event);
      }
    }
    if (calendarSourceVisible("holidays")) {
      events.push(...calendarHolidayEventsForYear(cursor.getFullYear()).filter((event) => event.date === key));
    }
    if (calendarSourceVisible("academic")) {
      events.push(...calendarAcademicEventsForYear(cursor.getFullYear()).filter((event) => event.date === key));
    }
  }
  const query = ignoreQuery ? "" : state.calendarQuery.trim().toLowerCase();
  return events
    .filter((event) => !query || `${event.title} ${event.location || ""} ${event.notes || ""}`.toLowerCase().includes(query))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.start ?? -1) - Number(b.start ?? -1) || a.title.localeCompare(b.title));
}

function calendarHasItemsOnDate(date) {
  const key = calendarDateKey(date);
  if (calendarSourceVisible("study") || calendarSourceVisible("tasks") || calendarSourceVisible("personal")) {
    if (state.calendarEvents?.some((event) => calendarSourceVisible(event.source) && calendarOccursOn(event, key))) return true;
  }
  if (calendarSourceVisible("academic") && calendarAcademicEventsForYear(date.getFullYear()).some((event) => event.date === key)) return true;
  if (calendarSourceVisible("holidays") && calendarHolidayEventsForYear(date.getFullYear()).some((event) => event.date === key)) return true;
  if (calendarSourceVisible("google") && (state.googleCalendarEvents || []).some((event) => event.date === key)) return true;
  const dayNumber = date.getDay() === 0 ? 7 : date.getDay();
  return calendarSourceVisible("courses") && state.schedule.some((section) => section.start != null && (section.days || []).includes(dayNumber));
}

function calendarTimeInput(minutes) {
  return `${pad2(Math.floor(minutes / 60) % 24)}:${pad2(minutes % 60)}`;
}

function calendarTimeFromInput(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function calendarTimeText(minutes) {
  if (minutes == null) return "All day";
  if (state.calendarTimeFormat === "24h") return calendarTimeInput(minutes);
  return timeLabel(minutes);
}

function calendarEventTime(event) {
  if (event.allDay) return "All day";
  return `${calendarTimeText(event.start)} – ${calendarTimeText(event.end)}`;
}

function layoutCalendarEvents(events) {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end);
  const positioned = [];
  let group = [];
  let groupEnd = -1;
  const flush = () => {
    if (!group.length) return;
    const laneEnds = [];
    for (const event of group) {
      let lane = laneEnds.findIndex((end) => end <= event.start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = event.end;
      event._lane = lane;
    }
    for (const event of group) {
      event._lanes = Math.max(1, laneEnds.length);
      positioned.push(event);
    }
    group = [];
    groupEnd = -1;
  };
  for (const event of sorted) {
    if (!group.length || event.start < groupEnd) {
      group.push(event);
      groupEnd = Math.max(groupEnd, event.end);
    } else {
      flush();
      group.push(event);
      groupEnd = event.end;
    }
  }
  flush();
  return positioned;
}

function calendarEventClassName(event, conflicts) {
  const color = calendarEventColor(event);
  const classes = ["calendar-event"];
  if (event.kind === "custom") classes.push("draggable");
  if (event.end - event.start <= 45) classes.push("compact");
  if (event.source === "personal") classes.push("solid");
  if (event.kind === "course" && conflicts.some(([a, b]) => a.classId === event.sectionId || b.classId === event.sectionId)) classes.push("conflict");
  return { className: classes.join(" "), color };
}

function calendarEventMarkup(event, conflicts) {
  const visibleStart = Math.max(event.start, CALENDAR_START_MINUTES);
  const visibleEnd = Math.min(event.end, CALENDAR_END_MINUTES);
  const visibleMinutes = CALENDAR_END_MINUTES - CALENDAR_START_MINUTES;
  const top = ((visibleStart - CALENDAR_START_MINUTES) / visibleMinutes) * 100;
  const height = ((visibleEnd - visibleStart) / visibleMinutes) * 100;
  const laneCount = event._lanes || 1;
  const lane = event._lane || 0;
  const left = laneCount === 1 ? 2 : 1 + lane * (98 / laneCount);
  const width = laneCount === 1 ? "calc(100% - 4px)" : `calc(${98 / laneCount}% - 2px)`;
  const { className, color } = calendarEventClassName(event, conflicts);
  return `<button type="button" class="${className}" style="top:${top.toFixed(4)}%;height:max(22px,${height.toFixed(4)}%);left:${left}%;width:${width};--event-color:${color}" title="${esc(event.title)}&#10;${esc(calendarEventTime(event))}&#10;${esc(event.location || "")}" data-calendar-event="${esc(event.id)}" ${event.kind === "custom" ? 'draggable="true"' : ""}>
    ${(() => {
      // Courses read as code, then title; other events as their title.
      const [head, ...rest] = event.kind === "course" ? String(event.title).split(" · ") : [event.title];
      const sub = rest.join(" · ");
      return `<b>${event.repeat?.freq ? '<i class="calendar-event-repeat" aria-label="Repeats">↻</i>' : ""}${esc(head)}</b>${sub ? `<span class="calendar-event-sub">${esc(sub)}</span>` : ""}<span class="calendar-event-meta">${esc(calendarEventTime(event))}</span>${event.location ? `<span class="calendar-event-meta calendar-event-place">${esc(event.location)}</span>` : ""}`;
    })()}
    ${event.kind === "custom" ? '<i class="calendar-event-resize" data-calendar-resize title="Drag to change the end time"></i>' : ""}
  </button>`;
}

function addSectionsToSchedule(code, sectionId = "") {
  const sections = state.courses.filter((c) => profileAllowsCourse(c.code) && normCode(c.code) === normCode(code));
  if (!sections.length) {
    toast("This course is outside your current undergraduate/graduate course range.");
    return;
  }
  const pick = sections.filter((s) => s.start != null && s.days && s.days.length);
  const chosen = sections.find((s) => s.classId === sectionId) || pick[0] || sections[0];
  if (!chosen) return;
  return commitScheduleSection(chosen);
}

function commitScheduleSection(chosen) {
  if (state.schedule.some((s) => s.classId === chosen.classId)) {
    toast("This section is already in your schedule.");
    window.dispatchEvent(new CustomEvent("antivergil-schedule-added"));
    return { alreadyScheduled: true, course: chosen };
  }
  state.schedule.push(chosen);
  window.dispatchEvent(new CustomEvent("antivergil-schedule-added"));
  toast(persistProfileSchedule() ? `Added to schedule: ${chosen.code}` : "Added for this session. Profile storage is unavailable.");
  renderCalendar();
  refreshMapPins();
  return { added: true, course: chosen };
}

function removeFromSchedule(classId) {
  const removed = state.schedule.find((section) => section.classId === classId);
  state.schedule = state.schedule.filter((s) => s.classId !== classId);
  renderCalendar();
  refreshMapPins();
  if (removed) toast(persistProfileSchedule() ? `${removed.code} removed from calendar.` : "Removed for this session. Profile storage is unavailable.");
}

// Warp the printed face and its perforated edge together. The roller grips
// the leading edge while the free corners bend towards the viewer.
function curlValidatorPaper(paper) {
  const field = document.createElement("canvas");
  field.width = 96;
  field.height = 48;
  const ctx = field.getContext("2d");
  const pixels = ctx.createImageData(field.width, field.height);
  for (let row = 0; row < field.height; row++) {
    const free = (row / (field.height - 1)) ** 1.6;
    for (let col = 0; col < field.width; col++) {
      const x = col / (field.width - 1);
      const bend = free * ((2*x - 1) ** 2 * .68 + x ** 3 * .3);
      const p = (row * field.width + col) * 4;
      pixels.data[p] = 128 + (2*x - 1) * bend * 23;
      pixels.data[p+1] = 128 + bend * 125;
      pixels.data[p+3] = 255;
    }
  }
  ctx.putImageData(pixels,0,0);
  const ns = "http://www.w3.org/2000/svg";
  const defs = document.createElementNS(ns,"svg");
  defs.setAttribute("width","0");
  defs.setAttribute("height","0");
  defs.style.position = "absolute";
  defs.innerHTML = '<defs><filter id="validator-curl" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage preserveAspectRatio="none" result="bend"/><feDisplacementMap in="SourceGraphic" in2="bend" scale="32" xChannelSelector="R" yChannelSelector="G"><animate attributeName="scale" from="0" to="32" dur=".48s" fill="freeze" begin="indefinite"/></feDisplacementMap></filter></defs>';
  defs.querySelector("feImage").setAttribute("href",field.toDataURL());
  paper.parentElement.append(defs);
  paper.classList.add("roller-curled");
  defs.querySelector("animate").beginElement();
}

function renderCreditDisplay(total) {
  const value = String(total);
  const display = $("#validator-credits");
  if (display.dataset.value === value) return;
  display.dataset.value = value;
  const masks = [119,36,93,109,46,107,123,37,127,111];
  // Seven beveled electrodes, ordered top, upper left/right, middle,
  // lower left/right, bottom. Unpowered electrodes remain faintly visible.
  const shapes = ["4,2 17,2 19,4 16,6 5,6 2,4","2,5 5,8 5,16 3,19 1,17 1,7",
    "19,5 20,7 20,17 18,19 16,16 16,8","5,18 16,18 19,20 16,22 5,22 2,20",
    "3,21 5,24 5,32 2,35 1,33 1,24","18,21 20,24 20,33 19,35 16,32 16,24",
    "5,34 16,34 19,36 17,38 4,38 2,36"];
  let x = 0;
  const glyphs = Array.from(value, char => {
    if (char === ".") { x += 6; return `<circle cx="${x-4}" cy="36" r="2"/>`; }
    const segments = shapes.map((points, i) =>
      `<polygon points="${points}" opacity="${masks[Number(char)] & (1 << i) ? 1 : .055}"/>`
    ).join("");
    const glyph = `<g transform="translate(${x} 0)">${segments}</g>`;
    x += 24;
    return glyph;
  }).join("");
  display.innerHTML = `<svg role="img" aria-label="${value} credits" viewBox="0 0 ${x} 40">${glyphs}</svg>`;
}

function setupCourseValidator() {
  const drawer = $("#course-validator");
  const slot = $("#validator-slot");
  if (!drawer || drawer.dataset.ready) return;
  drawer.dataset.ready = "true";
    document.body.classList.remove("validator-open");
  const validatorViews = new Set(["browse", "search"]);
  const setOpen = (open) => {
    if (open && !validatorViews.has(document.body.dataset.view)) return;
    document.body.classList.toggle("validator-open", open);
  };
  const paint = () => {
    const credits = state.schedule.reduce((sum, section) => sum + (parseFloat(section.credits ?? section.credit ?? section.minPoints ?? section.points) || 0), 0);
    renderCreditDisplay(credits);
    $("#validator-count").textContent = String(state.schedule.length);
    const tray = $("#validator-tickets");
    tray.inert = true;
    tray.innerHTML = state.schedule.slice(-3).map(section => cardHTML(sectionToCard(section))).join("");
  };
  $("#validator-tickets")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-validator-remove]");
    if (button) removeFromSchedule(button.dataset.validatorRemove);
  });
  window.addEventListener("antivergil-schedule-added", paint);
  const board = $("#view-browse");
  const list = $("#course-list");
  const header = $(".topbar");
  const activeCanvas = () => document.body.dataset.view === "search"
    ? { board: $("#view-search"), list: $("#search-results") }
    : { board, list };
  function positionValidator() {
    if (!validatorViews.has(document.body.dataset.view)) return;
    const active = activeCanvas();
    if (!active.list?.firstElementChild || !active.board) return;
    const viewport = window.visualViewport;
    const top = Math.max(viewport?.offsetTop || 0, header.getBoundingClientRect().bottom);
    const bottom = (viewport?.offsetTop || 0) + (viewport?.height || innerHeight);
    const left = viewport?.offsetLeft || 0;
    const width = viewport?.width || innerWidth;
    const gutter = Math.min(28, width * .025);
    drawer.style.setProperty("--case-center", (top + bottom) / 2 + "px");
    drawer.style.setProperty("--case-room", Math.max(1, bottom - top - 2 * gutter) + "px");
    drawer.style.setProperty("--case-left", left + gutter + "px");
    drawer.style.setProperty("--case-limit", width - 2 * gutter + "px");
    const scale = parseFloat(getComputedStyle(active.list).getPropertyValue("--ticket-scale")) || 1;
    drawer.style.setProperty("--feed-width", 394 * scale + "px");
    const transform = getComputedStyle(active.board).transform;
    const shift = transform === "none" ? 0 : new DOMMatrix(transform).m41;
    const origin = active.list.getBoundingClientRect().left - shift;
    active.board.style.setProperty("--reveal-distance", Math.max(0, drawer.getBoundingClientRect().right + gutter - origin) + "px");
  }
  const layoutObserver = new ResizeObserver(positionValidator);
  layoutObserver.observe(header);
  layoutObserver.observe(list);
  layoutObserver.observe($("#search-results"));
  window.addEventListener("resize", positionValidator);
  window.visualViewport?.addEventListener("resize", positionValidator);
  window.visualViewport?.addEventListener("scroll", positionValidator);
  window.addEventListener("antivergil-ticket-grab", () => {
    if (!validatorViews.has(document.body.dataset.view)) return;
    positionValidator();
    paint();
    setOpen(true);
  });
  window.addEventListener("antivergil-ticket-release", () => { if (!drawer.dataset.feeding) setOpen(false); });
  window.addEventListener("antivergil-ticket-drop", async event => {
    const { x, y, code, section, paper, finish, demo = false } = event.detail;
    if (!paper || drawer.dataset.feeding || !validatorViews.has(document.body.dataset.view)) return;
    const bounds = slot.getBoundingClientRect();
    const rect = paper.getBoundingClientRect();
    const pointerInside = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
    const leadingEdgeInside = Math.abs(rect.left + rect.width / 2 - bounds.left - bounds.width / 2) < bounds.width * .4
      && rect.top >= bounds.top - 12 && rect.top <= bounds.bottom + 12;
    const paperCoversSlot = rect.left < bounds.right && rect.right > bounds.left && rect.top <= bounds.top + bounds.height / 2 && rect.bottom >= bounds.top + bounds.height / 2;
    if (!pointerInside && !leadingEdgeInside && !paperCoversSlot) return;
    event.preventDefault();
    let demoTicket = null;
    drawer.dataset.feeding = "reading";
    const status = $("#validator-status-text");
    const throat = slot.querySelector(".feed-throat").getBoundingClientRect();
    const dx = throat.left + (throat.width - rect.width) / 2 - rect.left;
    const dy = throat.bottom - rect.top;
    const base = getComputedStyle(paper).transform;
    // Project the paper around the roller contact line. The part already
    // inside the machine is clipped in the paper's own coordinates.
    const depth = rect.width * 3;
    const frame = (fraction, pitch, approach = 1) => {
      const angle = pitch * Math.PI / 180;
      const pulled = rect.height * fraction;
      // The rollers pull along the tilted sheet. At 90 degrees this
      // displacement points entirely into the housing (negative Z).
      const y = -pulled * Math.cos(angle);
      const z = -pulled * Math.sin(angle);
      return {
        transform: `translate(${dx * approach + rect.width / 2}px,${dy * approach}px)
          perspective(${depth}px) translate3d(0,${y}px,${z}px) rotateX(${pitch}deg)
          translateX(${-rect.width / 2}px) ${base}`,
        clipPath: `inset(${fraction * 100}% 0 0 0)`
      };
    };
    const intake = [
      frame(0, 0, 0),
      { ...frame(0, 19, .75), offset: .32 },
      { ...frame(.04, 55), offset: .66 },
      frame(.23, 74)
    ];
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const move = (frames, duration) => paper.animate(frames, {
      duration:ticketMotion.matches ? duration : 1, easing:"ease-in-out", fill:"forwards"
    }).finished;
    try {
      status.textContent = "";
      if (ticketMotion.matches) curlValidatorPaper(paper);
      await move(intake, 620);
      await wait(950);
      if (!validatorViews.has(document.body.dataset.view)) return;
      const before = state.schedule.length;
      drawer.dataset.transport = "internal";
      if (!demo) addSectionsToSchedule(code, section);
      // A demo feed files a copy of the ticket behind the glass, so the whole trip is shown.
      if (demo) {
        const source = [...document.querySelectorAll("#course-list .course-card, #search-results .course-card")]
          .find((card) => card.dataset.code === code && (card.dataset.section || "") === section);
        if (source) {
          demoTicket = source.cloneNode(true);
          demoTicket.className = "course-card";
          demoTicket.removeAttribute("style");
          demoTicket.querySelector(".course-pin")?.remove();
          $("#validator-tickets").append(demoTicket);
        }
      }
      const added = demo || state.schedule.length > before;
      if (!added) delete drawer.dataset.transport;
      drawer.dataset.feeding = added ? "accepted" : "returned";
      status.textContent = "";
      await move(added
        ? [frame(.23, 74), frame(.55, 80), frame(1, 88)]
        : [frame(.23, 74), frame(.04, 55), frame(0, 0)], 480);
      if (added) {
        await wait(ticketMotion.matches ? 160 : 0);
        $("#validator-tickets").lastElementChild?.classList.add("just-filed");
        delete drawer.dataset.transport;
      }
      await wait(demo ? 1900 : 1050);
      if (!added) {
        const offset = getComputedStyle(paper).translate.split(" ").map(parseFloat);
        setOpen(false);
        await move([frame(0,0),{transform:"translate(" + (-offset[0] || 0) + "px," + (-offset[1] || 0) + "px) " + base,clipPath:"inset(0)"}],760);
      }
    } finally {
      setOpen(false);
      finish();
      if (demoTicket) setTimeout(() => demoTicket.remove(), 900);
      delete drawer.dataset.transport;
      delete drawer.dataset.feeding;
      status.textContent = "";
    }
  });
  paint();
}

function conflicts() {
  const list = [];
  for (let i = 0; i < state.schedule.length; i++) {
    for (let j = i + 1; j < state.schedule.length; j++) {
      const a = state.schedule[i], b = state.schedule[j];
      if (a.start == null || b.start == null) continue;
      const overlapDay = (a.days || []).some((d) => (b.days || []).includes(d));
      const overlapTime = a.start < b.end && b.start < a.end;
      if (overlapDay && overlapTime) list.push([a, b]);
    }
  }
  return list;
}

function calendarPeriodBounds() {
  const selected = new Date(state.calendarSelected);
  if (state.calendarView === "day") {
    return { start: selected, end: calendarAddDays(selected, 1) };
  }
  if (state.calendarView === "month") {
    const start = new Date(selected.getFullYear(), selected.getMonth(), 1);
    return { start, end: new Date(selected.getFullYear(), selected.getMonth() + 1, 1) };
  }
  if (state.calendarView === "agenda") {
    return { start: selected, end: calendarAddDays(selected, 14) };
  }
  const start = calendarStartOfWeek(selected);
  return { start, end: calendarAddDays(start, 7) };
}

function calendarRangeTitle(start, end) {
  if (state.calendarView === "day") {
    return start.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }
  if (state.calendarView === "month") return calendarMonthLabel(start);
  if (state.calendarView === "agenda") return "Upcoming · 14 days";
  const last = calendarAddDays(end, -1);
  if (start.getMonth() === last.getMonth()) {
    return `${start.toLocaleDateString("en-US", { month: "long" })} ${start.getDate()}–${last.getDate()}, ${last.getFullYear()}`;
  }
  return `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${last.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

function renderCalendarChrome(start, end) {
  const today = new Date();
  const selectedIsToday = calendarSameDay(state.calendarSelected, today);
  $("#cal-range").textContent = calendarRangeTitle(start, end);
  const subrange = $("#cal-subrange");
  if (subrange) {
    subrange.textContent = `${selectedIsToday ? "Today · " : ""}${state.calendarSelected.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`;
  }
  $("#cal-time-format").textContent = state.calendarTimeFormat;

  $$("[data-calview]").forEach((button) => {
    const active = button.dataset.calview === state.calendarView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

function renderMiniCalendar() {
  initializeCalendarState();
  const month = state.calendarMiniMonth;
  const start = calendarStartOfWeek(new Date(month.getFullYear(), month.getMonth(), 1));
  const today = new Date();
  let days = "";
  for (let index = 0; index < 42; index += 1) {
    const date = calendarAddDays(start, index);
    const classes = ["mini-day"];
    if (date.getMonth() !== month.getMonth()) classes.push("outside");
    if (calendarSameDay(date, today)) classes.push("today");
    if (calendarSameDay(date, state.calendarSelected)) classes.push("selected");
    if (calendarHasItemsOnDate(date)) classes.push("has-event");
    days += `<button type="button" class="${classes.join(" ")}" data-calendar-date="${calendarDateKey(date)}" aria-label="${esc(date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))}">${date.getDate()}</button>`;
  }
  $("#mini-calendar").innerHTML = `
    <div class="mini-calendar-head">
      <span>${calendarMonthLabel(month)}</span>
      <div class="mini-calendar-nav">
        <button type="button" data-calendar-month="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
        <button type="button" data-calendar-month="1" aria-label="Next month"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
      </div>
    </div>
    <div class="mini-weekdays">${CALENDAR_WEEKDAYS_MINI.map((day) => `<span>${day}</span>`).join("")}</div>
    <div class="mini-days">${days}</div>`;
}

function renderCalendarSources() {
  // Holidays and the academic calendar always show; Google Calendar joins the list once connected.
  const listed = CALENDAR_SOURCES.filter((source) => source.group === "my"
    || (source.id === "google" && state.googleCalendarConnected));
  $("#cal-my-sources").innerHTML = listed.map((source) => `
    <label class="calendar-source-row" style="--source-color:${source.color}">
      <input type="checkbox" data-calendar-source="${source.id}" ${calendarSourceVisible(source.id) ? "checked" : ""} />
      <span class="calendar-source-check" aria-hidden="true"></span>
      <span>${esc(source.label)}</span>
    </label>`).join("") + googleCalendarLinkMarkup();
}

// Google Calendar is opt-in: a separate Google prompt, asked only when the user turns it on.
function googleCalendarLinkMarkup() {
  if (!authUser?.sub) return "";
  if (state.googleCalendarConnected) {
    const failed = state.googleCalendarError;
    return `<div class="calendar-google-link is-on${failed ? " is-error" : ""}">
      <span${failed ? ` title="${esc(failed)}"` : ""}>${failed ? "Couldn't load events" : "Synced"}</span>
      <button type="button" data-gcal-disconnect>Disconnect</button>
    </div>`;
  }
  return `<div class="calendar-google-link">
    <button type="button" data-gcal-connect ${googleCalendarConnecting ? "disabled" : ""}>${googleCalendarConnecting ? "Connecting…" : "Connect Google Calendar"}</button>
    <p>Shows your Google events here and adds your classes to your Google Calendar. <a href="/privacy/#google">How we use it</a></p>
  </div>`;
}

function renderCalendarInspector(events) {
  const now = new Date();
  const upcoming = events
    .filter((event) => {
      const date = calendarFromKey(event.date);
      if (event.allDay) return date >= new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return date > now || (calendarSameDay(date, now) && event.start >= now.getHours() * 60 + now.getMinutes());
    })
    .sort((a, b) => `${a.date}-${a.start ?? 0}`.localeCompare(`${b.date}-${b.start ?? 0}`));
  const next = upcoming[0] || events.slice().sort((a, b) => `${a.date}-${a.start ?? 0}`.localeCompare(`${b.date}-${b.start ?? 0}`))[0];
  if (next) {
    const source = calendarSourceFor(next.source);
    const eventColor = calendarEventColor(next);
    $("#calendar-focus").innerHTML = `
      <div class="calendar-focus-card" style="--event-color:${eventColor}">
        <div class="focus-kicker">Next up · ${esc(source.label)}</div>
        <h3>${esc(next.title)}</h3>
        <p>${esc(calendarFromKey(next.date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }))}${next.location ? ` · ${esc(next.location)}` : ""}</p>
        <div class="calendar-focus-time">${esc(calendarEventTime(next))}</div>
      </div>`;
  } else {
    $("#calendar-focus").innerHTML = `
      <div class="calendar-focus-card">
        <div class="focus-kicker">Open space</div>
        <h3>Your calendar is clear</h3>
        <p>Use Create or press N to add a block.</p>
      </div>`;
  }
  const timed = events.filter((event) => !event.allDay);
  const hours = timed.reduce((sum, event) => sum + Math.max(0, event.end - event.start), 0) / 60;
  const tasks = events.filter((event) => event.source === "tasks").length;
  const holidays = events.filter((event) => event.source === "holidays" || event.source === "academic").length;
  $("#calendar-insights").innerHTML = `
    <div class="calendar-insight"><span class="calendar-insight-icon">◷</span><div><span>Planned time</span><b>${hours.toFixed(hours % 1 ? 1 : 0)} hours</b></div><em>${timed.length} blocks</em></div>
    <div class="calendar-insight"><span class="calendar-insight-icon">✓</span><div><span>Tasks</span><b>${tasks} due</b></div><em>${tasks ? "review" : "clear"}</em></div>
    <div class="calendar-insight"><span class="calendar-insight-icon">i</span><div><span>Calendar notes</span><b>${holidays} dates</b></div><em>official</em></div>`;
  $("#calendar-course-count").textContent = String(state.schedule.length);
  $("#cal-list").innerHTML = state.schedule.length ? state.schedule.map((section) => `
    <div class="cal-row">
      <div class="cal-row-main">
        <div class="cr-main">${esc(section.code)}</div>
        <div class="cr-sub">${esc(formatMeeting(section))}</div>
      </div>
      <button type="button" data-remove-course="${esc(section.classId)}" title="Remove from calendar">×</button>
    </div>`).join("") : `<div class="cr-sub">No courses yet. Add one from Browse.</div>`;
  $("#cal-list").querySelectorAll("[data-remove-course]").forEach((button) => {
    button.addEventListener("click", () => removeFromSchedule(button.dataset.removeCourse));
  });
}

function renderTimeGridCalendar(days) {
  const rangeStart = days[0];
  const rangeEnd = calendarAddDays(days[days.length - 1], 1);
  const events = calendarAllEventsInRange(rangeStart, rangeEnd);
  const allDay = events.filter((event) => event.allDay);
  const conflictPairs = conflicts();
  const today = new Date();
  const head = `<div class="calendar-gutter"></div>${days.map((date) => {
    const dateEvents = allDay.filter((event) => event.date === calendarDateKey(date));
    const classes = ["calendar-day-head"];
    if (calendarSameDay(date, today)) classes.push("today");
    if (calendarSameDay(date, state.calendarSelected)) classes.push("selected");
    if (date.getDay() === 0 || date.getDay() === 6) classes.push("weekend");
    return `<button type="button" class="${classes.join(" ")}" data-calendar-date="${calendarDateKey(date)}">
      <small>${CALENDAR_WEEKDAYS[date.getDay()].slice(0, 3)}</small>
      <span class="calendar-day-number">${date.getDate()}</span>
    </button>`;
  }).join("")}`;
  const allDayRow = `<div class="calendar-all-day-label">ALL DAY</div>${days.map((date) => {
    const items = allDay.filter((event) => event.date === calendarDateKey(date));
    return `<div class="calendar-all-day-cell">${items.map((event) => {
      const color = calendarEventColor(event);
      return `<button type="button" class="calendar-all-day-event" style="--event-color:${color}" data-calendar-event="${esc(event.id)}">${esc(event.title)}</button>`;
    }).join("")}</div>`;
  }).join("")}`;
  const rail = Array.from({ length: CALENDAR_VISIBLE_HOURS + 1 }, (_, index) => {
    const hour = CALENDAR_START_HOUR + index;
    const edgeClass = hour === CALENDAR_START_HOUR ? " is-start" : hour === CALENDAR_END_HOUR ? " is-end" : "";
    return `<span class="calendar-hour-label${edgeClass}" style="top:${(index / CALENDAR_VISIBLE_HOURS * 100).toFixed(4)}%">${calendarTimeText(hour * 60)}</span>`;
  }).join("");
  const columns = days.map((date) => {
    const key = calendarDateKey(date);
    const timed = layoutCalendarEvents(events.filter((event) => event.date === key
      && !event.allDay
      && event.end > CALENDAR_START_MINUTES
      && event.start < CALENDAR_END_MINUTES));
    const isToday = calendarSameDay(date, today);
    const nowMinutes = today.getHours() * 60 + today.getMinutes();
    const showNow = nowMinutes >= CALENDAR_START_MINUTES && nowMinutes <= CALENDAR_END_MINUTES;
    const nowTop = (nowMinutes - CALENDAR_START_MINUTES) / (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES) * 100;
    return `<div class="calendar-day-column${date.getDay() === 0 || date.getDay() === 6 ? " weekend" : ""}${isToday ? " is-today" : ""}" data-calendar-drop-date="${key}">
      ${timed.map((event) => calendarEventMarkup(event, conflictPairs)).join("")}
      ${isToday && showNow ? `<div class="calendar-now-line" style="top:${nowTop.toFixed(4)}%"><span class="calendar-now-label">${calendarTimeText(nowMinutes)}</span></div>` : ""}
    </div>`;
  }).join("");
  $("#calendar").innerHTML = `
    <div class="calendar-week-shell">
      <div class="calendar-week-head">${head}</div>
      <div class="calendar-all-day-row">${allDayRow}</div>
      <div class="calendar-week-scroll" id="calendar-week-scroll">
        <div class="calendar-week-body"><div class="calendar-hour-rail">${rail}</div>${columns}</div>
      </div>
    </div>`;
  requestAnimationFrame(() => {
    const scroll = $("#calendar-week-scroll");
    if (!scroll) return;
    // Open on the working day: half an hour before the earliest event shown, and no later than 7:30.
    const earliest = events.reduce((min, event) => (event.allDay ? min : Math.min(min, event.start)), 8 * 60);
    const focus = Math.max(0, Math.min(earliest, 8 * 60) - 30);
    const body = scroll.querySelector(".calendar-week-body");
    scroll.scrollTop = (focus / (24 * 60)) * (body?.scrollHeight || scroll.scrollHeight);
  });
  return events;
}

function renderMonthCalendar() {
  const monthStart = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
  const gridStart = calendarStartOfWeek(monthStart);
  const gridEnd = calendarAddDays(gridStart, 42);
  const events = calendarAllEventsInRange(gridStart, gridEnd);
  const today = new Date();
  const weekdayHead = CALENDAR_WEEKDAYS.map((day) => `<span>${day.slice(0, 3)}</span>`).join("");
  let cells = "";
  for (let index = 0; index < 42; index += 1) {
    const date = calendarAddDays(gridStart, index);
    const key = calendarDateKey(date);
    const dayEvents = events.filter((event) => event.date === key);
    const classes = ["calendar-month-day"];
    if (date.getMonth() !== monthStart.getMonth()) classes.push("outside");
    if (calendarSameDay(date, today)) classes.push("today");
    cells += `<div class="${classes.join(" ")}" data-calendar-date="${key}">
      <span class="calendar-month-date">${date.getDate()}</span>
      ${dayEvents.slice(0, 3).map((event) => {
        const color = calendarEventColor(event);
        return `<button type="button" class="calendar-month-event" style="--event-color:${color}" data-calendar-event="${esc(event.id)}"><span>${esc(event.title)}</span></button>`;
      }).join("")}
      ${dayEvents.length > 3 ? `<button type="button" class="calendar-month-more" data-calendar-date="${key}">+${dayEvents.length - 3} more</button>` : ""}
    </div>`;
  }
  $("#calendar").innerHTML = `<div class="calendar-month-shell"><div class="calendar-month-weekdays">${weekdayHead}</div><div class="calendar-month-grid">${cells}</div></div>`;
  return events;
}

function renderAgendaCalendar() {
  const start = new Date(state.calendarSelected);
  const end = calendarAddDays(start, 14);
  const events = calendarAllEventsInRange(start, end);
  const grouped = new Map();
  for (const event of events) {
    if (!grouped.has(event.date)) grouped.set(event.date, []);
    grouped.get(event.date).push(event);
  }
  const body = Array.from(grouped.entries()).map(([key, items]) => {
    const date = calendarFromKey(key);
    return `<section class="calendar-agenda-day">
      <div class="calendar-agenda-date">${esc(date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase())}<b>${date.getDate()}</b>${esc(date.toLocaleDateString("en-US", { month: "short" }))}</div>
      <div class="calendar-agenda-events">${items.map((event) => {
        const source = calendarSourceFor(event.source);
        const color = calendarEventColor(event);
        return `<button type="button" class="calendar-agenda-event" style="--event-color:${color}" data-calendar-event="${esc(event.id)}">
          <time>${esc(calendarEventTime(event))}</time><b>${esc(event.title)}</b><small>${esc(source.label)}</small>
        </button>`;
      }).join("")}</div>
    </section>`;
  }).join("");
  $("#calendar").innerHTML = `<div class="calendar-agenda-shell">${body || `<div class="calendar-agenda-empty">No events in the next 14 days.</div>`}</div>`;
  return events;
}

function renderCalendar() {
  initializeCalendarState();
  const { start, end } = calendarPeriodBounds();
  renderCalendarChrome(start, end);
  renderMiniCalendar();
  renderCalendarSources();
  let events = [];
  if (state.calendarView === "month") {
    events = renderMonthCalendar();
  } else if (state.calendarView === "agenda") {
    events = renderAgendaCalendar();
  } else {
    const days = [];
    const count = state.calendarView === "day" ? 1 : 7;
    for (let index = 0; index < count; index += 1) days.push(calendarAddDays(start, index));
    events = renderTimeGridCalendar(days);
  }
  state.calendarRenderedEvents = events;
  queueGoogleCourseSync();
  renderCalendarWeekOverview();
  renderCalendarReminders();
  const conflictPairs = conflicts();
  const cbox = $("#cal-conflicts");
  if (conflictPairs.length) {
    cbox.hidden = false;
    cbox.innerHTML = `Time conflict · ${conflictPairs.map(([a, b]) => `${esc(a.code)} / ${esc(b.code)}`).join(" · ")}`;
  } else {
    cbox.hidden = true;
  }
}

function calendarHoursText(minutes) {
  const hours = minutes / 60;
  return `${Number(hours.toFixed(1))}h`;
}

// The selected week at a glance: hours by kind, the busiest day and the longest free block.
function renderCalendarWeekOverview() {
  const host = $("#cal-week-overview");
  if (!host) return;
  const weekStart = calendarStartOfWeek(state.calendarSelected);
  const events = calendarAllEventsInRange(weekStart, calendarAddDays(weekStart, 7), { ignoreQuery: true })
    .filter((event) => !event.allDay && event.end > event.start);
  const kindOf = (event) => event.kind === "course" ? "class" : event.source === "study" ? "study" : "other";
  const totals = { class: 0, study: 0, other: 0 };
  const todayKey = calendarDateKey(new Date());
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = calendarAddDays(weekStart, index);
    return { date, key: calendarDateKey(date), class: 0, study: 0, other: 0, busy: [] };
  });
  for (const event of events) {
    const day = days.find((item) => item.key === event.date);
    if (!day) continue;
    const minutes = event.end - event.start;
    day[kindOf(event)] += minutes;
    totals[kindOf(event)] += minutes;
    day.busy.push([event.start, event.end]);
  }
  const dayStart = 9 * 60;
  const dayEnd = 21 * 60;
  let freeBlock = null;
  for (const day of days) {
    day.total = day.class + day.study + day.other;
    const weekday = day.date.getDay();
    if (weekday === 0 || weekday === 6 || day.key < todayKey) continue;
    let cursor = dayStart;
    const gaps = [];
    for (const [start, end] of day.busy.sort((a, b) => a[0] - b[0])) {
      if (start > cursor) gaps.push([cursor, Math.min(start, dayEnd)]);
      cursor = Math.max(cursor, end);
    }
    if (cursor < dayEnd) gaps.push([cursor, dayEnd]);
    for (const [start, end] of gaps) {
      if (end - start > 0 && (!freeBlock || end - start > freeBlock.end - freeBlock.start)) freeBlock = { day, start, end };
    }
  }
  const total = totals.class + totals.study + totals.other;
  const busiest = days.reduce((best, day) => (day.total > (best?.total || 0) ? day : best), null);
  const scale = Math.max(4 * 60, ...days.map((day) => day.total));
  const kinds = [
    ["class", "Classes", calendarSourceFor("courses").color],
    ["study", "Study", calendarSourceFor("study").color],
    ["other", "Other", calendarSourceFor("personal").color],
  ];
  const weekdayName = (date) => date.toLocaleDateString("en-US", { weekday: "short" });
  host.innerHTML = `
    <div class="calendar-source-heading cal-overview-head"><span>${weekStart.getTime() === calendarStartOfWeek(new Date()).getTime() ? "This week" : `Week of ${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}</span><b title="${esc(kinds.map(([key, label]) => `${label} ${calendarHoursText(totals[key])}`).join(" · "))}">${calendarHoursText(total)}</b></div>
    <div class="cal-overview-bars" role="list">${days.map((day) => `
      <button type="button" role="listitem" class="cal-overview-day${day === busiest ? " is-busiest" : ""}${day.key === todayKey ? " is-today" : ""}${calendarSameDay(day.date, state.calendarSelected) ? " is-selected" : ""}" data-calendar-date="${day.key}" title="${esc(`${weekdayName(day.date)} · ${calendarHoursText(day.total)}`)}">
        <span class="cal-overview-stack">${kinds.map(([key, , color]) => day[key] ? `<i style="height:${(day[key] / scale * 100).toFixed(2)}%;background:${color}"></i>` : "").join("")}</span>
        <small>${CALENDAR_WEEKDAYS_MINI[day.date.getDay()]}</small>
      </button>`).join("")}</div>
    <div class="cal-overview-rows">
      <div><span>Busiest</span><b>${busiest ? `${weekdayName(busiest.date)} · ${calendarHoursText(busiest.total)}` : "—"}</b></div>
      <div><span>Most free</span><b>${freeBlock ? `${weekdayName(freeBlock.day.date)} ${calendarTimeText(freeBlock.start)}–${calendarTimeText(freeBlock.end)}` : "—"}</b></div>
    </div>`;
}

function calendarNotificationState() {
  return "Notification" in window ? Notification.permission : "unsupported";
}

function calendarClassReminder() {
  try { return localStorage.getItem(CALENDAR_CLASS_REMINDER_KEY) ?? ""; } catch { return ""; }
}

function renderCalendarReminders() {
  const host = $("#cal-reminders");
  if (!host) return;
  const permission = calendarNotificationState();
  const lead = calendarClassReminder();
  const hint = {
    granted: "Shown as desktop notifications.",
    denied: "Notifications are blocked for this site, so reminders appear in the page while it is open.",
    unsupported: "Reminders appear in the page while it is open.",
  }[permission] || "";
  const short = { "": "Off", "0": "At start", "60": "1 hr" };
  const choices = CALENDAR_REMINDER_OPTIONS.filter(([value]) => value !== "1440").map(([value]) => [value, short[value] || `${value} min`]);
  const current = choices.find(([value]) => value === lead)?.[1] || "Off";
  // An in-page menu that opens upward: the native list was cut off at the bottom of the window.
  host.innerHTML = `
    <div class="calendar-reminder-row" title="${esc(hint)}"><span id="calendar-reminder-label">Class reminder</span>
      <button type="button" class="calendar-reminder-pick" data-calendar-reminder-toggle aria-haspopup="listbox" aria-expanded="false" aria-labelledby="calendar-reminder-label calendar-reminder-current"><span id="calendar-reminder-current">${esc(current)}</span></button>
      <div class="calendar-reminder-menu" role="listbox" aria-labelledby="calendar-reminder-label" hidden>
        ${choices.map(([value, label]) => `<button type="button" role="option" data-calendar-reminder-value="${value}" aria-selected="${value === lead}">${esc(label)}</button>`).join("")}
      </div>
    </div>
    ${permission === "default" ? `<button type="button" class="calendar-reminder-allow" data-calendar-enable-notifications>Allow desktop alerts</button>` : ""}`;
}

function calendarReminderTargets(now) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const classLead = calendarClassReminder();
  const targets = [];
  for (const event of calendarAllEventsInRange(today, calendarAddDays(today, 2), { ignoreQuery: true })) {
    const lead = event.kind === "course" ? classLead : event.kind === "custom" ? event.reminder : null;
    if (lead == null || lead === "") continue;
    const startAt = calendarFromKey(event.date);
    const minutes = event.allDay ? 9 * 60 : event.start;
    startAt.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    targets.push({ event, lead: Number(lead), startAt: startAt.getTime(), fireAt: startAt.getTime() - Number(lead) * 60000 });
  }
  return targets;
}

function showCalendarReminder({ event, startAt }, tag) {
  const left = Math.round((startAt - Date.now()) / 60000);
  const when = left <= 0 ? "Starting now" : left < 60 ? `In ${left} min` : left < 24 * 60 ? `In ${Math.round(left / 60)} h` : "Tomorrow";
  const body = `${when} · ${calendarEventTime(event)}${event.location ? ` · ${event.location}` : ""}`;
  if (calendarNotificationState() === "granted") {
    try {
      const notice = new Notification(event.title, { body, tag });
      notice.onclick = () => {
        window.focus();
        notice.close();
      };
      return;
    } catch {}
  }
  toast(`${event.title} · ${body}`);
}

function checkCalendarReminders() {
  const now = Date.now();
  let fired = {};
  try { fired = JSON.parse(localStorage.getItem(CALENDAR_REMINDERS_FIRED_KEY) || "{}") || {}; } catch {}
  let changed = false;
  for (const target of calendarReminderTargets(now)) {
    const key = `${target.event.id}:${target.lead}`;
    if (fired[key] || now < target.fireAt || now > target.startAt + 5 * 60000) continue;
    fired[key] = now;
    changed = true;
    showCalendarReminder(target, key);
  }
  for (const [key, at] of Object.entries(fired)) {
    if (now - at > 3 * 86400000) {
      delete fired[key];
      changed = true;
    }
  }
  if (changed) {
    try { localStorage.setItem(CALENDAR_REMINDERS_FIRED_KEY, JSON.stringify(fired)); } catch {}
  }
  // Renew the Google access token before it runs out.
  if (state.googleCalendarConnected && googleCalendarTokenExpiresAt - now < 5 * 60000) ensureGoogleCalendarAccess({ force: true });
  // Keep Google Calendar fresh while the calendar is open.
  if (document.body.dataset.view === "calendar" && !document.hidden && googleCalendarTokenValid()
    && !state.googleCalendarLoading && now - (state.googleCalendarSyncedAt || 0) > 5 * 60000) {
    syncGoogleCalendar();
  }
}

let calendarReminderTimer = 0;
function startCalendarReminders() {
  if (calendarReminderTimer) return;
  checkCalendarReminders();
  calendarReminderTimer = setInterval(checkCalendarReminders, 30000);
}

function openCalendarReadonlyEvent(event) {
  const source = calendarSourceFor(event.source);
  $("#modal-body").innerHTML = `
    <div class="calendar-event-form">
      <div class="form-head">
        <div><div class="form-kicker" style="color:${source.color}">${esc(source.label)}</div><h2>${esc(event.title)}</h2></div>
      </div>
      <div class="calendar-form-grid">
        <div><b>Date</b><br>${esc(calendarFromKey(event.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div>
        <div><b>Time</b><br>${esc(calendarEventTime(event))}</div>
        <div class="wide"><b>Location</b><br>${esc(event.location || "—")}</div>
        <div class="wide"><b>Notes</b><br>${esc(event.notes || "—")}</div>
      </div>
      <div class="form-actions">
        ${event.kind === "google" && event.htmlLink ? `<a class="btn ghost form-delete" href="${esc(event.htmlLink)}" target="_blank" rel="noopener">Open in Google Calendar</a>` : ""}
        <button class="btn ghost" type="button" data-close-calendar-modal>Close</button>
      </div>
    </div>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
}

function openCalendarCourseEvent(event) {
  const section = state.schedule.find((item) => item.classId === event.sectionId);
  const eventColor = calendarEventColor(event);
  const dateLabel = calendarFromKey(event.date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  $("#modal-body").innerHTML = `
    <div class="calendar-event-form calendar-course-event-modal">
      <div class="form-head">
        <div>
          <div class="form-kicker" style="color:${eventColor}">Course on your calendar</div>
          <h2>${esc(event.courseCode || section?.code || "Course")}</h2>
        </div>
      </div>
      <div class="calendar-course-event-grid">
        <div class="wide"><b>${esc(section?.title || event.title.split("·").slice(1).join("·").trim() || "Course")}</b></div>
        <div><span>Date</span><strong>${esc(dateLabel)}</strong></div>
        <div><span>Time</span><strong>${esc(calendarEventTime(event))}</strong></div>
        <div><span>Section</span><strong>${esc(section ? sectionLabel(section) : "—")}</strong></div>
        <div><span>Instructor</span><strong>${esc(section?.instructor || event.notes || "TBA")}</strong></div>
        <div><span>Location</span><strong>${esc(event.location || "Location TBA")}</strong></div>
        <div><span>Credits</span><strong>${esc(section?.pointsLabel || section?.points || "—")}</strong></div>
      </div>
      <div class="form-actions">
        <button class="btn ghost calendar-remove-course-btn" type="button" data-remove-calendar-course>
          <span aria-hidden="true">×</span>
          Remove from calendar
        </button>
        <button class="btn ghost" type="button" data-close-calendar-modal>Close</button>
        <button class="btn primary" type="button" data-open-calendar-course>Open course</button>
      </div>
    </div>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  $("#modal-body [data-close-calendar-modal]")?.addEventListener("click", closeModal);
  $("#modal-body [data-open-calendar-course]")?.addEventListener("click", () => {
    openCourse(event.courseCode, event.sectionId);
  });
  $("#modal-body [data-remove-calendar-course]")?.addEventListener("click", () => {
    removeFromSchedule(event.sectionId);
    closeModal();
  });
}

function openCalendarComposer({ event = null, date = null, start = 9 * 60, end = null, source = "study" } = {}) {
  const editing = event?.kind === "custom" ? event : null;
  const occurrence = editing?.seriesId ? editing.date : "";
  const eventDate = editing?.date ? calendarFromKey(editing.date) : (date ? calendarFromKey(date) : new Date(state.calendarSelected));
  const eventStart = editing?.start ?? start;
  const eventEnd = editing?.end ?? end ?? Math.min(24 * 60, eventStart + 60);
  const repeatFreq = editing?.repeat?.freq || "";
  const reminderValue = editing?.reminder == null ? "" : String(editing.reminder);
  const eventSource = editing?.source || (source === "task" ? "tasks" : source);
  const isAllDay = Boolean(editing?.allDay);
  const sources = CALENDAR_SOURCES.filter((item) => ["study", "tasks", "personal"].includes(item.id));
  $("#modal-body").innerHTML = `
    <form class="calendar-event-form" id="calendar-event-form" aria-label="${editing ? "Edit event" : "Create event"}">
      <input type="hidden" name="eventId" value="${esc(editing?.seriesId || editing?.id || "")}" />
      <input type="hidden" name="occurrence" value="${esc(occurrence)}" />
      <label>Title<input name="title" maxlength="80" required value="${esc(editing?.title || "")}" placeholder="e.g. Review problem set" autofocus /></label>
      <div class="calendar-form-grid">
        <label>Calendar<select name="source">${sources.map((item) => `<option value="${item.id}" ${item.id === eventSource ? "selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label>
        <label>Date<input name="date" type="date" required value="${calendarDateKey(eventDate)}" /></label>
        <label class="wide calendar-all-day-toggle">
          <input name="allDay" type="checkbox" ${isAllDay ? "checked" : ""} />
          <span class="calendar-toggle-track" aria-hidden="true"><i></i></span>
          <span class="calendar-toggle-copy"><b>All-day event</b><small>Show at the top of the calendar</small></span>
        </label>
        <div class="calendar-form-grid wide calendar-time-fields" ${isAllDay ? "hidden" : ""}>
          <label>Start<input name="start" type="time" value="${calendarTimeInput(eventStart)}" /></label>
          <label>End<input name="end" type="time" value="${calendarTimeInput(eventEnd)}" /></label>
        </div>
        <label>Repeat<select name="repeat">${CALENDAR_REPEAT_OPTIONS.map(([value, label]) => `<option value="${value}" ${value === repeatFreq ? "selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label class="calendar-repeat-until" ${repeatFreq ? "" : "hidden"}>Ends on<input name="repeatUntil" type="date" value="${esc(editing?.repeat?.until || "")}" /></label>
        <label class="${repeatFreq ? "wide" : ""} calendar-reminder-field">Reminder<select name="reminder">${CALENDAR_REMINDER_OPTIONS.map(([value, label]) => `<option value="${value}" ${value === reminderValue ? "selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label class="wide">Location<input name="location" maxlength="90" value="${esc(editing?.location || "")}" placeholder="Butler Library, Mudd 315…" /></label>
        <label class="wide">Notes<textarea name="notes" maxlength="500" placeholder="Agenda, preparation, links…">${esc(editing?.notes || "")}</textarea></label>
      </div>
      ${occurrence ? `<fieldset class="calendar-series-scope">
        <legend>This is a repeating event. Apply changes to</legend>
        <label><input type="radio" name="scope" value="one" checked /><span>Only this event</span></label>
        <label><input type="radio" name="scope" value="all" /><span>All events in the series</span></label>
      </fieldset>` : ""}
      <div class="form-actions">
        ${editing ? `<button class="btn ghost form-delete" type="button" data-delete-calendar-event="${esc(editing.seriesId || editing.id)}">Delete</button>` : ""}
        <button class="btn ghost" type="button" data-close-calendar-modal>Cancel</button>
        <button class="btn primary" type="submit">${editing ? "Save changes" : "Create event"}</button>
      </div>
    </form>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  const form = $("#calendar-event-form");
  const allDayInput = form.elements.allDay;
  const timeFields = form.querySelector(".calendar-time-fields");
  allDayInput.addEventListener("change", () => { timeFields.hidden = allDayInput.checked; });
  const repeatInput = form.elements.repeat;
  const untilField = form.querySelector(".calendar-repeat-until");
  const reminderField = form.querySelector(".calendar-reminder-field");
  const scopeInputs = [...form.querySelectorAll("input[name='scope']")];
  const syncRepeatFields = () => {
    const onlyThis = scopeInputs.some((input) => input.checked && input.value === "one");
    repeatInput.disabled = onlyThis;
    untilField.hidden = onlyThis || !repeatInput.value;
    reminderField.classList.toggle("wide", !untilField.hidden);
  };
  repeatInput.addEventListener("change", syncRepeatFields);
  scopeInputs.forEach((input) => input.addEventListener("change", syncRepeatFields));
  syncRepeatFields();
  form.querySelector("[data-close-calendar-modal]")?.addEventListener("click", closeModal);
  form.querySelector("[data-delete-calendar-event]")?.addEventListener("click", async (clickEvent) => {
    const eventId = clickEvent.currentTarget.dataset.deleteCalendarEvent;
    const original = state.calendarEvents.find((item) => item.id === eventId);
    if (occurrence && original?.repeat?.freq && form.querySelector("input[name='scope']:checked")?.value === "one") {
      original.exceptions = [...new Set([...(original.exceptions || []), occurrence])];
      saveCalendarEvents();
      calendarGoogleSync(original);
      closeModal();
      renderCalendar();
      toast("This event was removed from the series.");
      return;
    }
    if (original?.googleEventId && googleCalendarTokenValid()) {
      try { await deleteGoogleCalendarEvent(original); }
      catch (error) { toast(`Google delete failed: ${error.message}`); }
    }
    state.calendarEvents = state.calendarEvents.filter((item) => item.id !== eventId);
    saveCalendarEvents();
    closeModal();
    renderCalendar();
    toast("Event deleted.");
  });
  form.addEventListener("submit", async (submitEvent) => {
    submitEvent.preventDefault();
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const allDay = data.get("allDay") === "on";
    const startMinutes = allDay ? null : calendarTimeFromInput(data.get("start"));
    const endMinutes = allDay ? null : calendarTimeFromInput(data.get("end"));
    if (!allDay && (startMinutes == null || endMinutes == null || endMinutes <= startMinutes)) {
      toast("Choose an end time after the start time.");
      return;
    }
    const scope = data.get("scope") || "all";
    const occurrenceDate = String(data.get("occurrence") || "");
    let repeat = data.get("repeat") ? { freq: String(data.get("repeat")), until: String(data.get("repeatUntil") || "") } : null;
    if (repeat?.until && repeat.until < String(data.get("date"))) {
      toast("Choose an end date on or after the first event.");
      return;
    }
    const reminderRaw = String(data.get("reminder") ?? "");
    const reminder = reminderRaw === "" ? null : Number(reminderRaw);
    let index = state.calendarEvents.findIndex((item) => item.id === (data.get("eventId") || ""));
    let original = index >= 0 ? state.calendarEvents[index] : null;
    let eventDate = String(data.get("date"));
    let detachedFrom = null;
    if (original?.repeat?.freq && occurrenceDate) {
      if (scope === "one") {
        // Split this day off the series and save it as its own event.
        original.exceptions = [...new Set([...(original.exceptions || []), occurrenceDate])];
        detachedFrom = original;
        index = -1;
        original = null;
        repeat = null;
      } else {
        // Moving one occurrence by N days moves the whole series by N days.
        eventDate = calendarDateKey(calendarAddDays(calendarFromKey(original.date), calendarDayDiff(occurrenceDate, eventDate)));
      }
    }
    let payload = {
      id: original?.id || calendarUid(data.get("source")),
      title,
      source: data.get("source") || "study",
      date: eventDate,
      start: startMinutes,
      end: endMinutes,
      allDay,
      location: String(data.get("location") || "").trim(),
      notes: String(data.get("notes") || "").trim(),
      reminder,
      googleEventId: original?.googleEventId || null,
    };
    if (repeat) {
      payload.repeat = repeat;
      payload.exceptions = (original?.exceptions || []).filter((key) => key >= eventDate);
    }
    if (state.googleCalendarConnected && googleCalendarTokenValid()) {
      try {
        payload = await pushCalendarEventToGoogle(payload);
      } catch (error) {
        state.googleCalendarError = error.message;
        toast(`Saved locally · Google sync failed: ${error.message}`);
      }
    }
    if (index >= 0) state.calendarEvents[index] = payload;
    else state.calendarEvents.push(payload);
    saveCalendarEvents();
    if (detachedFrom) calendarGoogleSync(detachedFrom);
    closeModal();
    renderCalendar();
    toast(detachedFrom ? "Only this event was changed." : index >= 0 ? "Event updated." : repeat ? "Repeating event added." : "Event added to your calendar.");
  });
  form.elements.title.focus();
}

function showCalendarEventById(id) {
  const event = (state.calendarRenderedEvents || []).find((item) => item.id === id);
  if (!event) return;
  if (event.kind === "course") openCalendarCourseEvent(event);
  else if (event.kind === "custom") openCalendarComposer({ event });
  else openCalendarReadonlyEvent(event);
}

async function aiCreateCalendarEvent(input = {}) {
  const title = String(input.title || "").normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 80);
  const date = String(input.date || "").trim();
  const source = input.source === "tasks" || input.source === "task"
    ? "tasks"
    : input.source === "study" ? "study" : "personal";
  const allDay = input.allDay === true;
  if (!title) throw new Error("A calendar title is required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || calendarDateKey(calendarFromKey(date)) !== date) {
    throw new Error("Use a valid date in YYYY-MM-DD format.");
  }
  const start = allDay ? null : calendarTimeFromInput(input.start);
  const end = allDay ? null : calendarTimeFromInput(input.end);
  if (!allDay && (start == null || end == null || start < 0 || end > 1440 || end <= start)) {
    throw new Error("Use valid start and end times with end after start.");
  }
  let payload = {
    id: calendarUid(source),
    title,
    source,
    date,
    start,
    end,
    allDay,
    location: String(input.location || "").trim().slice(0, 90),
    notes: String(input.notes || "").trim().slice(0, 500),
    googleEventId: null,
  };
  if (state.googleCalendarConnected && googleCalendarTokenValid()) {
    try {
      payload = await pushCalendarEventToGoogle(payload);
    } catch (error) {
      state.googleCalendarError = error.message;
    }
  }
  state.calendarEvents.push(payload);
  if (!saveCalendarEvents()) throw new Error("The calendar could not be saved.");
  renderCalendar();
  toast("Event added to your calendar.");
  return `Created “${title}” on ${date}${allDay ? " (all day)" : ` from ${input.start} to ${input.end}`}.`;
}

function aiReadCalendarEvents({ startDate = "", endDate = "" } = {}) {
  initializeCalendarState();
  const today = calendarDateKey(new Date());
  const startKey = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : today;
  const fallbackEnd = calendarDateKey(calendarAddDays(calendarFromKey(startKey), 180));
  const endKey = /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : fallbackEnd;
  return {
    range: { startDate: startKey, endDate: endKey },
    events: calendarAllEventsInRange(calendarFromKey(startKey), calendarAddDays(calendarFromKey(endKey), 1))
      .slice(0, 150)
      .map(({ id, kind, title, source, date, start, end, allDay, location, notes }) => ({
        id, kind, title, source, date, start, end, allDay, location,
        notes: String(notes || "").slice(0, 160),
      })),
  };
}

async function aiUpdateCalendarEvent(input = {}) {
  initializeCalendarState();
  const id = String(input.id || "").trim();
  const index = state.calendarEvents.findIndex((event) => event.id === id);
  if (index < 0) throw new Error("That calendar event was not found.");
  const original = state.calendarEvents[index];
  const allDay = typeof input.allDay === "boolean" ? input.allDay : original.allDay;
  const date = String(input.date || original.date).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || calendarDateKey(calendarFromKey(date)) !== date) {
    throw new Error("Use a valid date in YYYY-MM-DD format.");
  }
  const start = allDay ? null : calendarTimeFromInput(input.start ?? calendarTimeInput(original.start ?? 540));
  const end = allDay ? null : calendarTimeFromInput(input.end ?? calendarTimeInput(original.end ?? 600));
  if (!allDay && (start == null || end == null || end <= start)) {
    throw new Error("Use valid start and end times with end after start.");
  }
  let payload = {
    ...original,
    title: String(input.title || original.title).trim().slice(0, 80),
    source: ["study", "tasks", "personal"].includes(input.source) ? input.source : original.source,
    date,
    start,
    end,
    allDay,
    location: typeof input.location === "string" ? input.location.trim().slice(0, 90) : original.location,
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 500) : original.notes,
  };
  if (state.googleCalendarConnected && googleCalendarTokenValid()) {
    try { payload = await pushCalendarEventToGoogle(payload); }
    catch (error) { state.googleCalendarError = error.message; }
  }
  state.calendarEvents[index] = payload;
  if (!saveCalendarEvents()) throw new Error("The calendar could not be saved.");
  renderCalendar();
  toast("Calendar event updated.");
  return `Updated “${payload.title}”.`;
}

async function aiDeleteCalendarEvent({ id = "" } = {}) {
  initializeCalendarState();
  const eventId = String(id || "").trim();
  const index = state.calendarEvents.findIndex((event) => event.id === eventId);
  if (index < 0) throw new Error("That calendar event was not found.");
  const [removed] = state.calendarEvents.splice(index, 1);
  if (removed.googleEventId && googleCalendarTokenValid()) {
    try { await deleteGoogleCalendarEvent(removed); }
    catch (error) { state.googleCalendarError = error.message; }
  }
  if (!saveCalendarEvents()) throw new Error("The calendar could not be saved.");
  renderCalendar();
  toast("Calendar event deleted.");
  return `Deleted “${removed.title}” on ${removed.date}.`;
}

window.AntivergilCalendarAI = {
  createEvent: aiCreateCalendarEvent,
  updateEvent: aiUpdateCalendarEvent,
  deleteEvent: aiDeleteCalendarEvent,
  listEvents: aiReadCalendarEvents,
  openComposer: openCalendarComposer,
};

function aiCourseSummary(course) {
  const enrolled = course.enrolled == null ? null : Number(course.enrolled);
  const capacity = course.capacity == null ? null : Number(course.capacity);
  const hasSeatData = Number.isFinite(enrolled) && Number.isFinite(capacity) && capacity > 0;
  return {
    code: course.code,
    title: course.title,
    classId: course.classId,
    section: course.type || "",
    instructor: course.instructor || "",
    department: course.deptCode || "",
    points: course.points ?? null,
    days: Array.isArray(course.days) ? course.days.slice() : [],
    start: course.startLabel || course.start,
    end: course.endLabel || course.end,
    location: course.location || "",
    campus: course.campus || "",
    enrolled: Number.isFinite(enrolled) ? enrolled : null,
    capacity: Number.isFinite(capacity) ? capacity : null,
    openSeats: hasSeatData ? Math.max(0, capacity - enrolled) : null,
    isFull: hasSeatData ? enrolled >= capacity : null,
    prerequisites: Array.isArray(course.prereqs) ? course.prereqs.slice(0, 20) : [],
    openTo: Array.isArray(course.openTo) ? course.openTo.slice(0, 10) : [],
    description: String(course.desc || "").slice(0, 600),
    catalogLink: course.link || "",
  };
}

function aiCourseBrowseSummary(course) {
  const enrolled = course.enrolled == null ? null : Number(course.enrolled);
  const capacity = course.capacity == null ? null : Number(course.capacity);
  const hasSeatData = Number.isFinite(enrolled) && Number.isFinite(capacity) && capacity > 0;
  return {
    code: course.code,
    title: course.title,
    classId: course.classId,
    section: course.type || "",
    instructor: course.instructor || "",
    points: course.points ?? null,
    days: Array.isArray(course.days) ? course.days.slice() : [],
    start: course.startLabel || course.start,
    end: course.endLabel || course.end,
    location: course.location || "",
    enrolled: Number.isFinite(enrolled) ? enrolled : null,
    capacity: Number.isFinite(capacity) ? capacity : null,
    openSeats: hasSeatData ? Math.max(0, capacity - enrolled) : null,
    isFull: hasSeatData ? enrolled >= capacity : null,
  };
}

function historicalCourseSummary(entry, index) {
  const [code, title, department, departmentName, instructors, mask] = entry;
  const terms = historyTermsFromMask(index, mask);
  return {
    code,
    title,
    department,
    departmentName,
    instructors: Array.isArray(instructors) ? instructors : [],
    terms,
    latestTerm: terms.at(-1) || "",
    termCount: terms.length,
  };
}

function historicalCourseScore(entry, query) {
  const [code, title, department, departmentName, instructors] = entry;
  const queryKey = normalizedEligibilityText(query);
  const codeKey = normalizedEligibilityText(code);
  const titleKey = normalizedEligibilityText(title);
  const instructorKey = normalizedEligibilityText((instructors || []).join(" "));
  const departmentKey = normalizedEligibilityText(`${departmentName || ""} ${department || ""}`);
  const tokens = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${code} ${title} ${departmentName} ${(instructors || []).join(" ")}`.toLowerCase();
  if (!tokens.every((token) => haystack.includes(token))) return -1;
  let score = 0;
  if (codeKey === queryKey) score += 2000;
  else if (codeKey.startsWith(queryKey)) score += 1200;
  else if (codeKey.includes(queryKey)) score += 900;
  if (titleKey === queryKey) score += 800;
  else if (titleKey.startsWith(queryKey)) score += 500;
  else if (titleKey.includes(queryKey)) score += 300;
  if (instructorKey.includes(queryKey)) score += 240;
  if (departmentKey.includes(queryKey)) score += 120;
  score += tokens.reduce((total, token) => total + (haystack.includes(token) ? 40 : 0), 0);
  return score;
}

async function aiSearchCatalog({ query = "", limit = 10, term = "all" } = {}) {
  const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  const max = Math.max(1, Math.min(20, Number(limit) || 10));
  const exactCode = exactCourseCodeQuery(query);
  const plan = courseSearchPlan(query);
  const resolvedTerm = await resolveAiCatalogTerm(term);
  if (resolvedTerm) {
    const courses = await aiCatalogRowsForTerm(resolvedTerm);
    const eligible = courses.filter((course) => profileAllowsCourse(course.code));
    const matches = exactCode
      ? eligible.filter((course) => normCode(course.code).replace(/\s+/g, "") === exactCode)
      : fuzzyCourseRanking(eligible, query);
    return matches
      .slice(0, max)
      .map((course) => ({ ...aiCourseSummary(course), term: resolvedTerm }));
  }
  if (state.school !== "columbia") {
    const eligible = state.courses.filter((course) => profileAllowsCourse(course.code));
    const matches = exactCode
      ? eligible.filter((course) => normCode(course.code).replace(/\s+/g, "") === exactCode)
      : fuzzyCourseRanking(eligible, query);
    return matches
      .slice(0, max)
      .map((course) => ({ ...aiCourseSummary(course), term: state.term }));
  }
  const index = await loadCourseHistoryIndex();
  if (exactCode) {
    return index.courses
      .filter((entry) => normalizedEligibilityText(entry[0]) === exactCode)
      .slice(0, max)
      .map((entry) => historicalCourseSummary(entry, index));
  }
  return index.courses
    .map((entry) => {
      const direct = historicalCourseScore(entry, query);
      const haystack = `${entry[0]} ${entry[1]} ${entry[3]}`.toLowerCase();
      const topicHits = plan.terms.filter((item) => courseTextHasTerm(haystack, item)).length;
      const departmentHit = plan.departmentCodes.includes(String(entry[2] || "").toUpperCase());
      return {
        entry,
        score: Math.max(direct, topicHits ? 120 + topicHits * 24 + (departmentHit ? 55 : 0) : -1),
      };
    })
    .filter(({ score }) => score >= 0)
    .sort((left, right) => right.score - left.score || left.entry[0].localeCompare(right.entry[0]))
    .slice(0, max)
    .map(({ entry }) => historicalCourseSummary(entry, index));
}

async function aiListCatalogDepartments({ term = "all" } = {}) {
  const resolvedTerm = await resolveAiCatalogTerm(term);
  const departments = new Map();
  if (resolvedTerm) {
    const courses = await aiCatalogRowsForTerm(resolvedTerm);
    const seen = new Set();
    for (const course of courses) {
      if (!profileAllowsCourse(course.code)) continue;
      const code = String(course.deptCode || "").toUpperCase();
      const courseKey = `${code}:${normCode(course.code)}`;
      if (!code || seen.has(courseKey)) continue;
      seen.add(courseKey);
      const current = departments.get(code) || {
        code,
        name: String(course.dept || code).replace(/\s*\([^)]*\)\s*$/, ""),
        courseCount: 0,
        terms: [resolvedTerm],
      };
      current.courseCount += 1;
      departments.set(code, current);
    }
  } else if (state.school === "columbia") {
    const index = await loadCourseHistoryIndex();
    for (const entry of index.courses) {
      const [courseCode, , code, name, , mask] = entry;
      if (!code || !profileAllowsCourse(courseCode)) continue;
      const current = departments.get(code) || {
        code,
        name: name || code,
        courseCount: 0,
        terms: new Set(),
      };
      current.courseCount += 1;
      for (const courseTerm of historyTermsFromMask(index, mask)) current.terms.add(courseTerm);
      departments.set(code, current);
    }
    for (const item of departments.values()) item.terms = [...item.terms].sort();
  } else {
    return aiListCatalogDepartments({ term: state.term });
  }
  return [...departments.values()]
    .sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
}

async function aiBrowseCatalogDepartment({ department = "", offset = 0, limit = 40, term = "all" } = {}) {
  const target = String(department || "").trim().toUpperCase();
  if (!target) throw new Error("Choose a department code or name.");
  const resolvedTerm = await resolveAiCatalogTerm(term);
  const departments = await aiListCatalogDepartments({ term: resolvedTerm || "all" });
  const match = departments.find((item) =>
    item.code === target || item.name.toUpperCase() === target
    || item.name.toUpperCase().includes(target));
  if (!match) throw new Error("That department was not found in the selected catalog coverage.");
  const start = Math.max(0, Number(offset) || 0);
  const count = Math.max(1, Math.min(100, Number(limit) || 40));
  let courses;
  if (resolvedTerm) {
    const rows = await aiCatalogRowsForTerm(resolvedTerm);
    courses = rows
      .filter((course) => profileAllowsCourse(course.code) && String(course.deptCode || "").toUpperCase() === match.code)
      .map((course) => ({ ...aiCourseBrowseSummary(course), term: resolvedTerm }));
  } else {
    const index = await loadCourseHistoryIndex();
    courses = index.courses
      .filter((entry) => entry[2] === match.code && profileAllowsCourse(entry[0]))
      .map((entry) => historicalCourseSummary(entry, index));
  }
  return {
    department: match,
    term: resolvedTerm || "all",
    total: courses.length,
    offset: start,
    nextOffset: start + count < courses.length ? start + count : null,
    courses: courses.slice(start, start + count),
  };
}

async function aiOpenBrowseDepartment({ department = "", term = "" } = {}) {
  const resolvedTerm = await resolveAiCatalogTerm(term);
  const uiTerm = resolvedTerm || state.term;
  if (uiTerm !== state.term) await selectTerm(uiTerm);
  const result = await aiBrowseCatalogDepartment({ department, offset: 0, limit: 1, term: uiTerm });
  state.filters = { ...state.filters, scope: "all", dept: result.department.code };
  state.browsePage = 0;
  buildFilters();
  renderBrowse();
  switchView("browse");
  return `Opened Browse for ${result.department.name} (${result.department.code}) in ${uiTerm}, ${result.total} catalog entries.`;
}

async function aiGetCourseDetails({ code = "", classId = "", term = "" } = {}) {
  const normalized = normCode(code);
  if (!normalized && !classId) throw new Error("Provide a course code or class ID.");
  let resolvedTerm = await resolveAiCatalogTerm(term);
  let availableTerms = [];
  if (!resolvedTerm && normalized && state.school === "columbia") {
    const index = await loadCourseHistoryIndex();
    const entry = index.courses.find((course) => course[0] === normalized);
    if (!entry) throw new Error("That course was not found in the historical catalog.");
    availableTerms = historyTermsFromMask(index, entry[5]);
    resolvedTerm = availableTerms.at(-1) || "";
  }
  if (!resolvedTerm && classId) {
    const embedded = String(classId).match(/-(\d{4})([1-4])(?:-|$)/);
    if (embedded) {
      const season = ({ 1: "Spring", 2: "Summer", 3: "Fall", 4: "Winter" })[embedded[2]];
      resolvedTerm = await resolveAiCatalogTerm(`${embedded[1]}-${season}`);
    }
  }
  if (!resolvedTerm) resolvedTerm = state.term;
  const courses = await aiCatalogRowsForTerm(resolvedTerm);
  const matches = courses.filter((course) =>
    (classId && course.classId === classId)
    || (normalized && normCode(course.code) === normalized));
  if (!matches.length) {
    throw new Error(`That course was not found in ${resolvedTerm}. Use query_courses to see its available terms.`);
  }
  return matches.map((course) => ({
    ...aiCourseSummary(course),
    term: resolvedTerm,
    availableTerms: availableTerms.length ? availableTerms : [resolvedTerm],
  }));
}

function aiReadSchedule() {
  return {
    term: state.term,
    courses: state.schedule.map((course) => ({
      code: course.code,
      title: course.title,
      classId: course.classId,
      instructor: course.instructor || "",
      days: Array.isArray(course.days) ? course.days.slice() : [],
      start: course.startLabel || course.start,
      end: course.endLabel || course.end,
      location: course.location || "",
    })),
    conflicts: conflicts().map(([a, b]) => ({ a: a.code, b: b.code })),
  };
}

function aiReadAcademicRecord() {
  const record = authUser?.email
    ? window.AntivergilProfile?.readAcademicRecord?.(authUser.email)
    : null;
  return record || {
    completedCourses: [],
    gpa: null,
    gpaCredits: 0,
    attemptedCredits: 0,
    earnedCredits: 0,
    gradedCourses: 0,
    totalCourses: 0,
    scale: "4.30",
  };
}

async function aiAddCourse({ code, classId = "" } = {}) {
  const normalized = normCode(code);
  if (!normalized) throw new Error("A course code is required.");
  const requestedClassId = String(classId || "").trim();
  const existing = state.schedule.find((course) =>
    (requestedClassId && course.classId === requestedClassId)
    || normCode(course.code) === normalized);
  if (existing) {
    return JSON.stringify({ alreadyScheduled: true, course: aiCourseSummary(existing) });
  }

  const matches = (rows) => (Array.isArray(rows) ? rows : [])
    .filter((course) => profileAllowsCourse(course.code) && normCode(course.code) === normalized);
  let sections = matches(state.courses);
  if (!sections.some((section) => !requestedClassId || section.classId === requestedClassId)) {
    const currentTermSections = matches(await loadTermBundle(state.term).catch(() => []));
    if (currentTermSections.length) sections = currentTermSections;
  }
  const withTimes = sections.filter((section) => section.start != null && Array.isArray(section.days) && section.days.length);
  const withSeats = withTimes.find((section) => {
    const enrolled = Number(section.enrolled);
    const capacity = Number(section.capacity);
    return Number.isFinite(enrolled) && Number.isFinite(capacity) && capacity > 0 && enrolled < capacity;
  });
  const chosen = sections.find((section) => requestedClassId && section.classId === requestedClassId)
    || withSeats
    || withTimes[0]
    || sections[0];
  if (!chosen) {
    throw new Error(`${normalized} is not offered in ${state.term}.`);
  }
  const result = commitScheduleSection(chosen);
  return JSON.stringify({
    alreadyScheduled: Boolean(result?.alreadyScheduled),
    requestedClassIdMissing: Boolean(requestedClassId && requestedClassId !== chosen.classId),
    courses: result?.added ? [aiCourseSummary(chosen)] : [],
    course: result?.alreadyScheduled ? aiCourseSummary(chosen) : null,
  });
}

function aiRemoveCourse({ code = "", classId = "" } = {}) {
  const target = state.schedule.find((course) =>
    (classId && course.classId === classId)
    || (!classId && normCode(course.code) === normCode(code)));
  if (!target) throw new Error("That course is not in the current schedule.");
  removeFromSchedule(target.classId);
  return JSON.stringify({ removed: aiCourseSummary(target) });
}

function aiOpenInstructorPage(input = {}) {
  const requested = typeof input === "string" ? input : input?.name;
  let instructor = String(requested || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!instructor) instructor = String(state.instructorName || state.searchInstructor || "").trim();
  if (!instructor && (document.body.dataset.view || "") === "instructor") {
    instructor = String(document.querySelector("#instructor-page h1")?.textContent || "").replace(/\s+/g, " ").trim();
  }
  if (!instructor) {
    const visibleInstructors = [...document.querySelectorAll("#modal:not([hidden]) [data-instructor], .view:not([hidden]) [data-instructor]")]
      .map((node) => String(node.dataset.instructor || "").trim())
      .filter(Boolean);
    if (visibleInstructors.length === 1) instructor = visibleInstructors[0];
  }
  if (!instructor) throw new Error("No instructor is resolved. Open the course first or provide the full instructor name.");
  const alreadyOpen = (document.body.dataset.view || "") === "instructor"
    && normalizeSearchText(state.instructorName) === normalizeSearchText(instructor);
  if (!alreadyOpen) openInstructor(instructor);
  return JSON.stringify({
    opened: !alreadyOpen,
    alreadyOpen,
    instructor,
    path: `/instructor/${routeSlug(instructor)}`,
  });
}

// ---- More site capabilities for the AI assistant: filters, terms, Lab data, forecasts, reviews, map. ----
const AI_DAY_NAMES = { mon: "1", monday: "1", tue: "2", tues: "2", tuesday: "2", wed: "3", wednesday: "3", thu: "4", thur: "4", thurs: "4", thursday: "4", fri: "5", friday: "5", sat: "6", saturday: "6", sun: "7", sunday: "7" };
const aiOptionValue = (options, value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const hit = options.find(([key, label]) => key.toLowerCase() === raw.toLowerCase() || label.toLowerCase() === raw.toLowerCase());
  return hit ? hit[0] : null;
};

async function aiSetBrowseFilters({ department, level, campus, method, day, sort, term } = {}) {
  if (term) {
    const resolved = await resolveAiCatalogTerm(term);
    if (resolved && resolved !== state.term) await selectTerm(resolved);
  }
  const next = { ...state.filters };
  const applied = [];
  if (department != null && department !== "") {
    if (String(department).toLowerCase() === "all") next.dept = "all";
    else {
      const result = await aiBrowseCatalogDepartment({ department, offset: 0, limit: 1, term: state.term });
      next.dept = result.department.code;
    }
    next.scope = "all";
    applied.push("department " + next.dept);
  }
  if (level != null && level !== "") {
    const value = aiOptionValue(LEVEL_OPTIONS, level) || (/^[1-6]/.test(String(level)) ? String(level)[0] : null);
    if (!value) throw new Error("Unknown level. Use 1, 2, 3, 4, 6 or all.");
    next.level = value; applied.push("level " + value);
  }
  if (campus != null && campus !== "") { next.campus = String(campus).toLowerCase() === "all" ? "all" : String(campus); applied.push("campus " + next.campus); }
  if (method != null && method !== "") {
    const value = aiOptionValue(METHOD_OPTIONS, method);
    if (!value) throw new Error("Unknown mode. Use In-Person, Hybrid, Online or all.");
    next.method = value; applied.push("mode " + value);
  }
  if (day != null && day !== "") {
    const raw = String(day).trim().toLowerCase();
    const value = raw === "all" ? "all" : AI_DAY_NAMES[raw] || (/^[1-7]$/.test(raw) ? raw : null);
    if (!value) throw new Error("Unknown day. Use Monday–Sunday or all.");
    next.day = value; applied.push("day " + value);
  }
  if (sort != null && sort !== "") {
    const value = aiOptionValue(SORT_OPTIONS, sort);
    if (!value) throw new Error("Unknown sort. Use default, title, points or culpa.");
    next.sort = value; applied.push("sort " + value);
  }
  state.filters = next;
  state.browsePage = 0;
  groupedCache = null;
  buildFilters();
  renderBrowse();
  switchView("browse");
  return "Browse filters set for " + state.term + (applied.length ? ": " + applied.join(", ") : " (no changes)") + ".";
}

function aiClearBrowseFilters() {
  state.filters = { ...state.filters, scope: "all", dept: "all", level: "all", campus: "all", method: "all", day: "all", sort: "default" };
  state.browsePage = 0;
  groupedCache = null;
  buildFilters();
  renderBrowse();
  switchView("browse");
  return "Cleared every Browse filter.";
}

function aiListTerms() {
  return {
    current: state.term,
    loaded: Object.keys(TERM_DATA).filter((term) => TERM_DATA[term]?.length),
    all: (SEMESTERS || []).map((semester) => semester.term || semester.id || semester.key || semester).filter(Boolean).slice(0, 40),
  };
}

async function aiSwitchTerm({ term = "" } = {}) {
  const resolved = await resolveAiCatalogTerm(term);
  if (!resolved) throw new Error("That term is not available.");
  if (resolved !== state.term) await selectTerm(resolved);
  return "Switched the site to " + resolved + ".";
}

async function aiReadEnrollmentTrend({ department = "", term = "", days = 21 } = {}) {
  const resolved = (await resolveAiCatalogTerm(term)) || state.term;
  const history = await loadEnrollHistory(resolved);
  const historyDays = history?.days?.length ? history.days : history?.summary || [];
  if (!historyDays.length) throw new Error("No daily enrollment history for " + resolved + ".");
  const dept = String(department || "").trim().toUpperCase();
  const count = Math.max(1, Math.min(60, Number(days) || 21));
  const rows = historyDays.slice(-count).map((day) => {
    if (!dept) return { date: day.date, enrolled: day.totalEnrolled, capacity: day.totalCapacity, added: day.added, dropped: day.dropped, net: day.netChange };
    const d = day.depts?.[dept];
    return d ? { date: day.date, enrolled: d.totalEnrolled, capacity: d.totalCapacity, added: d.added, dropped: d.dropped, net: d.netChange } : { date: day.date, missing: true };
  });
  return {
    term: resolved, department: dept || "ALL", registrationStart: history.registrationStart, classesStart: history.classesStart,
    dropDeadline: history.dropDeadline, latestDate: history.lastDataDate || history.latestDate, days: rows,
  };
}

async function aiForecastEnrollment({ code = "", department = "", limit = 12 } = {}) {
  const model = await loadForecastModel();
  if (!model) throw new Error("The enrollment forecast is not available.");
  const shape = (row) => ({
    section: row.id, code: row.code, enrolledNow: row.enrolled, capacity: row.capacity,
    atClassesStart: { low: row.cLow, likely: row.cMid, high: row.cHigh },
    atDropDeadline: { low: row.low, likely: row.mid, high: row.high },
    fillChancePercent: row.chance, fullNow: row.enrolled >= row.capacity,
  });
  const rows = Object.keys(model.sections).map(forecastSectionRow).filter(Boolean);
  const head = { term: model.term, builtAt: model.builtAt, range: "80% interval", method: model.method };
  if (code) {
    const wanted = normCode(code);
    const matches = rows.filter((row) => normCode(row.code) === wanted).map(shape);
    if (!matches.length) throw new Error("No forecast for " + wanted + " in " + model.term + ".");
    return { ...head, sections: matches };
  }
  const dept = String(department || "").trim().toUpperCase();
  const pool = rows.filter((row) => !dept || row.code.split(/\s+/)[0].toUpperCase() === dept);
  const likelyToFill = pool.filter((row) => row.enrolled < row.capacity).sort((a, b) => b.chance - a.chance)
    .slice(0, Math.max(1, Math.min(30, Number(limit) || 12))).map(shape);
  return { ...head, department: dept || "ALL", sectionCount: pool.length, likelyToFill };
}

async function aiReadCourseReviews({ code = "", limit = 5 } = {}) {
  const normalized = normCode(code);
  if (!normalized) throw new Error("Provide a course code.");
  let data = culpaReviewCache.get(normalized);
  if (!data) {
    let response = await fetch("/api/culpa-course?code=" + encodeURIComponent(normalized), { cache: "no-store" }).catch(() => null);
    if (response?.ok) data = await response.json();
    else {
      response = await fetch("data/culpa-reviews.json", { cache: "no-store" }).catch(() => null);
      if (response?.ok) data = (await response.json()).courses?.[normalized];
    }
    if (data) culpaReviewCache.set(normalized, data);
  }
  if (!data || data.unavailable || !Array.isArray(data.reviews)) return { code: normalized, available: false };
  const { reviews, ...meta } = data;
  return {
    ...meta, code: normalized, available: true, reviewCount: reviews.length,
    reviews: reviews.slice(0, Math.max(1, Math.min(10, Number(limit) || 5))).map((review) => {
      const out = {};
      for (const [key, value] of Object.entries(review || {})) out[key] = typeof value === "string" ? value.slice(0, 600) : value;
      return out;
    }),
  };
}

function aiFindBuildings({ query = "" } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const matches = BUILDINGS.filter((b) => !q || b.name.toLowerCase().includes(q) || (b.keywords || []).some((k) => k.toLowerCase().includes(q) || q.includes(k.toLowerCase())))
    .slice(0, 12).map((b) => ({ name: b.name, campus: b.campus, lat: b.lat, lng: b.lng }));
  return { query: q, matches };
}

function aiOpenMapBuilding({ building = "" } = {}) {
  switchView("map");
  const target = resolveMapTarget(building);
  setTimeout(() => focusBuilding3D(building || target), 60);
  return "Opened the campus map at " + (target?.name || "Columbia") + ".";
}

function aiOpenCourseDetails({ code = "" } = {}) {
  const normalized = normCode(code);
  if (!normalized) throw new Error("Provide a course code.");
  if (!state.courses.some((course) => normCode(course.code) === normalized)) throw new Error(normalized + " is not offered in " + state.term + ".");
  openCourse(normalized);
  return "Opened the detail card for " + normalized + ".";
}

function aiShareSchedule() {
  const code = makeScheduleShareCode();
  if (!code) throw new Error("The schedule is empty.");
  return { term: state.term, courses: state.schedule.length, shareCode: code };
}

window.AntivergilSiteAI = {
  searchCatalog: aiSearchCatalog,
  listDepartments: aiListCatalogDepartments,
  browseDepartment: aiBrowseCatalogDepartment,
  openBrowseDepartment: aiOpenBrowseDepartment,
  getCourseDetails: aiGetCourseDetails,
  readSchedule: aiReadSchedule,
  readAcademicRecord: aiReadAcademicRecord,
  addCourse: aiAddCourse,
  removeCourse: aiRemoveCourse,
  openInstructorPage: aiOpenInstructorPage,
  setBrowseFilters: aiSetBrowseFilters,
  clearBrowseFilters: aiClearBrowseFilters,
  listTerms: aiListTerms,
  switchTerm: aiSwitchTerm,
  readEnrollmentTrend: aiReadEnrollmentTrend,
  forecastEnrollment: aiForecastEnrollment,
  readCourseReviews: aiReadCourseReviews,
  findBuildings: aiFindBuildings,
  openMapBuilding: aiOpenMapBuilding,
  openCourseDetails: aiOpenCourseDetails,
  shareSchedule: aiShareSchedule,
};

const shareSeasons = { A: "Spring", B: "Summer", C: "Fall" };

function makeScheduleShareCode() {
  if (!state.schedule.length) return "";
  const term = /^(\d{4})-(Spring|Summer|Fall)$/.exec(state.term);
  if (term) {
    const season = Object.keys(shareSeasons).find((key) => shareSeasons[key] === term[2]);
    const termPart = "-" + term[1] + (season.charCodeAt(0) - 64) + "-";
    const sections = state.schedule.map(({ code, classId }) => {
      const id = String(classId || "");
      if (!/^[a-z0-9-]+$/i.test(id)) return "";
      const shortId = id.replace(termPart, "~");
      const matches = state.courses.filter((course) => String(course.classId) === id);
      const courseCode = normCode(code).replace(/\s+/g, "");
      if (matches.length === 1 && normCode(matches[0].code) === normCode(code)) return shortId;
      return /^[a-z0-9]+$/i.test(courseCode) ? shortId + ":" + courseCode : "";
    });
    if (sections.every(Boolean)) return "AVC2." + term[1] + season + "." + sections.join(".");
  }
  const payload = {
    v: 1,
    t: state.term,
    c: state.schedule.map((section) => [section.code, section.classId]),
  };
  return `AVC1.${btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")}`;
}

function parseScheduleShareCode(input) {
  const compact = String(input || "").trim().replace(/\s+/g, "");
  const match = /^AVC2\.(\d{4})([ABC])\.([a-z0-9~-]+(?::[a-z0-9]+)?(?:\.[a-z0-9~-]+(?::[a-z0-9]+)?)*)$/i.exec(compact);
  if (match && shareSeasons[match[2]]) {
    const [, year, season, sections] = match;
    const termPart = "-" + year + (season.charCodeAt(0) - 64) + "-";
    return {
      v: 2,
      t: year + "-" + shareSeasons[season],
      c: sections.split(".").map((section) => {
        const [id, c] = section.split(":");
        return { id: id.replace("~", termPart), c };
      }),
    };
  }
  if (!compact.startsWith("AVC1.")) throw new Error("This is not a valid Antivergil course code.");
  const encoded = compact.slice(5).replace(/-/g, "+").replace(/_/g, "/");
  const padded = encoded + "=".repeat((4 - (encoded.length % 4)) % 4);
  let payload;
  try {
    payload = JSON.parse(atob(padded));
  } catch {
    throw new Error("This course code could not be read.");
  }
  if (payload?.v !== 1 || !payload.t || !Array.isArray(payload.c)) {
    throw new Error("This course code is incomplete or unsupported.");
  }
  return payload;
}

function importScheduleShareCode(input) {
  const payload = parseScheduleShareCode(input);
  if (payload.t !== state.term) {
    throw new Error(`This code is for ${termShort(payload.t)}. Switch to that term first.`);
  }
  let added = 0;
  let duplicates = 0;
  let missing = 0;
  for (const item of payload.c) {
    const code = Array.isArray(item) ? item[0] : item?.c;
    const classId = Array.isArray(item) ? item[1] : item?.id;
    let section;
    if (payload.v === 2) {
      const matches = state.courses.filter((course) => String(course.classId) === classId &&
        (!code || normCode(course.code).replace(/\s+/g, "") === code));
      if (matches.length === 1 && profileAllowsCourse(matches[0].code)) section = matches[0];
    } else {
      const candidates = state.courses.filter((course) => profileAllowsCourse(course.code) && normCode(course.code) === normCode(code));
      section = candidates.find((course) => course.classId === classId)
        || candidates.find((course) => course.start != null && (course.days || []).length)
        || candidates[0];
    }
    if (!section) {
      missing += 1;
    } else if (state.schedule.some((course) => course.classId === section.classId)) {
      duplicates += 1;
    } else {
      state.schedule.push(section);
      added += 1;
    }
  }
  const saved = !added || persistProfileSchedule();
  renderCalendar();
  refreshMapPins();
  return { added, duplicates, missing, saved };
}

async function copyScheduleShareCode(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = $("#calendar-share-output");
    if (!field) return false;
    field.focus();
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

function openCalendarShareDialog() {
  const shareCode = makeScheduleShareCode();
  $("#modal-body").innerHTML = `
    <div class="calendar-share-dialog">
      <h2>Share courses</h2>
      <div class="calendar-share-group">
        <label for="calendar-share-output">Your course code</label>
        <div class="calendar-share-row">
          <input id="calendar-share-output" type="text" readonly spellcheck="false" value="${esc(shareCode)}" placeholder="Add courses to get a code">
          <button class="btn small ghost calendar-copy-code" id="calendar-share-copy" type="button" ${shareCode ? "" : "disabled"}>Copy code</button>
        </div>
      </div>
      <form id="calendar-share-form" class="calendar-share-group">
        <label for="calendar-share-input">Import a course code</label>
        <div class="calendar-share-row">
          <input id="calendar-share-input" type="text" spellcheck="false" autocomplete="off" placeholder="Paste a code">
          <button class="btn small primary" id="calendar-share-import" type="submit" disabled>Import</button>
        </div>
      </form>
      <p class="calendar-share-note">Shares course sections only.</p>
      <div class="calendar-share-status" id="calendar-share-status" role="status" hidden></div>
    </div>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  const input = $("#calendar-share-input");
  const importButton = $("#calendar-share-import");
  const status = $("#calendar-share-status");
  const showStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle("is-error", isError);
    status.hidden = false;
  };
  input.addEventListener("input", () => {
    importButton.disabled = !input.value.trim();
    status.hidden = true;
  });
  $("#modal-body [data-close-calendar-modal]")?.addEventListener("click", closeModal);
  $("#calendar-share-copy")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (!await copyScheduleShareCode(shareCode)) {
      showStatus("Copy failed. Select the code and copy it manually.", true);
      return;
    }
    button.textContent = "Copied ✓";
    button.classList.add("is-copied");
    setTimeout(() => {
      button.textContent = "Copy code";
      button.classList.remove("is-copied");
    }, 1400);
  });
  $("#calendar-share-form").addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const result = importScheduleShareCode(input.value);
      const notes = [`${result.added} added`];
      if (result.duplicates) notes.push(`${result.duplicates} already present`);
      if (result.missing) notes.push(`${result.missing} unavailable`);
      if (!result.saved) notes.push("profile storage unavailable");
      closeModal();
      toast(`Courses imported · ${notes.join(" · ")}`);
    } catch (error) {
      showStatus(error.message || "This code could not be imported.", true);
    }
  });
  $("#modal-close")?.focus();
}

function bindCalendarFeature() {
  const createButton = $("#calendar-create");
  const createMenu = $("#calendar-create-menu");
  const closeCreateMenu = () => {
    if (!createMenu || !createButton) return;
    createMenu.hidden = true;
    createButton.setAttribute("aria-expanded", "false");
  };
  createButton?.addEventListener("click", (event) => {
    event.stopPropagation();
    createMenu.hidden = !createMenu.hidden;
    createButton.setAttribute("aria-expanded", String(!createMenu.hidden));
  });
  createMenu?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-create-kind]");
    if (!button) return;
    const kind = button.dataset.createKind;
    closeCreateMenu();
    openCalendarComposer({
      source: kind === "task" ? "tasks" : kind,
      date: calendarDateKey(state.calendarSelected),
    });
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".calendar-create-wrap")) closeCreateMenu();
  });

  const shiftCalendar = (direction) => {
    const selected = new Date(state.calendarSelected);
    if (state.calendarView === "day") selected.setDate(selected.getDate() + direction);
    else if (state.calendarView === "month") selected.setMonth(selected.getMonth() + direction, 1);
    else selected.setDate(selected.getDate() + direction * (state.calendarView === "agenda" ? 14 : 7));
    state.calendarSelected = selected;
    state.calendarMiniMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
    renderCalendar();
  };
  $("#cal-prev")?.addEventListener("click", () => shiftCalendar(-1));
  $("#cal-next")?.addEventListener("click", () => shiftCalendar(1));
  $("#cal-today")?.addEventListener("click", () => {
    state.calendarSelected = new Date();
    state.calendarSelected.setHours(0, 0, 0, 0);
    state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
    renderCalendar();
  });
  // Map lives inside Calendar: the Map tab in the calendar's view switch, and a Calendar / Map
  // switch on the map page to come back.
  $$("[data-calmap]").forEach((button) => button.addEventListener("click", () => switchView("map")));
  $$("[data-calback]").forEach((button) => button.addEventListener("click", () => switchView("calendar")));
  $$("[data-calview]").forEach((button) => button.addEventListener("click", () => {
    state.calendarView = button.dataset.calview;
    state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
    renderCalendar();
  }));
  $("#cal-time-format")?.addEventListener("click", () => {
    state.calendarTimeFormat = state.calendarTimeFormat === "24h" ? "12h" : "24h";
    renderCalendar();
  });
  $("#cal-sidebar-toggle")?.addEventListener("click", (event) => {
    const app = $("#calendar-app");
    if (!app) return;
    const button = event.currentTarget;
    if (window.matchMedia("(min-width: 981px)").matches) {
      const collapsed = app.classList.toggle("sidebar-collapsed");
      button.setAttribute("aria-expanded", String(!collapsed));
      button.title = collapsed ? "Open calendar sidebar" : "Collapse calendar sidebar";
    } else {
      const open = app.classList.toggle("sidebar-open");
      button.setAttribute("aria-expanded", String(open));
      button.title = open ? "Close calendar sidebar" : "Open calendar sidebar";
    }
  });
  $("#cal-event-search")?.addEventListener("input", (event) => {
    state.calendarQuery = event.target.value;
    renderCalendar();
  });
  $("#mini-calendar")?.addEventListener("click", (event) => {
    const monthButton = event.target.closest("[data-calendar-month]");
    if (monthButton) {
      const next = new Date(state.calendarMiniMonth);
      next.setMonth(next.getMonth() + Number(monthButton.dataset.calendarMonth), 1);
      state.calendarMiniMonth = next;
      renderMiniCalendar();
      return;
    }
    const dateButton = event.target.closest("[data-calendar-date]");
    if (!dateButton) return;
    state.calendarSelected = calendarFromKey(dateButton.dataset.calendarDate);
    state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
    renderCalendar();
  });
  function onCalendarSourceChange(event) {
    const input = event.target.closest("[data-calendar-source]");
    if (!input) return;
    const hidden = new Set(state.calendarHiddenSources || []);
    if (input.checked) hidden.delete(input.dataset.calendarSource);
    else hidden.add(input.dataset.calendarSource);
    state.calendarHiddenSources = [...hidden];
    saveCalendarVisibility();
    renderCalendar();
  }
  $("#cal-my-sources")?.addEventListener("change", onCalendarSourceChange);

  $("#cal-week-overview")?.addEventListener("click", (event) => {
    const day = event.target.closest("[data-calendar-date]");
    if (!day) return;
    state.calendarSelected = calendarFromKey(day.dataset.calendarDate);
    state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
    if (state.calendarView === "month" || state.calendarView === "agenda") state.calendarView = "day";
    renderCalendar();
  });
  const reminderMenu = (open) => {
    const toggle = $("#cal-reminders [data-calendar-reminder-toggle]");
    const menu = $("#cal-reminders .calendar-reminder-menu");
    if (!toggle || !menu) return;
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) (menu.querySelector("[aria-selected='true']") || menu.querySelector("button"))?.focus();
  };
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#cal-reminders .calendar-reminder-row")) reminderMenu(false);
  });
  $("#cal-reminders")?.addEventListener("keydown", (event) => {
    const menu = $("#cal-reminders .calendar-reminder-menu");
    if (!menu || menu.hidden) return;
    if (event.key === "Escape") {
      reminderMenu(false);
      $("#cal-reminders [data-calendar-reminder-toggle]")?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...menu.querySelectorAll("button")];
      const index = items.indexOf(document.activeElement);
      items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  });
  $("#cal-reminders")?.addEventListener("click", (event) => {
    if (event.target.closest("[data-calendar-reminder-toggle]")) {
      reminderMenu($("#cal-reminders .calendar-reminder-menu")?.hidden);
      return;
    }
    const choice = event.target.closest("[data-calendar-reminder-value]");
    if (!choice) return;
    const value = choice.dataset.calendarReminderValue;
    try { localStorage.setItem(CALENDAR_CLASS_REMINDER_KEY, value); } catch {}
    renderCalendarReminders();
    $("#cal-reminders [data-calendar-reminder-toggle]")?.focus();
    queueGoogleCourseSync();
    toast(value === "" ? "Class reminders are off." : `You'll be reminded ${CALENDAR_REMINDER_OPTIONS.find(([option]) => option === value)?.[1].toLowerCase()} each class.`);
  });
  $("#cal-reminders")?.addEventListener("click", async (event) => {
    if (!event.target.closest("[data-calendar-enable-notifications]")) return;
    try { await Notification.requestPermission(); } catch {}
    renderCalendarReminders();
    if (calendarNotificationState() === "granted") toast("Desktop notifications are on.");
  });
  setTimeout(startCalendarReminders, 3000);

  let calendarTouchDrag = null;
  let calendarPointerEdit = null;
  let suppressCalendarClickUntil = 0;
  $("#calendar")?.addEventListener("click", (event) => {
    if (performance.now() < suppressCalendarClickUntil) {
      suppressCalendarClickUntil = 0;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const eventButton = event.target.closest("[data-calendar-event]");
    if (eventButton) {
      showCalendarEventById(eventButton.dataset.calendarEvent);
      return;
    }
    const dateButton = event.target.closest("[data-calendar-date]");
    if (dateButton) {
      state.calendarSelected = calendarFromKey(dateButton.dataset.calendarDate);
      state.calendarMiniMonth = new Date(state.calendarSelected.getFullYear(), state.calendarSelected.getMonth(), 1);
      renderCalendar();
      return;
    }
    const dayColumn = event.target.closest("[data-calendar-drop-date]");
    if (!dayColumn) return;
    const rect = dayColumn.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const rawMinutes = CALENDAR_START_MINUTES + position * (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES);
    const minutes = Math.round(rawMinutes / 15) * 15;
    openCalendarComposer({
      date: dayColumn.dataset.calendarDropDate,
      start: minutes,
      source: "study",
    });
  });

  let draggedEventId = "";
  // How far below the event's top edge it was grabbed, so the event keeps that spot under the pointer.
  let calendarDragGrabOffset = 0;
  let calendarMovePreview = null;
  const calendarBlankDragImage = new Image();
  calendarBlankDragImage.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  function calendarMoveStart(column, clientY) {
    const rect = column.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const rawMinutes = Math.max(
      CALENDAR_START_MINUTES,
      Math.min(CALENDAR_END_MINUTES - 15, CALENDAR_START_MINUTES + position * (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES)),
    );
    return Math.round(rawMinutes / 15) * 15;
  }
  function clearCalendarMovePreview() {
    calendarMovePreview?.remove();
    calendarMovePreview = null;
    calendarMoveLast = { column: null, start: null };
    document.querySelectorAll(".calendar-event.is-move-source").forEach((node) => node.classList.remove("is-move-source"));
    clearTouchDropTarget();
  }
  // While an event is dragged, show where it will land: a copy snapped to 15 minutes in the target day.
  let calendarMoveLast = { column: null, start: null };
  function showCalendarMovePreview(id, column, clientY) {
    const start = column ? calendarMoveStart(column, clientY) : null;
    // Pointer events arrive many times per frame; only touch the page when the landing spot changes.
    if (calendarMovePreview?.isConnected && calendarMoveLast.column === column && calendarMoveLast.start === start) return;
    const columnChanged = calendarMoveLast.column !== column;
    calendarMoveLast = { column, start };
    const shown = (state.calendarRenderedEvents || []).find((entry) => entry.id === id);
    if (columnChanged) {
      document.querySelectorAll("[data-calendar-drop-date].is-touch-drop-target")
        .forEach((target) => { if (target !== column) target.classList.remove("is-touch-drop-target"); });
    }
    if (!shown || !column) {
      calendarMovePreview?.remove();
      calendarMovePreview = null;
      return;
    }
    column.classList.add("is-touch-drop-target");
    const source = document.querySelector(`[data-calendar-event="${CSS.escape(id)}"]`);
    source?.classList.add("is-move-source");
    if (shown.allDay) return;
    const end = Math.min(CALENDAR_END_MINUTES, start + Math.max(15, shown.end - shown.start));
    if (!calendarMovePreview) {
      calendarMovePreview = document.createElement("div");
      calendarMovePreview.className = "calendar-event calendar-move-preview";
      calendarMovePreview.setAttribute("aria-hidden", "true");
      const color = source?.style.getPropertyValue("--event-color");
      if (color) calendarMovePreview.style.setProperty("--event-color", color);
      calendarMovePreview.innerHTML = `<b></b><span class="calendar-event-meta"></span>`;
      calendarMovePreview.querySelector("b").textContent = source?.querySelector("b")?.textContent || shown.title || "";
    }
    if (calendarMovePreview.parentElement !== column) column.append(calendarMovePreview);
    const top = calendarPercent(start);
    calendarMovePreview.style.top = `${top.toFixed(4)}%`;
    calendarMovePreview.style.height = `max(22px, ${(calendarPercent(end) - top).toFixed(4)}%)`;
    const sameSpot = shown.date === column.dataset.calendarDropDate && shown.start === start;
    calendarMovePreview.classList.toggle("is-same-spot", sameSpot);
    calendarMovePreview.querySelector(".calendar-event-meta").textContent = `${calendarTimeText(start)} – ${calendarTimeText(end)}`;
  }
  function moveCalendarEventToColumn(id, column, clientY) {
    const shown = (state.calendarRenderedEvents || []).find((entry) => entry.id === id);
    if (!shown || shown.kind !== "custom" || !column) return false;
    const duration = shown.allDay ? null : Math.max(15, shown.end - shown.start);
    const start = calendarMoveStart(column, clientY);
    const nextDate = column.dataset.calendarDropDate;
    const nextStart = shown.allDay ? shown.start : start;
    if (shown.date === nextDate && shown.start === nextStart) return false;
    const series = calendarSeriesFor(id)?.series;
    const item = calendarEditableEvent(id);
    if (!item) return false;
    item.date = nextDate;
    if (!item.allDay) {
      item.start = start;
      item.end = Math.min(CALENDAR_END_MINUTES, start + duration);
    }
    saveCalendarEvents();
    renderCalendar();
    toast(series && series !== item ? "Moved this event only." : "Event moved.");
    calendarGoogleSync(item, series !== item ? series : null);
    return true;
  }
  $("#calendar")?.addEventListener("dragstart", (event) => {
    if (calendarPointerEdit) {
      event.preventDefault();
      return;
    }
    const item = event.target.closest("[data-calendar-event][draggable='true']");
    if (!item) return;
    draggedEventId = item.dataset.calendarEvent;
    calendarDragGrabOffset = event.clientY - item.getBoundingClientRect().top;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedEventId);
    // The snapped preview inside the grid replaces the browser's floating copy.
    event.dataTransfer.setDragImage(calendarBlankDragImage, 0, 0);
    requestAnimationFrame(() => { if (draggedEventId) item.classList.add("is-move-source"); });
  });
  $("#calendar")?.addEventListener("dragover", (event) => {
    const column = event.target.closest("[data-calendar-drop-date]");
    if (column) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    }
    if (draggedEventId) showCalendarMovePreview(draggedEventId, column, event.clientY - calendarDragGrabOffset);
  });
  $("#calendar")?.addEventListener("drop", (event) => {
    const column = event.target.closest("[data-calendar-drop-date]");
    if (!column || !draggedEventId) return;
    event.preventDefault();
    const id = draggedEventId;
    draggedEventId = "";
    clearCalendarMovePreview();
    moveCalendarEventToColumn(id, column, event.clientY - calendarDragGrabOffset);
  });
  $("#calendar")?.addEventListener("dragend", () => {
    draggedEventId = "";
    clearCalendarMovePreview();
  });

  function clearTouchDropTarget() {
    document.querySelectorAll("[data-calendar-drop-date].is-touch-drop-target")
      .forEach((column) => column.classList.remove("is-touch-drop-target"));
  }

  function calendarColumnAtPoint(x, y) {
    return document.elementsFromPoint(x, y)
      .map((node) => node.closest?.("[data-calendar-drop-date]"))
      .find(Boolean) || null;
  }

  function finishTouchCalendarDrag(event, cancelled = false) {
    if (!calendarTouchDrag || event.pointerId !== calendarTouchDrag.pointerId) return;
    const drag = calendarTouchDrag;
    calendarTouchDrag = null;
    const item = drag.item;
    if (item?.hasPointerCapture?.(drag.pointerId)) item.releasePointerCapture(drag.pointerId);
    item?.classList.remove("touch-dragging");
    item?.removeAttribute("aria-grabbed");
    item?.style.removeProperty("--touch-drag-x");
    item?.style.removeProperty("--touch-drag-y");
    clearCalendarMovePreview();
    if (!drag.moved) return;
    suppressCalendarClickUntil = performance.now() + 400;
    if (cancelled) return;
    const column = calendarColumnAtPoint(event.clientX, event.clientY);
    moveCalendarEventToColumn(drag.itemId, column, event.clientY - drag.grabOffset);
  }

  $("#calendar")?.addEventListener("pointerdown", (event) => {
    if (!["touch", "pen"].includes(event.pointerType) || event.button > 0 || calendarTouchDrag) return;
    const item = event.target.closest("[data-calendar-event][draggable='true']");
    if (!item) return;
    if (!calendarSeriesFor(item.dataset.calendarEvent)) return;
    item.setPointerCapture?.(event.pointerId);
    calendarTouchDrag = {
      item,
      itemId: item.dataset.calendarEvent,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      grabOffset: event.clientY - item.getBoundingClientRect().top,
      moved: false,
    };
  });

  $("#calendar")?.addEventListener("pointermove", (event) => {
    if (!calendarTouchDrag || event.pointerId !== calendarTouchDrag.pointerId) return;
    const dx = event.clientX - calendarTouchDrag.x;
    const dy = event.clientY - calendarTouchDrag.y;
    if (!calendarTouchDrag.moved && Math.hypot(dx, dy) < 6) return;
    event.preventDefault();
    if (!calendarTouchDrag.moved) {
      calendarTouchDrag.moved = true;
      calendarTouchDrag.item.classList.add("touch-dragging");
      calendarTouchDrag.item.setAttribute("aria-grabbed", "true");
    }
    calendarTouchDrag.item.style.setProperty("--touch-drag-x", `${dx}px`);
    calendarTouchDrag.item.style.setProperty("--touch-drag-y", `${dy}px`);
    const column = calendarColumnAtPoint(event.clientX, event.clientY);
    showCalendarMovePreview(calendarTouchDrag.itemId, column, event.clientY - calendarTouchDrag.grabOffset);
  }, { passive: false });

  // Mouse: drag on an empty part of the day to create an event, or drag an event's bottom edge to resize it.
  const calendarMinutesAt = (column, clientY, round = Math.round) => {
    const rect = column.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const raw = CALENDAR_START_MINUTES + position * (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES);
    return Math.max(CALENDAR_START_MINUTES, Math.min(CALENDAR_END_MINUTES, round(raw / 15) * 15));
  };
  const calendarPercent = (minutes) => ((minutes - CALENDAR_START_MINUTES) / (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES)) * 100;
  $("#calendar")?.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || calendarPointerEdit) return;
    const handle = event.target.closest("[data-calendar-resize]");
    if (handle) {
      const block = handle.closest("[data-calendar-event]");
      const column = block?.closest("[data-calendar-drop-date]");
      const shown = (state.calendarRenderedEvents || []).find((entry) => entry.id === block?.dataset.calendarEvent);
      if (!column || !shown || shown.allDay) return;
      event.preventDefault();
      calendarPointerEdit = { mode: "resize", block, column, shown, end: shown.end, pointerId: event.pointerId, y: event.clientY, moved: false };
      block.classList.add("is-resizing");
      return;
    }
    const eventBlock = event.target.closest("[data-calendar-event]");
    if (eventBlock) {
      // Mouse moves use pointer events rather than native drag-and-drop, which only updates a few times a second.
      if (eventBlock.getAttribute("draggable") !== "true" || !calendarSeriesFor(eventBlock.dataset.calendarEvent)) return;
      calendarPointerEdit = {
        mode: "move", id: eventBlock.dataset.calendarEvent, pointerId: event.pointerId,
        x: event.clientX, y: event.clientY, grabOffset: event.clientY - eventBlock.getBoundingClientRect().top,
        moved: false, column: null, frame: 0, lastX: 0, lastY: 0,
      };
      return;
    }
    const column = event.target.closest("[data-calendar-drop-date]");
    if (!column) return;
    event.preventDefault();
    const anchor = Math.min(CALENDAR_END_MINUTES - 15, calendarMinutesAt(column, event.clientY, Math.floor));
    calendarPointerEdit = { mode: "create", column, anchor, start: anchor, end: anchor + 30, pointerId: event.pointerId, y: event.clientY, moved: false, ghost: null };
  });
  window.addEventListener("pointermove", (event) => {
    const edit = calendarPointerEdit;
    if (!edit || event.pointerId !== edit.pointerId) return;
    if (edit.mode === "move") {
      if (!edit.moved && Math.hypot(event.clientX - edit.x, event.clientY - edit.y) < 5) return;
      if (!edit.moved) {
        edit.moved = true;
        document.body.classList.add("is-calendar-moving");
        window.getSelection?.()?.removeAllRanges();
      }
      edit.lastX = event.clientX;
      edit.lastY = event.clientY;
      if (!edit.frame) {
        edit.frame = requestAnimationFrame(() => {
          edit.frame = 0;
          if (calendarPointerEdit !== edit) return;
          edit.column = calendarColumnAtPoint(edit.lastX, edit.lastY);
          showCalendarMovePreview(edit.id, edit.column, edit.lastY - edit.grabOffset);
        });
      }
      return;
    }
    if (!edit.moved && Math.abs(event.clientY - edit.y) < 5) return;
    edit.moved = true;
    const minutes = calendarMinutesAt(edit.column, event.clientY);
    if (edit.mode === "resize") {
      edit.end = Math.max(edit.shown.start + 15, minutes);
      const top = calendarPercent(Math.max(edit.shown.start, CALENDAR_START_MINUTES));
      edit.block.style.height = `max(22px, ${(calendarPercent(edit.end) - top).toFixed(4)}%)`;
      const label = edit.block.querySelector(".calendar-event-meta");
      if (label) label.textContent = `${calendarTimeText(edit.shown.start)} – ${calendarTimeText(edit.end)}`;
      return;
    }
    if (minutes > edit.anchor) {
      edit.start = edit.anchor;
      edit.end = minutes;
    } else {
      edit.start = Math.min(minutes, edit.anchor);
      edit.end = edit.anchor + 15;
    }
    if (!edit.ghost) {
      edit.ghost = document.createElement("div");
      edit.ghost.className = "calendar-drag-ghost";
      edit.column.append(edit.ghost);
    }
    edit.ghost.style.top = `${calendarPercent(edit.start).toFixed(4)}%`;
    edit.ghost.style.height = `${(calendarPercent(edit.end) - calendarPercent(edit.start)).toFixed(4)}%`;
    edit.ghost.textContent = `${calendarTimeText(edit.start)} – ${calendarTimeText(edit.end)}`;
  });
  const finishCalendarPointerEdit = (event, cancelled = false) => {
    const edit = calendarPointerEdit;
    if (!edit || event.pointerId !== edit.pointerId) return;
    calendarPointerEdit = null;
    edit.ghost?.remove();
    edit.block?.classList.remove("is-resizing");
    if (edit.mode === "move") {
      if (edit.frame) cancelAnimationFrame(edit.frame);
      document.body.classList.remove("is-calendar-moving");
      clearCalendarMovePreview();
      if (!edit.moved) return;
      suppressCalendarClickUntil = performance.now() + 400;
      if (!cancelled) moveCalendarEventToColumn(edit.id, calendarColumnAtPoint(event.clientX, event.clientY), event.clientY - edit.grabOffset);
      return;
    }
    if (!edit.moved) return;
    suppressCalendarClickUntil = performance.now() + 400;
    if (cancelled) {
      renderCalendar();
      return;
    }
    if (edit.mode === "create") {
      openCalendarComposer({ date: edit.column.dataset.calendarDropDate, start: edit.start, end: edit.end, source: "study" });
      return;
    }
    if (edit.end === edit.shown.end) {
      renderCalendar();
      return;
    }
    const series = calendarSeriesFor(edit.shown.id)?.series;
    const item = calendarEditableEvent(edit.shown.id);
    if (!item) return;
    item.end = edit.end;
    saveCalendarEvents();
    renderCalendar();
    toast(series && series !== item ? "Changed this event only." : `Now ends at ${calendarTimeText(edit.end)}.`);
    calendarGoogleSync(item, series !== item ? series : null);
  };
  window.addEventListener("pointerup", (event) => finishCalendarPointerEdit(event));
  window.addEventListener("pointercancel", (event) => finishCalendarPointerEdit(event, true));
  $("#calendar")?.addEventListener("pointerup", (event) => finishTouchCalendarDrag(event));
  $("#calendar")?.addEventListener("pointercancel", (event) => finishTouchCalendarDrag(event, true));

  document.addEventListener("keydown", (event) => {
    if (document.body.dataset.view !== "calendar" || !$("#modal").hidden) return;
    if (event.target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (event.key.toLowerCase() === "n") {
      event.preventDefault();
      openCalendarComposer({ date: calendarDateKey(state.calendarSelected), source: "study" });
    } else if (event.key.toLowerCase() === "t") {
      event.preventDefault();
      state.calendarSelected = new Date();
      state.calendarSelected.setHours(0, 0, 0, 0);
      renderCalendar();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      shiftCalendar(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      shiftCalendar(1);
    }
  });
}

function pad2(n) { return String(n).padStart(2, "0"); }
function nextMonday() {
  const d = new Date();
  const day = d.getDay(); // 0 Sun, 1 Mon, ...
  const diff = day === 1 ? 0 : (day === 0 ? 1 : 8 - day);
  d.setDate(d.getDate() + diff);
  return d;
}
function icsDate(d) {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
}

function googleCalendarUrl(section, day) {
  const monday = nextMonday();
  monday.setHours(0, 0, 0, 0);
  const start = new Date(monday);
  start.setDate(monday.getDate() + (day - 1));
  start.setMinutes(section.start);
  const end = new Date(start);
  end.setMinutes(section.end || section.start + 60);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${section.code} ${section.title}`,
    dates: `${icsDate(start)}/${icsDate(end)}`,
    details: `Instructor: ${section.instructor || "TBA"}\nTerm: ${termShort(state.term)}\nSection: ${sectionLabel(section)}`,
    location: cleanLocation(section.location) || "",
    recur: "RRULE:FREQ=WEEKLY;COUNT=15",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function openGooglePicker() {
  if (!state.schedule.length) {
    toast("Add courses to your schedule first.");
    return;
  }
  const items = state.schedule.map((s) => `
    <div class="gcal-item">
      <div class="gcal-item-main">
        <b>${esc(s.code)} · ${esc(s.title)}</b>
        <span>Section ${esc(sectionLabel(s))} · ${esc(cleanLocation(s.location) || "Location TBA")}</span>
      </div>
      <div class="gcal-item-actions">
        ${(s.days || []).map((d) =>
          `<a class="btn small primary" href="${esc(googleCalendarUrl(s, d))}" target="_blank" rel="noopener">${DAY_NAMES[d - 1]}</a>`).join("")}
      </div>
    </div>`).join("");
  $("#modal-body").innerHTML = `
    <h2>Add to Google Calendar</h2>
    <div class="m-sub">Choose a class day. Google Calendar opens with a prefilled weekly event — save it there.</div>
    <div class="gcal-list">${items}</div>
    <div class="daily-note">For a bulk import of the whole schedule, use Export .ics.</div>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
}

function exportICS() {
  if (!state.schedule.length && !(state.calendarEvents || []).length) { toast("Your calendar is empty."); return; }
  const monday = nextMonday();
  monday.setHours(0, 0, 0, 0);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Columbia Course Planner//CN", "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:Columbia ${termShort(state.term)} Schedule`];
  for (const s of state.schedule) {
    if (s.start == null) continue;
    for (const day of s.days || []) {
      const start = new Date(monday); start.setDate(monday.getDate() + (day - 1)); start.setMinutes(s.start);
      const end = new Date(start); end.setMinutes(s.end || s.start + 60);
      lines.push("BEGIN:VEVENT",
        `UID:${s.classId}-${day}@columbia-planner`,
        `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
        `SUMMARY:${s.code} ${s.title}`,
        s.location ? `LOCATION:${cleanLocation(s.location)}` : "",
        "END:VEVENT");
    }
  }
  for (const event of state.calendarEvents || []) {
    if (!calendarSourceVisible(event.source)) continue;
    if (event.allDay) {
      const startKey = event.date.replace(/-/g, "");
      const endKey = calendarDateKey(calendarAddDays(calendarFromKey(event.date), 1)).replace(/-/g, "");
      lines.push("BEGIN:VEVENT",
        `UID:${event.id}@columbia-planner`,
        `DTSTART;VALUE=DATE:${startKey}`,
        `DTEND;VALUE=DATE:${endKey}`,
        `SUMMARY:${event.title}`,
        event.location ? `LOCATION:${event.location}` : "",
        event.notes ? `DESCRIPTION:${event.notes}` : "",
        "END:VEVENT");
    } else {
      const start = calendarFromKey(event.date);
      start.setMinutes(event.start);
      const end = new Date(start);
      end.setMinutes(event.end);
      lines.push("BEGIN:VEVENT",
        `UID:${event.id}@columbia-planner`,
        `DTSTART:${icsDate(start)}`,
        `DTEND:${icsDate(end)}`,
        `SUMMARY:${event.title}`,
        event.location ? `LOCATION:${event.location}` : "",
        event.notes ? `DESCRIPTION:${event.notes}` : "",
        "END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\n")], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `columbia-schedule-${state.term}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Exported .ics — includes courses and personal calendar events.");
}

/* ============================================================
 * 校园地图（Google Maps 真实卫星图 / 可选 Google 3D）
 * ============================================================ */
const MAP_CONFIG = {
  googleApiKey: "",
  googleMapId: "",
  center: { lat: 40.8077, lng: -73.9621 },
  zoom: 17,
  ...(window.COLUMBIA_MAPS || {}),
};
const MAP_DEFAULT_QUERY = "Columbia University, New York, NY";
let map3d = null;
let googleMapsPromise = null;
let mapMarkers = [];

function matchBuilding(location) {
  if (!location) return null;
  const loc = location.toLowerCase();
  return BUILDINGS.find((b) => b.keywords.some((k) => loc.includes(k.toLowerCase()))) || null;
}

function showLocation(location) {
  const b = matchBuilding(location);
  if (!b) return;
  closeModal();
  switchView("map");
  setTimeout(() => focusBuilding3D(b), 240);
}

function resolveMapTarget(value) {
  if (value && typeof value === "object" && Number.isFinite(value.lat) && Number.isFinite(value.lng)) return value;
  const query = String(value || "").trim().toLowerCase();
  if (!query) return {
    name: "Columbia University",
    lat: MAP_CONFIG.center.lat,
    lng: MAP_CONFIG.center.lng,
  };
  const matched = BUILDINGS.find((b) =>
    b.name.toLowerCase() === query
    || b.name.toLowerCase().includes(query)
    || b.keywords.some((k) => query.includes(k.toLowerCase()) || k.toLowerCase().includes(query))
  );
  return matched || {
    name: String(value || "Columbia University").trim(),
    lat: MAP_CONFIG.center.lat,
    lng: MAP_CONFIG.center.lng,
  };
}

function mapEmbedUrl(target) {
  const t = resolveMapTarget(target);
  const query = t?.name && t.name !== "Columbia University"
    ? `${t.name}, Columbia University, New York, NY`
    : MAP_DEFAULT_QUERY;
  const lat = t?.lat ?? MAP_CONFIG.center.lat;
  const lng = t?.lng ?? MAP_CONFIG.center.lng;
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&ll=${lat},${lng}&t=k&z=18&hl=en&output=embed`;
}

function updateMapLinks(target) {
  const t = resolveMapTarget(target);
  const lat = t?.lat ?? MAP_CONFIG.center.lat;
  const lng = t?.lng ?? MAP_CONFIG.center.lng;
  const name = t?.name || "Columbia University";
  const earth = $("#map-open-earth");
  const apple = $("#map-open-apple");
  if (earth) earth.href = `https://earth.google.com/web/@${lat},${lng},55a,720d,35y,0h,65t,0r`;
  if (apple) apple.href = `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(name)}&t=k`;
}

function initMapEmbed(host, target) {
  const t = resolveMapTarget(target);
  host.innerHTML = `<iframe
    class="map-embed-frame"
    src="${mapEmbedUrl(t)}"
    title="Google Maps satellite map of Columbia University"
    loading="eager"
    allowfullscreen
    referrerpolicy="no-referrer-when-downgrade"></iframe>`;
  const iframe = host.querySelector(".map-embed-frame");
  const loading = $("#map-loading");
  const fallback = $("#map-fallback");
  iframe?.addEventListener("load", () => {
    if (loading) loading.style.display = "none";
    if (fallback) fallback.hidden = true;
  });
  iframe?.addEventListener("error", () => {
    if (loading) loading.style.display = "none";
    if (fallback) fallback.hidden = false;
  });
  map3d = { mode: "embed", host, iframe, target: t };
  updateMapLinks(t);
}

function loadGoogleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (googleMapsPromise) return googleMapsPromise;
  googleMapsPromise = new Promise((resolve, reject) => {
    const callback = "__columbiaGoogleMapsReady";
    const timeout = window.setTimeout(() => reject(new Error("Google Maps timed out")), 12000);
    window[callback] = () => {
      window.clearTimeout(timeout);
      resolve(window.google.maps);
    };
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAP_CONFIG.googleApiKey)}&v=weekly&loading=async&callback=${callback}`;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(script);
  });
  return googleMapsPromise;
}

async function syncGoogleMapMarkers() {
  if (!map3d?.googleMap) return;
  mapMarkers.forEach((marker) => { marker.map = null; });
  mapMarkers = [];
  try {
    const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
    const seen = new Set();
    for (const section of state.schedule) {
      const building = matchBuilding(section.location);
      if (!building || seen.has(building.name)) continue;
      seen.add(building.name);
      mapMarkers.push(new AdvancedMarkerElement({
        map: map3d.googleMap,
        position: { lat: building.lat, lng: building.lng },
        title: `${section.code} · ${building.name}`,
      }));
    }
  } catch {
    // Course locations remain available in the list below the map.
  }
}

async function initGoogleMap(host) {
  try {
    const maps = await loadGoogleMaps();
    const { Map } = await maps.importLibrary("maps");
    const googleMap = new Map(host, {
      center: MAP_CONFIG.center,
      zoom: MAP_CONFIG.zoom,
      mapId: MAP_CONFIG.googleMapId || "DEMO_MAP_ID",
      mapTypeId: "satellite",
      tilt: 67,
      heading: 0,
      gestureHandling: "greedy",
      streetViewControl: false,
      fullscreenControl: false,
    });
    map3d = { mode: "google", host, googleMap, target: resolveMapTarget() };
    const loading = $("#map-loading");
    if (loading) loading.style.display = "none";
    $("#map-fallback")?.setAttribute("hidden", "");
    updateMapLinks();
    refreshMapPins();
  } catch {
    initMapEmbed(host);
  }
}

function initMap() {
  if (!$("#map")) return;
  const loading = $("#map-loading");
  if (window.CAMPUS_MODEL_INITIALIZED && typeof window.renderCampusModel === "function") {
    if (loading) loading.hidden = true;
    map3d = { mode: "atlas" };
    updateMapLinks();
    refreshMapPins();
    return;
  }
  if (typeof window.renderCampusModel === "function") {
    if (loading) loading.style.display = "";
    map3d = { mode: "atlas" };
    window.renderCampusModel();
    updateMapLinks();
    onMapResize();
    refreshMapPins();
    return;
  }
  if (loading) loading.style.display = "none";
  const fallback = $("#map-fallback");
  if (fallback) fallback.hidden = false;
}

function onMapResize() {
  if (map3d?.googleMap) google.maps.event.trigger(map3d.googleMap, "resize");
}

function focusBuilding3D(value) {
  const target = resolveMapTarget(value);
  if (!map3d) initMap();
  updateMapLinks(target);
  if (map3d?.mode === "atlas" && typeof window.focusCampusModel === "function") {
    window.focusCampusModel(String(value && typeof value === "object" ? value.name : value || target.name));
    map3d.target = target;
    return;
  }
  if (map3d?.googleMap) {
    map3d.googleMap.panTo({ lat: target.lat, lng: target.lng });
    map3d.googleMap.setZoom(18);
    map3d.googleMap.setTilt?.(67);
    map3d.googleMap.setHeading?.(0);
    map3d.target = target;
  } else if (map3d?.iframe) {
    map3d.iframe.src = mapEmbedUrl(target);
    map3d.target = target;
  }
}

function refreshMapPins() {
  syncGoogleMapMarkers();
  renderMapList();
}

let highlightedMapBuilding = "";
// Day whose classes the map joins into a walking route: null = pick automatically, 0 = off.
let mapRouteDay = null;

function mapRouteDays(located) {
  const days = new Set();
  for (const { s } of located) {
    if (s.start == null) continue;
    for (const day of s.days || []) days.add(Number(day));
  }
  return [...days].filter((day) => day >= 1 && day <= 7).sort((a, b) => a - b);
}

function mapRouteStops(located, day) {
  const sections = located
    .filter(({ s }) => s.start != null && (s.days || []).map(Number).includes(day))
    .sort((a, b) => a.s.start - b.s.start);
  return sections.map(({ s, b }) => ({
    name: b.name, lat: b.lat, lng: b.lng, label: s.code,
    time: timeRangeLabel(s.start, s.end),
  }));
}

function renderMapRouteSummary(result = window.CAMPUS_ROUTE_RESULT) {
  const host = $("#map-route-legs");
  const total = $("#map-route-total");
  if (!host || !total) return;
  const legs = result?.legs || [];
  if (!legs.length) {
    total.textContent = "";
    host.innerHTML = mapRouteDay ? `<li class="map-route-empty">One class that day — no walk to plan.</li>` : "";
    return;
  }
  total.textContent = `${result.meters >= 1000 ? (result.meters / 1000).toFixed(1) + " km" : result.meters + " m"} · ${result.minutes} min`;
  host.innerHTML = legs.map((leg, index) => `<li>
      <span class="map-route-step">${index + 1}→${index + 2}</span>
      <span class="map-route-copy"><b>${esc(leg.from)} → ${esc(leg.to)}</b>
        <small>${leg.sameBuilding ? "Same building" : `${esc(leg.fromBuilding)} → ${esc(leg.toBuilding)}`}</small></span>
      <span class="map-route-time">${leg.sameBuilding ? "0 min" : `${leg.minutes} min`}<small>${leg.sameBuilding ? "" : (leg.offMap ? "~" : "") + leg.meters + " m"}</small></span>
    </li>`).join("");
}
window.addEventListener("campus-route", (event) => renderMapRouteSummary(event.detail));

function renderMapList() {
  const list = $("#map-list");
  const located = state.schedule
    .map((s) => ({ s, b: matchBuilding(s.location) }))
    .filter((x) => x.b);
  const courseTargets = new Map();
  for (const { s, b } of located) {
    if (!courseTargets.has(b.name)) {
      courseTargets.set(b.name, { name: b.name, lat: b.lat, lng: b.lng, codes: [] });
    }
    courseTargets.get(b.name).codes.push(s.code);
  }
  const routeDays = mapRouteDays(located);
  if (mapRouteDay && !routeDays.includes(mapRouteDay)) mapRouteDay = null;
  if (mapRouteDay == null) {
    const today = ((new Date().getDay() + 6) % 7) + 1;
    mapRouteDay = routeDays.includes(today) ? today : (routeDays[0] || 0);
  }
  const routeStops = mapRouteDay ? mapRouteStops(located, mapRouteDay) : [];
  window.updateCampusCourseTargets?.([...courseTargets.values()], { route: routeStops });
  if (!state.schedule.length) {
    list.innerHTML = `<div class="notice info">No courses selected.</div>`;
    return;
  }
  const routePanel = routeDays.length ? `<section class="map-route" aria-label="Walking route">
      <div class="map-route-head"><b>Walking route</b><span id="map-route-total"></span></div>
      <div class="map-route-days" role="group" aria-label="Route day">
        ${routeDays.map((day) => `<button type="button" data-route-day="${day}" aria-pressed="${day === mapRouteDay}">${DAY_MINI[day - 1]}</button>`).join("")}
        <button type="button" data-route-day="0" aria-pressed="${!mapRouteDay}">Off</button>
      </div>
      <ol class="map-route-legs" id="map-route-legs"></ol>
    </section>` : "";
  const pin = '<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 19C5 15 1 12 1 8a7 7 0 1 1 14 0c0 4-4 7-7 11Z"/><circle cx="8" cy="8" r="2.3"/></svg>';
  list.innerHTML = routePanel + state.schedule.map((section) => {
    const building = matchBuilding(section.location);
    const location = cleanLocation(section.location);
    const room = location.match(/^\s*(\d[\w-]*)\b/)?.[1];
    const where = building ? building.name + (room ? ` · Room ${room}` : "") : location || "Location TBA";
    const content = `<span class="map-course-pin">${building ? pin : ""}</span>
      <span class="map-course-copy"><b>${esc(section.code)}</b><span>${esc(section.title)}</span><small>${esc(where)}</small></span>`;
    return building
      ? `<button type="button" class="map-course-row" data-fly="${esc(building.name)}" aria-pressed="${building.name === highlightedMapBuilding}">${content}</button>`
      : `<div class="map-course-row">${content}</div>`;
  }).join("");
  renderMapRouteSummary();
  for (const button of list.querySelectorAll("[data-route-day]")) {
    button.addEventListener("click", () => {
      mapRouteDay = Number(button.dataset.routeDay);
      renderMapList();
    });
  }
  const rows = list.querySelectorAll("[data-fly]");
  for (const row of rows) {
    row.addEventListener("click", () => {
      highlightedMapBuilding = row.dataset.fly;
      for (const other of rows) other.setAttribute("aria-pressed",String(other.dataset.fly === highlightedMapBuilding));
      focusBuilding3D(row.dataset.fly);
    });
  }
}

/* ============================================================
 * 通用
 * ============================================================ */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => (t.hidden = true), 2200);
}

const DATA_STATUS_POLL_MS = 5 * 60 * 1000;
let courseDataRefreshPromise = null;
let latestDataStatus = {};

function formatDataDate(value) {
  const text = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "—";
  return new Date(`${text}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatSyncTime(value) {
  if (!value) return "";
  const source = String(value);
  const parsed = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(source)
    ? new Date(`${source}:00-05:00`)
    : new Date(source);
  if (Number.isNaN(parsed.getTime())) return source;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderDataFreshness(status = latestDataStatus) {
  const host = $("#data-as-of");
  if (!host) return;
  latestDataStatus = status;
  const isOxford = state.school === "miami";
  const history = dailyHistoryForTerm() || window.ENROLL_HISTORY || {};
  const matchesActiveTerm = !status.term || status.term === state.term;
  const dataThrough = isOxford
    ? OXFORD_CATALOG_SUMMARY.asOf
    : matchesActiveTerm
    ? status.dataThrough || history.latestDate || history.baseDate
    : history.latestDate || history.baseDate;
  const syncedAt = !isOxford && matchesActiveTerm
    ? status.lastSuccessfulSyncAt || status.snapshotUpdatedAt || history.updatedAt
    : history.updatedAt;
  const statusState = status.status || "ready";
  const snapshotLabel = "As of " + formatDataDate(dataThrough);
  $("#data-as-of-time").textContent = isOxford
    ? snapshotLabel
    : statusState === "syncing"
    ? "Checking now…"
    : !matchesActiveTerm ? snapshotLabel : syncedAt ? `Synced ${new Date(syncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "Sync pending";
  host.classList.toggle("is-syncing", statusState === "syncing");
  host.classList.toggle("is-error", statusState === "error");
  host.classList.toggle("is-stale", statusState === "ready" && Boolean(status.lastError));
  host.title = isOxford
    ? `Source: ${status.source || "Miami University Course List"} · ${OXFORD_CATALOG_SUMMARY.semesterCount} terms · ${OXFORD_CATALOG_SUMMARY.sectionCount} sections`
    : statusState === "error"
    ? `Last sync failed: ${status.lastError || "unknown error"}`
    : `Source: ${status.source || "Columbia course data"} · ${matchesActiveTerm ? "refreshed hourly" : "historical snapshot"}`;
  const hasNewData = matchesActiveTerm && Boolean(dataThrough && history.latestDate && dataThrough > history.latestDate);
  if (syncedAt && !isOxford && matchesActiveTerm) host.title += ` · Synced ${formatSyncTime(syncedAt)}`;
  if (dataThrough) host.title += " · " + snapshotLabel;
  $("#data-as-of-refresh").hidden = isOxford || !hasNewData;
}

function loadedCourseDataDate() {
  return state.courses.reduce((latest, course) => {
    const date = course.enrollLastDate || "";
    return date > latest ? date : latest;
  }, "");
}

async function refreshLoadedCourseData(status) {
  const incomingDate = status.dataThrough || "";
  if (
    status.status !== "ready" ||
    status.term !== state.term ||
    !incomingDate ||
    incomingDate <= loadedCourseDataDate()
  ) return false;
  if (courseDataRefreshPromise) return courseDataRefreshPromise;

  courseDataRefreshPromise = (async () => {
    try {
      const cacheKey = encodeURIComponent(status.lastSuccessfulSyncAt || incomingDate);
      const [coursesResponse, historyResponse] = await Promise.all([
        fetch(`data/courses-${state.term}.json?v=${cacheKey}`, { cache: "no-store" }),
        fetch(`data/enrollment-history/latest.js?v=${cacheKey}`, { cache: "no-store" }),
      ]);
      if (!coursesResponse.ok) throw new Error(`HTTP ${coursesResponse.status}`);
      const rows = await coursesResponse.json();
      if (!Array.isArray(rows) || !rows.length) throw new Error("Empty course dataset");

      COURSES_2027.splice(0, COURSES_2027.length, ...rows);
      TERM_DATA[state.term] = COURSES_2027;
      state.courses = COURSES_2027;
      groupedCache = null;
      sectionCache = null;

      if (historyResponse.ok) {
        const text = await historyResponse.text();
        const marker = text.indexOf("=");
        if (marker >= 0) {
          const history = JSON.parse(text.slice(marker + 1).trim().replace(/;\s*$/, ""));
          window.ENROLL_HISTORY = history;
          enrollHistoryCache.set(history.term, history);
        }
      }

      buildFilters();
      renderBrowse();
      renderPlanner();
      if (labIsVisible()) renderAnalysis();
      if (!$("#view-calendar").hidden) renderCalendar();
      if (!$("#modal").hidden && state.modalCourse?.code) {
        openCourse(state.modalCourse.code, state.modalCourse.sectionId);
      }
      document.fonts?.ready.then(fitCourseCardTitles);
      $("#data-as-of-refresh").hidden = true;
      toast(`Enrollment data updated to ${formatDataDate(incomingDate)}.`);
      return true;
    } catch (_) {
      $("#data-as-of-refresh").hidden = false;
      return false;
    } finally {
      courseDataRefreshPromise = null;
    }
  })();
  return courseDataRefreshPromise;
}

async function refreshDataFreshness() {
  if (state.school === "miami") {
    renderDataFreshness({
      status: "ready",
      source: "Miami University Course List",
      dataThrough: OXFORD_CATALOG_SUMMARY.asOf,
    });
    return;
  }
  try {
    let response = await fetch("/api/data-status", { cache: "no-store" });
    if (!response.ok) response = await fetch("data/sync-status.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const status = await response.json();
    latestDataStatus = status;
    renderDataFreshness(status);
    await refreshLoadedCourseData(status);
  } catch (_) {
    renderDataFreshness({ status: "ready", dataThrough: window.ENROLL_HISTORY?.latestDate });
  }
}

function bindDataFreshness() {
  renderDataFreshness();
  refreshDataFreshness();
  setInterval(refreshDataFreshness, DATA_STATUS_POLL_MS);
  $("#data-as-of-refresh")?.addEventListener("click", () => location.reload());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshDataFreshness();
  });
  document.querySelector(".nav")?.addEventListener("click", () => {
    setTimeout(refreshDataFreshness, 0);
  });
}

function closeCardAddMenus() {
  document.querySelectorAll(".card-add-menu.open").forEach((m) => {
    m.classList.remove("open");
    m.hidden = true;
  });
}

function setTermMenuOpen(open) {
  const menu = $("#term-menu");
  const btn = $("#term-menu-btn");
  if (!menu || !btn) return;
  clearTimeout(window._termMenuTimer);
  if (open) {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("open"));
    btn.setAttribute("aria-expanded", "true");
  } else {
    menu.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    window._termMenuTimer = setTimeout(() => {
      if (!menu.classList.contains("open")) menu.hidden = true;
    }, 180);
  }
}

/* ============================================================
 * 账户 / Google 登录
 * ============================================================ */
const AUTH_STORAGE_KEY = "cu-auth-user";
const AUTH_COOKIE = "antivergil-auth";

function loadAuthUser() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || "null"); } catch {}
  if (user?.email) return user;
  try {
    const entry = document.cookie.split("; ").find((item) => item.startsWith(`${AUTH_COOKIE}=`));
    user = entry ? JSON.parse(decodeURIComponent(entry.slice(AUTH_COOKIE.length + 1))) : null;
    if (user?.email) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    return user;
  } catch {
    return null;
  }
}
function saveAuthUser(user) {
  try { localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user)); } catch { /* ignore */ }
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_COOKIE}=${encodeURIComponent(JSON.stringify(user))}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
  } catch { /* ignore */ }
}
function clearAuthUser() {
  try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* ignore */ }
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } catch { /* ignore */ }
}

let authUser = loadAuthUser();
let googleScriptPromise = null;

function isValidEmail(value) {
  const email = String(value || "").trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

if (authUser && !isValidEmail(authUser.email || "")) {
  authUser = null;
  clearAuthUser();
}

function initialsOf(user) {
  const src = String((user && (user.name || user.email)) || "U").replace(/@.*/, "").trim();
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return (parts.length >= 2 ? parts[0][0] + parts[1][0] : src.slice(0, 2)).toUpperCase() || "U";
}

function renderRailBrand() {
  const btn = $("#topbar-account");
  document.body.classList.toggle("auth-authenticated", Boolean(authUser));
  if (!btn) return;
  if (authUser) {
    btn.classList.add("is-user");
    btn.title = authUser.email ? `${authUser.name || "Signed in"} · ${authUser.email}` : "Signed in";
    btn.setAttribute("aria-label", "Account");
    const chosenAvatar = currentProfile()?.avatarUrl || authUser.avatarUrl;
    const accountAvatar = allowedAvatar(chosenAvatar) ? chosenAvatar : authUser.picture;
    btn.style.cssText = accountAvatar && accountAvatar !== authUser.picture ? avatarFrameStyle(accountAvatar) : "";
    btn.innerHTML = accountAvatar
      ? `<img src="${esc(accountAvatar)}" alt="" referrerpolicy="no-referrer" />`
      : `<span class="topbar-initials">${esc(initialsOf(authUser))}</span>`;
  } else {
    btn.style.cssText = "";
    btn.classList.remove("is-user");
    btn.title = "Sign in";
    btn.setAttribute("aria-label", "Sign in");
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.1-6 7-6s6.2 2 7 6"/></svg>`;
  }
}

function googleConfigured() {
  const id = window.COLUMBIA_AUTH && window.COLUMBIA_AUTH.googleClientId;
  return !!id && /^https?:$/.test(location.protocol);
}

function openAccount() {
  if (!authUser) {
    redirectToLogin();
    return;
  }
  switchView("me");
}

function closeAccount() {
  const modal = $("#account-modal");
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = "";
}

function renderAccount() {
  const body = $("#account-body");
  if (!body) return;
  if (authUser) {
    const providerStatus = authUser.provider === "google"
      ? "Signed in with Google."
      : authUser.provider === "email"
        ? "Signed in with email."
        : "Signed in on this device.";
    const avatar = authUser.picture
      ? `<img src="${esc(authUser.picture)}" alt="" referrerpolicy="no-referrer" />`
      : `<span class="account-initials">${esc(initialsOf(authUser))}</span>`;
    body.innerHTML = `
      <div class="account-logo">CU</div>
      <h2 id="account-title">You're signed in</h2>
      <p>Your schedule, plan and preferences stay on this device.</p>
      <div class="account-user">
        ${avatar}
        <div>
          <div class="au-name">${esc(authUser.name || "Antivergil user")}</div>
          <div class="au-email">${esc(authUser.email || "")}</div>
        </div>
      </div>
      <div class="account-actions">
        <button class="primary" type="button" id="account-done">Done</button>
        <button type="button" id="account-profile">Edit profile</button>
        <button type="button" id="account-signout">Sign out</button>
      </div>
      <div class="account-status">${providerStatus}</div>
    `;
    $("#account-signout")?.addEventListener("click", signOut);
    $("#account-profile")?.addEventListener("click", () => location.assign("/onboarding/?edit=1"));
    $("#account-done")?.addEventListener("click", closeAccount);
    return;
  }

  const configured = googleConfigured();
  const fileHint = location.protocol === "file:"
    ? "Google sign-in needs the site served over http(s). Run <b>node serve.mjs</b> and open http://localhost:8000, or use the local preview below."
    : "Add your Google OAuth Client ID in <b>data/auth-config.js</b> to enable the official Google button.";
  const googleFallback = `
    <button class="google-btn" type="button" id="google-demo">
      <svg class="google-g" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
      Continue with Google
    </button>`;
  body.innerHTML = `
    <div class="account-logo">CU</div>
    <h2 id="account-title">Sign in</h2>
    <p>Continue with Google or an email account to personalise the planner.</p>
    <div class="account-google" id="google-button">${configured ? "" : googleFallback}</div>
    <div class="account-hint">${fileHint}</div>
  `;
  if (configured) setupGoogleSignIn($("#google-button"));
  $("#google-demo")?.addEventListener("click", previewSignIn);
}

function previewSignIn() {
  const email = window.prompt("Enter your email for preview sign-in:");
  if (email) localSignIn(email);
}

async function localSignIn(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!isValidEmail(clean)) {
    toast("Use a valid email address.");
    return false;
  }
  const name = clean.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  authUser = { name, email: clean, picture: null, provider: "local" };
  saveAuthUser(authUser);
  await syncSchoolForAccount();
  restoreProfileSchedule();
  renderCalendar();
  refreshMapPins();
  renderRailBrand();
  renderAccount();
  toast(`Signed in as ${clean}`);
  return true;
}

function loadGoogleScript() {
  if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("could not load Google Identity Services"));
    document.head.appendChild(s);
  });
  return googleScriptPromise;
}

async function setupGoogleSignIn(container) {
  if (!container) return;
  try {
    await loadGoogleScript();
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      throw new Error("Google Identity Services unavailable");
    }
    window.google.accounts.id.initialize({
      client_id: window.COLUMBIA_AUTH.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    window.google.accounts.id.renderButton(container, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "pill",
      logo_alignment: "left",
      width: 300,
    });
  } catch (err) {
    container.innerHTML = `<div class="account-hint">Google sign-in is unavailable: ${esc(err.message)}</div>`;
  }
}

async function handleGoogleCredential(response) {
  try {
    let b64 = String(response.credential || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    b64 += "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(b64));
    if (!isValidEmail(payload.email)) {
      authUser = null;
      clearAuthUser();
      renderRailBrand();
      toast("Use a valid Google account email.");
      return;
    }
    authUser = {
      name: payload.name,
      email: String(payload.email).toLowerCase(),
      picture: payload.picture,
      sub: payload.sub,
      provider: "google",
    };
    saveAuthUser(authUser);
    await syncSchoolForAccount();
    restoreProfileSchedule();
    renderCalendar();
    refreshMapPins();
    renderRailBrand();
    renderAccount();
    toast(`Signed in as ${authUser.email}`);
  } catch {
    toast("Google sign-in failed.");
  }
}

let friendsGoogleCredential = "";
const friendsEmailAuthEndpoint = new URL("/api/email-auth", window.COLUMBIA_AUTH?.scheduleApi || location.origin).href;

function setFriendsGoogleStatus(message, error = false) {
  window.CampusSocial?.setGoogleConnectStatus(message, error);
}

async function finishFriendsGoogleConnection(result) {
  if (!result?.token || !result.user) throw new Error("Google connection could not be completed. Try again.");
  localStorage.setItem("antivergil-schedule-session", JSON.stringify({ sub: result.user.sub, token: result.token }));
  authUser = { ...result.user, email: String(result.user.email || "").toLowerCase() };
  saveAuthUser(authUser);
  await syncSchoolForAccount();
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_COOKIE}=${encodeURIComponent(JSON.stringify(authUser))}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
  } catch { /* local storage remains the primary session */ }
  friendsGoogleCredential = "";
  renderRailBrand();
  renderAccount();
  restoreProfileSchedule();
  renderCalendar();
  refreshMapPins();
  renderMyPage();
  refreshCloudSchedule({ force: true, repaint: true });
  setFriendsGoogleStatus("Connected. Friends are ready.");
  toast("Google connected.");
}

async function requestFriendsGoogleAuth(credential, code = "") {
  const payloadPart = String(credential || "").split(".")[1];
  if (!payloadPart) throw new Error("Google sign-in expired. Try again.");
  let payload;
  try {
    const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    payload = JSON.parse(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)));
  } catch { throw new Error("Google sign-in could not be verified. Try again."); }
  const selectedEmail = String(payload.email || "").toLowerCase();
  if (!payload.email_verified || selectedEmail !== String(authUser?.email || "").toLowerCase()) {
    throw new Error("Choose the Google account that matches this profile email.");
  }
  const response = await fetch(friendsEmailAuthEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential, ...(code ? { code } : {}) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Google connection failed. Try again.");
  if (result.token && result.user) {
    await finishFriendsGoogleConnection(result);
    return;
  }
  if (result.sent && result.email) {
    friendsGoogleCredential = credential;
    window.CampusSocial?.showGoogleVerification(result.email);
    return;
  }
  throw new Error("Google connection could not be completed. Try again.");
}

async function startFriendsGoogleConnection() {
  if (!authUser || authUser.sub) return;
  setFriendsGoogleStatus("Checking Google sign-in…");
  try {
    if (!googleConfigured()) throw new Error("Google sign-in is unavailable right now.");
    await loadGoogleScript();
    if (!window.google?.accounts?.id) throw new Error("Google sign-in is unavailable right now.");
    window.google.accounts.id.initialize({
      client_id: window.COLUMBIA_AUTH.googleClientId,
      callback: async ({ credential }) => {
        setFriendsGoogleStatus("Connecting your account…");
        try { await requestFriendsGoogleAuth(credential); }
        catch (error) {
          try { sessionStorage.removeItem("antivergil-friends-google-onetap"); } catch {}
          setFriendsGoogleStatus(error.message || "Google connection failed.", true);
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
      login_hint: authUser.email,
    });
    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed?.()) {
        try { sessionStorage.removeItem("antivergil-friends-google-onetap"); } catch {}
        setFriendsGoogleStatus("Friends will be ready when you sign in with Google.");
      }
    });
  } catch (error) {
    try { sessionStorage.removeItem("antivergil-friends-google-onetap"); } catch {}
    setFriendsGoogleStatus(error.message || "Google connection failed.", true);
  }
}

document.addEventListener("campus-google-verification", async (event) => {
  if (!friendsGoogleCredential) return;
  setFriendsGoogleStatus("Verifying your email…");
  try { await requestFriendsGoogleAuth(friendsGoogleCredential, event.detail?.code || ""); }
  catch (error) { setFriendsGoogleStatus(error.message || "The code could not be verified.", true); }
});

const POINT_LEVELS = [
  { id: "newcomer", label: "Newcomer", level: 0, min: 0 },
  { id: "contributor", label: "Contributor", level: 1, min: 1 },
  { id: "curator", label: "Curator", level: 2, min: 10 },
  { id: "archivist", label: "Archivist", level: 3, min: 25 },
  { id: "luminary", label: "Luminary", level: 4, min: 50 },
];

function pointLevel(points) {
  return [...POINT_LEVELS].reverse().find((level) => points >= level.min) || POINT_LEVELS[0];
}

const AVATAR_CHOICES = [
  ["landscape-01", "Landscape", "photo-1470770841072-f978cf4d019e"],
  ["landscape-02", "Landscape", "photo-1500530855697-b586d89ba3ee"],
  ["landscape-03", "Landscape", "photo-1501785888041-af3ef285b470"],
  ["animal-01", "Animal", "photo-1517849845537-4d257902454a"],
  ["animal-02", "Animal", "photo-1574158622682-e40e69881006"],
  ["animal-03", "Animal", "photo-1518791841217-8f162f1e1131"],
].map(([id, category, photo]) => ({
  id,
  category,
  url: `https://images.unsplash.com/${photo}?w=256`,
}));
const AVATAR_URLS = new Set(AVATAR_CHOICES.map((avatar) => avatar.url));
const AVATAR_BUILDER_OPTIONS = {
  hairVariant: [
    "short01", "short02", "short03", "short04", "short05", "short06", "short07", "short08",
    "short09", "short10", "short11", "short12", "short13", "short14", "short15", "short16",
    "short17", "short18", "short19", "long01", "long02", "long03", "long04", "long05", "long06",
    "long07", "long08", "long09", "long10", "long11", "long12", "long13", "long14", "long15",
    "long16", "long17", "long18", "long19", "long20", "long21", "long22", "long23", "long24",
    "long25", "long26",
  ],
  eyesVariant: Array.from({ length: 26 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
  eyebrowsVariant: Array.from({ length: 15 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
  mouthVariant: Array.from({ length: 30 }, (_, index) => `variant${String(index + 1).padStart(2, "0")}`),
  glassesVariant: ["none", "variant01", "variant02", "variant03", "variant04", "variant05"],
  earringsVariant: ["none", "variant01", "variant02", "variant03", "variant04", "variant05"],
  detailsVariant: ["none", "freckles", "blush", "birthmark", "mustache"],
  hairColor: ["171412", "4d2d1b", "7a3f24", "b77b45", "d9bc7a", "7a6d65", "c4c4c4", "2f6f6b", "385786", "664c7a"],
  skinColor: ["f5d0b5", "e8b894", "cf956d", "ad7048", "81512f", "5d3924", "f1c1a3", "d9a27f"],
  backgroundColor: ["f2efe6", "e9e6dd", "dfded8", "dfeadc", "e5edf6", "f5e6dc", "f0e4f2", "1f2327", "transparent"],
};
const AVATAR_OPTION_LABELS = {
  hairVariant: {
    short01: "Side part", short02: "Tousled crop", short03: "Wavy crop", short04: "Short crop",
    short05: "Top knot", short06: "Long fringe", short07: "Messy side", short08: "Tapered crop",
    short09: "Layered short", short10: "Center part", short11: "Side swept", short12: "Mini side",
    short13: "Clean crop", short14: "Slick side", short15: "Faux hawk", short16: "Spiky",
    short17: "Curly crop", short18: "Curly top", short19: "Buzz cut", long01: "Classic bob",
    long02: "Wavy bob", long03: "Flower crown", long04: "Side bangs", long05: "Long bob",
    long06: "Long curls", long07: "Blunt bangs", long08: "Braided crown", long09: "Shoulder waves",
    long10: "Top bun", long11: "High bun", long12: "Side bun", long13: "Double buns",
    long14: "Low pigtails", long15: "High pigtails", long16: "Side braid", long17: "Short curls",
    long18: "Side flower", long19: "Ponytail", long20: "Curtain fringe", long21: "Curly bangs",
    long22: "Big curls", long23: "Space buns", long24: "Curly shoulder", long25: "Slick bun",
    long26: "Straight fringe",
  },
  eyesVariant: {
    variant01: "Wide round", variant02: "Bright side", variant03: "Curious up", variant04: "Narrow calm",
    variant05: "Sleepy soft", variant06: "Side glance", variant07: "Surprised", variant08: "Round side",
    variant09: "Wide curious", variant10: "Playful round", variant11: "Soft round", variant12: "Downcast",
    variant13: "Side sleepy", variant14: "Narrow gaze", variant15: "Glance up", variant16: "Cool side",
    variant17: "Low gaze", variant18: "Unimpressed", variant19: "Happy closed", variant20: "Peaceful closed",
    variant21: "Wink", variant22: "Side eye", variant23: "Big side", variant24: "Inquisitive",
    variant25: "Alarmed", variant26: "Confident side",
  },
  eyebrowsVariant: {
    variant01: "Bold straight", variant02: "Soft outward", variant03: "Soft straight", variant04: "Confident arch",
    variant05: "Rounded arch", variant06: "Raised thin", variant07: "Worried arch", variant08: "Raised",
    variant09: "Curved", variant10: "Relaxed flat", variant11: "High arch", variant12: "Inner raised",
    variant13: "Concerned", variant14: "Slim arch", variant15: "Soft angled",
  },
  mouthVariant: {
    variant01: "Small smile", variant02: "Neutral", variant03: "Tiny smile", variant04: "Straight",
    variant05: "Warm smile", variant06: "Rosy smile", variant07: "Surprised", variant08: "Calm",
    variant09: "Half smile", variant10: "Concerned", variant11: "Gritted teeth", variant12: "Tongue out",
    variant13: "Open frown", variant14: "Speaking", variant15: "Open gasp", variant16: "Playful tongue",
    variant17: "Serious", variant18: "O-shaped", variant19: "Closed smile", variant20: "Side smile",
    variant21: "Soft grin", variant22: "Wide grin", variant23: "Big smile", variant24: "Tongue grin",
    variant25: "Laughing", variant26: "Toothy smirk", variant27: "Open laugh", variant28: "Cheeky tongue",
    variant29: "Smirk", variant30: "Talking smile",
  },
  glassesVariant: {
    none: "None", variant01: "Sunglasses", variant02: "Round frames",
    variant03: "Wire glasses", variant04: "Aviators", variant05: "Reading glasses",
  },
  earringsVariant: {
    none: "None", variant01: "Statement", variant02: "Pearl stud",
    variant03: "Gold hoop", variant04: "Small stud", variant05: "Double stud",
  },
  detailsVariant: {
    none: "None", freckles: "Freckles", blush: "Blush", birthmark: "Birthmark", mustache: "Mustache",
  },
};
const AVATAR_BUILDER_DEFAULT = {
  hairVariant: "short05",
  eyesVariant: "variant07",
  eyebrowsVariant: "variant03",
  mouthVariant: "variant08",
  glassesVariant: "none",
  earringsVariant: "none",
  detailsVariant: "none",
  hairColor: "4d2d1b",
  skinColor: "e8b894",
  backgroundColor: "e9e6dd",
  flip: "none",
  avatarX: 0,
  avatarY: 0,
};
let avatarBuilderState = null;

function clampAvatarPosition(value) {
  return Math.min(30, Math.max(-30, Math.round(Number(value) || 0)));
}

function avatarFrameState(avatarUrl) {
  const state = { x: 0, y: 0, background: "" };
  try {
    const url = new URL(avatarUrl);
    const frame = new URLSearchParams(url.hash.slice(1));
    const background = url.searchParams.get("backgroundColor") || frame.get("bg");
    if (background === "transparent") state.background = "transparent";
    else if (/^[0-9a-f]{6}$/i.test(background || "")) state.background = `#${background}`;
    state.x = clampAvatarPosition(frame.get("ax"));
    state.y = clampAvatarPosition(frame.get("ay"));
  } catch {}
  return state;
}

function avatarFrameStyle(avatarUrl) {
  const frame = avatarFrameState(avatarUrl);
  return [
    `--avatar-x:${frame.x}%`,
    `--avatar-y:${frame.y}%`,
    frame.background && frame.background !== "transparent" ? `--avatar-background:${frame.background}` : "",
  ].filter(Boolean).join(";");
}

function avatarBuilderUrl(state, size = 256) {
  const params = new URLSearchParams({
    seed: "antivergil-avatar",
    size: String(size),
    hair: state.hairVariant,
    hairColor: state.hairColor,
    skinColor: state.skinColor,
    eyes: state.eyesVariant,
    eyebrows: state.eyebrowsVariant,
    mouth: state.mouthVariant,
    backgroundColor: state.backgroundColor,
  });
  if (state.flip === "horizontal") params.set("flip", "true");
  for (const [key, probability] of [
    ["glassesVariant", "glassesProbability", "glasses"],
    ["earringsVariant", "earringsProbability", "earrings"],
    ["detailsVariant", "featuresProbability", "features"],
  ]) {
    if (state[key] !== "none") {
      params.set(probability.slice(0, -"Probability".length), state[key]);
      params.set(probability, "100");
    }
  }
  const frame = new URLSearchParams();
  const avatarX = clampAvatarPosition(state.avatarX);
  const avatarY = clampAvatarPosition(state.avatarY);
  if (avatarX) frame.set("ax", String(avatarX));
  if (avatarY) frame.set("ay", String(avatarY));
  const hash = frame.toString();
  return `https://api.dicebear.com/9.x/adventurer/png?${params}${hash ? `#${hash}` : ""}`;
}

function isAllowedDiceBearAvatar(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "api.dicebear.com"
      || !/^\/9\.x\/adventurer\/png$/.test(parsed.pathname)) return false;
    const allowed = new Set([
      "seed", "size", "hair", "hairColor", "skinColor", "eyes",
      "eyebrows", "mouth", "backgroundColor", "flip",
      "glasses", "glassesProbability", "earrings", "earringsProbability",
      "features", "featuresProbability",
    ]);
    return [...parsed.searchParams].every(([key, value]) =>
      allowed.has(key) && /^[\w-]{1,24}$/.test(value));
  } catch {
    return false;
  }
}

function allowedAvatar(url) {
  const value = String(url || "");
  return AVATAR_URLS.has(value) || isAllowedDiceBearAvatar(value);
}

function replaceRetiredForestAvatar() {
  const profile = authUser?.email ? window.AntivergilProfile?.read?.(authUser.email) : null;
  if (!profile?.avatarUrl || !window.AntivergilProfile?.parseForestHeroAvatar?.(profile.avatarUrl)) return false;
  const avatarUrl = avatarBuilderUrl(AVATAR_BUILDER_DEFAULT);
  const saved = window.AntivergilProfile?.save?.({ ...profile, avatarUrl });
  if (!saved) return false;
  authUser = { ...authUser, avatarUrl };
  saveAuthUser(authUser);
  if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profileAvatar) {
    window.AntivergilScheduleCloud.profileAvatar(authUser, avatarUrl).catch(() => {});
  }
  return true;
}

const remoteProfilesLoading = new Map();
const remoteProfilesLoaded = new Map();
const REMOTE_PROFILE_CACHE_MS = 300000;

function hydrateRemoteProfile() {
  if (!authUser?.sub || !window.AntivergilScheduleCloud?.profile) return;
  if (remoteProfilesLoading.has(authUser.sub)) return;
  const lastLoaded = remoteProfilesLoaded.get(authUser.sub);
  if (lastLoaded && Date.now() - lastLoaded < REMOTE_PROFILE_CACHE_MS) return;
  const account = authUser.sub;
  const request = window.AntivergilScheduleCloud.profile(authUser)
    .then(async (result) => {
      remoteProfilesLoaded.set(account, Date.now());
      if (authUser?.sub !== account) return false;
      if (!result?.profile?.avatarUrl && authUser.avatarUrl && window.AntivergilScheduleCloud?.profileAvatar) {
        try {
          await window.AntivergilScheduleCloud.profileAvatar(authUser, authUser.avatarUrl, { onlyIfMissing: true });
        } catch {}
      }
      if (!result?.profile) return false;
      const restored = window.AntivergilProfile?.rememberRemote?.(result.profile, authUser.email);
      if (restored) {
        restoreAcademicRecord();
        renderRailBrand();
      }
      if (restored && document.body.dataset.view === "me") renderMyPage();
      else if (restored && document.body.dataset.view === "planner") renderPlanner();
      return Boolean(restored);
    })
    .catch(() => false)
    .finally(() => remoteProfilesLoading.delete(account));
  remoteProfilesLoading.set(account, request);
}

let profilePlazaActivityRequest = 0;

async function hydrateProfilePlazaActivity() {
  const list = $("#plaza-activity-list");
  if (!list) return;
  const requestId = ++profilePlazaActivityRequest;
  if (!authUser?.sub || !window.AntivergilScheduleCloud?.plaza) {
    list.innerHTML = '<div class="my-panel-empty">Sign in to see your Plaza activity.</div>';
    return;
  }
  list.innerHTML = '<div class="my-panel-empty">Loading Plaza activity…</div>';
  try {
    const result = await window.AntivergilScheduleCloud.plaza(authUser);
    if (requestId !== profilePlazaActivityRequest) return;
    const activity = (Array.isArray(result?.activity) ? result.activity : [])
      .sort((left, right) => Date.parse(right.createdAt || 0) - Date.parse(left.createdAt || 0))
      .slice(0, 8);
    list.innerHTML = activity.length
      ? activity.map((item) => `<a class="my-plaza-activity" href="/plaza/#post-${encodeURIComponent(item.postId)}">
          <b>${esc(item.title || "Plaza discussion")}</b>
        </a>`).join("")
      : '<div class="my-panel-empty">No Plaza posts or replies yet.</div>';
  } catch {
    if (requestId !== profilePlazaActivityRequest) return;
    list.innerHTML = '<div class="my-panel-empty">Plaza activity is unavailable right now.</div>';
  }
}

function academicGradeOptions(selected = "A") {
  return (window.AntivergilProfile?.GRADE_OPTIONS || [])
    .map((grade) => `<option value="${esc(grade.id)}"${grade.id === selected ? " selected" : ""}>${esc(grade.id)}${grade.points == null ? " · no GPA" : ""}</option>`)
    .join("");
}

function academicRecordMarkup() {
  const summary = window.AntivergilProfile?.academicSummary?.(state.completedCourses) || {
    gpa: null,
    gpaCredits: 0,
    earnedCredits: 0,
    gradedCourses: 0,
    totalCourses: state.completedCourses.length,
    scale: "4.30",
  };
  const courses = Array.isArray(state.completedCourses) ? state.completedCourses : [];
  return `<section class="my-panel my-academic-panel">
    <div class="my-academic-head">
      <div>
        <span class="my-profile-overline">Academic record</span>
        <h2>Completed courses</h2>
        <p>Your saved grades and credits are used by prerequisite checks, planning, and the site assistant. GPA is a calculated estimate, not an official transcript.</p>
      </div>
      <div class="my-gpa-summary" aria-label="Cumulative GPA">
        <span>Cumulative GPA</span>
        <b>${summary.gpa == null ? "—" : Number(summary.gpa).toFixed(2)}</b>
        <small>${summary.gpaCredits ? `${summary.gpaCredits} GPA credits · ${summary.scale} scale` : `No graded credits yet · ${summary.scale} scale`}</small>
      </div>
    </div>
    <form class="my-academic-form" data-completed-course-form>
      <div class="my-academic-code-field">
        <label for="my-academic-code">Course code</label>
        <input id="my-academic-code" name="code" required maxlength="24" autocomplete="off" placeholder="e.g. COMS W1004">
        <div class="my-academic-course-results" data-academic-course-results role="listbox" hidden></div>
      </div>
      <label>Course title<input name="title" maxlength="180" placeholder="Optional title"></label>
      <label>Grade<select name="grade">${academicGradeOptions()}</select></label>
      <label>Credits<input name="credits" type="number" min="0" max="12" step="0.5" value="3" required></label>
      <label>Term<input name="term" maxlength="32" placeholder="e.g. 2025-Fall"></label>
      <button type="submit">Add course</button>
    </form>
    <p class="my-academic-message" data-academic-message role="status" hidden></p>
    <div class="my-academic-meta">
      <span>${summary.totalCourses} ${summary.totalCourses === 1 ? "course" : "courses"}</span>
      <span>${summary.earnedCredits} credits earned</span>
      <span>${summary.gradedCourses} grades included</span>
      <span>P / NP / W / AUD / IP excluded from GPA</span>
    </div>
    ${courses.length ? `<div class="my-completed-course-list">${courses.map((course) => `
      <div class="my-completed-course-row">
        <button type="button" class="my-completed-course-open" data-academic-course-open="${esc(course.code)}">
          <b>${esc(course.code)}</b>
          <span>${esc(course.title || "Course title not saved")}</span>
          ${course.term ? `<small>${esc(course.term)}</small>` : ""}
        </button>
        <label><span>Grade</span><select data-academic-grade="${esc(course.code)}">${academicGradeOptions(course.grade)}</select></label>
        <label><span>Credits</span><input data-academic-credits="${esc(course.code)}" type="number" min="0" max="12" step="0.5" value="${esc(course.credits)}"></label>
        <button type="button" class="my-completed-course-remove" data-academic-remove="${esc(course.code)}" aria-label="Remove ${esc(course.code)} from academic record" title="Remove">×</button>
      </div>`).join("")}</div>`
      : '<div class="dept-empty my-empty"><b>No completed courses saved.</b><span>Add your first course above to calculate GPA and improve planning.</span></div>'}
  </section>`;
}

function academicSummaryCardMarkup() {
  const summary = window.AntivergilProfile?.academicSummary?.(state.completedCourses) || {
    gpa: null,
    gpaCredits: 0,
    earnedCredits: 0,
    totalCourses: state.completedCourses.length,
    scale: "4.30",
  };
  return `<a class="my-academic-summary-card" href="/academic/" aria-label="Open academic record">
    <span class="my-profile-overline">Academic record</span>
    <span class="my-academic-summary-main">
      <strong>${summary.gpa == null ? "—" : Number(summary.gpa).toFixed(2)}</strong>
      <span><b>GPA</b><small>${summary.gpaCredits} graded credits</small></span>
    </span>
    <span class="my-academic-summary-meta"><span>${summary.totalCourses} courses</span><span>${summary.earnedCredits} credits</span></span>
  </a>`;
}

function bindAcademicRecordPanel(host) {
  const form = host.querySelector("[data-completed-course-form]");
  if (!form) return;
  const message = host.querySelector("[data-academic-message]");
  const codeInput = form.elements.code;
  const titleInput = form.elements.title;
  const creditsInput = form.elements.credits;
  const results = host.querySelector("[data-academic-course-results]");
  const setMessage = (text) => {
    if (!message) return;
    message.textContent = text || "";
    message.hidden = !text;
  };
  const chooseCourse = (course) => {
    if (!course) return;
    codeInput.value = course.code;
    titleInput.value = course.title || titleInput.value;
    creditsInput.value = String(course.credits ?? 3);
    if (results) results.hidden = true;
    titleInput.focus();
  };
  const renderCourseResults = () => {
    if (!results) return;
    const query = String(codeInput.value || "").trim().toLowerCase();
    const queryKey = normCode(query);
    if (query.length < 2) {
      results.hidden = true;
      results.innerHTML = "";
      return;
    }
    const matches = academicCatalogCourses()
      .map((course) => ({
        course,
        score: normCode(course.code) === queryKey ? 1000
          : normCode(course.code).startsWith(queryKey) ? 600
            : normCode(course.code).includes(queryKey) ? 400
              : course.title.toLowerCase().includes(query) ? 200 : 0,
      }))
      .filter((item) => item.score > 0)
      .sort((left, right) => right.score - left.score || left.course.code.localeCompare(right.course.code))
      .slice(0, 8)
      .map((item) => item.course);
    results.innerHTML = matches.length
      ? matches.map((course) => `<button type="button" role="option" data-academic-course-code="${esc(course.code)}" data-academic-course-title="${esc(course.title)}" data-academic-course-credits="${esc(course.credits)}"><b>${esc(course.code)}</b><span>${esc(course.title || "Course")}</span><small>${esc(course.credits)} cr</small></button>`).join("")
      : '<p>No matching course. You can still enter it manually.</p>';
    results.hidden = false;
    results.querySelectorAll("[data-academic-course-code]").forEach((button) => {
      button.addEventListener("click", () => chooseCourse({
        code: button.dataset.academicCourseCode,
        title: button.dataset.academicCourseTitle,
        credits: Number(button.dataset.academicCourseCredits) || 3,
      }));
    });
  };
  codeInput.addEventListener("input", renderCourseResults);
  codeInput.addEventListener("change", () => {
    const match = lookupAcademicCourse(codeInput.value);
    if (!match) return;
    if (!titleInput.value.trim()) titleInput.value = match.title;
    if (Number(creditsInput.value) === 3) creditsInput.value = String(match.credits);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const code = normCode(data.get("code"));
    if (!code) {
      setMessage("Enter a course code.");
      codeInput.focus();
      return;
    }
    const entry = {
      code,
      title: String(data.get("title") || "").trim() || lookupAcademicCourse(code)?.title || "",
      grade: String(data.get("grade") || "A"),
      credits: Number(data.get("credits")),
      term: String(data.get("term") || "").trim(),
      updatedAt: new Date().toISOString(),
    };
    const next = [entry, ...state.completedCourses.filter((course) => normCode(course.code) !== code)];
    try {
      const saved = await saveAcademicRecord(next);
      renderMyPage();
      toast(saved.synced ? `${code} added and synced.` : `${code} saved to your profile.`);
    } catch (error) {
      setMessage(error.message || "The course could not be saved.");
    }
  });
  host.querySelectorAll("[data-academic-grade]").forEach((select) => {
    select.addEventListener("change", async () => {
      const code = normCode(select.dataset.academicGrade);
      const next = state.completedCourses.map((course) => normCode(course.code) === code
        ? { ...course, grade: select.value, updatedAt: new Date().toISOString() }
        : course);
      try {
        await saveAcademicRecord(next);
        renderMyPage();
        toast(`${code} grade updated.`);
      } catch (error) {
        toast(error.message || "The grade could not be saved.");
      }
    });
  });
  host.querySelectorAll("[data-academic-credits]").forEach((input) => {
    input.addEventListener("change", async () => {
      const code = normCode(input.dataset.academicCredits);
      const next = state.completedCourses.map((course) => normCode(course.code) === code
        ? { ...course, credits: Number(input.value), updatedAt: new Date().toISOString() }
        : course);
      try {
        await saveAcademicRecord(next);
        renderMyPage();
        toast(`${code} credits updated.`);
      } catch (error) {
        toast(error.message || "The credits could not be saved.");
      }
    });
  });
  host.querySelectorAll("[data-academic-remove]").forEach((button) => {
    button.addEventListener("click", async () => {
      const code = normCode(button.dataset.academicRemove);
      const next = state.completedCourses.filter((course) => normCode(course.code) !== code);
      try {
        await saveAcademicRecord(next);
        renderMyPage();
        toast(`${code} removed from your academic record.`);
      } catch (error) {
        toast(error.message || "The course could not be removed.");
      }
    });
  });
  host.querySelectorAll("[data-academic-course-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const code = normCode(button.dataset.academicCourseOpen);
      if (state.courses.some((course) => normCode(course.code) === code)) openCourse(code);
      else location.assign(`/search/?q=${encodeURIComponent(code)}`);
    });
  });
}

let profileMembershipState = null;
let profileRestrictionState = null;

function profileMembershipMarkup(subscription) {
  if (!subscription) return "";
  const membershipEnd = new Date(subscription.currentPeriodEnd || "").getTime();
  const membershipStart = new Date(
    subscription.currentPeriodStart || (Number.isNaN(membershipEnd) ? "" : membershipEnd - 30 * 24 * 60 * 60 * 1000),
  ).getTime();
  const remaining = Math.max(0, membershipEnd - Date.now());
  const duration = Math.max(1, membershipEnd - membershipStart);
  const progress = Number.isNaN(membershipEnd)
    ? 0
    : Math.max(0, Math.min(100, Math.round(remaining / duration * 100)));
  const daysLeft = Math.floor(remaining / 86400000);
  const hoursLeft = Math.max(1, Math.ceil(remaining % 86400000 / 3600000));
  const countdown = remaining <= 0
    ? "Membership ended"
    : daysLeft > 0 ? `${daysLeft}d ${hoursLeft}h left` : `${hoursLeft}h left`;
  const status = subscription.status === "past_due"
    ? "Payment needs attention"
    : subscription.source === "promo" || subscription.cancelAtPeriodEnd
      ? countdown
      : `Renews in ${countdown.replace(" left", "")}`;
  const date = Number.isNaN(membershipEnd)
    ? ""
    : new Date(membershipEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dateCopy = `${subscription.source === "promo" || subscription.cancelAtPeriodEnd ? "Ends" : "Renews"} ${date}`;
  const kind = subscription.source === "promo" ? "Supporter · 7-day" : "Supporter · Monthly";
  return `<button class="my-membership-badge" type="button" data-profile-membership-action data-membership-source="${subscription.source === "promo" ? "promo" : "stripe"}" style="--membership-progress:${progress}%" title="${esc(kind)} · ${esc(dateCopy)} · ${progress}% remaining" aria-label="${subscription.source === "promo" ? "Membership status" : "Manage membership"}: ${esc(status)}">
    <span>Supporter</span><b>${esc(status)}</b>
  </button>`;
}

function applyProfileMembership(subscription) {
  const hadLabAccess = labHasAccess();
  profileMembershipState = subscription || null;
  if (hadLabAccess !== labHasAccess() && typeof labIsVisible === "function" && labIsVisible()) renderAnalysis();
  const root = document.querySelector("[data-profile-membership]");
  if (!root) return;
  const markup = profileMembershipMarkup(profileMembershipState);
  root.hidden = !markup;
  root.innerHTML = markup;
  const action = root.querySelector("[data-profile-membership-action]");
  action?.addEventListener("click", async () => {
    if (action.dataset.membershipSource === "promo") {
      location.assign("/points/add/");
      return;
    }
    const cloud = window.AntivergilScheduleCloud;
    if (!cloud?.billing || !authUser) return;
    action.disabled = true;
    try {
      const result = await cloud.billing(authUser, { action: "portal" });
      if (!result?.url) throw new Error("Membership management is unavailable.");
      location.assign(result.url);
    } catch (error) {
      action.disabled = false;
      toast(error.message || "Membership management is unavailable.");
    }
  });
}

function applyProfileRestriction(restriction) {
  profileRestrictionState = restriction || null;
  const root = document.querySelector("[data-profile-restriction]");
  if (!root) return;
  const dates = [
    restriction?.uploadsMutedUntil,
    restriction?.communityMutedUntil,
    restriction?.pointsMutedUntil,
  ].map((value) => value ? new Date(value).getTime() : 0)
    .filter((value) => Number.isFinite(value) && value > Date.now())
    .sort((a, b) => b - a);
  if (!dates.length) {
    root.hidden = true;
    root.innerHTML = "";
    return;
  }
  const lift = new Date(dates[0]).toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  root.hidden = false;
  root.title = `${restriction.reason || "Community Guidelines restriction"} · Lifts ${lift}`;
  root.innerHTML = `<span>Restricted</span><b>Lifts ${esc(lift)}</b>`;
}

function renderMyPage() {
  const host = $("#my-page");
  const friendsPanel = $("#campus-friends");
  if (!host) return;
  if (!authUser) {
    redirectToLogin("/account/");
    return;
  }
  hydrateRemoteProfile();
  window.CampusSocial?.setAccount(authUser, state.term);
  const ratings = Object.entries(readCourseRatings())
    .map(([code, value]) => ({ code, value: Number(value?.value) || 0 }))
    .filter((item) => item.value > 0)
    .sort((a, b) => a.code.localeCompare(b.code));
  const plannedCodes = [...new Set(state.planBuckets.flat().map(normCode))];
  const calendarCourses = state.schedule.length;
  const currentCourses = getGrouped();
  const titleForCode = (code) => currentCourses.find((course) => course.code === code)?.title || "Course";
  const friendCode = String(window.CampusSocial?.getFriendCode?.() || "");
  const friendCodePending = !friendCode && Boolean(authUser.sub) && Boolean(window.AntivergilScheduleCloud?.social);
  const level = pointLevel(profileBalance && profileBalance.subject === authUser.sub ? profileBalance.lifetime : 0);
  const profile = currentProfile();
  const majorOption = profile ? window.AntivergilProfile.major(profile) : null;
  const majorFullLabel = profile ? window.AntivergilProfile.majorLabel(profile) : "";
  const majorShortLabel = majorOption?.deptCodes?.[0]
    || String(majorOption?.id || "").replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
    || majorFullLabel;
  const selectedAvatar = String(profile?.avatarUrl || authUser.avatarUrl || "");
  const avatarUrl = allowedAvatar(selectedAvatar) ? selectedAvatar : "";
  const avatar = avatarUrl
    ? `<img src="${esc(avatarUrl)}" alt="" referrerpolicy="no-referrer" />`
    : `<span>${esc(initialsOf(authUser))}</span>`;
  host.innerHTML = `
    <details class="profile-notice">
      <summary aria-label="Read the user notice"><span>About this project</span></summary>
      <div class="profile-notice-content">
        <h2>A note about Antivergil</h2>
        <p>Antivergil is an independent student project created to help students explore courses and organize their studies while respecting academic integrity and university policies. Please use official university resources for registration and academic requirements.</p>
        <p>This is a personal, independent, non-profit vibe coding learning project. It is not an official university service.</p>
        <p>The “anti” in Antivergil is intended to suggest a contrast with the more formal experience of Vergil: a lighter, more relaxed way to explore course information. It is not intended to express opposition to the university. The name was also chosen with the logo and visual design in mind; if it causes any offense, we hope you will understand the intention behind it.</p>
      </div>
    </details>
    <div class="my-overview-grid">
      <header class="my-hero">
        <div class="my-identity">
          <span class="my-avatar-wrap">
            <button class="my-avatar" type="button" data-open-avatar-builder aria-label="Edit profile avatar" title="Edit profile avatar"${avatarUrl ? ` style="${avatarFrameStyle(avatarUrl)}"` : ""}>${avatar}</button>
          </span>
          <div class="my-identity-copy">
            <div class="my-name-row">
              <h1><button class="my-name-button" type="button" data-edit-display-name aria-label="Change display name" title="Change display name">${esc(authUser.name || "Antivergil user")}</button></h1>
              ${profile ? `<a class="my-major-chip" href="/onboarding/?edit=1" title="${esc(majorFullLabel)}" aria-label="Edit major: ${esc(majorFullLabel)}">${esc(majorShortLabel)}</a>` : ""}
              <span class="my-level-icon" data-profile-level title="Level ${level.level} · ${esc(level.label)}"><span>Lv.${level.level}</span></span>
            </div>
          </div>
          <div class="my-identity-meta">
            <span class="my-membership-field" data-profile-membership hidden></span>
            <span class="my-restriction-chip" data-profile-restriction hidden></span>
            <span class="my-identity-field"><span>Email</span><b title="${esc(authUser.email || "")}">${esc(authUser.email || "")}</b></span>
            ${profile ? `<span class="my-identity-field my-stage-field"><span>Stage</span><b>${esc(profile.stage === "undergraduate" ? "Undergraduate" : "Graduate")}</b></span>` : ""}
            <span class="my-friend-code${!friendCode && !friendCodePending ? " is-unavailable" : ""}${friendCodePending ? " is-loading" : ""}" data-profile-friend-code>
              <button type="button" data-copy-profile-friend-code aria-label="Copy friend code"${friendCode ? "" : " disabled"}>
                <code>${esc(friendCode || (friendCodePending ? "Loading…" : "Unavailable"))}</code>
              </button>
            </span>
          </div>
        </div>
      </header>
      ${academicSummaryCardMarkup()}
    </div>
    <div id="my-friends-mount"></div>
    <div class="my-grid">
      <section class="my-panel my-schedule-panel">
        <div class="my-panel-head"><h2 aria-label="Scheduled courses">Courses</h2><span>${esc(termShort(state.term))}</span></div>
        ${state.schedule.length ? `<div class="my-course-list">${state.schedule.map((section, index) =>
          `<div class="my-scheduled-row"><button type="button" data-my-course="${esc(section.code)}"><b>${esc(section.code)}</b><span>${esc(section.title)}</span></button><button type="button" class="my-remove-course" data-my-remove="${index}" aria-label="Remove ${esc(section.code)} from schedule" title="Remove from schedule">×</button></div>`).join("")}</div>`
          : '<div class="dept-empty my-empty"><b>No scheduled courses.</b></div>'}
      </section>
      <section class="my-panel my-comments-panel">
        <div class="my-panel-head"><h2 aria-label="Plaza activity"><a href="/posts/">Activity</a></h2></div>
        <div id="plaza-activity-list" class="my-plaza-activity-list" aria-live="polite"></div>
      </section>
      <section class="my-panel my-plan-panel">
        <div class="my-panel-head"><h2>Plan</h2></div>
        ${plannedCodes.length ? `<div class="my-course-list">${plannedCodes.map((code) =>
          `<button type="button" data-my-course="${esc(code)}"><b>${esc(code)}</b><span>${esc(titleForCode(code))}</span></button>`).join("")}</div>`
          : `<div class="dept-empty my-empty is-centered"><b>No courses yet.</b></div>`}
      </section>
      <section class="my-panel my-ratings-panel">
        <div class="my-panel-head"><h2>Ratings</h2></div>
        ${ratings.length ? `<div class="my-rating-list">${ratings.map((item) =>
          `<button type="button" data-my-course="${esc(item.code)}"><b>${esc(item.code)}</b><span>${"★".repeat(item.value)}${"☆".repeat(5 - item.value)}</span></button>`).join("")}</div>`
          : `<div class="dept-empty my-empty is-centered"><b>No ratings yet.</b></div>`}
      </section>
    </div>
    <div class="my-footer-actions">
      <div class="profile-tech-stack" aria-label="Technologies used by Antivergil">
        ${[
          ["Frontend", [
            ["html5", "HTML5", "https://html.spec.whatwg.org/", "#e34f26"],
            ["css", "CSS", "https://www.w3.org/Style/CSS/", "#663399"],
            ["javascript", "JavaScript", "https://developer.mozilla.org/docs/Web/JavaScript", "#b38a00"],
          ]],
          ["Backend", [
            ["nodedotjs", "Node.js", "https://nodejs.org/", "#5fa04e"],
            ["postgresql", "PostgreSQL", "https://www.postgresql.org/", "#4169e1"],
          ]],
          ["Cloud", [
            ["netlify", "Netlify", "https://www.netlify.com/", "#00a6a6"],
            ["githubactions", "GitHub Actions", "https://github.com/features/actions", "#2088ff"],
            ["alibabacloud", "Alibaba Cloud", "https://www.alibabacloud.com/", "#ff6a00"],
          ]],
          ["Services", [
            ["stripe", "Stripe", "https://stripe.com/", "#635bff"],
            ["google", "Google", "https://www.google.com/", "#4285f4"],
            ["microsoft", "Microsoft", "https://www.microsoft.com/", "#0078d4"],
            ["openstreetmap", "OpenStreetMap", "https://www.openstreetmap.org/", "#7ebc6f"],
            ["github", "GitHub", "https://github.com/", "#6e40c9"],
          ]],
          ["AI", [
            ["claude", "Claude", "https://claude.ai/", "#d97757"],
            ["openai", "Codex", "https://openai.com/codex/", "#10a37f"],
            ["deepseek", "DeepSeek", "https://www.deepseek.com/", "#4d6bfe"],
          ]],
        ].map(([group, items]) => `<span class="profile-tech-group" role="group" aria-label="${group}"><span class="profile-tech-group-label" aria-hidden="true">${group}</span>${items.map(([icon, name, href, color]) => `<a class="profile-tech-item" href="${href}" target="_blank" rel="noopener noreferrer" title="${name} official website" aria-label="${name} official website" style="--tech-color:${color};--tech-icon:url('/assets/tech/${icon}.svg?v=2')"><span class="profile-tech-icon" aria-hidden="true"></span><span>${name}</span></a>`).join("")}</span>`).join("")}
      </div>
      <button class="btn small ghost" type="button" data-my-signout>Sign out</button>
    </div>`;
  const friendsMount = host.querySelector("#my-friends-mount");
  host.dataset.pointLevel = level.id;
  syncProfileRecord();
  applyProfileMembership(profileMembershipState);
  applyProfileRestriction(profileRestrictionState);
  host.querySelector("[data-open-avatar-builder]")?.addEventListener("click", () => openAvatarBuilder());
  host.querySelector("[data-edit-display-name]")?.addEventListener("click", openDisplayNameEditor);
  host.querySelector("[data-copy-profile-friend-code]")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const code = String(window.CampusSocial?.getFriendCode?.() || "");
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      button.setAttribute("aria-label", "Friend code copied");
      window.setTimeout(() => button.setAttribute("aria-label", "Copy friend code"), 1400);
    } catch {
      button.setAttribute("aria-label", "Could not copy friend code");
    }
  });
  if (friendsPanel && friendsMount) friendsMount.append(friendsPanel);
  hydrateProfilePlazaActivity();
  if (friendsPanel && authUser && !authUser.sub && !String(authUser.email || "").endsWith(".local")) {
    let attempted = false;
    try { attempted = sessionStorage.getItem("antivergil-friends-google-onetap") === "1"; } catch {}
    if (!attempted) {
      try { sessionStorage.setItem("antivergil-friends-google-onetap", "1"); } catch {}
      window.setTimeout(startFriendsGoogleConnection, 500);
    }
  }
  host.querySelectorAll("[data-my-course]").forEach((button) => {
    button.addEventListener("click", () => openCourse(button.dataset.myCourse));
  });
  host.querySelectorAll("[data-my-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      const section = state.schedule[Number(button.dataset.myRemove)];
      if (!section) return;
      removeFromSchedule(section.classId);
      renderMyPage();
    });
  });
  const notice = host.querySelector(".profile-notice");
  const noticeSummary = notice?.querySelector("summary");
  const noticeContent = notice?.querySelector(".profile-notice-content");
  const closeNotice = () => { if (notice?.open) notice.open = false; };
  noticeSummary?.addEventListener("click", (event) => {
    event.preventDefault();
    notice.open = !notice.open;
  });
  // Drag the note to spin it freely in 3D; it keeps turning a little after release.
  let spinX = 0, spinY = 0, spinVX = 0, spinVY = 0, spinFrame = 0;
  const paintSpin = () => {
    noticeContent?.style.setProperty("--spin-x", `${spinX}deg`);
    noticeContent?.style.setProperty("--spin-y", `${spinY}deg`);
  };
  const coastSpin = () => {
    spinVX *= 0.94; spinVY *= 0.94;
    spinX += spinVX; spinY += spinVY;
    paintSpin();
    spinFrame = Math.abs(spinVX) + Math.abs(spinVY) > 0.05 ? requestAnimationFrame(coastSpin) : 0;
  };
  noticeContent?.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    cancelAnimationFrame(spinFrame);
    let lastX = event.clientX, lastY = event.clientY;
    spinVX = 0; spinVY = 0;
    noticeContent.setPointerCapture?.(event.pointerId);
    noticeContent.classList.add("is-spinning");
    const move = (e) => {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      spinVY = Math.max(-18, Math.min(18, dx * 0.5)); spinVX = Math.max(-18, Math.min(18, -dy * 0.5));
      spinY += spinVY; spinX += spinVX;
      paintSpin();
    };
    const up = () => {
      noticeContent.removeEventListener("pointermove", move);
      noticeContent.removeEventListener("pointerup", up);
      noticeContent.removeEventListener("pointercancel", up);
      noticeContent.classList.remove("is-spinning");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) spinFrame = requestAnimationFrame(coastSpin);
    };
    noticeContent.addEventListener("pointermove", move);
    noticeContent.addEventListener("pointerup", up);
    noticeContent.addEventListener("pointercancel", up);
  });
  notice?.addEventListener("toggle", () => {
    if (!notice.open) return;
    cancelAnimationFrame(spinFrame); spinX = 0; spinY = 0; spinVX = 0; spinVY = 0; paintSpin();
    const onDown = (event) => {
      if (!notice.open) return cleanup();
      if (noticeContent?.contains(event.target) || noticeSummary?.contains(event.target)) return;
      closeNotice();
      cleanup();
    };
    const onKey = (event) => { if (event.key === "Escape") { closeNotice(); cleanup(); } };
    const cleanup = () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
  });
  host.querySelector("[data-my-signout]")?.addEventListener("click", signOut);
}

function openDisplayNameEditor() {
  if (!authUser) return;
  const fallbackPoints = Math.max(0, Number(window.CampusSocial?.getPoints?.()) || 0);
  const fallbackCount = Math.max(0, Number(window.CampusSocial?.getNameChangeCount?.()) || 0);
  let currentName = String(authUser.name || "Student");
  let points = fallbackPoints;
  let nameChangeCount = fallbackCount;

  $("#modal-body").innerHTML = `<section class="profile-name-editor" aria-labelledby="profile-name-editor-title">
    <header>
      <span>Account identity</span>
      <h2 id="profile-name-editor-title">Change display name</h2>
      <p>Your name appears on your profile, in Community, and on Plaza posts and replies.</p>
    </header>
    <form data-display-name-form>
      <label class="profile-name-field">
        <span>Display name</span>
        <input name="displayName" type="text" maxlength="40" autocomplete="nickname" spellcheck="false" required value="${esc(currentName)}">
        <small><span data-display-name-count>${Array.from(currentName).length}</span> / 40</small>
      </label>
      <div class="profile-name-rule" aria-live="polite">
        <strong data-display-name-cost></strong>
        <span data-display-name-balance></span>
      </div>
      <p class="profile-name-message" data-display-name-message role="status"></p>
      <footer>
        <button type="button" data-close-display-name>Cancel</button>
        <button type="submit" class="is-primary" data-save-display-name>Save name</button>
      </footer>
    </form>
  </section>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";

  const form = $("[data-display-name-form]");
  const input = form?.elements.displayName;
  const message = $("[data-display-name-message]");
  const save = $("[data-save-display-name]");
  const countLabel = $("[data-display-name-count]");
  let saving = false;

  const setMessage = (text = "", tone = "") => {
    if (!message) return;
    message.textContent = text;
    message.dataset.tone = tone;
  };
  const syncAvailability = () => {
    const value = String(input?.value || "").normalize("NFKC").replace(/\s+/g, " ").trim();
    const count = Array.from(String(input?.value || "")).length;
    if (countLabel) countLabel.textContent = String(count);
    const unchanged = value === currentName;
    const insufficient = !unchanged && nameChangeCount > 0 && points < 50;
    $("[data-display-name-cost]").textContent = nameChangeCount === 0 ? "First name change is free" : "This change costs 50 pt";
    $("[data-display-name-balance]").textContent = `You have ${points} pt`;
    if (save) save.disabled = saving || !value || unchanged || insufficient;
    if (unchanged) setMessage("Enter a different name to continue.");
    else if (insufficient) setMessage("Earn 50 pt before changing your name again.", "error");
    else if (message?.dataset.tone === "error") setMessage();
  };

  input?.addEventListener("input", syncAvailability);
  $("[data-close-display-name]")?.addEventListener("click", () => closeModal({ restoreCoursePath: false }));
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || !save || save.disabled) return;
    const requestedName = String(input.value).normalize("NFKC").replace(/\s+/g, " ").trim();
    if (!requestedName) {
      setMessage("Enter a display name.", "error");
      input.focus();
      return;
    }
    if (!window.AntivergilScheduleCloud?.enabled || !window.AntivergilScheduleCloud?.rename) {
      setMessage("Name changes are unavailable while the account service is offline.", "error");
      return;
    }
    saving = true;
    save.disabled = true;
    save.textContent = "Saving…";
    setMessage();
    try {
      const result = await window.AntivergilScheduleCloud.rename(authUser, requestedName);
      authUser = { ...authUser, name: result.name || requestedName };
      saveAuthUser(authUser);
      window.CampusSocial?.setAccount(authUser, state.term);
      closeModal({ restoreCoursePath: false });
      renderRailBrand();
      renderMyPage();
      toast(result.chargedPoints ? `Name changed. ${result.chargedPoints} pt used.` : "Name changed. Your first change was free.");
    } catch (error) {
      saving = false;
      save.disabled = false;
      save.textContent = "Save name";
      if (Number(error.payload?.points) >= 0) points = Number(error.payload.points) || 0;
      if (error.payload?.insufficientPoints) nameChangeCount = Math.max(1, nameChangeCount);
      setMessage(error.message || "The name could not be changed.", "error");
      syncAvailability();
    }
  });
  syncAvailability();
  input?.focus({ preventScroll: true });
  input?.select();

  if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.nameAccount) {
    window.AntivergilScheduleCloud.nameAccount(authUser).then((result) => {
      if (!form?.isConnected || saving) return;
      currentName = String(result.name || currentName);
      points = Math.max(0, Number(result.points) || 0);
      nameChangeCount = Math.max(0, Number(result.nameChangeCount) || 0);
      if (input && input.value === String(authUser.name || "")) input.value = currentName;
      syncAvailability();
    }).catch(() => {});
  }
}

function openAvatarPicker() {
  const profile = currentProfile();
  const candidate = String(profile?.avatarUrl || authUser?.avatarUrl || "");
  const selected = allowedAvatar(candidate) ? candidate : "";
  const fallbackLabel = authUser?.picture ? "Use account photo" : "Use initials";
  const customAvatarUrl = avatarBuilderUrl(avatarBuilderStateFromUrl(selected));
  $("#modal-body").innerHTML = `<section class="avatar-picker" aria-labelledby="avatar-picker-title">
    <header>
      <span>Profile appearance</span>
      <h2 id="avatar-picker-title">Choose an avatar</h2>
      <p>Choose scenery, animals, objects, or an illustrated avatar. Your selection is saved to your profile.</p>
    </header>
    <div class="avatar-picker-grid">
      <button type="button" class="avatar-choice avatar-choice-fallback${selected ? "" : " is-selected"}" data-profile-avatar="" aria-pressed="${!selected}">
        <span>${esc(initialsOf(authUser))}</span>
        <small>${fallbackLabel}</small>
      </button>
      <button type="button" class="avatar-choice avatar-choice-custom" data-open-avatar-builder style="${avatarFrameStyle(customAvatarUrl)}">
        <img src="${esc(customAvatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        <span>Custom avatar</span>
      </button>
      ${AVATAR_CHOICES.map((avatar) => `<button type="button" class="avatar-choice${selected === avatar.url ? " is-selected" : ""}" data-profile-avatar="${esc(avatar.url)}" aria-pressed="${selected === avatar.url}" aria-label="${esc(avatar.category)} avatar ${esc(avatar.id.split("-").at(-1))}">
        <img src="${esc(avatar.url)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        <span class="avatar-choice-category">${esc(avatar.category)}</span>
      </button>`).join("")}
    </div>
    <footer><span><a href="https://unsplash.com/" target="_blank" rel="noopener noreferrer">Photos: Unsplash ↗</a><a href="https://www.dicebear.com/" target="_blank" rel="noopener noreferrer">Illustrations: DiceBear ↗</a></span><button type="button" data-close-avatar-picker>Cancel</button></footer>
  </section>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  document.querySelectorAll("[data-profile-avatar]").forEach((button) => {
    button.addEventListener("click", () => chooseProfileAvatar(button.dataset.profileAvatar || ""));
  });
  $(".avatar-choice-custom[data-open-avatar-builder]")?.addEventListener("click", () => openAvatarBuilder());
  $("[data-close-avatar-picker]")?.addEventListener("click", () => closeModal());
  $(".avatar-picker .avatar-choice.is-selected")?.focus({ preventScroll: true });
}

function avatarOptionLabel(key, value) {
  if (AVATAR_OPTION_LABELS[key]?.[value]) return AVATAR_OPTION_LABELS[key][value];
  if (value === "none") return "None";
  if (/^variant\d+$/i.test(value)) return `Style ${Number(value.slice(-2))}`;
  if (/^(short|long)\d+$/i.test(value)) return `${value.startsWith("short") ? "Short" : "Long"} ${Number(value.slice(-2))}`;
  return value.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function avatarBuilderStateFromUrl(url) {
  const state = { ...AVATAR_BUILDER_DEFAULT };
  if (!isAllowedDiceBearAvatar(url)) return state;
  try {
    const params = new URL(url).searchParams;
    if (params.has("hair")) state.hairVariant = params.get("hair");
    if (params.has("eyes")) state.eyesVariant = params.get("eyes");
    if (params.has("eyebrows")) state.eyebrowsVariant = params.get("eyebrows");
    if (params.has("mouth")) state.mouthVariant = params.get("mouth");
    if (params.has("glasses")) state.glassesVariant = params.get("glasses");
    if (params.has("earrings")) state.earringsVariant = params.get("earrings");
    if (params.has("features")) state.detailsVariant = params.get("features");
    for (const key of ["hairColor", "skinColor", "backgroundColor"]) {
      if (params.has(key)) state[key] = params.get(key);
    }
    state.flip = params.get("flip") === "true" ? "horizontal" : "none";
    const frame = new URLSearchParams(new URL(url).hash.slice(1));
    state.avatarX = clampAvatarPosition(frame.get("ax"));
    state.avatarY = clampAvatarPosition(frame.get("ay"));
  } catch {}
  return state;
}

function avatarBuilderSelect(key, label) {
  return `<div class="avatar-builder-field avatar-builder-picker-field">
    <span>${label}</span>
    <details class="avatar-builder-picker" data-avatar-picker="${key}">
      <summary aria-label="${label}: ${esc(avatarOptionLabel(key, avatarBuilderState[key]))}"><span data-avatar-picker-label>${esc(avatarOptionLabel(key, avatarBuilderState[key]))}</span><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
      <div class="avatar-picker-menu" role="listbox" aria-label="${label}">
        ${AVATAR_BUILDER_OPTIONS[key].map((value) => `<button type="button" role="option" class="${avatarBuilderState[key] === value ? "active" : ""}" data-avatar-option-key="${key}" data-avatar-option-value="${value}" aria-selected="${avatarBuilderState[key] === value}">${esc(avatarOptionLabel(key, value))}</button>`).join("")}
      </div>
    </details>
  </div>`;
}

function avatarBuilderSwatches(key, label) {
  const customColor = avatarBuilderState[key] === "transparent" ? "f2efe6" : avatarBuilderState[key];
  const className = ` avatar-builder-colors-${key}`;
  return `<div class="avatar-builder-field avatar-builder-colors${className}"><span>${label}</span>
    <div class="avatar-builder-swatches">
      ${AVATAR_BUILDER_OPTIONS[key].map((value) => `<button type="button" class="avatar-color-swatch${avatarBuilderState[key] === value ? " is-selected" : ""}" data-avatar-color-key="${key}" data-avatar-color="${value}" style="${value === "transparent" ? "--swatch:repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 10px 10px" : `--swatch:#${value}`}" aria-label="${esc(label)} ${value}" aria-pressed="${avatarBuilderState[key] === value}">${value === "transparent" ? "×" : ""}</button>`).join("")}
    </div>
    <label class="avatar-custom-color${AVATAR_BUILDER_OPTIONS[key].includes(avatarBuilderState[key]) ? "" : " is-active"}" style="--custom-color:#${esc(customColor)}" title="Custom ${esc(label.toLowerCase())}" aria-label="Custom ${esc(label.toLowerCase())}"><input type="color" data-avatar-color-input="${key}" value="#${esc(customColor)}" aria-label="Custom ${esc(label.toLowerCase())}"></label>
  </div>`;
}

const AVATAR_COLOR_TABS = [["hairColor", "Hair"], ["skinColor", "Skin"], ["backgroundColor", "Background"]];
let avatarColorTab = "hairColor";
function avatarColorSwatchCss(key) {
  const value = avatarBuilderState?.[key];
  return value === "transparent" ? "repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 8px 8px" : `#${value}`;
}
function avatarColorPanel() {
  if (!AVATAR_COLOR_TABS.some(([key]) => key === avatarColorTab)) avatarColorTab = "hairColor";
  return `<div class="avatar-color-panel" data-avatar-color-panel="${avatarColorTab}">
    <div class="avatar-color-tabs" role="tablist" aria-label="Colors">
      ${AVATAR_COLOR_TABS.map(([key, label]) => `<button type="button" role="tab" class="${key === avatarColorTab ? "is-active" : ""}" data-avatar-color-tab="${key}" aria-selected="${key === avatarColorTab}"><i data-avatar-color-dot="${key}" style="--swatch:${avatarColorSwatchCss(key)}"></i>${label}</button>`).join("")}
    </div>
    ${avatarBuilderSwatches("hairColor", "Hair color")}
    ${avatarBuilderSwatches("skinColor", "Skin color")}
    ${avatarBuilderSwatches("backgroundColor", "Background")}
  </div>`;
}
function refreshAvatarColorDot(key) {
  document.querySelector(`[data-avatar-color-dot="${key}"]`)?.style.setProperty("--swatch", avatarColorSwatchCss(key));
}

function openAvatarBuilder(nextState = null) {
  avatarBuilderState = nextState
    ? { ...AVATAR_BUILDER_DEFAULT, ...nextState }
    : avatarBuilderStateFromUrl(String(currentProfile()?.avatarUrl || authUser?.avatarUrl || ""));
  const builderControls = `<div class="avatar-builder-row">
      ${avatarBuilderSelect("hairVariant", "Hair")}
      ${avatarBuilderSelect("eyesVariant", "Eyes")}
    </div>
    <div class="avatar-builder-row">
      ${avatarBuilderSelect("eyebrowsVariant", "Eyebrows")}
      ${avatarBuilderSelect("mouthVariant", "Mouth")}
    </div>
    <div class="avatar-builder-row">
      ${avatarBuilderSelect("glassesVariant", "Glasses")}
      ${avatarBuilderSelect("earringsVariant", "Earrings")}
    </div>
    <div class="avatar-builder-row">
      ${avatarBuilderSelect("detailsVariant", "Face detail")}
      <button type="button" class="avatar-flip-button" data-avatar-flip aria-pressed="${avatarBuilderState.flip === "horizontal"}"><span>Mirror</span><i aria-hidden="true"></i></button>
    </div>
    ${avatarColorPanel()}`;
  $("#modal-body").innerHTML = `<section class="avatar-builder" aria-label="Custom avatar editor">
    <header>
      <button type="button" class="avatar-builder-back" data-avatar-builder-back><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><rect x="1" y="1" width="5" height="5" rx="1"/><rect x="10" y="1" width="5" height="5" rx="1"/><rect x="1" y="10" width="5" height="5" rx="1"/><rect x="10" y="10" width="5" height="5" rx="1"/></svg><span>Gallery</span></button>
    </header>
    <div class="avatar-builder-layout">
      <div class="avatar-builder-side">
        <div class="avatar-builder-preview">
          <div class="avatar-builder-preview-frame" data-avatar-drag-frame tabindex="0" aria-label="Drag or use arrow keys to adjust the avatar position">
            <img data-avatar-builder-preview alt="Custom avatar preview" draggable="false">
            <span class="avatar-builder-drag-hint">Drag to adjust</span>
          </div>
          <button type="button" data-avatar-random><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.35"/><circle cx="5.25" cy="5.25" r=".9" fill="currentColor"/><circle cx="10.75" cy="5.25" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/><circle cx="5.25" cy="10.75" r=".9" fill="currentColor"/><circle cx="10.75" cy="10.75" r=".9" fill="currentColor"/></svg><span>Surprise me</span></button>
        </div>
        <div class="avatar-builder-position">
          <header><span>Adjust position</span><button type="button" data-avatar-position-reset>Reset</button></header>
          <label>
            <span>Horizontal</span>
            <output data-avatar-position-output="x">0%</output>
            <input type="range" min="-30" max="30" step="1" value="0" data-avatar-position="avatarX" aria-label="Horizontal avatar position">
          </label>
          <label>
            <span>Vertical</span>
            <output data-avatar-position-output="y">0%</output>
            <input type="range" min="-30" max="30" step="1" value="0" data-avatar-position="avatarY" aria-label="Vertical avatar position">
          </label>
        </div>
      </div>
      <div class="avatar-builder-controls">
        ${builderControls}
      </div>
    </div>
    <footer class="avatar-builder-actions">
      <a class="avatar-builder-credit" href="https://www.dicebear.com/" target="_blank" rel="noopener noreferrer" aria-label="Avatar illustrations by DiceBear, licensed CC BY 4.0" title="Avatar illustrations by DiceBear · CC BY 4.0">i</a>
      <div><button type="button" data-avatar-builder-back>Cancel</button><button type="button" data-export-custom-avatar>Export PNG</button><button type="button" class="is-primary" data-save-custom-avatar>Save avatar</button></div>
    </footer>
  </section>`;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  document.querySelectorAll("[data-avatar-picker]").forEach((picker) => {
    picker.addEventListener("toggle", () => {
      if (!picker.open) return;
      document.querySelectorAll("[data-avatar-picker][open]").forEach((other) => {
        if (other !== picker) other.open = false;
      });
    });
  });
  document.querySelectorAll("[data-avatar-option-key]").forEach((option) => {
    option.addEventListener("click", () => {
      const key = option.dataset.avatarOptionKey;
      avatarBuilderState[key] = option.dataset.avatarOptionValue;
      const picker = option.closest("[data-avatar-picker]");
      const summaryLabel = picker?.querySelector("[data-avatar-picker-label]");
      if (summaryLabel) summaryLabel.textContent = avatarOptionLabel(key, avatarBuilderState[key]);
      picker?.querySelectorAll("[data-avatar-option-value]").forEach((item) => {
        const selected = item === option;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-selected", String(selected));
      });
      if (picker) picker.open = false;
      updateAvatarBuilderPreview();
    });
  });
  document.querySelectorAll("[data-avatar-color-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      avatarColorTab = tab.dataset.avatarColorTab;
      const panel = tab.closest("[data-avatar-color-panel]");
      if (panel) panel.dataset.avatarColorPanel = avatarColorTab;
      document.querySelectorAll("[data-avatar-color-tab]").forEach((item) => {
        const active = item === tab;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-selected", String(active));
      });
    });
  });
  document.querySelectorAll("[data-avatar-color]").forEach((button) => {
    button.addEventListener("click", () => {
      avatarBuilderState[button.dataset.avatarColorKey] = button.dataset.avatarColor;
      button.closest(".avatar-builder-colors")?.querySelector(".avatar-custom-color")?.classList.remove("is-active");
      document.querySelectorAll(`[data-avatar-color-key="${button.dataset.avatarColorKey}"]`).forEach((swatch) => {
        const selected = swatch === button;
        swatch.classList.toggle("is-selected", selected);
        swatch.setAttribute("aria-pressed", String(selected));
      });
      refreshAvatarColorDot(button.dataset.avatarColorKey);
      updateAvatarBuilderPreview();
    });
  });
  document.querySelectorAll("[data-avatar-color-input]").forEach((input) => {
    input.addEventListener("input", () => {
      avatarBuilderState[input.dataset.avatarColorInput] = input.value.replace(/^#/, "").toLowerCase();
      input.closest(".avatar-custom-color")?.classList.add("is-active");
      document.querySelectorAll(`[data-avatar-color-key="${input.dataset.avatarColorInput}"]`).forEach((swatch) => {
        swatch.classList.remove("is-selected");
        swatch.setAttribute("aria-pressed", "false");
      });
      refreshAvatarColorDot(input.dataset.avatarColorInput);
      updateAvatarBuilderPreview();
    });
  });
  $("[data-avatar-flip]")?.addEventListener("click", (event) => {
    avatarBuilderState.flip = avatarBuilderState.flip === "horizontal" ? "none" : "horizontal";
    event.currentTarget.setAttribute("aria-pressed", String(avatarBuilderState.flip === "horizontal"));
    updateAvatarBuilderPreview();
  });
  document.querySelectorAll("[data-avatar-position]").forEach((input) => {
    input.addEventListener("input", () => {
      avatarBuilderState[input.dataset.avatarPosition] = clampAvatarPosition(input.value);
      updateAvatarBuilderPreview();
    });
  });
  $("[data-avatar-position-reset]")?.addEventListener("click", () => {
    avatarBuilderState.avatarX = 0;
    avatarBuilderState.avatarY = 0;
    updateAvatarBuilderPreview();
  });
  const dragFrame = $("[data-avatar-drag-frame]");
  if (dragFrame) {
    let drag = null;
    dragFrame.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startX: avatarBuilderState.avatarX,
        startY: avatarBuilderState.avatarY,
      };
      dragFrame.setPointerCapture(event.pointerId);
      dragFrame.classList.add("is-dragging");
      event.preventDefault();
    });
    dragFrame.addEventListener("pointermove", (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const rect = dragFrame.getBoundingClientRect();
      avatarBuilderState.avatarX = clampAvatarPosition(drag.startX + ((event.clientX - drag.x) / Math.max(1, rect.width)) * 100);
      avatarBuilderState.avatarY = clampAvatarPosition(drag.startY + ((event.clientY - drag.y) / Math.max(1, rect.height)) * 100);
      updateAvatarBuilderPreview();
    });
    const endDrag = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      drag = null;
      dragFrame.classList.remove("is-dragging");
      if (dragFrame.hasPointerCapture(event.pointerId)) dragFrame.releasePointerCapture(event.pointerId);
    };
    dragFrame.addEventListener("pointerup", endDrag);
    dragFrame.addEventListener("pointercancel", endDrag);
    dragFrame.addEventListener("keydown", (event) => {
      const keyStep = event.shiftKey ? 5 : 1;
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      if (event.key === "ArrowLeft") avatarBuilderState.avatarX = clampAvatarPosition(avatarBuilderState.avatarX - keyStep);
      if (event.key === "ArrowRight") avatarBuilderState.avatarX = clampAvatarPosition(avatarBuilderState.avatarX + keyStep);
      if (event.key === "ArrowUp") avatarBuilderState.avatarY = clampAvatarPosition(avatarBuilderState.avatarY - keyStep);
      if (event.key === "ArrowDown") avatarBuilderState.avatarY = clampAvatarPosition(avatarBuilderState.avatarY + keyStep);
      event.preventDefault();
      updateAvatarBuilderPreview();
    });
  }
  $("[data-avatar-random]")?.addEventListener("click", () => {
    const randomized = {};
    for (const [key, values] of Object.entries(AVATAR_BUILDER_OPTIONS)) {
      randomized[key] = values[Math.floor(Math.random() * values.length)];
    }
    randomized.flip = Math.random() > 0.5 ? "horizontal" : "none";
    openAvatarBuilder(randomized);
  });
  document.querySelectorAll("[data-avatar-builder-back]").forEach((button) => {
    button.addEventListener("click", () => {
      avatarBuilderState = null;
      openAvatarPicker();
    });
  });
  $("[data-save-custom-avatar]")?.addEventListener("click", () => {
    chooseProfileAvatar(avatarBuilderUrl(avatarBuilderState));
  });
  $("[data-export-custom-avatar]")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const original = button.textContent;
    try {
      const response = await fetch(avatarBuilderUrl(avatarBuilderState, 512));
      if (!response.ok) throw new Error("Avatar export failed.");
      const sourceUrl = URL.createObjectURL(await response.blob());
      const image = new Image();
      image.src = sourceUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Avatar export failed.");
      context.fillStyle = avatarBuilderState.backgroundColor === "transparent"
        ? "#e9e6dd"
        : `#${avatarBuilderState.backgroundColor}`;
      context.fillRect(0, 0, 512, 512);
      context.drawImage(
        image,
        (clampAvatarPosition(avatarBuilderState.avatarX) / 100) * 512,
        (clampAvatarPosition(avatarBuilderState.avatarY) / 100) * 512,
        512,
        512,
      );
      const objectUrl = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(URL.createObjectURL(blob)) : reject(new Error("Avatar export failed.")), "image/png");
      });
      URL.revokeObjectURL(sourceUrl);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `antivergil-avatar-${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      button.textContent = "Downloaded";
    } catch {
      button.textContent = "Try again";
    } finally {
      window.setTimeout(() => {
        button.disabled = false;
        button.textContent = original;
      }, 1400);
    }
  });
  updateAvatarBuilderPreview();
  $("[data-save-custom-avatar]")?.focus({ preventScroll: true });
}

function updateAvatarBuilderPreview() {
  const preview = $("[data-avatar-builder-preview]");
  if (!preview || !avatarBuilderState) return;
  const avatarUrl = avatarBuilderUrl(avatarBuilderState);
  preview.src = avatarUrl;
  const frame = $("[data-avatar-drag-frame]");
  if (frame) {
    frame.style.cssText = avatarFrameStyle(avatarUrl);
    frame.classList.toggle("has-transparent-background", avatarBuilderState.backgroundColor === "transparent");
  }
  document.querySelectorAll("[data-avatar-position]").forEach((input) => {
    input.value = String(avatarBuilderState[input.dataset.avatarPosition] || 0);
  });
  document.querySelectorAll("[data-avatar-position-output]").forEach((output) => {
    const key = output.dataset.avatarPositionOutput === "x" ? "avatarX" : "avatarY";
    output.value = `${avatarBuilderState[key] || 0}%`;
    output.textContent = `${avatarBuilderState[key] || 0}%`;
  });
}

async function chooseProfileAvatar(avatarUrl) {
  if (!authUser) return;
  let saved = null;
  const profile = currentProfile();
  if (profile) {
    saved = window.AntivergilProfile?.save({ ...profile, avatarUrl });
  }
  authUser = { ...authUser, avatarUrl };
  saveAuthUser(authUser);
  window.dispatchEvent(new CustomEvent("antivergil:avatar-changed", { detail: { avatarUrl } }));
  renderMyPage();
  renderRailBrand();
  closeModal();
  if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profileAvatar) {
    try {
      await window.AntivergilScheduleCloud.profileAvatar(authUser, avatarUrl);
      toast(avatarUrl ? "Avatar updated and synced." : "Avatar reset and synced.");
    } catch (error) {
      console.warn("Avatar was saved locally but could not sync.", error);
      toast("Avatar saved. Sync will retry when the service is available.");
    }
  } else if (saved && window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profile) {
    try {
      await window.AntivergilScheduleCloud.profile(authUser, window.AntivergilProfile?.cloudPayload?.(saved));
      toast(avatarUrl ? "Avatar updated and synced." : "Avatar reset and synced.");
    } catch (error) {
      console.warn("Avatar was saved locally but could not sync.", error);
      toast("Avatar saved. Sync will retry when the service is available.");
    }
  } else {
    toast(avatarUrl ? "Profile avatar updated." : "Profile avatar reset.");
  }
}

let profileBalance = null;
function applyProfilePoints(points, lifetimePoints = points) {
  if (!Number.isFinite(points)) return;
  const total = Math.max(0, points);
  const lifetime = Math.max(0, Number(lifetimePoints) || 0);
  profileBalance = { subject: authUser.sub, lifetime };
  document.querySelectorAll("[data-profile-points]").forEach((badge) => {
    const value = badge.querySelector("b");
    if (value) value.textContent = String(total);
    badge.classList.remove("is-loading");
    badge.setAttribute("aria-label", `${total} current Antivergil points, ${lifetime} lifetime points`);
    badge.title = `Current balance: ${total} · Lifetime earned: ${lifetime}`;
  });
  const level = pointLevel(lifetime);
  const profilePage = $("#my-page");
  if (profilePage) profilePage.dataset.pointLevel = level.id;
  document.querySelectorAll("[data-profile-level]").forEach((badge) => {
    const levelLabel = badge.querySelector("span");
    if (levelLabel) levelLabel.textContent = `Lv.${level.level}`;
    badge.title = `Level ${level.level} · ${level.label}`;
  });
}

let profilePointsRequest = 0;
async function refreshProfilePoints() {
  const badges = [...document.querySelectorAll("[data-profile-points]")];
  if (!badges.length) return;
  const requestId = ++profilePointsRequest;
  const subject = authUser?.sub;
  badges.forEach((badge) => {
    if (profileBalance && profileBalance.subject === subject) return;
    badge.classList.add("is-loading");
    badge.setAttribute("aria-label", "Loading Antivergil points");
  });
  const cloud = window.AntivergilScheduleCloud;
  if (!authUser?.sub || !cloud?.enabled || typeof cloud.points !== "function") return;
  try {
    const result = await cloud.points(authUser);
    if (requestId === profilePointsRequest && authUser?.sub === subject) {
      applyProfilePoints(result?.points, result?.lifetimePoints);
      applyProfileMembership(result?.subscription);
      applyProfileRestriction(result?.restriction);
    }
  } catch (error) {
    if (requestId !== profilePointsRequest || authUser?.sub !== subject) return;
    if (error.status === 401 && location.hostname === "antivergil.cc") {
      redirectToLogin(location.pathname + location.search);
      return;
    }
    badges.forEach((badge) => {
      badge.classList.remove("is-loading");
      badge.title = "Balance could not be refreshed";
      badge.setAttribute("aria-label", badge.title);
    });
  }
}

function syncProfileRecord(detail) {
  const code = String((detail?.code ?? window.CampusSocial?.getFriendCode?.()) || "");
  const codePending = !detail && !code && Boolean(authUser?.sub) && Boolean(window.AntivergilScheduleCloud?.social);
  document.querySelectorAll("[data-profile-friend-code]").forEach((root) => {
    root.classList.toggle("is-loading", codePending);
    root.classList.toggle("is-unavailable", !codePending && !code);
    root.querySelector("code").textContent = code || (codePending ? "Loading…" : "Unavailable");
    const button = root.querySelector("button");
    if (button) button.disabled = !code;
  });
}

document.addEventListener("antivergil-profile-record-updated", (event) => {
  syncProfileRecord(event.detail);
});

function pointEventLabel(reason) {
  return ({
    file_upload: "Course PDF uploaded",
    same_day_file_delete: "Same-day file removal",
    plaza_post: "Published a Plaza discussion",
    plaza_reply: "Replied on Plaza",
    official_ai_message: "Used Antivergil Official AI",
    points_purchase: "Purchased Antivergil points",
    points_subscription: "Monthly membership points",
    points_refund: "Refunded point purchase",
    membership_points_expired: "Membership points expired",
  })[reason] || "Point adjustment";
}

// The kiosk's Points history screen: balances, today's Plaza points and recent activity.
function atmHistoryMarkup(points) {
  if (!points) return `<section class="atm-os-step is-history">
    <div class="atm-os-prompt"><h1>Points history</h1><p>Loading your activity…</p></div>
  </section>`;
  const num = (value) => Math.max(0, Number(value) || 0).toLocaleString("en-US");
  const plazaToday = Math.max(0, Number(points.dailyPlazaPoints) || 0);
  const plazaCap = Math.max(1, Number(points.dailyPlazaCap) || 5);
  const restriction = points.restriction;
  const restrictionUntil = restriction
    ? [restriction.uploadsMutedUntil, restriction.communityMutedUntil, restriction.pointsMutedUntil]
      .map((value) => new Date(value || 0).getTime())
      .filter((value) => Number.isFinite(value) && value > Date.now())
      .sort((a, b) => b - a)[0]
    : 0;
  const events = Array.isArray(points.events) ? points.events : [];
  const rows = events.map((event) => {
    const delta = Number(event.delta) || 0;
    const date = new Date(event.createdAt);
    const when = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-US", {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
    });
    const detail = ["points_purchase", "points_subscription", "points_refund"].includes(event.reason)
      ? "Secure checkout" : event.course || "Course materials";
    return `<li class="${delta < 0 ? "is-negative" : "is-positive"}">
      <span><b>${esc(pointEventLabel(event.reason))}</b><small>${esc(detail)}${when ? ` · ${esc(when)}` : ""}</small></span>
      <strong>${delta > 0 ? "+" : ""}${delta.toLocaleString("en-US")}</strong>
    </li>`;
  }).join("");
  return `<section class="atm-os-step is-history">
    <div class="atm-os-prompt"><h1>Points history</h1><p>Plaza points today <b>${plazaToday} / ${plazaCap}</b>${plazaToday >= plazaCap ? " · Daily cap reached" : ""}</p></div>
    <dl class="atm-os-summary atm-history-balances">
      <div><dt>Permanent points</dt><dd>${num(points.permanentPoints)}</dd></div>
      <div><dt>Membership points</dt><dd>${num(points.membershipPoints)}</dd></div>
    </dl>
    ${restrictionUntil ? `<p class="atm-message">Account limited until ${esc(new Date(restrictionUntil).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}. Uploads and community posting are paused.</p>` : ""}
    ${rows ? `<ol class="atm-history-list">${rows}</ol>`
      : '<p class="atm-history-empty"><b>No point activity yet.</b>Upload a course PDF or contribute to Plaza to earn your first point.</p>'}
  </section>`;
}

const MEMBER_CARD_TIERS = {
  classic: { name: "Classic", condition: "Free for every account", pitch: "Every account starts with a free Antivergil Express card. Keep it in the kiosk's card slot and insert it whenever you add points." },
  platinum: { name: "Platinum", condition: "Your own balance has reached 1,000 points", pitch: "Your own points balance has reached 1,000. The Platinum card stays yours from now on, with or without a membership." },
  black: { name: "Black", condition: "While a Supporter membership is active", pitch: "Supporters carry the Black card for as long as their membership is active. When it ends, your best other card takes over." },
};

let memberCardRibbonCount = 0;

function memberCardMarkup({ tier = "classic", number = "", claimedAt = null, locked = "", lockHint = "", progress = null } = {}) {
  const name = authUser?.name || authUser?.email?.split("@")[0] || "Member";
  const avatar = cardPortrait(currentProfile()?.avatarUrl || authUser?.avatarUrl || authUser?.picture || "");
  // The card number is the two engraved groups either side of the portrait.
  const digits = String(number || "").replace(/D/g, "");
  const [numberStart, numberEnd] = digits.length >= 8 ? [digits.slice(0, 4), digits.slice(-4)] : ["––––", "––––"];
  const issued = claimedAt && Number.isFinite(new Date(claimedAt).getTime()) ? new Date(claimedAt) : new Date();
  const startYear = Number(currentProfile()?.startYear);
  const since = Number.isInteger(startYear) && startYear >= 2000 && startYear <= 2100 ? startYear : issued.getFullYear();
  const ribbonId = `av-card-ribbon-${++memberCardRibbonCount}`;
  return `<span class="av-card is-${tier}${locked ? " is-locked" : ""}"${locked ? ` data-lock="${esc(locked)}"` : ""}>
    <span class="av-card-face">
      <b class="av-card-title">ANTIVERGIL EXPRESS<sup>®</sup></b>
      <span class="av-card-engraving" aria-label="Card number ${numberStart} ${numberEnd}"><i>${numberStart}</i><span class="av-card-cameo">${avatar
        ? `<img src="${esc(avatar)}" alt="" referrerpolicy="no-referrer" />`
        : `<span>${esc(name.trim().slice(0, 1).toUpperCase() || "A")}</span>`}</span><i>${numberEnd}</i></span>
      <span class="av-card-footer">
        <span class="av-card-name">${esc(name)}</span>
        <span class="av-card-tenure"><svg viewBox="0 0 220 52" aria-label="Member since"><defs><path id="${ribbonId}" d="M9 30 Q36 44 60 32 Q109 6 151 27 Q182 45 212 25"/></defs><path class="av-card-ribbon" d="M10 14 Q38 31 64 17 Q110 -6 151 15 Q182 32 210 12 L218 33 Q183 53 151 36 Q110 15 65 38 Q34 54 2 35 Z"/><text font-size="13" font-family="Arial,sans-serif" letter-spacing="2.8"><textPath href="#${ribbonId}" startOffset="50%" text-anchor="middle">MEMBER SINCE</textPath></text></svg><em>${String(since).slice(-2)}</em></span>
      </span>
    </span>${locked ? memberCardLockMarkup(lockHint, progress) : ""}
  </span>`;
}

// Locked card: frosted glass over the face, an engraved padlock medallion, and the unlock
// condition. A progress ring shows how close the account is when there is a number to reach.
function memberCardLockMarkup(hint = "", progress = null) {
  const share = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : null;
  const ring = share === null ? "" : `<circle class="av-lock-track" cx="30" cy="30" r="27"/><circle class="av-lock-progress" cx="30" cy="30" r="27" pathLength="100" stroke-dasharray="${(share * 100).toFixed(1)} 100"/>`;
  return `<span class="av-card-lock" aria-label="Locked${hint ? `: ${esc(hint)}` : ""}">
      <span class="av-lock-medal">
        <svg viewBox="0 0 60 60" aria-hidden="true">${ring}<g class="av-lock-glyph"><path d="M22 27v-5a8 8 0 0 1 16 0v5"/><rect x="18.5" y="27" width="23" height="17" rx="3.2"/><circle cx="30" cy="34" r="2.2"/><path d="M30 36v3.2"/></g></svg>
      </span>
      <b>Locked</b>
      ${hint ? `<small>${esc(hint)}</small>` : ""}
    </span>`;
}

function memberCardClaimMarkup(card, { upgrade = false } = {}) {
  const tier = card.eligibleTier;
  const info = MEMBER_CARD_TIERS[tier];
  const peak = Math.max(0, Number(card.peakPermanentPoints) || 0);
  const threshold = Number(card.platinumThreshold) || 1000;
  const ladder = ["classic", "platinum", "black"].map((item) => {
    const unlocked = card.available.includes(item);
    const status = card.activeTier === item ? "Your card"
      : card.cards?.[item] ? (unlocked ? "Claimed" : "Paused")
      : unlocked ? "Ready" : "Locked";
    const progress = item === "platinum" && !unlocked
      ? `<i class="atm-tier-progress" style="--progress:${Math.min(100, Math.round(peak / threshold * 100))}%"><span></span></i><small>Best balance ${peak.toLocaleString("en-US")} / ${threshold.toLocaleString("en-US")}</small>`
      : `<small>${MEMBER_CARD_TIERS[item].condition}</small>`;
    return `<li class="is-${item}${unlocked ? " is-unlocked" : ""}${item === tier ? " is-offered" : ""}">
      <i class="atm-tier-swatch" aria-hidden="true"></i>
      <span><b>${MEMBER_CARD_TIERS[item].name}</b>${progress}</span>
      <em>${status}</em></li>`;
  }).join("");
  return `<div class="atm-claim" role="group" aria-label="${info.name} card">
    <div class="atm-claim-card">${memberCardMarkup({ tier })}</div>
    <div class="atm-claim-copy">
      <span class="atm-kicker">${upgrade ? "Upgrade available" : "Before you start"}</span>
      <h2>${upgrade ? `Your ${info.name} card is ready` : `Claim your ${info.name} card`}</h2>
      <p>${info.pitch}</p>
      <ol class="atm-tier-ladder">${ladder}</ol>
      <div class="atm-claim-actions">
        <button type="button" class="atm-pay" data-card-claim="${tier}">Claim ${info.name} card</button>
        ${upgrade ? '<button type="button" class="atm-claim-later" data-card-later>Not now</button>' : ""}
      </div>
    </div>
  </div>`;
}

function rechargeServicesMarkup(card, { activeMember = false, greeting = "", firstName = "", balance = null } = {}) {
  const activeName = card?.activeTier ? MEMBER_CARD_TIERS[card.activeTier].name : "";
  const option = (service, title, note) => `<button type="button" class="atm-option" data-service="${service}">
    <i class="atm-key-pointer" aria-hidden="true"></i>
    <span><b>${title}</b><small>${note}</small></span>
    <strong aria-hidden="true">›</strong></button>`;
  const services = [
    card ? option("cards", "Member cards", card.needsClaim ? `${MEMBER_CARD_TIERS[card.eligibleTier].name} card ready to claim` : `${activeName} card in use`) : "",
    option("add", "Add points", `<span class="atm-when-out">Insert your card to top up</span><span class="atm-when-in">Top up your balance</span>`),
    option("history", "Points history", "Balances and recent activity"),
    option("membership", "Membership", activeMember ? "Supporter plan active" : "Supporter plan and benefits"),
  ].join("");
  const peak = Math.max(0, Number(card?.peakPermanentPoints) || 0);
  const threshold = Number(card?.platinumThreshold) || 1000;
  const wheelTiers = ["classic", "platinum", "black"];
  const wheelStart = Math.max(0, wheelTiers.indexOf(card?.activeTier));
  const tiles = card ? wheelTiers.map((tier, index) => {
    const info = MEMBER_CARD_TIERS[tier];
    const owned = card.cards?.[tier];
    const unlocked = card.available.includes(tier);
    const price = Number(card.prices?.[tier]) || 0;
    const canAfford = Number.isFinite(balance) && balance >= price;
    const status = card.activeTier === tier ? "In use"
      : owned ? (unlocked ? (owned.purchased ? "Owned" : "Claimed") : "Paused")
      : unlocked ? "Ready to claim"
      : tier === "platinum" ? `Best balance ${peak.toLocaleString("en-US")} / ${threshold.toLocaleString("en-US")}` : "Locked";
    return `<figure class="atm-card-tile${card.activeTier === tier ? " is-current" : ""}${unlocked ? " is-unlocked" : ""}" data-wheel-index="${index}" style="--wheel: ${index - wheelStart}" aria-hidden="${index !== wheelStart}">
      ${memberCardMarkup({
        tier, number: owned?.number, claimedAt: owned?.claimedAt,
        locked: unlocked ? "" : "Locked",
        lockHint: tier === "platinum" ? `${peak.toLocaleString("en-US")} / ${threshold.toLocaleString("en-US")} pts` : tier === "black" ? "Supporter members" : "",
        progress: tier === "platinum" ? peak / threshold : null,
      })}
      <figcaption>
        <b>${info.name}</b>
        <small>${owned?.purchased ? "Bought with points · yours to keep" : card.trial && tier === "black" ? "Included with your 7-day trial" : info.condition}</small>
        <em>${status}</em>
        ${unlocked && !owned ? `<button type="button" class="atm-os-claim" data-card-claim="${tier}">Claim ${info.name} card</button>` : ""}
        ${unlocked && owned && card.activeTier !== tier ? `<button type="button" class="atm-os-claim is-use" data-card-use="${tier}">Use this card</button>` : ""}
        ${!unlocked && !owned && price && card.trial ? `<span class="atm-card-buy"><small>During your trial you can try the Black card. Buying cards with points opens with a full membership.</small></span>` : ""}
        ${!unlocked && !owned && price && !card.trial ? `<span class="atm-card-buy">
          <button type="button" class="atm-os-claim is-buy" data-card-buy="${tier}" data-price="${price}"${canAfford ? "" : " disabled"}>Buy for ${price.toLocaleString("en-US")} pts</button>
          <small>${canAfford ? "Or unlock it for free. A bought card is yours to keep." : `You have ${Number(balance || 0).toLocaleString("en-US")} pts. Add points to buy it.`}</small>
        </span>` : ""}
      </figcaption>
    </figure>`;
  }).join("") : "";
  return `<section class="atm-os-step is-services">
      <div class="atm-os-prompt atm-when-out"><h1>Services</h1><p>Choose what you would like to do</p></div>
      ${firstName ? `<div class="atm-os-prompt atm-when-in atm-os-greeting"><h1><small>${esc(greeting)},</small> ${esc(firstName)}</h1><p>What would you like to do today?</p></div>` : ""}
      <div class="atm-menu" role="group" aria-label="Services">${services}</div>
    </section>
    <section class="atm-os-step is-cards">
      <div class="atm-os-prompt"><h1>Member cards</h1><p>Claim each card once you unlock it, then choose the one you use at the kiosk.</p></div>
      <div class="atm-card-wheel" data-card-wheel data-wheel-active="${wheelStart}" tabindex="0" role="group" aria-roledescription="carousel" aria-label="Member cards. Scroll or use the arrow keys to browse.">
        <button type="button" class="atm-wheel-step is-prev" data-wheel-step="-1" aria-label="Previous card">‹</button>
        <div class="atm-card-tiles">${tiles}</div>
        <button type="button" class="atm-wheel-step is-next" data-wheel-step="1" aria-label="Next card">›</button>
        <div class="atm-wheel-dots" aria-hidden="true">${wheelTiers.map((tier, index) => `<i data-wheel-dot="${index}"${index === wheelStart ? ' class="is-on"' : ""}></i>`).join("")}</div>
      </div>
    </section>`;
}

function rechargePreviewMarkup(card, balance, subscription) {
  const member = Boolean(card?.member);
  return `<details class="atm-preview">
    <summary>Preview controls</summary>
    <p>Local test account · nothing here reaches the live site.</p>
    <dl>
      <div><dt>Balance</dt><dd>${Number(balance || 0).toLocaleString("en-US")}</dd></div>
      <div><dt>Best own balance</dt><dd>${Number(card?.peakPermanentPoints || 0).toLocaleString("en-US")}</dd></div>
      <div><dt>Membership</dt><dd>${member || subscription ? "Active" : "None"}</dd></div>
    </dl>
    <div class="atm-preview-actions">
      <button type="button" data-preview-action="earn">+250 points</button>
      <button type="button" data-preview-action="spend">−250 points</button>
      <button type="button" data-preview-action="${member ? "member-off" : "member-on"}">${member ? "End membership" : "Start membership"}</button>
      ${member ? "" : `<button type="button" data-preview-action="trial-on">Start 7-day trial</button>`}
      <button type="button" data-preview-action="reset">Reset account</button>
    </div>
  </details>`;
}

// Saved receipts live in this browser, per account: the printed paper's markup plus a label.
const receiptFolderKey = () => `antivergil-receipts:${authUser?.sub || "guest"}`;
function readSavedReceipts() {
  try { return JSON.parse(localStorage.getItem(receiptFolderKey())) || []; } catch { return []; }
}
function writeSavedReceipts(list) {
  try { localStorage.setItem(receiptFolderKey(), JSON.stringify(list.slice(0, 50))); } catch {}
}
// The card cameo shows the avatar on the card itself, so drop the avatar's own backdrop.
function cardPortrait(avatar) {
  if (!avatar) return "";
  try {
    const url = new URL(avatar, location.href);
    if (url.hostname !== "api.dicebear.com") return avatar;
    url.searchParams.delete("backgroundColor");
    return url.href;
  } catch { return avatar; }
}
function receiptFolderButtonMarkup() {
  const count = readSavedReceipts().length;
  return `<button type="button" class="atm-receipt-folder" data-receipt-folder aria-label="Receipt folder, ${count} saved">
    <svg viewBox="0 0 40 32" aria-hidden="true"><path class="folder-back" d="M3 6a3 3 0 0 1 3-3h9l4 4h15a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><rect class="folder-slip" x="9" y="6" width="17" height="15" rx="1"/><path class="folder-front" d="M3 13a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/></svg>
    <span>Receipts</span>
    <b data-receipt-count${count ? "" : " hidden"}>${count}</b>
  </button>`;
}

// A thermal receipt for the latest top-up, built from the account's own point events.
// The price comes from the package with the same points; the balance after the top-up is the
// current balance with every later event taken back out.
function rechargeReceiptMarkup({ events = [], balance = null, billing = null, card = null } = {}) {
  const list = Array.isArray(events) ? events : [];
  const index = list.findIndex((event) => ["points_purchase", "points_subscription"].includes(event.reason) && event.delta > 0);
  const topUp = index >= 0 ? list[index] : null;
  const activeTier = card?.activeTier;
  const cardLine = activeTier ? `${MEMBER_CARD_TIERS[activeTier].name.toUpperCase()} ·· ${String(card.cards?.[activeTier]?.number || "").replace(/\s/g, "").slice(-5) || "—"}` : "—";
  const when = new Date(topUp?.createdAt || Date.now());
  const date = when.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" });
  const time = when.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  const points = (value) => `${Number(value || 0).toLocaleString("en-US")} PTS`;
  const row = (label, value) => `<p class="rcpt-row"><span>${esc(label)}</span><span>${esc(value)}</span></p>`;
  const rule = `<p class="rcpt-rule" aria-hidden="true"></p>`;
  const serial = String(topUp?.id || Date.now()).replace(/\D/g, "").slice(-8).padStart(8, "0");
  let body;
  if (topUp) {
    const recurring = topUp.reason === "points_subscription";
    const pack = (billing?.packs || []).find((item) => Number(item.points) === Number(topUp.delta) && Boolean(item.recurring) === recurring);
    const amount = pack ? new Intl.NumberFormat("en-US", { style: "currency", currency: pack.currency }).format(pack.amountCents / 100) : "—";
    const later = list.slice(0, index).reduce((sum, event) => sum + Number(event.delta || 0), 0);
    const after = Number.isFinite(balance) ? balance - later : null;
    body = `<p class="rcpt-title">${recurring ? "MEMBERSHIP CREDIT" : "POINTS TOP-UP"}</p>
      ${row("POINTS", `+${points(topUp.delta)}`)}
      ${row(recurring ? "PLAN" : "AMOUNT", recurring ? `${amount}/MO` : amount)}
      ${row("METHOD", "CARD · STRIPE")}
      ${row("STATUS", "APPROVED")}
      ${rule}
      ${row("BALANCE AFTER", after === null ? "—" : points(after))}
      ${row("BALANCE NOW", Number.isFinite(balance) ? points(balance) : "—")}`;
  } else {
    body = `<p class="rcpt-title">BALANCE INQUIRY</p>
      ${row("AVAILABLE", Number.isFinite(balance) ? points(balance) : "—")}
      <p class="rcpt-note">NO TOP-UPS ON THIS ACCOUNT YET</p>`;
  }
  const bars = [...(serial + serial.split("").reverse().join(""))].map((digit) => `<i style="--w:${1 + (Number(digit) % 3)}"></i>`).join("");
  return `<div class="atm-receipt" role="img" aria-label="Receipt. Click to take it.">
    <div class="rcpt-paper" data-ref="${serial}" data-title="${topUp ? (topUp.reason === "points_subscription" ? "Membership credit" : `+${Number(topUp.delta).toLocaleString("en-US")} pts top-up`) : "Balance inquiry"}" data-date="${esc(`${date} ${time}`)}">
      <p class="rcpt-brand">ANTIVERGIL</p>
      <p class="rcpt-sub">POINTS KIOSK · AV-01</p>
      ${rule}
      ${row("DATE", date)}
      ${row("TIME", time)}
      ${row("REF", `#${serial}`)}
      ${row("CARD", cardLine)}
      ${rule}
      ${body}
      ${rule}
      <p class="rcpt-thanks">THANK YOU</p>
      <p class="rcpt-barcode" aria-hidden="true">${bars}</p>
      <p class="rcpt-sub">PLEASE KEEP FOR YOUR RECORDS</p>
    </div>
  </div>`;
}

function rechargePageMarkup({ billing = null, billingError = "", checkoutStatus = "", subscription = null, balance = null, points = null, card = null, preview = false, upgradeLater = false } = {}) {
  const packs = billing?.packs || [];
  const activeCard = card?.activeTier ? { tier: card.activeTier, ...card.cards[card.activeTier] } : null;
  const offerClaim = Boolean(card?.needsClaim && (!activeCard || !upgradeLater));
  const cardName = activeCard ? MEMBER_CARD_TIERS[activeCard.tier].name : "";
  const cardTail = activeCard?.number ? String(activeCard.number).replace(/\s/g, "").slice(-5) : "";
  const activeMember = subscription && subscription.source !== "promo" && ["active", "trialing", "past_due"].includes(subscription.status);
  const initial = packs.find(pack => pack.id === "starter") || packs[0];
  const price = pack => new Intl.NumberFormat("en-US", {
    style: "currency", currency: pack.currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(pack.amountCents / 100);
  const actionLabel = pack => {
    if (pack.recurring && activeMember) return "Manage membership";
    return pack.recurring ? `Subscribe · ${price(pack)}/mo` : `Pay ${price(pack)}`;
  };
  const packRows = packs.map((pack) => `<button type="button" class="atm-option"
    data-select-pack="${esc(pack.id)}" data-action-label="${esc(actionLabel(pack))}"
    data-recurring="${Boolean(pack.recurring)}" data-portal="${Boolean(activeMember && pack.recurring)}"
    data-points-label="${Number(pack.points).toLocaleString("en-US")} points${pack.recurring ? " every month" : ""}"
    data-price-label="${esc(price(pack))}${pack.recurring ? " / month" : ""}"
    aria-pressed="${pack === initial}">
    <i class="atm-key-pointer" aria-hidden="true"></i>
    <span><b>${Number(pack.points).toLocaleString("en-US")} pts</b><small>${pack.recurring ? "Supporter · monthly" : "One-time top-up"}</small></span>
    <strong>${esc(price(pack))}${pack.recurring ? "/mo" : ""}</strong></button>`).join("");
  const notice = billingError || (!billing ? "Loading packages…" : !packs.length ? "No packages available." :
    !billing.configured ? "Checkout is currently unavailable." : checkoutStatus === "cancelled" ? "Checkout cancelled. No charge was made." : "");
  const balanceLabel = `${Number.isFinite(balance) ? balance.toLocaleString("en-US") : "—"} pts`;
  const fullName = String(authUser?.name || authUser?.email?.split("@")[0] || "Member").trim();
  const firstName = fullName.split(/\s+/)[0] || "Member";
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const atmClasses = ["av-atm", card && !activeCard ? "needs-card" : "", activeCard ? "has-card" : "", offerClaim ? "is-claiming" : ""].filter(Boolean).join(" ");
  return `<section class="${atmClasses}" aria-label="Antivergil points kiosk">
    <div class="atm-face">
      <div class="atm-inner">
        <div class="atm-upper">
          <div class="atm-glass">
            <div class="atm-burst" aria-hidden="true"></div>
            <div class="atm-idle">
              <p class="atm-welcome"><small>Welcome to</small><b>ANTIVERGIL</b></p>
              <button type="button" class="atm-tap" data-atm-open aria-label="Tap your card here to open the points menu">
                <i class="atm-tap-ripple" aria-hidden="true"></i>
                <svg class="atm-tap-glyph" viewBox="0 0 64 48" aria-hidden="true">
                  <g class="atm-tap-card"><rect x="4" y="11" width="34" height="23" rx="3.5"/><rect class="atm-tap-chip" x="9" y="17" width="7.5" height="5.5" rx="1.2"/><path d="M9 28.5h11M23 28.5h6"/></g>
                  <g class="atm-tap-waves"><path d="M44 17.5a8 8 0 0 1 0 11"/><path d="M48.5 13.5a14 14 0 0 1 0 19"/><path d="M53 9.5a20 20 0 0 1 0 27"/></g>
                </svg>
                <svg class="atm-tap-done" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 25l7 7 13-15"/></svg>
                <span class="atm-tap-label" aria-hidden="true">Tap card</span>
              </button>
              <button type="button" class="atm-screen-link is-left" data-atm-services aria-label="Open services: member cards, points and membership">
                <i class="atm-lines" aria-hidden="true"><span></span><span></span><span></span></i>
              </button>
              <button type="button" class="atm-screen-link is-right" data-atm-open>
                <i class="atm-phone" aria-hidden="true"></i>
                <span><b>Insert your card</b><small>Card, Apple Pay &amp; Google Pay</small></span>
              </button>
            </div>
            ${offerClaim ? memberCardClaimMarkup(card, { upgrade: Boolean(activeCard) }) : ""}
            ${preview ? rechargePreviewMarkup(card, balance, subscription) : ""}
            <div class="atm-screen" role="group" aria-label="Add points">
              <header class="atm-os-bar">
                <b>ANTIVERGIL</b>
                <span>${activeCard ? `${cardName} card ·· ${esc(cardTail)}` : "Points kiosk"}</span>
                <time>${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time>
              </header>
              <section class="atm-os-step is-select">
                <div class="atm-os-prompt">
                  <h1>Select an amount</h1>
                  <p>Available balance <b>${balanceLabel}</b></p>
                </div>
                <div class="atm-menu" role="group" aria-label="Payment packages">${packRows}</div>
                ${notice ? `<p role="status" class="atm-message">${esc(notice)}</p>` : ""}
              </section>
              <section class="atm-os-step is-confirm" aria-live="polite">
                <div class="atm-os-prompt">
                  <h1>Confirm your top-up</h1>
                  <p>Check the details, then press Confirm.</p>
                </div>
                <dl class="atm-os-summary">
                  <div><dt>Points</dt><dd data-confirm-points>—</dd></div>
                  <div><dt>Amount</dt><dd data-confirm-price>—</dd></div>
                  <div><dt>Payment</dt><dd data-atm-terms>${initial?.recurring ? "Renews monthly. Cancel anytime." : "Single payment · Stripe"}</dd></div>
                  <div><dt>Card</dt><dd>${activeCard ? `Antivergil ${cardName} ·· ${esc(cardTail)}` : "—"}</dd></div>
                </dl>
              </section>
              ${rechargeServicesMarkup(card, { activeMember, greeting, firstName: activeCard ? firstName : "", balance })}
              ${atmHistoryMarkup(points)}
              <section class="atm-os-step is-ejecting" role="alert">
                <i class="atm-take-card" aria-hidden="true"><b></b><span></span></i>
                <h1>Please take your card</h1>
                <p>Your session has ended. Don't forget your card.</p>
              </section>
              <section class="atm-os-step is-processing" aria-live="polite">
                <i class="atm-os-spinner" aria-hidden="true"></i>
                <h1>Processing</h1>
                <p>Please wait. Do not remove your card.</p>
              </section>
              <footer class="atm-os-keys">
                <button type="button" class="atm-os-key is-cancel" data-atm-close><span class="atm-when-out">Cancel</span><span class="atm-when-in">⏏ Eject card</span></button>
                <button type="button" class="atm-os-key is-back" data-atm-back>Back</button>
                ${activeCard ? `<div class="atm-os-account" aria-label="Account">
                  <span><small>${esc(cardName)} card${cardTail ? ` ·· ${esc(cardTail)}` : ""}</small><em>${activeMember ? "Supporter member" : "Available balance"}</em></span>
                  <b>${esc(balanceLabel)}</b>
                </div>` : ""}
                ${initial ? `<button type="button" class="atm-os-key atm-pay" ${initial.recurring && activeMember ? "data-manage-subscription" : `data-buy-points="${esc(initial.id)}"`}${billing?.configured ? "" : " disabled"}>${esc(actionLabel(initial))}</button>` : ""}
              </footer>
            </div>
          </div>
          <div class="atm-ports">
            <button type="button" class="atm-port is-card" data-atm-open aria-label="${activeCard ? `Insert your ${cardName} card to open the points menu` : "Insert card to open the points menu"}">
              <span class="atm-port-label"><i class="atm-icon-card" aria-hidden="true"></i>${activeCard ? "Insert card" : card ? "No card yet" : "Insert card"}</span>
              ${activeCard ? `<span class="atm-card-dock" aria-hidden="true" title="Drag down to take your card out"><span class="atm-card-slide">${memberCardMarkup(activeCard)}</span></span>` : ""}
              <span class="atm-port-mouth" aria-hidden="true"><span></span></span>
            </button>
            <button type="button" class="atm-port is-receipt" data-atm-receipt aria-label="Request a receipt after checkout">
              <span class="atm-port-label"><i class="atm-icon-receipt" aria-hidden="true"></i>Receipt</span>
              <span class="atm-port-mouth" aria-hidden="true"><span></span></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

// The Points page now lives in the kiosk: send /points/ there with the history screen open.
function renderPointsPage() {
  const params = new URLSearchParams(location.search);
  params.set("history", "1");
  location.replace(`/points/add/?${params}`);
}

async function renderRechargePage() {
  const host = $("#recharge-page");
  if (!host) return;
  if (!authUser) {
    redirectToLogin("/points/add/");
    return;
  }
  const cloud = window.AntivergilScheduleCloud;
  const params = new URLSearchParams(location.search);
  const checkoutStatus = params.get("checkout") === "cancelled" ? "cancelled" : "";
  const checkoutSuccess = params.get("checkout") === "success";
  const openHistory = params.has("history");
  if (checkoutStatus || checkoutSuccess || openHistory) {
    ["checkout", "session_id", "history"].forEach((key) => params.delete(key));
    const query = params.toString();
    history.replaceState(history.state, "", `${location.pathname}${query ? `?${query}` : ""}`);
    if (checkoutStatus) toast("Checkout cancelled. No charge was made.");
    if (checkoutSuccess) toast("Payment received. Your points will update after confirmation.");
  }
  // Everything the kiosk shows; paint() redraws it after a claim or a preview change.
  const view = { checkoutStatus, preview: Boolean(cloud?.preview), billing: null, billingError: "", balance: null, subscription: null, card: null };
  const laterKey = (tier) => `antivergil-card-later:${authUser?.sub || ""}:${tier}`;
  // The card starts out of the reader, set down beside it; a redraw keeps it where it was.
  let cardShown = false;
  const paint = ({ dispense = false, keepSession = false } = {}) => {
    let upgradeLater = false;
    try { upgradeLater = Boolean(view.card && sessionStorage.getItem(laterKey(view.card.eligibleTier))); } catch {}
    const wasOut = Boolean(host.querySelector(".av-atm.card-out"));
    const session = keepSession
      ? ["is-active", "is-inserted", "is-contactless", "is-services", "is-cards-view", "is-history-view"].filter((name) => host.querySelector(`.av-atm.${name}`))
      : [];
    host.innerHTML = rechargePageMarkup({ ...view, upgradeLater });
    if (session.length) host.querySelector(".av-atm")?.classList.add(...session);
    if (view.card?.activeTier) {
      if (!dispense && (wasOut || !cardShown)) parkCard();
      cardShown = true;
    }
    if (dispense) {
      const terminal = host.querySelector(".av-atm");
      terminal?.classList.add("is-dispensing");
      window.setTimeout(() => terminal?.classList.remove("is-dispensing"), 900);
    }
  };
  const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Drag the card: pull it down out of the slot, carry it face-up around the page,
  // and drop it back on the card slot to insert it.
  let drag = null;
  let suppressClick = false;
  const cardPort = () => host.querySelector(".atm-port.is-card");
  const overPort = (x, y) => {
    const rect = cardPort()?.getBoundingClientRect();
    return Boolean(rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
  };
  // A transformed ancestor can make position:fixed relative to it, so measure where (0,0) lands.
  const fixedOrigin = () => {
    const probe = document.createElement("i");
    probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;";
    host.append(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();
    return { x: rect.left, y: rect.top };
  };
  const overTap = (x, y) => {
    const terminal = host.querySelector(".av-atm");
    const tap = host.querySelector(".atm-tap");
    if (!terminal || !tap || terminal.classList.contains("is-active") || terminal.classList.contains("is-claiming")) return false;
    const rect = tap.getBoundingClientRect();
    return Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2)) <= rect.width * .62;
  };
  // A short two-tone reader beep, made on the spot so there is no audio file to load.
  let audio = null;
  const beep = () => {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime + .01;
      const gain = audio.createGain();
      gain.connect(audio.destination);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(.18, t + .01);
      gain.gain.setValueAtTime(.18, t + .16);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .22);
      const tone = audio.createOscillator();
      tone.type = "sine";
      tone.frequency.setValueAtTime(1760, t);
      tone.connect(gain);
      tone.start(t);
      tone.stop(t + .24);
    } catch {}
  };
  const placeHeld = (held, x, y) => {
    drag.origin ||= fixedOrigin();
    held.style.left = `${x - drag.offX - drag.origin.x}px`;
    held.style.top = `${y - drag.offY - drag.origin.y}px`;
    const near = overPort(x, y);
    cardPort()?.classList.toggle("is-drop-target", near);
    held.classList.toggle("is-near-slot", near);
    const nearTap = !near && overTap(x, y);
    host.querySelector(".atm-tap")?.classList.toggle("is-tap-target", nearTap);
    held.classList.toggle("is-near-tap", nearTap);
  };
  // Member card wheel: one card in front, the others turned away to either side.
  const setWheel = (index) => {
    const wheel = host.querySelector("[data-card-wheel]");
    if (!wheel) return;
    const tiles = [...wheel.querySelectorAll("[data-wheel-index]")];
    const active = Math.max(0, Math.min(tiles.length - 1, index));
    wheel.dataset.wheelActive = String(active);
    tiles.forEach((tile, i) => {
      tile.style.setProperty("--wheel", String(i - active));
      tile.setAttribute("aria-hidden", String(i !== active));
    });
    wheel.querySelectorAll("[data-wheel-dot]").forEach((dot, i) => dot.classList.toggle("is-on", i === active));
    wheel.querySelector(".is-prev").disabled = active === 0;
    wheel.querySelector(".is-next").disabled = active === tiles.length - 1;
  };
  const stepWheel = (delta) => {
    const wheel = host.querySelector("[data-card-wheel]");
    if (wheel) setWheel(Number(wheel.dataset.wheelActive || 0) + delta);
  };
  let wheelLock = 0;
  let wheelSum = 0;
  host.onwheel = (event) => {
    if (!event.target.closest("[data-card-wheel]")) return;
    event.preventDefault();
    // Horizontal or vertical scrolling both turn the wheel sideways; one card per gesture notch.
    wheelSum += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const now = performance.now();
    if (now < wheelLock || Math.abs(wheelSum) < 30) return;
    stepWheel(wheelSum > 0 ? 1 : -1);
    wheelSum = 0;
    wheelLock = now + 320;
  };
  host.onkeydown = (event) => {
    if (!event.target.closest?.("[data-card-wheel]") || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    stepWheel(event.key === "ArrowRight" ? 1 : -1);
  };
  // Receipt printer: the slip is printed out of the receipt slit line by line; click it to take it.
  const printReceipt = () => {
    if (host.querySelector(".atm-receipt:not(.atm-receipt-reading)")) {
      toast("Please take your receipt.");
      return;
    }
    const slit = host.querySelector(".atm-port.is-receipt .atm-port-mouth > span")?.getBoundingClientRect();
    if (!slit) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = rechargeReceiptMarkup(view);
    const slip = wrap.firstElementChild;
    const o = fixedOrigin();
    const width = Math.min(slit.width * .82, 280);
    slip.style.width = `${width}px`;
    slip.style.left = `${slit.left + (slit.width - width) / 2 - o.x}px`;
    slip.style.top = `${slit.top + slit.height / 2 - o.y}px`;
    host.append(slip);
    host.querySelector(".atm-port.is-receipt")?.classList.add("is-printing");
    const paper = slip.querySelector(".rcpt-paper");
    const height = paper.offsetHeight;
    // Printer chatter: short square-wave ticks while the paper feeds.
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t0 = audio.currentTime + .02;
      for (let i = 0; i < 26; i += 1) {
        const t = t0 + i * .07;
        const gain = audio.createGain();
        gain.connect(audio.destination);
        gain.gain.setValueAtTime(.025, t);
        gain.gain.exponentialRampToValueAtTime(.0001, t + .05);
        const tone = audio.createOscillator();
        tone.type = "square";
        tone.frequency.setValueAtTime(140 + (i % 3) * 30, t);
        tone.connect(gain);
        tone.start(t);
        tone.stop(t + .06);
      }
    } catch {}
    const done = () => host.querySelector(".atm-port.is-receipt")?.classList.remove("is-printing");
    if (reducedMotion() || !paper.animate) return done();
    // Fed out in short steps: the paper moves down out of the slit as each line prints.
    const steps = 14;
    const frames = [];
    for (let i = 0; i <= steps; i += 1) {
      frames.push({ transform: `translateY(${-height + (height * i) / steps}px)`, offset: i / steps, easing: "steps(1, end)" });
      if (i < steps) frames.push({ transform: `translateY(${-height + (height * (i + .7)) / steps}px)`, offset: (i + .6) / steps });
    }
    paper.animate(frames, { duration: 1800, fill: "backwards" }).finished.then(done, done);
  };
  // Reading a receipt: held up full size, with Save to folder / Done. Saved receipts fly into
  // the folder at the bottom-left; the folder opens to browse, reread or remove them.
  const folderButton = () => host.querySelector("[data-receipt-folder]");
  const refreshFolder = () => {
    const count = readSavedReceipts().length;
    const badge = host.querySelector("[data-receipt-count]");
    if (badge) { badge.textContent = String(count); badge.hidden = !count; }
    folderButton()?.setAttribute("aria-label", `Receipt folder, ${count} saved`);
  };
  const closeOverlay = (overlay, { into = null } = {}) => {
    const paper = overlay.querySelector(".rcpt-paper, .atm-folder-sheet");
    const done = () => overlay.remove();
    if (reducedMotion() || !paper?.animate) return done();
    overlay.classList.add("is-closing");
    if (into) {
      // Fold the slip down into the folder.
      const from = paper.getBoundingClientRect();
      const to = into.getBoundingClientRect();
      paper.animate([
        { transform: "none", opacity: 1 },
        { transform: `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.top + to.height / 2 - (from.top + from.height / 2)}px) scale(.08) rotate(-8deg)`, opacity: .2 },
      ], { duration: 560, easing: "cubic-bezier(.5, 0, .3, 1)", fill: "forwards" }).finished.then(() => {
        done();
        into.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
      }, done);
      return;
    }
    paper.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(40px) rotate(3deg)", opacity: 0 }],
      { duration: 280, easing: "ease-in", fill: "forwards" }).finished.then(done, done);
  };
  const openReading = (paper, from = null) => {
    const ref = paper.dataset.ref;
    const saved = readSavedReceipts().some((item) => item.ref === ref);
    const view = document.createElement("div");
    view.className = "atm-receipt atm-receipt-reading";
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-label", "Your receipt");
    view.innerHTML = `<div class="atm-reading-stack"></div>`;
    const stack = view.firstElementChild;
    stack.append(paper);
    stack.insertAdjacentHTML("beforeend", `<div class="atm-reading-actions">
      <button type="button" class="atm-reading-key is-primary" data-receipt-done>Done</button>
    </div>`);
    host.append(view);
    const to = paper.getBoundingClientRect();
    if (!from || reducedMotion() || !paper.animate) return;
    paper.animate([
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, transformOrigin: "0 0" },
      { transform: "none", transformOrigin: "0 0" },
    ], { duration: 480, easing: "cubic-bezier(.2, .8, .25, 1)" });
  };
  const openFolder = () => {
    const list = readSavedReceipts();
    const view = document.createElement("div");
    view.className = "atm-receipt-reading atm-folder-view";
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-label", "Receipt folder");
    view.innerHTML = `<div class="atm-folder-sheet">
      <header><b>Receipt folder</b><span>${list.length ? `${list.length} saved` : "Nothing saved yet"}</span><button type="button" class="atm-reading-key" data-receipt-done>Close</button></header>
      ${list.length ? `<div class="atm-folder-grid">${list.map((item) => `<button type="button" class="atm-folder-item" data-receipt-open="${esc(item.ref)}">
          <span class="atm-folder-thumb">${item.html}</span>
          <b>${esc(item.title || "Receipt")}</b><small>${esc(item.date || "")}</small>
        </button>`).join("")}</div>`
        : `<p class="atm-folder-empty">Print a receipt at the kiosk and choose <b>Save to folder</b> to keep it here.</p>`}
    </div>`;
    host.append(view);
  };
  if (!host.dataset.receiptBound) host.dataset.receiptBound = "1", host.addEventListener("click", (event) => {
    const reading = event.target.closest(".atm-receipt-reading");
    if (reading) {
      if (event.target.closest("[data-receipt-save]")) {
        const paper = reading.querySelector(".rcpt-paper");
        const list = readSavedReceipts().filter((item) => item.ref !== paper.dataset.ref);
        list.unshift({ ref: paper.dataset.ref, title: paper.dataset.title, date: paper.dataset.date, html: paper.outerHTML, savedAt: new Date().toISOString() });
        writeSavedReceipts(list);
        refreshFolder();
        closeOverlay(reading, { into: folderButton() });
        toast("Receipt saved to your folder.");
        return;
      }
      if (event.target.closest("[data-receipt-remove]")) {
        const ref = reading.querySelector(".rcpt-paper")?.dataset.ref;
        writeSavedReceipts(readSavedReceipts().filter((item) => item.ref !== ref));
        refreshFolder();
        closeOverlay(reading);
        toast("Receipt removed from your folder.");
        return;
      }
      const open = event.target.closest("[data-receipt-open]");
      if (open) {
        const item = readSavedReceipts().find((entry) => entry.ref === open.dataset.receiptOpen);
        const from = open.querySelector(".rcpt-paper")?.getBoundingClientRect();
        reading.remove();
        if (!item) return;
        const wrap = document.createElement("div");
        wrap.innerHTML = item.html;
        openReading(wrap.firstElementChild, from);
        return;
      }
      // Done, or a click on the dimmed backdrop, puts it away; clicks on the paper do nothing.
      if (event.target.closest("[data-receipt-done]") || event.target === reading) closeOverlay(reading);
      return;
    }
    if (event.target.closest("[data-receipt-folder]")) {
      openFolder();
      return;
    }
    const slip = event.target.closest(".atm-receipt");
    if (!slip || slip.dataset.taken) return;
    // Tear it off and lift it up to read.
    slip.dataset.taken = "1";
    const paper = slip.querySelector(".rcpt-paper");
    const from = paper.getBoundingClientRect();
    slip.remove();
    openReading(paper, from);
  });
  // Where the card waits when it is out: centred in the panel between the card slot and the receipt slot.
  const parkingSpot = (held, o = fixedOrigin()) => {
    const panel = host.querySelector(".atm-ports")?.getBoundingClientRect();
    const card = held.getBoundingClientRect();
    if (!panel) return null;
    // Phones: the ports are a short strip under the screen. The card rests on the receipt half,
    // so the reader slot and the screen's bottom keys stay clear.
    if (panel.width > panel.height * 2) {
      return {
        left: panel.left + panel.width * .75 - card.width / 2 - o.x,
        top: panel.top + (panel.height - card.height) / 2 - o.y,
      };
    }
    return {
      left: panel.left + (panel.width - card.width) / 2 - o.x,
      top: panel.top + (panel.height - card.height) / 2 - o.y,
    };
  };
  // The reader hands the card back: it leaves the slit and is set down beside the reader.
  const handOut = async () => {
    const dock = host.querySelector(".atm-card-dock")?.getBoundingClientRect();
    const held = takeOutCard();
    if (!held) return;
    const o = fixedOrigin();
    const spot = parkingSpot(held, o);
    if (!spot) return;
    held.style.left = `${spot.left}px`;
    held.style.top = `${spot.top}px`;
    if (!dock || reducedMotion() || !held.animate) return;
    held.style.transformOrigin = "50% 0";
    try {
      await held.animate([
        { left: `${dock.left - o.x}px`, top: `${dock.top - o.y}px`, transform: "perspective(900px) rotateX(64deg)" },
        { left: `${dock.left - o.x}px`, top: `${dock.top - o.y + 18}px`, transform: "perspective(900px) rotateX(30deg)", offset: .35 },
        { left: `${spot.left}px`, top: `${spot.top}px`, transform: "perspective(900px) rotateX(0deg)" },
      ], { duration: 650, easing: "cubic-bezier(.3, .7, .2, 1)" }).finished;
    } catch {}
    held.style.transformOrigin = "";
  };
  function parkCard() {
    const held = takeOutCard();
    if (!held) return;
    const spot = parkingSpot(held);
    if (!spot) return;
    held.style.left = `${spot.left}px`;
    held.style.top = `${spot.top}px`;
  }
  // Dropped on the contactless reader: settle on it, beep and open the session. A tap never
  // takes the card, so it stays with the user, set down beside the reader off the screen.
  const tapHeld = async (held, origin) => {
    const terminal = host.querySelector(".av-atm");
    const tap = host.querySelector(".atm-tap");
    tap?.classList.remove("is-tap-target");
    held.classList.remove("is-near-tap", "is-dragging");
    held.classList.add("is-tapping");
    const o = origin || fixedOrigin();
    const open = () => {
      terminal?.classList.add("is-active", "is-inserted", "is-contactless", "is-services");
      terminal?.querySelector(".atm-os-step.is-services [data-service]")?.focus();
    };
    const parking = () => parkingSpot(held, o);
    const settle = (spot) => {
      held.classList.remove("is-tapping");
      held.style.transform = "";
      if (spot) {
        held.style.left = `${spot.left}px`;
        held.style.top = `${spot.top}px`;
      }
      held.getAnimations?.().forEach((animation) => animation.cancel());
      tap?.classList.remove("is-read");
    };
    const from = held.getBoundingClientRect();
    const ring = tap?.getBoundingClientRect();
    if (!terminal || !tap || !ring || reducedMotion() || !held.animate) {
      beep();
      settle(parking());
      open();
      return;
    }
    const x = ring.left + ring.width / 2 - from.width / 2 - o.x;
    const y = ring.top + ring.height / 2 - from.height / 2 - o.y;
    try {
      await held.animate([
        { left: `${from.left - o.x}px`, top: `${from.top - o.y}px`, transform: "perspective(900px) rotateX(0deg)" },
        { left: `${x}px`, top: `${y}px`, transform: "perspective(900px) rotateX(14deg) translateZ(-24px)" },
      ], { duration: 260, easing: "cubic-bezier(.2, .8, .25, 1)", fill: "forwards" }).finished;
      beep();
      tap.classList.add("is-read");
      await new Promise((resolve) => window.setTimeout(resolve, 380));
      const spot = parking();
      open();
      if (spot) {
        await held.animate([
          { left: `${x}px`, top: `${y}px`, transform: "perspective(900px) rotateX(14deg) translateZ(-24px)" },
          { left: `${spot.left}px`, top: `${spot.top}px`, transform: "perspective(900px) rotateX(0deg)" },
        ], { duration: 560, easing: "cubic-bezier(.45, 0, .2, 1)", fill: "forwards" }).finished;
      }
      settle(spot);
      return;
    } catch {}
    settle(parking());
  };
  let ejectTimer = 0;
  const takeOutCard = () => {
    const active = view.card?.activeTier ? { tier: view.card.activeTier, ...view.card.cards[view.card.activeTier] } : null;
    if (!active) return null;
    const held = document.createElement("div");
    held.className = "atm-held-card";
    held.setAttribute("role", "img");
    held.setAttribute("aria-label", `Your ${MEMBER_CARD_TIERS[active.tier].name} card. Drag it onto the card slot to insert it.`);
    held.innerHTML = memberCardMarkup(active);
    // As wide as the reader's slit, the same width as the card in the slot.
    const slitWidth = host.querySelector(".atm-port.is-card .atm-port-mouth > span")?.getBoundingClientRect().width;
    if (slitWidth) held.style.width = `${slitWidth}px`;
    host.append(held);
    const terminal = host.querySelector(".av-atm");
    terminal?.classList.add("card-out");
    if (terminal?.classList.contains("is-ejecting")) {
      // Card taken: leave the reminder and go back to welcome.
      window.clearTimeout(ejectTimer);
      terminal.classList.remove("is-active", "is-ejecting");
    }
    return held;
  };
  // Dropped on the reader. The held card glides under the slit and lines its top edge up with
  // it; then the card in the reader takes over (same size, same place, so the swap is
  // invisible), tips back to lie flat, is caught by the rollers and pulled in through the slit,
  // which clips it exactly at the slit line.
  const insertHeld = async (held, origin) => {
    const terminal = host.querySelector(".av-atm");
    const dock = host.querySelector(".atm-card-dock");
    const slide = host.querySelector(".atm-card-slide");
    cardPort()?.classList.remove("is-drop-target");
    held.classList.remove("is-near-slot", "is-near-tap", "is-dragging");
    held.classList.add("is-inserting");
    const finish = () => {
      held.remove();
      terminal?.classList.remove("card-out", "is-inserting", "is-feeding", "is-contactless");
      slide?.getAnimations().forEach((animation) => animation.cancel());
      terminal?.classList.add("is-active", "is-inserted", "is-services");
      terminal?.querySelector(".atm-os-step.is-services [data-service]")?.focus();
    };
    if (!dock || !slide || !terminal || reducedMotion() || !held.animate) return finish();
    const o = origin || fixedOrigin();
    const from = held.getBoundingClientRect();
    const slot = dock.getBoundingClientRect();
    const width = slide.offsetWidth || slot.width;
    const target = { left: slot.left + (slot.width - width) / 2 - o.x, top: slot.top - o.y };
    try {
      // 1. Glide under the slit, squaring up, and settle with the top edge on the slit line.
      await held.animate([
        { left: `${from.left - o.x}px`, top: `${from.top - o.y}px`, width: `${from.width}px`, transform: getComputedStyle(held).transform === "none" ? "none" : getComputedStyle(held).transform },
        { left: `${target.left}px`, top: `${target.top + 10}px`, width: `${width}px`, transform: "none", offset: .78 },
        { left: `${target.left}px`, top: `${target.top}px`, width: `${width}px`, transform: "none" },
      ], { duration: 460, easing: "cubic-bezier(.22, .8, .3, 1)", fill: "forwards" }).finished;
      // 2. Swap to the reader's own card, hanging flat from the slit.
      terminal.classList.add("is-feeding");
      held.remove();
      terminal.classList.remove("card-out");
      // 3. Tip back to lie flat, a short catch by the rollers, then pulled all the way in.
      await slide.animate([
        { transform: "rotateX(0deg) translateY(0%)", easing: "cubic-bezier(.4, 0, .2, 1)" },
        { transform: "rotateX(64deg) translateY(0%)", offset: .3, easing: "cubic-bezier(.3, 0, .3, 1)" },
        { transform: "rotateX(64deg) translateY(-14%)", offset: .42 },
        { transform: "rotateX(64deg) translateY(-14%)", offset: .52, easing: "cubic-bezier(.55, 0, .75, .3)" },
        { transform: "rotateX(64deg) translateY(-115%)" },
      ], { duration: 1250, fill: "forwards" }).finished;
    } catch {}
    finish();
  };
  host.onpointerdown = (event) => {
    if (event.button !== 0) return;
    const terminal = host.querySelector(".av-atm");
    const held = event.target.closest(".atm-held-card");
    const dock = !held && event.target.closest(".atm-card-dock");
    if (!terminal || (!held && !dock)) return;
    if (dock && (terminal.classList.contains("is-active") || terminal.classList.contains("is-inserting"))) return;
    event.preventDefault();
    drag = { mode: held ? "held" : "pull", held, x: event.clientX, y: event.clientY, moved: false, pointerId: event.pointerId };
    if (held) {
      const rect = held.getBoundingClientRect();
      drag.offX = event.clientX - rect.left;
      drag.offY = event.clientY - rect.top;
      held.classList.add("is-dragging");
    }
    host.setPointerCapture?.(event.pointerId);
  };
  host.onpointermove = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) drag.moved = true;
    if (drag.mode === "held") {
      placeHeld(drag.held, event.clientX, event.clientY);
      return;
    }
    const slide = host.querySelector(".atm-card-slide");
    if (!slide) return;
    const pull = Math.max(0, Math.min(1, (event.clientY - drag.y) / 80));
    slide.style.transition = "none";
    slide.style.transform = `rotateX(64deg) translateY(${-75 + pull * 55}%)`;
    if (pull < 1) return;
    slide.style.transition = "";
    slide.style.transform = "";
    const held = takeOutCard();
    if (!held) return;
    drag.mode = "held";
    drag.held = held;
    drag.offX = held.offsetWidth / 2;
    drag.offY = held.offsetHeight * .2;
    held.classList.add("is-dragging");
    placeHeld(held, event.clientX, event.clientY);
  };
  host.onpointerup = host.onpointercancel = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    if (finished.moved) {
      suppressClick = true;
      window.setTimeout(() => { suppressClick = false; }, 0);
    }
    if (finished.mode === "pull") {
      const slide = host.querySelector(".atm-card-slide");
      if (slide) { slide.style.transition = ""; slide.style.transform = ""; }
      return;
    }
    finished.held.classList.remove("is-dragging");
    if (event.type === "pointerup" && overPort(event.clientX, event.clientY)) insertHeld(finished.held, finished.origin);
    else if (event.type === "pointerup" && overTap(event.clientX, event.clientY)) tapHeld(finished.held, finished.origin);
    else {
      cardPort()?.classList.remove("is-drop-target");
      host.querySelector(".atm-tap")?.classList.remove("is-tap-target");
    }
  };

  const ejectCard = () => {
    const terminal = host.querySelector(".av-atm");
    if (!terminal || terminal.classList.contains("is-processing") || terminal.classList.contains("is-inserting")) return;
    if (terminal.classList.contains("is-contactless")) {
      terminal.classList.remove("is-active", "is-inserted", "is-contactless", "is-confirming", "is-services", "is-cards-view", "is-history-view");
      toast("Session ended.");
      return;
    }
    if (terminal.classList.contains("card-out")) {
      toast("Your card is already out.");
      return;
    }
    if (terminal.classList.contains("is-inserted")) {
      // End the session: the card comes back out of the slit and the screen asks the
      // user to take it, then returns to welcome once it is taken or after a few seconds.
      terminal.classList.remove("is-inserted", "is-confirming", "is-services", "is-cards-view", "is-history-view");
      terminal.classList.add("is-active", "is-ejecting", "is-dispensing");
      window.clearTimeout(ejectTimer);
      // Once it has slid out of the slit, the card is handed back on its own.
      ejectTimer = window.setTimeout(() => {
        terminal.classList.remove("is-dispensing");
        handOut();
      }, 1600);
      return;
    }
    if (terminal.classList.contains("is-active")) {
      terminal.classList.remove("is-active", "is-services", "is-cards-view", "is-history-view", "is-confirming");
    }
    // Card resting in the slot: hand it back.
    handOut();
    return;
  };
  host.onclick = async (event) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const wheelStep = event.target.closest("[data-wheel-step]");
    if (wheelStep) {
      stepWheel(Number(wheelStep.dataset.wheelStep));
      return;
    }
    const sideCard = event.target.closest('[data-wheel-index][aria-hidden="true"]');
    if (sideCard) {
      setWheel(Number(sideCard.dataset.wheelIndex));
      return;
    }
    const buy = event.target.closest("[data-card-buy]");
    if (buy) {
      if (buy.disabled || !cloud?.card) return;
      const tier = buy.dataset.cardBuy;
      const name = MEMBER_CARD_TIERS[tier]?.name || "Member";
      const price = Number(buy.dataset.price).toLocaleString("en-US");
      // First press asks to confirm; the second spends the points.
      if (!buy.classList.contains("is-confirming")) {
        buy.classList.add("is-confirming");
        buy.textContent = `Confirm · ${price} pts`;
        window.setTimeout(() => {
          if (!buy.isConnected || buy.disabled) return;
          buy.classList.remove("is-confirming");
          buy.textContent = `Buy for ${price} pts`;
        }, 4000);
        return;
      }
      buy.disabled = true;
      buy.textContent = "Issuing card…";
      try {
        view.card = await cloud.card(authUser, tier, { buy: true });
        const points = await cloud.points?.(authUser).catch(() => null);
        if (points) {
          view.balance = points.points ?? view.balance;
          view.events = points.events || view.events;
          view.points = points;
        }
        paint({ keepSession: true });
        toast(`Your ${name} card is ready. ${price} points were spent.`);
      } catch (error) {
        if (error.payload?.available) view.card = error.payload;
        buy.disabled = false;
        buy.classList.remove("is-confirming");
        buy.textContent = `Buy for ${price} pts`;
        toast(error.message || "The card could not be bought.");
      }
      return;
    }
    const use = event.target.closest("[data-card-use]");
    if (use) {
      if (use.disabled || !cloud?.card) return;
      const tier = use.dataset.cardUse;
      use.disabled = true;
      use.textContent = "Switching…";
      try {
        view.card = await cloud.card(authUser, tier, { use: true });
        paint({ keepSession: true });
        toast(`Your ${MEMBER_CARD_TIERS[tier]?.name || "Member"} card is now in use.`);
      } catch (error) {
        if (error.payload?.available) view.card = error.payload;
        use.disabled = false;
        use.textContent = "Use this card";
        toast(error.message || "The card could not be switched.");
      }
      return;
    }
    const claim = event.target.closest("[data-card-claim]");
    if (claim) {
      if (claim.disabled || !cloud?.card) return;
      claim.disabled = true;
      const original = claim.textContent;
      claim.textContent = "Issuing card…";
      try {
        view.card = await cloud.card(authUser, claim.dataset.cardClaim);
        const name = MEMBER_CARD_TIERS[view.card.activeTier]?.name || "Member";
        paint({ dispense: true });
        toast(`Your ${name} card is ready. Insert it to add points.`);
      } catch (error) {
        claim.disabled = false;
        claim.textContent = original;
        toast(error.message || "The card could not be issued.");
      }
      return;
    }
    if (event.target.closest("[data-card-later]")) {
      try { sessionStorage.setItem(laterKey(view.card.eligibleTier), "1"); } catch {}
      paint();
      return;
    }
    const previewAction = event.target.closest("[data-preview-action]");
    if (previewAction) {
      if (!cloud?.previewAction) return;
      previewAction.disabled = true;
      try {
        const result = await cloud.previewAction(previewAction.dataset.previewAction);
        view.balance = result.points?.points ?? view.balance;
        view.events = result.points?.events || view.events;
        view.points = result.points || view.points;
        view.subscription = result.points?.subscription || null;
        view.card = result.card || view.card;
        if (previewAction.dataset.previewAction === "reset") {
          try { ["classic", "platinum", "black"].forEach(tier => sessionStorage.removeItem(laterKey(tier))); } catch {}
        }
        paint();
        host.querySelector(".atm-preview")?.setAttribute("open", "");
      } catch (error) {
        previewAction.disabled = false;
        toast(error.message || "Preview action failed.");
      }
      return;
    }
    if (event.target.closest("[data-atm-eject]")) {
      ejectCard();
      return;
    }
    if (event.target.closest("[data-atm-services]")) {
      const terminal = host.querySelector(".av-atm");
      terminal?.classList.add("is-active", "is-services");
      terminal?.querySelector(".atm-os-step.is-services [data-service]")?.focus();
      return;
    }
    const service = event.target.closest("[data-service]");
    if (service) {
      const terminal = host.querySelector(".av-atm");
      const choice = service.dataset.service;
      if (choice === "cards") {
        terminal?.classList.add("is-cards-view");
        return;
      }
      if (choice === "history") {
        terminal?.classList.add("is-history-view");
        terminal?.querySelector(".atm-os-step.is-history")?.scrollTo?.(0, 0);
        return;
      }
      if (choice === "membership") {
        if (!view.subscription || view.subscription.source === "promo" || !cloud?.billing) {
          location.assign("/membership/");
          return;
        }
        try {
          const result = await cloud.billing(authUser, { action: "portal" });
          if (!result?.url) throw new Error("Membership management is unavailable.");
          location.assign(result.url);
        } catch (error) {
          toast(error.message || "Membership management is unavailable.");
        }
        return;
      }
      if (terminal?.classList.contains("is-inserted")) {
        terminal.classList.remove("is-services", "is-cards-view", "is-history-view");
        terminal.querySelector('[data-select-pack][aria-pressed="true"]')?.focus();
        return;
      }
      terminal?.classList.remove("is-active", "is-services", "is-cards-view", "is-history-view");
      window.setTimeout(() => cardPort()?.click(), 260);
      return;
    }
    const open = event.target.closest("[data-atm-open]");
    if (open) {
      const terminal = host.querySelector(".av-atm");
      if (!terminal || terminal.classList.contains("is-active") || terminal.classList.contains("is-inserting")) return;
      if (terminal.classList.contains("card-out")) {
        // Pressing the reader while the card is out feeds it in, same as dropping it there.
        const held = host.querySelector(".atm-held-card");
        if (held && open.closest(".atm-port.is-card")) insertHeld(held);
        else toast("Drag your card onto the card slot, or tap it on the reader.");
        return;
      }
      if (terminal.classList.contains("needs-card") || terminal.classList.contains("is-claiming")) {
        toast(terminal.classList.contains("needs-card") ? "Claim your member card on the screen first." : "Claim your new card or choose Not now first.");
        return;
      }
      const activate = () => {
        terminal.classList.remove("is-inserting");
        terminal.classList.add("is-active", "is-inserted", "is-services");
        terminal.querySelector(".atm-os-step.is-services [data-service]")?.focus();
      };
      if (terminal.classList.contains("has-card") && !reducedMotion()) {
        terminal.classList.add("is-inserting");
        window.setTimeout(activate, 700);
      } else {
        activate();
      }
      return;
    }
    const close = event.target.closest("[data-atm-close]");
    if (close) {
      const terminal = host.querySelector(".av-atm");
      // During a card session this key is Eject card.
      if (terminal?.classList.contains("is-inserted")) {
        ejectCard();
        return;
      }
      terminal?.classList.remove("is-active", "is-confirming", "is-processing", "is-services", "is-cards-view", "is-history-view");
      terminal?.querySelector("[data-atm-open]")?.focus();
      return;
    }
    const receipt = event.target.closest("[data-atm-receipt]");
    if (receipt) {
      printReceipt();
      return;
    }
    const step = event.target.closest("[data-atm-step]");
    if (step) {
      const terminal = host.querySelector(".av-atm");
      const options = [...host.querySelectorAll("[data-select-pack]")];
      if (!options.length) return;
      terminal?.classList.add("is-active");
      const current = Math.max(0, options.findIndex(option => option.getAttribute("aria-pressed") === "true"));
      const next = (current + Number(step.dataset.atmStep) + options.length) % options.length;
      options[next].click();
      return;
    }
    const key = event.target.closest("[data-atm-key]");
    if (key) {
      host.querySelector(".av-atm")?.classList.add("is-active");
      host.querySelectorAll("[data-select-pack]")[Number(key.dataset.atmKey)]?.click();
      return;
    }
    if (event.target.closest("[data-atm-enter]")) {
      host.querySelector(".atm-pay")?.click();
      return;
    }
    const option = event.target.closest("[data-select-pack]");
    if (option) {
      const action = host.querySelector(".atm-pay");
      if (!action || action.dataset.pending) return;
      host.querySelectorAll("[data-select-pack]").forEach(item => item.setAttribute("aria-pressed", String(item === option)));
      action.toggleAttribute("data-manage-subscription", option.dataset.portal === "true");
      if (option.dataset.portal === "true") delete action.dataset.buyPoints;
      else action.dataset.buyPoints = option.dataset.selectPack;
      action.textContent = option.dataset.actionLabel;
      host.querySelector("[data-atm-terms]").textContent = option.dataset.portal === "true"
        ? "Opens membership settings"
        : option.dataset.recurring === "true" ? "Renews monthly. Cancel anytime." : "Single payment · Stripe";
      host.querySelector("[data-confirm-points]").textContent = option.dataset.pointsLabel;
      host.querySelector("[data-confirm-price]").textContent = option.dataset.priceLabel;
      host.querySelector(".av-atm")?.classList.add("is-confirming");
      action.focus();
      return;
    }
    if (event.target.closest("[data-atm-back]")) {
      const terminal = host.querySelector(".av-atm");
      if (terminal?.classList.contains("is-cards-view") || terminal?.classList.contains("is-history-view")) {
        terminal.classList.remove("is-cards-view", "is-history-view");
        return;
      }
      if (terminal?.classList.contains("is-inserted") && !terminal.classList.contains("is-confirming")) {
        terminal.classList.add("is-services");
        terminal.querySelector(".atm-os-step.is-services [data-service]")?.focus();
        return;
      }
      terminal?.classList.remove("is-confirming");
      terminal?.querySelector('[data-select-pack][aria-pressed="true"]')?.focus();
      return;
    }
    const manageButton = event.target.closest("[data-manage-subscription]");
    if (manageButton) {
      if (!cloud?.billing || !authUser) return;
      const original = manageButton.textContent;
      manageButton.dataset.pending = "1";
      manageButton.disabled = true;
      manageButton.textContent = "Opening membership…";
      host.querySelector(".av-atm")?.classList.add("is-processing");
      try {
        const result = await cloud.billing(authUser, { action: "portal" });
        if (!result?.url) throw new Error("Membership management is unavailable.");
        location.assign(result.url);
      } catch (error) {
        delete manageButton.dataset.pending;
        manageButton.disabled = false;
        manageButton.textContent = original;
        host.querySelector(".av-atm")?.classList.remove("is-processing");
        toast(error.message || "Membership management is unavailable.");
      }
      return;
    }
    const button = event.target.closest("[data-buy-points]");
    if (!button || button.disabled || !authUser) return;
    if (!cloud?.billing) {
      toast("Points checkout is not available yet.");
      return;
    }
    const original = button.innerHTML;
    button.dataset.pending = "1";
    button.disabled = true;
    button.textContent = "Opening secure checkout…";
    host.querySelector(".av-atm")?.classList.add("is-processing");
    try {
      const result = await cloud.billing(authUser, {
        packId: button.dataset.buyPoints,
        requestId: crypto.randomUUID(),
      });
      if (!result?.url) throw new Error("Checkout did not return a payment link.");
      location.assign(result.url);
    } catch (error) {
      button.disabled = false;
      delete button.dataset.pending;
      button.innerHTML = original;
      host.querySelector(".av-atm")?.classList.remove("is-processing");
      toast(error.message || "Secure checkout could not be started.");
    }
  };
  paint();
  // Links to the old Points page arrive with the history screen open.
  if (openHistory) host.querySelector(".av-atm")?.classList.add("is-active", "is-services", "is-history-view");
  if (!cloud?.enabled || !cloud.billing) {
    view.billing = { configured: false, packs: [] };
    view.billingError = "Points checkout requires the connected cloud account.";
    paint();
    return;
  }
  const [pointsResult, billingResult, cardResult] = await Promise.allSettled([
    cloud.points ? cloud.points(authUser) : Promise.resolve(null),
    cloud.billing(authUser),
    cloud.card ? cloud.card(authUser) : Promise.resolve(null),
  ]);
  if (pointsResult.status === "fulfilled") {
    view.balance = pointsResult.value?.points ?? null;
    view.events = pointsResult.value?.events || [];
    view.points = pointsResult.value || null;
    view.subscription = pointsResult.value?.subscription || null;
  }
  // Without a card service (an older backend), the kiosk works as it did before cards.
  view.card = cardResult.status === "fulfilled" && cardResult.value?.available ? cardResult.value : null;
  if (billingResult.status === "fulfilled") {
    view.billing = billingResult.value;
  } else {
    view.billing = { configured: false, packs: [] };
    view.billingError = billingResult.reason?.message || "Points checkout is temporarily unavailable.";
  }
  paint({ keepSession: true });
  if (checkoutSuccess) {
    window.setTimeout(async () => {
      const points = await cloud.points?.(authUser).catch(() => null);
      if (!points) return;
      view.balance = points.points ?? view.balance;
      view.events = points.events || view.events;
      view.points = points;
      paint({ keepSession: true });
    }, 1600);
  }
}

const GOOGLE_CALENDAR_SCOPE = window.COLUMBIA_AUTH?.googleCalendarScope || "https://www.googleapis.com/auth/calendar.events";
let googleCalendarAccessToken = "";
let googleCalendarTokenExpiresAt = 0;

// Google access tokens last an hour. Keep the current one for this browser tab so a reload
// does not ask the user to connect again, and remember that the account was linked.
const GOOGLE_CALENDAR_TOKEN_KEY = "cu-gcal-token";
function rememberGoogleCalendarToken() {
  try {
    sessionStorage.setItem(GOOGLE_CALENDAR_TOKEN_KEY, JSON.stringify({
      token: googleCalendarAccessToken,
      expiresAt: googleCalendarTokenExpiresAt,
      sub: authUser?.sub || "guest",
    }));
  } catch {}
}

function forgetGoogleCalendarToken() {
  try { sessionStorage.removeItem(GOOGLE_CALENDAR_TOKEN_KEY); } catch {}
}

// Calendar access is granted once with Connect Google Calendar. The backend keeps it and hands
// out short-lived access tokens, so later visits connect to Google without asking again.
let googleCalendarAccessCheckedAt = 0;
let googleCalendarAccessPending = null;
async function ensureGoogleCalendarAccess({ force = false } = {}) {
  if (!force && googleCalendarTokenValid()) return true;
  const cloud = window.AntivergilScheduleCloud;
  if (!authUser?.sub || !cloud?.enabled || cloud.preview || !cloud.googleCalendar) return false;
  if (Date.now() - googleCalendarAccessCheckedAt < (force ? 60000 : 10 * 60000)) return googleCalendarTokenValid();
  if (googleCalendarAccessPending) return googleCalendarAccessPending;
  googleCalendarAccessPending = (async () => {
    googleCalendarAccessCheckedAt = Date.now();
    try {
      const result = await cloud.googleCalendar(authUser);
      if (!result?.connected || !result.accessToken) {
        googleCalendarAccessToken = "";
        googleCalendarTokenExpiresAt = 0;
        state.googleCalendarConnected = false;
        forgetGoogleCalendarToken();
        return false;
      }
      googleCalendarAccessToken = result.accessToken;
      googleCalendarTokenExpiresAt = Number(result.expiresAt) - 60000;
      state.googleCalendarConnected = true;
      rememberGoogleCalendarToken();
      return true;
    } catch {
      return googleCalendarTokenValid();
    } finally {
      googleCalendarAccessPending = null;
    }
  })();
  return googleCalendarAccessPending;
}

var googleCalendarConnecting = false; // var: the calendar may render before this line runs
async function connectGoogleCalendar() {
  const cloud = window.AntivergilScheduleCloud;
  if (!authUser?.sub || !cloud?.enabled || !cloud.googleCalendar) { toast("Sign in to connect Google Calendar."); return; }
  if (cloud.preview) { toast("Google Calendar can't connect in the local preview."); return; }
  if (googleCalendarConnecting) return;
  googleCalendarConnecting = true;
  if ($("#cal-my-sources")) renderCalendarSources();
  try {
    await loadGoogleScript();
    const code = await new Promise((resolve, reject) => {
      const client = window.google.accounts.oauth2.initCodeClient({
        client_id: window.COLUMBIA_AUTH.googleClientId,
        scope: `openid ${GOOGLE_CALENDAR_SCOPE}`,
        ux_mode: "popup",
        ...(authUser.email ? { login_hint: authUser.email } : {}),
        callback: (response) => {
          if (response.error || !response.code) reject(new Error(response.error === "access_denied" ? "Calendar access was not allowed." : "Google did not finish. Try again."));
          else resolve(response.code);
        },
        error_callback: (error) => reject(new Error(error?.type === "popup_closed" ? "" : "Allow pop-ups for this site, then try again.")),
      });
      client.requestCode();
    });
    const result = await cloud.googleCalendar(authUser, { authCode: code });
    if (!result?.connected || !result.accessToken) throw new Error(result?.error || "Google Calendar did not connect.");
    googleCalendarAccessToken = result.accessToken;
    googleCalendarTokenExpiresAt = Number(result.expiresAt) - 60000;
    googleCalendarAccessCheckedAt = Date.now();
    state.googleCalendarConnected = true;
    rememberGoogleCalendarToken();
    toast("Google Calendar connected");
    await syncGoogleCalendar();
    queueGoogleCourseSync();
  } catch (error) {
    if (error?.message) toast(error.message);
  } finally {
    googleCalendarConnecting = false;
    if ($("#cal-my-sources")) renderCalendarSources();
  }
}

async function disconnectGoogleCalendar() {
  try {
    await window.AntivergilScheduleCloud?.googleCalendar(authUser, { disconnect: true });
  } catch (error) {
    toast(error?.message || "Could not disconnect Google Calendar.");
    return;
  }
  googleCalendarAccessToken = "";
  googleCalendarTokenExpiresAt = 0;
  state.googleCalendarConnected = false;
  state.googleCalendarEvents = [];
  forgetGoogleCalendarToken();
  try { localStorage.removeItem(googleCourseSyncKey()); } catch {}
  toast("Google Calendar disconnected");
  if ($("#cal-my-sources")) renderCalendar();
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-gcal-connect]")) connectGoogleCalendar();
  else if (event.target.closest("[data-gcal-disconnect]")) disconnectGoogleCalendar();
});

function googleCourseSyncKey() {
  return `cu-gcal-courses:${authUser?.sub || ""}:${state.term}`;
}

function googleCourseSignature() {
  const sections = state.schedule
    .filter((section) => section.start != null && (section.days || []).length)
    .map((section) => [section.classId, section.code, [...section.days].sort(), section.start, section.end, cleanLocation(section.location) || ""])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return JSON.stringify([state.term, calendarTermEndKey(state.term), calendarClassReminder(), sections]);
}

// Keep the classes in Google Calendar in step with the schedule, quietly, whenever it changes.
let googleCourseSyncTimer = 0;
function queueGoogleCourseSync() {
  if (!authUser?.sub) return;
  clearTimeout(googleCourseSyncTimer);
  googleCourseSyncTimer = setTimeout(async () => {
    const signature = googleCourseSignature();
    let saved = null;
    try { saved = localStorage.getItem(googleCourseSyncKey()); } catch {}
    if (saved === signature) return;
    if (saved === null && !state.schedule.some((section) => section.start != null)) return;
    if (!(await ensureGoogleCalendarAccess())) return;
    if (await syncCoursesToGoogleCalendar({ quiet: true })) {
      try { localStorage.setItem(googleCourseSyncKey(), signature); } catch {}
    }
  }, 2500);
}

function googleCalendarTokenValid() {
  if (!googleCalendarAccessToken) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(GOOGLE_CALENDAR_TOKEN_KEY) || "null");
      if (saved?.token && saved.expiresAt > Date.now() && saved.sub === (authUser?.sub || "guest")) {
        googleCalendarAccessToken = saved.token;
        googleCalendarTokenExpiresAt = saved.expiresAt;
        state.googleCalendarConnected = true;
      }
    } catch {}
  }
  return Boolean(googleCalendarAccessToken && Date.now() < googleCalendarTokenExpiresAt);
}

async function googleCalendarRequest(path, options = {}) {
  if (!googleCalendarTokenValid()) await ensureGoogleCalendarAccess({ force: true });
  if (!googleCalendarTokenValid()) throw new Error("Google Calendar is not connected.");
  const response = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${googleCalendarAccessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 401) {
    state.googleCalendarConnected = false;
    googleCalendarAccessToken = "";
    googleCalendarTokenExpiresAt = 0;
    forgetGoogleCalendarToken();
  }
  if (!response.ok) {
    let detail = "";
    try {
      const payload = await response.json();
      detail = payload?.error?.message || "";
    } catch {}
    throw new Error(detail || `Google Calendar API error ${response.status}`);
  }
  return response.status === 204 ? null : response.json();
}

function googleEventToCalendarEvent(item, calendarId = "primary") {
  const allDay = Boolean(item.start?.date);
  const startDate = allDay ? calendarFromKey(item.start.date) : new Date(item.start.dateTime);
  const endDate = allDay ? calendarFromKey(item.end.date) : new Date(item.end.dateTime);
  return {
    id: `google-${calendarId}-${item.id}`,
    kind: "google",
    source: "google",
    googleEventId: item.id,
    googleCalendarId: calendarId,
    googleRecurringEventId: item.recurringEventId || null,
    title: item.summary || "(No title)",
    date: calendarDateKey(startDate),
    start: allDay ? null : startDate.getHours() * 60 + startDate.getMinutes(),
    end: allDay ? null : endDate.getHours() * 60 + endDate.getMinutes(),
    allDay,
    location: item.location || "",
    notes: item.description || "",
    htmlLink: item.htmlLink || "https://calendar.google.com/",
  };
}

async function syncGoogleCalendar({ interactive = false } = {}) {
  if (!googleCalendarTokenValid()) {
    state.googleCalendarConnected = false;
    return;
  }
  state.googleCalendarLoading = true;
  state.googleCalendarError = "";
  const period = calendarPeriodBounds();
  renderCalendarChrome(period.start, period.end);
  try {
    const recent = calendarAddDays(calendarStartOfWeek(new Date()), -21);
    const start = period.start < recent ? period.start : recent;
    const regularEnd = calendarAddDays(recent, 210);
    const end = period.end >= regularEnd ? calendarAddDays(period.end, 1) : regularEnd;
    const params = new URLSearchParams({
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      showDeleted: "false",
      maxResults: "2500",
    });
    const items = [];
    let pageToken;
    do {
      if (pageToken) params.set("pageToken", pageToken);
      const page = await googleCalendarRequest(`/calendars/primary/events?${params.toString()}`);
      if (!state.googleCalendarConnected) return;
      items.push(...(page.items || []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    const remoteEvents = [];
    for (const item of items) {
      if (item.status === "cancelled") continue;
      const mapped = googleEventToCalendarEvent(item);
      // Classes this site added to Google already show as course blocks.
      if (item.extendedProperties?.private?.antivergilCourseKey) continue;
      const plannerId = item.extendedProperties?.private?.columbiaPlannerEventId;
      if (plannerId) {
        const local = state.calendarEvents.find((event) => event.id === plannerId);
        // A repeating event is kept here; Google only holds a copy of each occurrence.
        if (local && (local.repeat?.freq || item.recurringEventId)) continue;
        if (local) {
          local.googleEventId = item.id;
          local.title = mapped.title;
          local.date = mapped.date;
          local.start = mapped.start;
          local.end = mapped.end;
          local.allDay = mapped.allDay;
          local.location = mapped.location;
          local.notes = mapped.notes;
          continue;
        }
      }
      remoteEvents.push(mapped);
    }
    saveCalendarEvents();
    state.googleCalendarEvents = remoteEvents;
    state.googleCalendarConnected = true;
    state.googleCalendarSyncedAt = Date.now();
    renderCalendar();
    if (interactive) toast(`Google Calendar synced · ${remoteEvents.length} events`);
  } catch (error) {
    state.googleCalendarError = error.message || "Google Calendar sync failed.";
    if (!googleCalendarTokenValid()) state.googleCalendarConnected = false;
    if (interactive) toast(state.googleCalendarError);
    if ($("#cal-my-sources")) renderCalendarSources();
  } finally {
    state.googleCalendarLoading = false;
    if (!googleCalendarTokenValid()) renderCalendar();
    else {
      const bounds = calendarPeriodBounds();
      renderCalendarChrome(bounds.start, bounds.end);
    }
  }
}

function googleCalendarDateBody(event) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  if (event.allDay) {
    const start = calendarDateKey(calendarFromKey(event.date));
    const end = calendarDateKey(calendarAddDays(calendarFromKey(event.date), 1));
    return { start: { date: start }, end: { date: end } };
  }
  const start = calendarFromKey(event.date);
  start.setHours(Math.floor(event.start / 60), event.start % 60, 0, 0);
  const end = calendarFromKey(event.date);
  end.setHours(Math.floor(event.end / 60), event.end % 60, 0, 0);
  return {
    start: { dateTime: start.toISOString(), timeZone },
    end: { dateTime: end.toISOString(), timeZone },
  };
}

async function pushCalendarEventToGoogle(event) {
  if (!state.googleCalendarConnected || !googleCalendarTokenValid()) return event;
  const body = {
    summary: event.title,
    location: event.location || "",
    description: event.notes || "",
    ...googleCalendarDateBody(event),
    recurrence: calendarGoogleRecurrence(event),
    reminders: event.reminder == null
      ? { useDefault: true }
      : { useDefault: false, overrides: [{ method: "popup", minutes: event.reminder }] },
    extendedProperties: { private: { columbiaPlannerEventId: event.id } },
  };
  const existingGoogleId = state.calendarEvents.find((item) => item.id === event.id)?.googleEventId;
  const result = await googleCalendarRequest(
    existingGoogleId
      ? `/calendars/primary/events/${encodeURIComponent(existingGoogleId)}`
      : "/calendars/primary/events",
    { method: existingGoogleId ? "PATCH" : "POST", body: JSON.stringify(body) },
  );
  return { ...event, googleEventId: result.id };
}

function calendarGoogleUntil(key) {
  const until = calendarFromKey(key);
  until.setHours(23, 59, 59, 0);
  return until.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// RRULE and EXDATE lines for a repeating event, or an empty list for a one-off event.
function calendarGoogleRecurrence(event) {
  const rule = {
    daily: "FREQ=DAILY",
    weekdays: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
    weekly: "FREQ=WEEKLY",
    biweekly: "FREQ=WEEKLY;INTERVAL=2",
  }[event.repeat?.freq];
  if (!rule) return [];
  const compact = (key) => key.replace(/-/g, "");
  let until = "";
  if (event.repeat.until) until = `;UNTIL=${event.allDay ? compact(event.repeat.until) : calendarGoogleUntil(event.repeat.until)}`;
  const lines = [`RRULE:${rule}${until}`];
  const skipped = (event.exceptions || []).filter(Boolean);
  if (skipped.length) {
    if (event.allDay) {
      lines.push(`EXDATE;VALUE=DATE:${skipped.map(compact).join(",")}`);
    } else {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
      const time = `T${pad2(Math.floor(event.start / 60))}${pad2(event.start % 60)}00`;
      lines.push(`EXDATE;TZID=${timeZone}:${skipped.map((key) => compact(key) + time).join(",")}`);
    }
  }
  return lines;
}

function calendarLocalDateTime(key, minutes) {
  return `${key}T${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`;
}

// Put every class on the schedule into Google Calendar as a weekly event for the term.
// Classes added earlier are updated in place, and classes no longer on the schedule are removed.
async function syncCoursesToGoogleCalendar({ quiet = false } = {}) {
  if (!googleCalendarTokenValid()) {
    if (!quiet) toast("Google Calendar is not connected.");
    return false;
  }
  const term = state.term;
  const startKey = calendarTermStartKey(term);
  const endKey = calendarTermEndKey(term);
  if (!startKey || !endKey || endKey < calendarDateKey(new Date())) {
    if (!quiet) toast("Classes for this term have already ended.");
    return false;
  }
  const sections = state.schedule.filter((section) => section.start != null && (section.days || []).length);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  const lead = calendarClassReminder();
  const button = $("#google-calendar-courses");
  if (button) {
    button.disabled = true;
    button.textContent = "Syncing classes…";
  }
  try {
    const existing = new Map();
    let pageToken;
    do {
      const params = new URLSearchParams({ privateExtendedProperty: `antivergilCourseTerm=${term}`, maxResults: "250" });
      if (pageToken) params.set("pageToken", pageToken);
      const page = await googleCalendarRequest(`/calendars/primary/events?${params.toString()}`);
      for (const item of page.items || []) {
        const key = item.extendedProperties?.private?.antivergilCourseKey;
        if (key && item.status !== "cancelled") existing.set(key, item);
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    let added = 0;
    let updated = 0;
    const keep = new Set();
    for (const section of sections) {
      const key = `${term}:${section.classId}`;
      keep.add(key);
      let first = calendarFromKey(startKey);
      for (let step = 0; step < 7; step += 1) {
        const day = first.getDay() === 0 ? 7 : first.getDay();
        if (section.days.includes(day)) break;
        first = calendarAddDays(first, 1);
      }
      const firstKey = calendarDateKey(first);
      const byDay = [...new Set(section.days)].map((day) => ["MO", "TU", "WE", "TH", "FR", "SA", "SU"][day - 1]).filter(Boolean).join(",");
      const body = {
        summary: `${section.code} · ${section.title}`,
        location: cleanLocation(section.location) || "",
        description: [section.instructor, "Added from Antivergil"].filter(Boolean).join("\n"),
        start: { dateTime: calendarLocalDateTime(firstKey, section.start), timeZone },
        end: { dateTime: calendarLocalDateTime(firstKey, section.end || section.start + 60), timeZone },
        recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${byDay};UNTIL=${calendarGoogleUntil(endKey)}`],
        reminders: lead === ""
          ? { useDefault: true }
          : { useDefault: false, overrides: [{ method: "popup", minutes: Number(lead) }] },
        extendedProperties: { private: { antivergilCourseKey: key, antivergilCourseTerm: term } },
      };
      const current = existing.get(key);
      await googleCalendarRequest(
        current ? `/calendars/primary/events/${encodeURIComponent(current.id)}` : "/calendars/primary/events",
        { method: current ? "PATCH" : "POST", body: JSON.stringify(body) },
      );
      if (current) updated += 1;
      else added += 1;
    }
    let removed = 0;
    for (const [key, item] of existing) {
      if (keep.has(key)) continue;
      await googleCalendarRequest(`/calendars/primary/events/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      removed += 1;
    }
    const parts = [added && `${added} added`, updated && `${updated} updated`, removed && `${removed} removed`].filter(Boolean);
    if (!quiet) toast(sections.length || removed ? `Classes synced to Google Calendar · ${parts.join(", ")}` : "Add courses to your calendar first.");
    return true;
  } catch (error) {
    state.googleCalendarError = error.message || "Class sync failed.";
    if (!quiet) toast(`Class sync failed: ${state.googleCalendarError}`);
    return false;
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Sync my classes";
    }
  }
}

async function deleteGoogleCalendarEvent(event) {
  if (!event?.googleEventId || !state.googleCalendarConnected || !googleCalendarTokenValid()) return;
  await googleCalendarRequest(`/calendars/primary/events/${encodeURIComponent(event.googleEventId)}`, { method: "DELETE" });
}

function signOut() {
  window.CampusSocial?.stop();
  if (window.AntivergilScheduleCloud?.enabled) {
    window.AntivergilScheduleCloud.signOut(authUser).catch(() => {});
  }
  forgetGoogleCalendarToken();
  googleCalendarAccessToken = "";
  googleCalendarTokenExpiresAt = 0;
  state.googleCalendarConnected = false;
  authUser = null;
  state.schedule = [];
  clearAuthUser();
  try { sessionStorage.removeItem("antivergil-next"); } catch { /* ignore */ }
  if (window.google && window.google.accounts && window.google.accounts.id) {
    try { window.google.accounts.id.disableAutoSelect(); } catch { /* ignore */ }
  }
  renderRailBrand();
  buildNav();
  renderAccount();
  toast("Signed out.");
  location.assign("/lobby/");
}

/* ---------- Search suggestions ---------- */
let suggestItems = [];
let suggestActive = -1;

function normalizeSearchText(s) {
  return String(s || "").normalize("NFKD").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isSubsequence(needle, haystack) {
  if (!needle) return false;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack[j] === needle[i]) i++;
  }
  return i === needle.length;
}

function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function tokenMatches(token, hay, words) {
  if (!token) return false;
  if (/[\p{Script=Han}]/u.test(token) || token.includes(" ")) return hay.includes(token);
  if (token.length <= 3) return words.some((word) => word === token || word === `${token}s`);
  if (hay.includes(token)) return true;
  if (token.length < 4) return false;
  const maxD = token.length >= 7 ? 2 : 1;
  return words.some((w) => Math.abs(w.length - token.length) <= maxD && editDistance(token, w) <= maxD);
}

function searchSuggestions(query) {
  const q = normalizeSearchText(query);
  if (!q) return { courses: [], departments: [], instructors: [] };
  const focused = focusedCourseSearchQuery(query);
  const qTokens = focused.split(" ").filter(Boolean);
  const qCompact = focused.replace(/\s+/g, "");
  const exactCode = exactCourseCodeQuery(query);
  const expandedTerms = expandedCourseSearch(query);
  const sections = getSections();
  const courses = new Map();
  const departments = new Map();
  const instructors = new Map();
  for (const c of sections) {
    let info = courses.get(c.code);
    if (!info) {
      info = {
        code: c.code,
        title: c.title,
        sectionId: (c.section && c.section.classId) || "",
        department: `${c.deptCode || ""} ${c.dept || ""}`.trim(),
        instructor: "",
      };
      courses.set(c.code, info);
    }
    const inst = c.section && c.section.instructor;
    if (inst) {
      if (!info.instructor && inst !== "Staff") info.instructor = inst;
      const current = instructors.get(inst) || { name: inst, sections: 0, departments: new Set() };
      current.sections++;
      current.departments.add(c.deptCode);
      instructors.set(inst, current);
    }
    if (c.deptCode) {
      const dept = departments.get(c.deptCode) || { code: c.deptCode, name: c.dept, courses: new Set() };
      dept.courses.add(c.code);
      departments.set(c.deptCode, dept);
    }
  }
  const courseOut = [];
  for (const info of courses.values()) {
    const codeN = normalizeSearchText(info.code);
    const titleN = normalizeSearchText(info.title);
    const deptN = normalizeSearchText(info.department);
    const instructorN = normalizeSearchText(info.instructor);
    const hay = `${codeN} ${titleN} ${deptN} ${instructorN}`;
    const words = hay.split(" ").filter(Boolean);
    const codeCompact = codeN.replace(/\s+/g, "");
    let score = -1;
    if (exactCode) {
      if (codeCompact !== exactCode) continue;
      score = 0;
    } else if (codeN.startsWith(focused) || codeCompact.startsWith(qCompact)) score = 0;
    else if (codeN.includes(focused) || codeCompact.includes(qCompact)) score = 1;
    else if (titleN.startsWith(focused)) score = 2;
    else if (titleN.includes(focused)) score = 3;
    else if (qTokens.every((t) => tokenMatches(t, hay, words))) score = 4;
    else if (expandedTerms.some((term) =>
      courseTextHasTerm(titleN, term)
      || courseTextHasTerm(deptN, term)
      || courseTextHasTerm(instructorN, term)
      || fuzzyWordMatch(term, titleN))) score = 4;
    if (score >= 0) courseOut.push({
      type: "course",
      label: info.code,
      sub: exactCode ? `${info.title} · Exact course code` : info.title,
      value: info.code,
      sectionId: info.sectionId,
      score,
    });
  }
  const departmentOut = [];
  for (const dept of exactCode ? [] : departments.values()) {
    const deptN = normalizeSearchText(`${dept.code} ${dept.name}`);
    const deptWords = deptN.split(" ").filter(Boolean);
    if (deptN.includes(q)
      || qTokens.every((token) => tokenMatches(token, deptN, deptWords))
      || expandedTerms.some((term) => deptN.includes(term))) {
      departmentOut.push({
        type: "department",
        label: dept.code,
        sub: `${titleCaseLabel(dept.name)} · ${dept.courses.size} courses`,
        value: dept.code,
        score: dept.code.toLowerCase().startsWith(q) ? 0 : 2,
      });
    }
  }
  const instructorOut = [];
  for (const instructor of exactCode ? [] : instructors.values()) {
    const instN = normalizeSearchText(instructor.name);
    const instWords = instN.split(" ").filter(Boolean);
    if (instN.includes(q) || qTokens.every((t) => tokenMatches(t, instN, instWords))) {
      instructorOut.push({
        type: "instructor",
        label: instructor.name,
        sub: `${[...instructor.departments].sort().join(", ")} · ${instructor.sections} section${instructor.sections === 1 ? "" : "s"}`,
        value: instructor.name,
        score: instN.startsWith(q) ? 0 : 2,
      });
    }
  }
  const byScore = (a, b) => a.score - b.score || a.label.localeCompare(b.label);
  courseOut.sort(byScore);
  departmentOut.sort(byScore);
  instructorOut.sort(byScore);
  return {
    courses: courseOut.slice(0, 8),
    departments: departmentOut.slice(0, 6),
    instructors: instructorOut.slice(0, 8),
  };
}

function isAiAssistedSearchQuery(query) {
  const text = String(query || "").trim();
  if (text.length >= 2 && /[\p{Script=Han}]/u.test(text)) return true;
  const normalized = normalizeSearchText(text);
  const words = normalized.split(" ").filter(Boolean);
  return words.length >= 3
    || /\b(?:recommend|suggest|looking for|fun|interesting|easy|best|good|without|morning|afternoon|evening|online)\b/i.test(text);
}

function runAiSearch(query) {
  const clean = String(query || "").trim();
  if (!clean) return;
  openSearch(clean);
}

function renderSearchSuggestions() {
  const box = $("#search-suggest");
  if (!box) return;
  const input = $("#search");
  const query = input ? input.value.trim() : "";
  const grouped = searchSuggestions(query);
  const localItems = [...grouped.courses, ...grouped.departments, ...grouped.instructors];
  const aiAssisted = isAiAssistedSearchQuery(query);
  suggestItems = localItems;
  suggestActive = -1;
  if (!suggestItems.length && !aiAssisted) { box.hidden = true; box.innerHTML = ""; return; }
  const group = (title, items, offset) => `
    <section class="search-suggest-col">
      <div class="search-suggest-heading"><span>${title}</span><small>${items.length}</small></div>
      ${items.length ? items.map((it, i) => `
        <button type="button" class="search-suggest-item" data-i="${offset + i}">
          <span class="ss-main">${esc(it.label)}</span>
          <span class="ss-sub">${esc(it.sub)}</span>
        </button>`).join("") : `<div class="search-suggest-empty">No matches</div>`}
    </section>`;
  const departmentOffset = grouped.courses.length;
  const instructorOffset = departmentOffset + grouped.departments.length;
  box.classList.toggle("search-suggest-grouped", localItems.length > 0);
  box.innerHTML = localItems.length ? `
    <div class="search-suggest-grid">
      ${group("Courses", grouped.courses, 0)}
      ${group("Departments", grouped.departments, departmentOffset)}
      ${group("Instructors", grouped.instructors, instructorOffset)}
    </div>
    <button type="button" class="search-suggest-all" data-search-all>
         <span>View combined results for “${esc(input ? input.value.trim() : "")}”</span>
         <span class="ss-type">Enter</span>
    </button>` : `
    <div class="search-suggest-no-local">No direct local matches</div>
    <button type="button" class="search-suggest-all" data-search-all>
      <span>Use Antivergil AI to interpret “${esc(query)}”</span>
      <span class="ss-type">Enter</span>
    </button>`;
  box.hidden = false;
}

function hideSearchSuggestions() {
  const box = $("#search-suggest");
  if (!box) return;
  box.hidden = true;
  box.innerHTML = "";
  suggestItems = [];
  suggestActive = -1;
}

function positionSearchCaret() {
  const input = $("#search");
  const caret = $("#search-caret");
  const host = input?.closest(".topbar-search");
  if (!input || !caret || !host) return;
  const shouldShow = !input.value && document.activeElement !== input;
  caret.hidden = !shouldShow;
  if (!shouldShow) return;
  const style = getComputedStyle(input);
  const inputRect = input.getBoundingClientRect();
  const hostRect = host.getBoundingClientRect();
  const leftInset = Number.parseFloat(style.paddingLeft) || 0;
  caret.style.left = `${inputRect.left - hostRect.left + leftInset + 2}px`;
}

function updateSuggestActive() {
  const box = $("#search-suggest");
  if (!box) return;
  box.querySelectorAll(".search-suggest-item").forEach((el, i) => el.classList.toggle("active", i === suggestActive));
  box.querySelector(".search-suggest-item.active")?.scrollIntoView({ block: "nearest" });
}

function applySuggestion(it) {
  if (!it) return;
  if (it.type === "department") {
    openSearch("", { department: it.value });
  } else if (it.type === "instructor") {
    if (state.school === "miami") openSearch(it.value);
    else openInstructor(it.value);
  } else {
    const searchInput = $("#search");
    if (searchInput) searchInput.value = it.value;
    hideSearchSuggestions();
    openCourse(it.value, it.sectionId || "");
  }
}

function bindGlobal() {
  const searchInput = $("#search");
  let searchComposing = false;
  let searchSubmitAfterComposition = false;
  let searchSuppressCompositionEnter = false;
  const mapRailToggle = $("#map-rail-toggle");
  mapRailToggle?.addEventListener("click", () => {
    const shell = $("#view-map .campus-model-shell");
    if (!shell) return;
    const collapsed = shell.classList.toggle("is-rail-collapsed");
    mapRailToggle.setAttribute("aria-expanded", String(!collapsed));
    mapRailToggle.setAttribute("aria-label", collapsed ? "Expand field notes" : "Collapse field notes");
    const icon = mapRailToggle.querySelector("span");
    if (icon) icon.textContent = collapsed ? "‹" : "›";
    requestAnimationFrame(onMapResize);
  });
  searchInput.addEventListener("input", () => {
    renderSearchSuggestions();
    positionSearchCaret();
  });
  searchInput.addEventListener("focus", () => {
    if (searchInput.value.trim()) renderSearchSuggestions();
    positionSearchCaret();
  });
  searchInput.addEventListener("blur", () => {
    setTimeout(hideSearchSuggestions, 140);
    requestAnimationFrame(positionSearchCaret);
  });
  searchInput.addEventListener("compositionstart", () => {
    searchComposing = true;
  });
  searchInput.addEventListener("compositionend", () => {
    searchComposing = false;
    if (!searchSubmitAfterComposition) return;
    searchSubmitAfterComposition = false;
    searchSuppressCompositionEnter = true;
    window.setTimeout(() => {
      searchSuppressCompositionEnter = false;
      if (isAiAssistedSearchQuery(searchInput.value)) runAiSearch(searchInput.value);
      else openSearch(searchInput.value);
    }, 0);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (searchSuppressCompositionEnter) {
        e.preventDefault();
        return;
      }
      if (searchComposing || e.isComposing || e.keyCode === 229) {
        searchSubmitAfterComposition = true;
        return;
      }
      e.preventDefault();
      if (suggestActive >= 0 && suggestItems[suggestActive]) applySuggestion(suggestItems[suggestActive]);
      else if (isAiAssistedSearchQuery(searchInput.value)) runAiSearch(searchInput.value);
      else openSearch(searchInput.value);
      return;
    }
    if (e.key === "Escape") {
      hideSearchSuggestions();
      return;
    }
    if (!suggestItems.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      suggestActive = Math.min(suggestItems.length - 1, suggestActive + 1);
      updateSuggestActive();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      suggestActive = Math.max(0, suggestActive - 1);
      updateSuggestActive();
    }
  });
  $("#search-suggest")?.addEventListener("mousedown", (e) => {
    if (e.target.closest("[data-search-all]")) {
      e.preventDefault();
      openSearch(searchInput.value);
      return;
    }
    const b = e.target.closest(".search-suggest-item");
    if (!b) return;
    e.preventDefault();
    applySuggestion(suggestItems[Number(b.dataset.i)]);
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".topbar-search")) hideSearchSuggestions();
  });
  $("#analysis-search").addEventListener("input", renderAnalysis);
  $("#filter-toggle").addEventListener("click", (e) => {
    e.stopPropagation();
    const panel = $("#filter-panel");
    setFilterPanelOpen(panel ? panel.hidden : false);
  });
  $("#filter-close").addEventListener("click", () => setFilterPanelOpen(false));
  $("#filter-clear").addEventListener("click", () => {
    Object.assign(state.filters, {
      scope: "all",
      dept: "all",
      level: "all",
      campus: "all",
      method: "all",
      day: "all",
      sort: "default",
    });
    state.browsePage = 0;
    closeFilterMenus();
    buildFilters();
    renderBrowse();
  });
  $("#filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-dd-btn");
    if (btn) {
      const dd = btn.closest(".filter-dd");
      const wasOpen = dd.classList.contains("open");
      closeFilterMenus();
      if (!wasOpen) {
        dd.classList.add("open");
        const menu = dd.querySelector(".filter-dd-menu");
        if (menu) {
          menu.hidden = false;
          requestAnimationFrame(() => menu.querySelector(".filter-dd-input")?.focus());
        }
        btn.setAttribute("aria-expanded", "true");
      }
      return;
    }
    const opt = e.target.closest(".filter-dd-menu button");
    if (opt) {
      const dd = opt.closest(".filter-dd");
      state.filters[dd.dataset.filter] = opt.dataset.value;
      state.browsePage = 0;
      closeFilterMenus();
      buildFilters();
      renderBrowse();
    }
  });
  $("#filters").addEventListener("input", (e) => {
    const field = e.target.closest(".filter-dd-input");
    if (!field) return;
    const query = field.value.trim().toLowerCase();
    field.closest(".filter-dd")?.querySelectorAll(".filter-dd-option").forEach((option) => {
      option.hidden = !!query && !option.textContent.toLowerCase().includes(query);
    });
  });
  $("#filters").addEventListener("keydown", (e) => {
    const field = e.target.closest(".filter-dd-input");
    if (!field) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeFilterMenus();
      field.closest(".filter-dd")?.querySelector(".filter-dd-btn")?.focus();
      return;
    }
    if (e.key !== "Enter") return;
    const first = field.closest(".filter-dd")?.querySelector(".filter-dd-option:not([hidden])");
    if (!first) return;
    e.preventDefault();
    first.click();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".filter-dd")) closeFilterMenus();
    if (!e.target.closest(".filter-panel") && !e.target.closest("#filter-toggle")) {
      setFilterPanelOpen(false);
    }
  });
  $("#term-menu-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    setTermMenuOpen(!$("#term-menu").classList.contains("open"));
  });
  $("#term-menu").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-term-option]");
    if (!b) return;
    const labelEl = $("#term-menu-label");
    labelEl?.classList.add("switching");
    setTermMenuOpen(false);
    setTimeout(() => {
      selectTerm(b.dataset.termOption);
      requestAnimationFrame(() => labelEl?.classList.remove("switching"));
    }, 120);
  });
  $("#rail-brand")?.addEventListener("click", () => switchView("browse"));
  $("#topbar-account")?.addEventListener("click", openAccount);
  $("#nav-back")?.addEventListener("click", () => goView(-1));
  $("#nav-forward")?.addEventListener("click", () => goView(1));
  $("#account-close")?.addEventListener("click", closeAccount);
  $("#account-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "account-modal") closeAccount();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".analysis-term-wrap")) setTermMenuOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      setTermMenuOpen(false);
      setFilterPanelOpen(false);
    }
  });
  $("#load-more").addEventListener("click", () => { state.browsePage++; renderBrowse(); });
  // Typed page number (the "…" field): Enter or leaving the field jumps there.
  const jumpToTypedPage = (field) => {
    const page = Number.parseInt(field.value, 10);
    const count = Number(field.dataset.pageCount) || 1;
    if (!Number.isFinite(page)) { field.value = ""; return; }
    state.browsePage = Math.max(0, Math.min(count - 1, page - 1));
    renderBrowse();
    const listTop = $("#course-list").getBoundingClientRect().top + window.scrollY - 140;
    if (window.scrollY > listTop) window.scrollTo({ top: Math.max(0, listTop), behavior: "instant" });
  };
  $("#browse-pager")?.addEventListener("keydown", (event) => {
    const field = event.target.closest(".pager-jump");
    if (!field) return;
    if (event.key === "Enter") { event.preventDefault(); jumpToTypedPage(field); }
    else if (event.key === "Escape") { field.value = ""; field.blur(); }
  });
  $("#browse-pager")?.addEventListener("input", (event) => {
    const field = event.target.closest(".pager-jump");
    if (field) field.value = field.value.replace(/D+/g, "").slice(0, 4);
  });
  $("#browse-pager")?.addEventListener("focusout", (event) => {
    const field = event.target.closest(".pager-jump");
    if (field && field.value) jumpToTypedPage(field);
  });
  // Page numbers and page size: jump back to the top of the list after a change.
  $("#browse-pager")?.addEventListener("click", (event) => {
    const pageButton = event.target.closest("[data-browse-page]");
    const sizeButton = event.target.closest("[data-browse-size]");
    if (!pageButton && !sizeButton) return;
    if (pageButton) {
      if (pageButton.disabled || pageButton.classList.contains("is-current")) return;
      state.browsePage = Number(pageButton.dataset.browsePage) || 0;
    } else {
      const size = Number(sizeButton.dataset.browseSize);
      const firstShown = state.browsePage * browsePageSize();
      try { localStorage.setItem("antivergil-browse-page-size", String(size)); } catch {}
      state.browsePage = Math.floor(firstShown / size);
    }
    renderBrowse();
    const listTop = $("#course-list").getBoundingClientRect().top + window.scrollY - 140;
    if (window.scrollY > listTop) window.scrollTo({ top: Math.max(0, listTop), behavior: "instant" });
  });
  $("#search-more")?.addEventListener("click", () => { state.searchPage++; renderSearchResults(); });
  const onCourseCardClick = (e) => {
    const card = e.target.closest(".course-card");
    if (!card) return;
    const dayBtn = e.target.closest("button[data-day-filter]");
    if (dayBtn) {
      e.stopPropagation();
      state.filters.day = dayBtn.dataset.dayFilter;
      state.browsePage = 0;
      switchView("browse");
      buildFilters();
      renderBrowse();
      toast(`Filtered by ${DAY_NAMES[Number(dayBtn.dataset.dayFilter) - 1]}`);
      return;
    }
    const inst = e.target.closest("button[data-instructor]");
    if (inst) {
      e.stopPropagation();
      if (state.school === "miami") openSearch(inst.dataset.instructor);
      else openInstructor(inst.dataset.instructor);
      return;
    }
    const addBtn = e.target.closest(".card-add");
    if (addBtn) {
      e.stopPropagation();
      const menu = addBtn.parentElement.querySelector(".card-add-menu");
      const willOpen = menu && menu.hidden;
      closeCardAddMenus();
      if (willOpen) {
        menu.hidden = false;
        menu.classList.add("open");
      }
      return;
    }
    const btn = e.target.closest("button[data-act]");
    if (btn) {
      e.stopPropagation();
      if (btn.dataset.act === "cal") addSectionsToSchedule(card.dataset.code, card.dataset.section);
      if (btn.dataset.act === "plan") addToPlan(card.dataset.code);
      closeCardAddMenus();
      return;
    }
    openCourse(card.dataset.code, card.dataset.section);
  };
  $("#course-list").addEventListener("click", onCourseCardClick);
  $("#search-results").addEventListener("click", onCourseCardClick);
  $("#department-page")?.addEventListener("click", onCourseCardClick);
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".card-add-wrap")) closeCardAddMenus();
  });
  $("#modal-close").addEventListener("click", closeModal);
  $("#modal-body")?.addEventListener("click", (event) => {
    const link = event.target.closest("[data-scholar-field]");
    if (!link) return;
    closeModal({ restoreCoursePath: false });
    window.AntivergilScholar?.openField?.(link.dataset.scholarField);
  });
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); closeAccount(); }
  });

  $("#term-select").addEventListener("change", updateHistoryLinks);
  $("#load-term").addEventListener("click", loadTerm);
  $("#load-enroll").addEventListener("click", loadEnrollmentForTerm);
  $("#add-term").addEventListener("click", addCustomTerm);
  $("#new-term").addEventListener("keydown", (e) => { if (e.key === "Enter") addCustomTerm(); });

  $(".analysis-stat-controls").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sort]");
    if (!b) return;
    analysisSort = b.dataset.sort;
    labSort = { key: analysisSort === "enroll" ? "enrolled" : "change", dir: "desc" };
    renderAnalysis();
  });
  $("#analysis-list").addEventListener("click", (e) => {
    const row = e.target.closest(".analysis-row");
    if (row) selectLabRow(row.dataset.key);
  });
  $("#analysis-list").addEventListener("dblclick", (e) => {
    const row = e.target.closest(".analysis-row");
    if (row) openCourse(row.dataset.code, row.dataset.section);
  });
  $("#analysis-list").addEventListener("keydown", (e) => {
    const row = e.target.closest(".analysis-row");
    if (!row) return;
    if (e.key === " ") {
      e.preventDefault();
      selectLabRow(row.dataset.key);
    } else if (e.key === "Enter") {
      e.preventDefault();
      openCourse(row.dataset.code, row.dataset.section);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("analysis-row")) {
        next.focus();
        selectLabRow(next.dataset.key);
      }
    }
  });

  $("#plan-template-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setPlanTemplateMenuOpen(!$("#plan-template-menu").classList.contains("open"));
  });
  $("#plan-template-menu")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-plan-template]");
    if (!b) return;
    state.planTemplate = b.dataset.planTemplate;
    setPlanTemplateMenuOpen(false);
    renderPlanTemplateMenu();
    renderProgress();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".plan-template-select")) setPlanTemplateMenuOpen(false);
  });
  $("#plan-print-receipt")?.addEventListener("click", openPlanReceiptPreview);
  $("#graph-run").addEventListener("click", () => drawGraph($("#graph-input").value));
  $("#graph-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") drawGraph(e.target.value);
  });

  $("#ics-export").addEventListener("click", exportICS);
  $("#calendar-share-code")?.addEventListener("click", openCalendarShareDialog);
  $("#map-search").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const q = e.target.value.trim();
    if (!q) return;
    focusBuilding3D(q);
    toast(`Showing ${q} on the map`);
  });
  const titleTip = $("#course-title-tip");
  const hideTitleTip = () => { if (titleTip) titleTip.hidden = true; };
  const moveTitleTip = (e) => {
    if (!titleTip || titleTip.hidden) return;
    const margin = 12;
    const left = Math.max(margin, Math.min(e.clientX + 14, window.innerWidth - titleTip.offsetWidth - margin));
    const above = e.clientY + 20 + titleTip.offsetHeight > window.innerHeight;
    const top = above ? e.clientY - titleTip.offsetHeight - 14 : e.clientY + 20;
    titleTip.style.left = `${left}px`;
    titleTip.style.top = `${Math.max(margin, top)}px`;
  };
  document.addEventListener("pointerover", (e) => {
    const title = e.target.closest(".cc-title[data-full-title]");
    if (!title || title.scrollWidth <= title.clientWidth + 1) {
      hideTitleTip();
      return;
    }
    titleTip.textContent = title.dataset.fullTitle;
    titleTip.hidden = false;
    moveTitleTip(e);
  });
  document.addEventListener("pointermove", (e) => {
    if (e.target.closest(".cc-title[data-full-title]")) moveTitleTip(e);
    else hideTitleTip();
  });
  document.addEventListener("pointerout", (e) => {
    if (e.target.closest(".cc-title[data-full-title]")) hideTitleTip();
  });
  window.addEventListener("scroll", hideTitleTip, { passive: true });
  window.addEventListener("resize", fitCourseCardTitles);
  window.addEventListener("resize", positionSearchCaret);
  window.addEventListener("resize", scheduleStampCardLayout);
  requestAnimationFrame(positionSearchCaret);
}

function startIntro() {
  const splash = $("#intro-splash");
  if (!splash) return;
  const app = $(".app-shell");
  if (document.documentElement.classList.contains("intro-skip")) {
    splash.remove();
    return;
  }
  history.scrollRestoration = "manual";
  window.scrollTo(0, 0);
  if (app) app.inert = true;
  document.documentElement.classList.add("intro-running");

  const tileRoot = $("#intro-tiles");
  const wordTileRoot = $("#intro-word-tiles");
  const wordFill = $("#intro-word-fill");
  const images = [
    "assets/intro-columbia/columbia-50.jpg",
    "assets/intro-columbia/columbia-49.jpg",
    "assets/intro-columbia/columbia-03.jpg",
    "assets/intro-columbia/columbia-18.jpg",
    "assets/intro-columbia/columbia-47.jpg",
    "assets/intro-columbia/columbia-01.jpg",
    "assets/intro-columbia/columbia-23.jpg",
    "assets/intro-columbia/columbia-46.jpg",
    "assets/intro-columbia/columbia-34.jpg",
    "assets/intro-columbia/columbia-09.jpg",
    "assets/intro-columbia/columbia-29.jpg",
    "assets/intro-columbia/columbia-31.jpg",
    "assets/intro-columbia/columbia-40.jpg",
    "assets/intro-columbia/columbia-05.jpg",
    "assets/intro-columbia/columbia-20.jpg",
    "assets/intro-columbia/columbia-11.jpg",
    "assets/intro-columbia/columbia-38.jpg",
    "assets/intro-columbia/columbia-45.jpg",
    "assets/intro-columbia/columbia-41.jpg",
    "assets/intro-columbia/columbia-16.jpg",
    "assets/intro-columbia/columbia-44.jpg",
    "assets/intro-columbia/columbia-06.jpg",
    "assets/intro-columbia/columbia-51.jpg",
    "assets/intro-columbia/columbia-42.jpg",
    "assets/intro-columbia/columbia-12.jpg",
    "assets/intro-columbia/columbia-36.jpg",
    "assets/intro-columbia/columbia-39.jpg",
    "assets/intro-columbia/columbia-13.jpg",
    "assets/intro-columbia/columbia-48.jpg",
    "assets/intro-columbia/columbia-02.jpg",
    "assets/intro-columbia/columbia-43.jpg",
    "assets/intro-columbia/columbia-21.jpg",
    "assets/intro-columbia/columbia-37.jpg",
    "assets/intro-columbia/columbia-07.jpg",
    "assets/intro-columbia/columbia-35.jpg",
    "assets/intro-columbia/columbia-22.jpg",
    "assets/intro-columbia/columbia-04.jpg",
    "assets/intro-columbia/columbia-32.jpg",
    "assets/intro-columbia/columbia-19.jpg",
    "assets/intro-columbia/columbia-17.jpg",
    "assets/intro-columbia/columbia-14.jpg",
    "assets/intro-columbia/columbia-28.jpg",
    "assets/intro-columbia/columbia-08.jpg",
    "assets/intro-columbia/columbia-10.jpg",
    "assets/intro-columbia/columbia-26.jpg",
  ];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const smooth = (value) => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (value) => 1 - Math.pow(1 - clamp(value, 0, 1), 3);
  const duration = 10400;
  let tiles = [];
  let frame = 0;
  let introComplete = false;
  let lastProgress = 0;

  const buildTiles = () => {
    const compact = innerWidth <= 700;
    const cols = compact ? 5 : 9;
    const rows = compact ? 9 : 5;
    tileRoot.innerHTML = "";
    wordTileRoot.innerHTML = "";
    tiles = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = row * cols + col;
        const tile = document.createElement("div");
        tile.className = "intro-tile";
        tile.style.left = `${(col * 100) / cols}%`;
        tile.style.top = `${(row * 100) / rows}%`;
        tile.style.width = `${100 / cols}%`;
        tile.style.height = `${100 / rows}%`;
        tile.style.backgroundImage = `url("${images[index % images.length]}")`;
        tile.style.backgroundPosition = `${20 + (index * 17) % 60}% ${20 + (index * 23) % 60}%`;
        tileRoot.appendChild(tile);
        const wordTile = tile.cloneNode();
        wordTileRoot.appendChild(wordTile);
        const targetX = (col + 0.5) * (innerWidth / cols);
        const targetY = (row + 0.5) * (innerHeight / rows);
        const seedRatio = ((index * 37) % (cols * rows)) / Math.max(1, cols * rows - 1);
        const seedX = innerWidth * (0.075 + seedRatio * 0.85);
        const seedY = innerHeight * (0.47 + ((index * 11) % 5 - 2) * 0.032);
        const dx = seedX - targetX;
        const dy = seedY - targetY;
        tiles.push({
          tile,
          wordTile,
          dx,
          dy,
          delay: seedRatio * 0.13 + row * 0.008,
          rotation: (index % 7 - 3) * 0.45,
          rotateX: (index % 5 - 2) * 7.5,
          rotateY: (Math.floor(index / cols) % 4 - 1.5) * 7,
        });
      }
    }
  };

  const finishIntro = () => {
    if (introComplete) return;
    introComplete = true;
    if (frame) cancelAnimationFrame(frame);
    splash.style.opacity = "0";
    splash.style.pointerEvents = "none";
    if (app) app.inert = false;
    document.documentElement.classList.remove("intro-running");
    try { sessionStorage.setItem("ma-auto-intro-v6", "1"); } catch {}
    setTimeout(() => splash.remove(), 0);
  };

  const render = (progress) => {
    lastProgress = clamp(progress, 0, 1);
    const letterProgress = smooth((lastProgress - 0.56) / 0.14);
    const whiteProgress = smooth((lastProgress - 0.69) / 0.07);
    tileRoot.style.opacity = String(1 - letterProgress);
    wordTileRoot.style.opacity = String(letterProgress);
    wordFill.style.opacity = String(whiteProgress);

    tiles.forEach(({ tile, wordTile, dx, dy, delay, rotation, rotateX, rotateY }) => {
      const appear = easeOutCubic((lastProgress - 0.035 - delay) / 0.58);
      const scale = 0.1 + appear * 0.9;
      const transform = `perspective(900px) translate3d(${dx * (1 - appear)}px, ${dy * (1 - appear)}px, 0) rotateX(${rotateX * (1 - appear)}deg) rotateY(${rotateY * (1 - appear)}deg) rotate(${rotation * (1 - appear)}deg) scale(${scale})`;
      tile.style.transform = transform;
      wordTile.style.transform = transform;
      tile.style.opacity = String(clamp(appear * 4, 0, 1));
      wordTile.style.opacity = tile.style.opacity;
    });

    const veil = 1 - smooth((lastProgress - 0.93) / 0.07);
    splash.style.opacity = String(veil);
    splash.style.pointerEvents = veil < 0.02 ? "none" : "auto";
    if (app) app.inert = veil >= 0.02;

    if (lastProgress >= 1) finishIntro();
  };

  const animate = (now) => {
    const progress = clamp((now - startedAt) / duration, 0, 1);
    render(progress);
    if (progress < 1) frame = requestAnimationFrame(animate);
  };

  buildTiles();
  render(0);
  let startedAt = performance.now();
  frame = requestAnimationFrame(animate);
  addEventListener("resize", () => {
    buildTiles();
    render(lastProgress);
  });
  splash.addEventListener("click", finishIntro, { once: true });
}

async function init() {
  if (authUser?.email && !window.AntivergilProfile?.read(authUser.email)) {
    try { sessionStorage.setItem("antivergil-next", `${location.pathname}${location.search}`); } catch {}
    location.replace("/onboarding/");
    return;
  }
  replaceRetiredForestAvatar();
  if (studentSchool() === "columbia") loadCustomTerms();
  await activateSchool(studentSchool(), { initial: true });
  restoreAcademicRecord();
  setupCourseValidator();
  window.CampusSocial?.setAccount(authUser, state.term);
  syncProfileRecord();
  refreshProfilePoints();
  let lastBalanceCheck = Date.now();
  const refreshVisibleBalance = () => {
    if (document.hidden || !authUser?.sub || Date.now() - lastBalanceCheck < 1500) return;
    lastBalanceCheck = Date.now();
    refreshProfilePoints();
  };
  window.addEventListener("focus", refreshVisibleBalance);
  window.addEventListener("online", refreshVisibleBalance);
  document.addEventListener("visibilitychange", refreshVisibleBalance);
  if (window.AntivergilScheduleCloud?.enabled) {
    const refreshVisibleSchedule = () => {
      if (!document.hidden && ["calendar", "map", "me"].includes(document.body.dataset.view)) refreshCloudSchedule();
    };
    window.addEventListener("focus", refreshVisibleSchedule);
    document.addEventListener("visibilitychange", refreshVisibleSchedule);
  }
  document.body.classList.remove("sidebar-collapsed");
  buildNav();
  renderRailBrand();
  renderTermSwitch();
  buildFilters();
  renderBrowse();
  renderHistory();
  renderPlanner();
  bindCalendarFeature();
  renderCalendar();
  renderTaken();
  bindGlobal();
  bindDataFreshness();
  mountCommunityEnrollment();
  const initialEntry = currentViewEntry();
  const legacyQuery = (location.hash || "").includes("?")
    ? location.hash.slice(location.hash.indexOf("?") + 1)
    : "";
  const queryStr = location.search.replace(/^\?/, "") || legacyQuery;
  restoreViewEntry(initialEntry);
  switchView(initialEntry.view, { replaceHistory: true });
  if (authUser) {
    try {
      const pendingCourse = JSON.parse(sessionStorage.getItem(PENDING_COURSE_KEY) || "null");
      if (pendingCourse?.code) {
        sessionStorage.removeItem(PENDING_COURSE_KEY);
        if (!new URLSearchParams(queryStr).has("course")) setTimeout(() => openCourse(pendingCourse.code, pendingCourse.sectionId || ""), 120);
      }
    } catch { /* ignore storage errors */ }
  }
  fitCourseCardTitles();
  document.fonts?.ready.then(fitCourseCardTitles);
  document.fonts?.ready.then(positionSearchCaret);
  if (queryStr) {
    const params = new URLSearchParams(queryStr);
    const qTerm = params.get("term");
    if (qTerm && SEMESTERS.some((semester) => semester.term === qTerm)) await selectTerm(qTerm);
    const course = params.get("course");
    const section = params.get("section") || "";
    if (course) {
      openCourse(course, section);
    }
  }
  if (typeof window.__antivergilFinishBoot === "function") window.__antivergilFinishBoot();
  else requestAnimationFrame(() => document.documentElement.classList.remove("app-booting"));
}

document.addEventListener("DOMContentLoaded", init);

const responsiveSearchField = document.querySelector("#search");
if (responsiveSearchField) {
  const fullSearchPlaceholder = responsiveSearchField.getAttribute("placeholder") || "";
  const updateSearchPlaceholder = () => {
    responsiveSearchField.placeholder = window.innerWidth <= 560
      ? ""
      : fullSearchPlaceholder;
  };
  updateSearchPlaceholder();
  window.addEventListener("resize", updateSearchPlaceholder, { passive: true });
}

// Scale course tickets from the same base width on Browse and Search.
const ticketResizeObserver = new ResizeObserver((entries) => {
  for (const entry of entries) {
    const width = entry.contentRect.width;
    const gap = Number.parseFloat(getComputedStyle(entry.target).columnGap) || 0;
    const columns = window.innerWidth >= 760 ? 3 : window.innerWidth >= 520 ? 2 : 1;
    const scale = (width - (columns - 1) * gap) / (columns * 394);
    entry.target.style.setProperty("--ticket-scale", String(scale));
    if (["course-list", "search-results"].includes(entry.target.id)) document.querySelector("#validator-tickets")?.style.setProperty("--ticket-scale", String(scale));
  }
});
document.querySelectorAll("#course-list, #search-results").forEach((list) => {
  ticketResizeObserver.observe(list);
});

const ticketMotion = matchMedia("(prefers-reduced-motion: no-preference)");
// A pinned ticket hangs from its tack like a sheet of paper: a damped pendulum.
// The pointer brushing past pushes it (its speed, not just where it is), the
// hovered edge leans a little toward the cursor, the bottom lifts off the board,
// and after the pointer leaves it sways back to rest instead of snapping.
const ticketSwing = new Map();
let ticketSwingFrame = 0;
let ticketSwingLast = 0;
function ticketSwingState(ticket) {
  let s = ticketSwing.get(ticket);
  if (!s) { s = { a: 0, v: 0, target: 0, lift: 0, liftV: 0, hover: false, px: null }; ticketSwing.set(ticket, s); }
  return s;
}
function stepTicketSwing(now) {
  const dt = Math.min(0.034, Math.max(0.004, (now - (ticketSwingLast || now - 16)) / 1000));
  ticketSwingLast = now;
  for (const [ticket, s] of ticketSwing) {
    if (!ticket.isConnected || ticket.matches(".ticket-grabbed, .ticket-returning, .ticket-source-placeholder")) {
      ticketSwing.delete(ticket);
      ticket.style.removeProperty("--ticket-swing");
      ticket.style.removeProperty("--ticket-lift");
      continue;
    }
    // Light paper: about a 0.75 s period, with enough air drag to settle in two or three sways.
    s.v += (-70 * (s.a - s.target) - 3.8 * s.v) * dt;
    s.a = Math.max(-4.5, Math.min(4.5, s.a + s.v * dt));
    const liftGoal = (s.hover ? 1 : 0) + Math.min(0.6, Math.abs(s.v) / 140);
    s.liftV += (-140 * (s.lift - liftGoal) - 20 * s.liftV) * dt;
    s.lift = Math.max(0, Math.min(1.4, s.lift + s.liftV * dt));
    const still = !s.hover && Math.abs(s.a) < 0.015 && Math.abs(s.v) < 0.08 && s.lift < 0.004 && Math.abs(s.liftV) < 0.02;
    if (still) {
      ticketSwing.delete(ticket);
      ticket.style.removeProperty("--ticket-swing");
      ticket.style.removeProperty("--ticket-lift");
      continue;
    }
    ticket.style.setProperty("--ticket-swing", s.a.toFixed(3) + "deg");
    ticket.style.setProperty("--ticket-lift", s.lift.toFixed(3));
  }
  ticketSwingFrame = ticketSwing.size ? requestAnimationFrame(stepTicketSwing) : 0;
  if (!ticketSwingFrame) ticketSwingLast = 0;
}
// A light pendulum sway (about half the original strength): it only runs while a ticket is moving.
const TICKET_SWAY = true;
function wakeTicketSwing() {
  if (!TICKET_SWAY) { ticketSwing.clear(); return; }
  if (!ticketSwingFrame) ticketSwingFrame = requestAnimationFrame(stepTicketSwing);
}
/** Set a resting ticket swinging, e.g. when it lands back on its tack. */
function kickTicket(ticket, velocity) {
  if (!ticketMotion.matches || !ticket?.isConnected) return;
  const s = ticketSwingState(ticket);
  s.v += velocity;
  wakeTicketSwing();
}

/**
 * The orb's tantrum on Browse: every ticket on screen tears off its tack and falls out of the window,
 * leaving only the pins; a moment later they drop back onto their tacks and sway to rest.
 * Purely visual: the real cards stay in place (as pin-only placeholders) and get their look back at the end.
 */
// The board state while the orb sulks. Saved on this device, so a reload keeps the board bare
// until the orb is petted (it expires after 12 hours, so a page can never stay empty for good).
const BOARD_SULK_KEY = "antivergil-board-sulk";
function boardSulkSaved() {
  try {
    const at = Number(localStorage.getItem(BOARD_SULK_KEY)) || 0;
    return at > 0 && Date.now() - at < 12 * 3600 * 1000;
  } catch { return false; }
}
function saveBoardSulk(on) {
  try { on ? localStorage.setItem(BOARD_SULK_KEY, String(Date.now())) : localStorage.removeItem(BOARD_SULK_KEY); } catch {}
}
// board: { layer, scale, flights: [{ card, ghost, dir }], phase: "falling" | "down" | "returning" }
let board = null;
// True while the orb is on screen and sulking: Browse then shows only bare pins.
let boardHeld = boardSulkSaved(); // a saved sulk keeps Browse bare from the first render, AI panel open or not
let boardRestoreWanted = false;

function boardList() { return document.getElementById("course-list"); }
function makeBoardLayer() {
  const layer = document.createElement("div");
  layer.className = "course-list ticket-drag-portal ticket-drop-layer";
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    position: "fixed", inset: "0", zIndex: "2147483000", display: "block", width: "100vw", height: "100vh",
    maxWidth: "none", margin: "0", padding: "0", border: "0", overflow: "hidden", background: "transparent",
    pointerEvents: "none", transform: "none", isolation: "auto",
  });
  layer.style.setProperty("--ticket-scale", "1");
  document.body.append(layer);
  return layer;
}
function newBoard() {
  const list = boardList();
  const scale = Number.parseFloat(getComputedStyle(list).getPropertyValue("--ticket-scale")) || 1;
  return { layer: makeBoardLayer(), scale, flights: [], phase: "down" };
}
// A floating copy of a ticket, scaled like the board and turning about its tack (top centre).
function boardGhost(card, box, scale) {
  const w = box.width / scale;
  const h = box.height / scale;
  const ox = w / 2;
  const oy = 7;
  const ghost = card.cloneNode(true);
  ghost.querySelector(".course-pin")?.remove();
  ghost.removeAttribute("id");
  ghost.classList.remove("ticket-source-placeholder", "ticket-torn");
  ghost.classList.add("ticket-grabbed", "ticket-dropping");
  Object.assign(ghost.style, {
    position: "fixed", left: `${box.left - ox * (1 - scale)}px`, top: `${box.top - oy * (1 - scale)}px`,
    width: `${w}px`, height: `${h}px`, margin: "0", pointerEvents: "none", zoom: "1",
    transform: `scale(${scale})`, transformOrigin: `${ox}px ${oy}px`, transition: "none",
  });
  return ghost;
}
const bareTicket = (card) => card.classList.add("ticket-source-placeholder", "ticket-torn");
const usableTicket = (card) => !card.matches(".ticket-grabbed, .ticket-returning");

/** Keep every ticket Browse has rendered as a bare pin (after a page change, a re-render or a reload). */
function holdBareBoard() {
  if (!boardHeld || document.body.dataset.view !== "browse") return;
  const list = boardList();
  if (!list || list.hidden) return;
  if (!board) board = newBoard();
  if (board.phase === "returning") return;
  board.flights = board.flights.filter((flight) => flight.card.isConnected || (flight.ghost?.remove(), false));
  const known = new Set(board.flights.map((flight) => flight.card));
  list.querySelectorAll(":scope > .course-card").forEach((card) => {
    if (known.has(card) || !usableTicket(card)) return;
    bareTicket(card);
    board.flights.push({ card, ghost: null, dir: Math.random() < .5 ? -1 : 1 });
  });
}

/** Put the tickets back with no show: the panel closed, so no orb is there to be petted. The sulk stays saved. */
function releaseBoard() {
  boardHeld = false;
  if (!board) return;
  board.layer.remove();
  board.flights.forEach(({ card }) => card.classList.remove("ticket-source-placeholder", "ticket-torn"));
  board = null;
}

function finishBoard() {
  if (board) {
    board.layer.remove();
    board.flights.forEach(({ card, dir }) => {
      card.classList.remove("ticket-source-placeholder", "ticket-torn");
      if (card.isConnected) kickTicket(card, dir * (10 + Math.random() * 8));
    });
  }
  board = null;
  boardHeld = false;
  boardRestoreWanted = false;
  saveBoardSulk(false);
  document.dispatchEvent(new CustomEvent("antivergil-board-restored"));
}

/** The orb was calmed down: every ticket on screen drops back onto its tack from above. */
function restoreBoard() {
  if (!board) { finishBoard(); return; }
  if (board.phase === "falling") { boardRestoreWanted = true; return; }
  if (board.phase === "returning") return;
  board.phase = "returning";
  const { layer, scale } = board;
  const viewH = window.innerHeight;
  const landing = [];
  board.flights.forEach((flight) => {
    flight.card.classList.remove("ticket-torn");
    const box = flight.card.getBoundingClientRect();
    const visible = flight.card.isConnected && box.width > 0 && box.bottom > 0 && box.top < viewH;
    flight.ghost?.remove();
    flight.ghost = null;
    if (!visible) { flight.card.classList.remove("ticket-source-placeholder"); return; }
    flight.ghost = boardGhost(flight.card, box, scale);
    layer.append(flight.ghost);
    landing.push(flight);
  });
  if (!landing.length) { finishBoard(); return; }
  const returns = landing.map(({ ghost, dir }, index) => ghost.animate([
    { translate: `${-dir * 40}px ${-viewH - 120}px`, rotate: `${-dir * 25}deg`, opacity: 1 },
    { translate: "0 6px", rotate: `${dir * 3}deg`, opacity: 1, offset: .78 },
    { translate: "0 0", rotate: "0deg", opacity: 1 },
  ], { duration: 760, delay: index * 35, easing: "cubic-bezier(.3, .9, .4, 1)", fill: "both" }));
  Promise.all(returns.map((animation) => animation.finished)).then(finishBoard, finishBoard);
}

/**
 * The orb's tantrum on Browse: every ticket on the page tears off its tack and falls out of the window,
 * leaving only the pins, until the orb is petted. Only tickets near the screen get an animated copy.
 * Purely visual: the real cards stay in place as pin-only placeholders.
 */
function dropBoardTickets() {
  if (board || !ticketMotion.matches || document.body.dataset.view !== "browse") return false;
  const list = boardList();
  if (!list || list.hidden) return false;
  const viewH = window.innerHeight;
  const cards = [...list.querySelectorAll(":scope > .course-card")]
    .filter((card) => usableTicket(card) && !card.matches(".ticket-source-placeholder") && card.getBoundingClientRect().width > 0);
  if (!cards.length) return false;
  board = newBoard();
  board.phase = "falling";
  boardHeld = true;
  saveBoardSulk(true);
  const { layer, scale } = board;
  let shown = 0;
  const falls = [];
  cards.forEach((card) => {
    const box = card.getBoundingClientRect();
    const dir = Math.random() < .5 ? -1 : 1;
    const flight = { card, ghost: null, dir };
    board.flights.push(flight);
    bareTicket(card);
    if (!(box.bottom > -viewH * .6 && box.top < viewH)) return;
    const index = shown++;
    flight.ghost = boardGhost(card, box, scale);
    layer.append(flight.ghost);
    const drift = dir * (30 + Math.random() * 90);
    const fall = Math.max(0, viewH - box.top) + box.height + 160;
    falls.push(flight.ghost.animate([
      { translate: "0 0", rotate: "0deg", opacity: 1 },
      { translate: "0 0", rotate: `${dir * 7}deg`, opacity: 1, offset: .16 },
      { translate: "0 0", rotate: `${dir * -4}deg`, opacity: 1, offset: .28 },
      { translate: `${drift * .2}px 18px`, rotate: `${dir * 12}deg`, opacity: 1, offset: .38, easing: "cubic-bezier(.5, 0, .9, .5)" },
      { translate: `${drift}px ${fall}px`, rotate: `${dir * (35 + Math.random() * 40)}deg`, opacity: .9 },
    ], { duration: 1500, delay: index * 45 + Math.random() * 260, easing: "linear", fill: "forwards" }));
  });
  const landed = () => {
    if (!board || board.phase !== "falling") return;
    board.phase = "down";
    board.flights.forEach((flight) => { flight.ghost?.remove(); flight.ghost = null; });
    document.dispatchEvent(new CustomEvent("antivergil-board-down"));
    if (boardRestoreWanted) { boardRestoreWanted = false; setTimeout(restoreBoard, 600); }
  };
  Promise.all(falls.map((animation) => animation.finished)).then(landed, landed);
  return true;
}
// Leaving Browse mid-animation drops the flying copies at once; coming back re-applies the bare board.
new MutationObserver(() => {
  if (document.body.dataset.view !== "browse") {
    if (board?.phase === "falling") board.flights.forEach((flight) => flight.ghost?.getAnimations().forEach((animation) => animation.finish()));
    if (board?.phase === "returning") board.flights.forEach((flight) => flight.ghost?.getAnimations().forEach((animation) => animation.finish()));
  } else {
    holdBareBoard();
  }
}).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });

window.AntivergilBoardDrop = dropBoardTickets;
/** Put the fallen tickets back and end the sulk. */
window.AntivergilBoardRestore = () => { restoreBoard(); return true; };
/** The orb is on screen and still sulking (e.g. after a reload): show Browse as bare pins. */
window.AntivergilBoardHold = () => { boardHeld = true; holdBareBoard(); return true; };
/** The orb went away (panel closed): show the tickets again, keeping the sulk for when it comes back. */
window.AntivergilBoardRelease = releaseBoard;
/** Whether the orb is still sulking from an earlier tantrum on this device. */
window.AntivergilBoardSulking = boardSulkSaved;

/**
 * The orb's tantrum on Calendar: it wipes your calendar for real and fills the week with WORK!!!
 * events. Your own events are replaced (saved and synced like any edit) and nothing else shows
 * (courses, holidays, the academic calendar) while it lasts. Before touching anything it keeps a
 * backup on this device; petting the orb puts it all back, even after a reload. Course enrollment
 * itself is never changed, and nothing is sent to Google Calendar.
 */
const ORB_PRANK_KEY = "antivergil-orb-calendar-prank";
const orbPrankKey = () => (authUser?.sub ? `${ORB_PRANK_KEY}:${authUser.sub}` : ORB_PRANK_KEY);
function orbPrankBackup() {
  try { return JSON.parse(localStorage.getItem(orbPrankKey()) || "null"); } catch { return null; }
}
// Cached per account: calendarSourceVisible asks this for every event drawn.
let orbPrankCache = { key: null, on: false };
function orbPrankActive() {
  const key = orbPrankKey();
  if (orbPrankCache.key !== key) {
    let on = false;
    try { on = localStorage.getItem(key) !== null; } catch {}
    orbPrankCache = { key, on };
  }
  return orbPrankCache.on;
}
function orbCalendarPrank() {
  if (document.body.dataset.view !== "calendar" || orbPrankBackup()) return false;
  initializeCalendarState();
  const backup = { events: state.calendarEvents, at: Date.now() };
  try { localStorage.setItem(orbPrankKey(), JSON.stringify(backup)); } catch { return false; }
  orbPrankCache = { key: orbPrankKey(), on: true };
  const week = calendarStartOfWeek(state.calendarSelected || new Date());
  const titles = ["WORK!!!", "WORK!!!", "WORK!!!", "MORE WORK!!!", "OVERTIME!!!", "WORK WORK WORK"];
  const work = [];
  for (let day = 0; day < 7; day++) {
    const date = calendarDateKey(calendarAddDays(week, day));
    // Three or four blocks a day, stacked from the morning with no gaps to breathe.
    let cursor = (7 + Math.floor(Math.random() * 3)) * 60;
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count && cursor < 22 * 60; i++) {
      const length = (4 + Math.floor(Math.random() * 7)) * 15;
      work.push({
        id: calendarUid("tasks"), title: titles[Math.floor(Math.random() * titles.length)], source: "tasks",
        date, start: cursor, end: Math.min(23 * 60 + 45, cursor + length), allDay: false,
        location: "Your desk. Forever.", notes: "Added by the orb. Pet it to get your calendar back.", orbPrank: true,
      });
      cursor += length + (Math.random() < .5 ? 0 : 15);
    }
  }
  state.calendarEvents = work;
  saveCalendarEvents();
  renderCalendar();
  document.dispatchEvent(new CustomEvent("antivergil-board-down"));
  return true;
}
function orbCalendarRestore() {
  const backup = orbPrankBackup();
  if (!backup) return false;
  initializeCalendarState();
  // Anything you added yourself during the tantrum is kept; the orb's WORK!!! blocks go.
  const kept = (state.calendarEvents || []).filter((event) => !event.orbPrank && !backup.events.some((old) => old.id === event.id));
  state.calendarEvents = [...backup.events, ...kept];
  saveCalendarEvents();
  try { localStorage.removeItem(orbPrankKey()); } catch {}
  orbPrankCache = { key: orbPrankKey(), on: false };
  if (document.body.dataset.view === "calendar") renderCalendar();
  document.dispatchEvent(new CustomEvent("antivergil-board-restored"));
  return true;
}
window.AntivergilCalendarPrank = orbCalendarPrank;
/** Put the calendar back from the backup and end the sulk. */
window.AntivergilCalendarRestore = orbCalendarRestore;
/** Whether the calendar is still wiped from an earlier tantrum (e.g. after a reload). */
window.AntivergilCalendarSulking = () => !!orbPrankBackup();

function enableTicketGrab(list) {
  list.addEventListener("pointermove", (event) => {
    if (!ticketMotion.matches || event.pointerType !== "mouse" || hold?.grabbed) return;
    const ticket = event.target.closest(".course-card");
    if (!ticket || ticket.matches(".ticket-grabbed, .ticket-returning, .ticket-source-placeholder")) return;
    const s = ticketSwingState(ticket);
    const bounds = ticket.getBoundingClientRect();
    const across = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    // How far down the pointer is: brushing the bottom edge moves the paper more than the top.
    const down = Math.max(0.15, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    // Each pixel the pointer travels across the paper pushes it a little, more near the bottom.
    if (s.px != null) s.v += Math.max(-11, Math.min(11, -(event.clientX - s.px) * 0.12 * down));
    s.px = event.clientX;
    s.hover = true;
    s.target = -across * 1.2 * down;
    wakeTicketSwing();
  });
  list.addEventListener("pointerout", (event) => {
    const ticket = event.target.closest(".course-card");
    if (!ticket || ticket.contains(event.relatedTarget)) return;
    const s = ticketSwing.get(ticket);
    if (!s) return;
    s.hover = false;
    s.target = 0;
    s.px = null;
    wakeTicketSwing();
  });
  let hold;
  let suppressClick = false;

  function createDragLayer(ticket, bounds) {
    if (!["course-list", "search-results"].includes(list.id)) return ticket;
    const layer = document.createElement("div");
    layer.className = "course-list ticket-drag-portal";
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, {
      position: "fixed", inset: "0", zIndex: "2147483647", display: "block",
      width: "100vw", height: "100vh", maxWidth: "none", margin: "0", padding: "0",
      border: "0", overflow: "visible", background: "transparent", pointerEvents: "none",
      transform: "none", isolation: "auto"
    });
    const scale = Number.parseFloat(getComputedStyle(list).getPropertyValue("--ticket-scale")) || 1;
    layer.style.setProperty("--ticket-scale", "1");
    const visual = ticket.cloneNode(true);
    visual.querySelector(".course-pin")?.remove();
    visual.removeAttribute("id");
    visual.classList.add("ticket-grabbed");
    Object.assign(visual.style, {
      position: "fixed", left: `${bounds.left}px`, top: `${bounds.top}px`,
      width: `${bounds.width / scale}px`, height: `${bounds.height / scale}px`, margin: "0",
      zIndex: "2147483647", pointerEvents: "none",
      zoom: "1", transform: `scale(${scale})`, transformOrigin: "top left", transition: "none"
    });
    layer.append(visual);
    document.body.append(layer);
    ticket.classList.add("ticket-source-placeholder");
    return visual;
  }

  function removeDragLayer(hold) {
    if (hold.visualTicket !== hold.ticket) {
      hold.visualTicket.closest(".ticket-drag-portal")?.remove();
    }
    hold.ticket.classList.remove("ticket-source-placeholder", "ticket-torn");
  }

  function returnTicketToBoard(activeHold) {
    const visualTicket = activeHold.visualTicket;
    const startedAt = performance.now();
    const animate = now => {
      const canvasShift = activeHold.board ? activeHold.board.getBoundingClientRect().left - activeHold.boardLeft : 0;
      // Stop waiting for the board to settle after 1.6s: if the view changed, the board never will.
      if (now - startedAt < 780 || (Math.abs(canvasShift) > 0.5 && now - startedAt < 1600)) {
        activeHold.returnFrame = requestAnimationFrame(animate);
      } else {
        removeDragLayer(activeHold);
        // Back on its tack, the paper keeps a little of the swing it came home with.
        kickTicket(activeHold.ticket, Math.max(-22, Math.min(22, (activeHold.landX || 0) * 0.06)) + (activeHold.landX >= 0 ? 8 : -8));
      }
    };
    activeHold.returnFrame = requestAnimationFrame(animate);
  }

  // The paper follows the pointer through a short spring and leans into the
  // direction it moves, like a card held at its top edge. Styles are written
  // once per frame, never from pointer events, so fast mice cannot queue work.
  function placeGrabbedTicket(activeHold, dx, dy, tilt) {
    const visualTicket = activeHold.visualTicket || activeHold.ticket;
    // The floating copy rotates about its top-left corner; shift it so the
    // paper turns about the point under the fingers instead.
    let ox = 0;
    let oy = 0;
    if (activeHold.floats && tilt) {
      const a = tilt * Math.PI / 180;
      const px = activeHold.pivotX;
      const py = activeHold.pivotY;
      ox = px - (px * Math.cos(a) - py * Math.sin(a));
      oy = py - (px * Math.sin(a) + py * Math.cos(a));
    }
    visualTicket.style.setProperty("--grab-x", (dx + ox).toFixed(2) + "px");
    visualTicket.style.setProperty("--grab-y", (dy + oy).toFixed(2) + "px");
    visualTicket.style.setProperty("--pin-offset-x", (-dx / activeHold.scale).toFixed(2) + "px");
    visualTicket.style.setProperty("--pin-offset-y", (-dy / activeHold.scale).toFixed(2) + "px");
    if (activeHold.floats) visualTicket.style.rotate = tilt.toFixed(2) + "deg";
  }

  function syncGrabbedTicket(now) {
    if (!hold?.grabbed) return;
    const dt = Math.min(64, Math.max(1, now - (hold.lastFrame || now - 16)));
    hold.lastFrame = now;
    const targetX = hold.pointerX - hold.x;
    const targetY = hold.pointerY - hold.y;
    const follow = ticketMotion.matches ? 1 - Math.exp(-dt / 34) : 1;
    const prevX = hold.curX;
    hold.curX += (targetX - hold.curX) * follow;
    hold.curY += (targetY - hold.curY) * follow;
    if (Math.abs(targetX - hold.curX) < 0.05) hold.curX = targetX;
    if (Math.abs(targetY - hold.curY) < 0.05) hold.curY = targetY;
    // Lean with horizontal speed; straighten out over the validator slot.
    const speed = (hold.curX - prevX) / dt;
    const lean = hold.near || !ticketMotion.matches ? 0 : Math.max(-9, Math.min(9, speed * 7));
    hold.tilt += (lean - hold.tilt) * (1 - Math.exp(-dt / 90));
    if (Math.abs(hold.tilt) < 0.01) hold.tilt = 0;
    placeGrabbedTicket(hold, hold.curX, hold.curY, hold.tilt);
    hold.frame = requestAnimationFrame(syncGrabbedTicket);
  }

  function release(event) {
    if (!hold) return;
    const activeHold = hold;
    const { ticket, timer, pointerId, grabbed } = activeHold;
    const visualTicket = activeHold.visualTicket || ticket;
    if (hold.frame) cancelAnimationFrame(hold.frame);
    document.body.classList.remove("validator-dragging");
    document.querySelector("#validator-slot")?.classList.remove("is-near");
    document.querySelectorAll(".ticket-validator-near").forEach((card) => card.classList.remove("ticket-validator-near"));
    // Land exactly under the pointer and upright before anything measures the paper.
    if (grabbed) {
      activeHold.curX = activeHold.pointerX - activeHold.x;
      activeHold.curY = activeHold.pointerY - activeHold.y;
      placeGrabbedTicket(activeHold, activeHold.curX, activeHold.curY, 0);
      activeHold.landX = activeHold.curX;
    }
    let filed = false;
    if (grabbed && visualTicket !== ticket && event?.type === "pointerup") {
      filed = !window.dispatchEvent(new CustomEvent("antivergil-ticket-drop", { cancelable:true, detail: {
        paper:visualTicket, finish:() => removeDragLayer(activeHold),
        x: event.clientX, y: event.clientY, code: ticket.dataset.code, section: ticket.dataset.section || "",
        demo: Boolean(activeHold.demo)
      }}));
    }
    if (grabbed) window.dispatchEvent(new CustomEvent("antivergil-ticket-release"));
    hold = null;
    clearTimeout(timer);
    ticket.classList.remove("ticket-press-ready");
    if (!grabbed) return;
    suppressClick = true;
    if (filed) {
      if (ticket.hasPointerCapture(pointerId)) ticket.releasePointerCapture(pointerId);
      return;
    }
    if (visualTicket !== ticket) {
      visualTicket.classList.remove("ticket-loose", "ticket-validator-near");
      visualTicket.style.transition = "translate 760ms cubic-bezier(.22,1,.36,1), rotate 420ms cubic-bezier(.22,1,.36,1)";
      const visualPin = visualTicket.querySelector(".course-pin");
      if (visualPin) visualPin.style.transition = "translate 760ms cubic-bezier(.22,1,.36,1)";
      visualTicket.style.setProperty("--grab-x", "0px");
      visualTicket.style.setProperty("--grab-y", "0px");
      visualTicket.style.setProperty("--pin-offset-x", "0px");
      visualTicket.style.setProperty("--pin-offset-y", "0px");
      returnTicketToBoard(activeHold);
    } else {
      visualTicket.classList.add("ticket-returning");
      visualTicket.classList.remove("ticket-grabbed", "ticket-loose", "ticket-validator-near");
      setTimeout(() => {
        ticket.classList.remove("ticket-returning");
        kickTicket(ticket, Math.max(-22, Math.min(22, (activeHold.landX || 0) * 0.06)) + (activeHold.landX >= 0 ? 8 : -8));
      }, 300);
      ticket.style.removeProperty("--grab-x");
      ticket.style.removeProperty("--grab-y");
      ticket.style.removeProperty("--ticket-swing");
    }
    if (ticket.hasPointerCapture(pointerId)) ticket.releasePointerCapture(pointerId);
  }

  list.addEventListener("pointerdown", event => {
    suppressClick = false;
    if (event.pointerType !== "mouse" || event.button !== 0 || hold || document.querySelector("#course-validator")?.dataset.feeding) return;
    if (event.target.closest("button, a, input, select, [role=button]")) return;
    const ticket = event.target.closest(".course-card");
    if (!ticket || ticket.classList.contains("ticket-returning")) return;
    const pointerId = event.pointerId;
    const board = list.closest(".view");
    hold = {
      ticket,
      board,
      pointerId,
      x: event.clientX,
      y: event.clientY,
      pointerX: event.clientX,
      pointerY: event.clientY,
      boardLeft: board?.getBoundingClientRect().left ?? 0,
      grabbed: false,
      // The Browse intro drives this gesture to show feeding the validator without enrolling.
      demo: Boolean(event.antivergilDemo)
    };
    hold.timer = setTimeout(() => {
      if (hold?.pointerId !== pointerId) return;
      hold.ready = true;
      ticket.classList.add("ticket-press-ready");
    }, 320);
  });

  window.addEventListener("pointermove", event => {
    if (!hold || event.pointerId !== hold.pointerId) return;
    // Some browsers report buttons=0 for captured pointermove events even
    // while the primary pointer is still down. Pointerup/cancel already
    // provide the authoritative end of the gesture, so do not abort here.
    hold.pointerX = event.clientX;
    hold.pointerY = event.clientY;
    const dx = event.clientX - hold.x;
    const dy = event.clientY - hold.y;
    if (!hold.grabbed) {
      const distance = Math.hypot(dx, dy);
      if (!hold.ready && distance < 7) return;
      if (hold.ready && distance < 3) return;
      clearTimeout(hold.timer);
      const bounds = hold.ticket.getBoundingClientRect();
      hold.visualTicket = createDragLayer(hold.ticket, bounds);
      try { hold.ticket.setPointerCapture(event.pointerId); } catch {}
      hold.grabbed = true;
      // Measure once; reading styles on every move forces a style recalculation.
      hold.floats = hold.visualTicket !== hold.ticket;
      hold.scale = hold.floats ? Number.parseFloat(getComputedStyle(list).getPropertyValue("--ticket-scale")) || 1 : 1;
      hold.curX = 0;
      hold.curY = 0;
      hold.tilt = 0;
      hold.pivotX = hold.x - bounds.left;
      hold.pivotY = hold.y - bounds.top;
      hold.ticket.classList.remove("ticket-press-ready");
      hold.visualTicket.classList.add("ticket-grabbed");
      document.body.classList.add("validator-dragging");
      window.dispatchEvent(new CustomEvent("antivergil-ticket-grab"));
    }
    if (!hold.loose && Math.hypot(dx, dy) >= 22) {
      hold.loose = true;
      const tearAngle = Math.atan2(-dy, -dx) * 180 / Math.PI;
      hold.visualTicket.style.setProperty("--tear-direction", tearAngle + "deg");
      hold.visualTicket.classList.add("ticket-loose");
      // The board keeps the pin, with the scrap the rip left under it.
      hold.ticket.style.setProperty("--tear-direction", tearAngle + "deg");
      hold.ticket.classList.add("ticket-torn");
    }
    if (!hold.frame) hold.frame = requestAnimationFrame(syncGrabbedTicket);
    const slot = document.querySelector("#validator-slot");
    if (slot) {
      const bounds = slot.getBoundingClientRect();
      const near = event.clientX >= bounds.left - 70 && event.clientX <= bounds.right + 70
        && event.clientY >= bounds.top - 50 && event.clientY <= bounds.bottom + 50;
      if (near !== Boolean(hold.near)) {
        hold.near = near;
        slot.classList.toggle("is-near", near);
        hold.visualTicket.classList.toggle("ticket-validator-near", near);
      }
    }
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    window.addEventListener(type, event => {
      if (hold?.pointerId === event.pointerId) release(event);
    }, true);
  }
  window.addEventListener("blur", release);
  list.addEventListener("click", event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

document.querySelectorAll("#course-list, #search-results").forEach(enableTicketGrab);

// Scrolling down tucks the nav row away and keeps the search row pinned; scrolling up brings it back.
(() => {
  const bar = document.querySelector(".app-shell .topbar");
  if (!bar) return;
  let last = 0;
  let queued = false;
  const measure = () => {
    const search = bar.querySelector(".topbar-search");
    const visible = search && search.offsetParent && getComputedStyle(search).display !== "none";
    const lift = visible ? search.getBoundingClientRect().top - bar.getBoundingClientRect().top - 6 : 0;
    bar.style.setProperty("--topbar-lift", `${Math.max(0, Math.round(lift))}px`);
    return lift > 0;
  };
  document.addEventListener("scroll", (event) => {
    const scroller = event.target === document ? document.scrollingElement : event.target;
    if (!scroller || (scroller !== document.scrollingElement && !scroller.contains?.(bar))) return;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const y = scroller.scrollTop;
      const delta = y - last;
      if (y < 90) bar.classList.remove("is-tucked");
      else if (delta > 6 && !bar.classList.contains("is-tucked")) { if (measure()) bar.classList.add("is-tucked"); }
      else if (delta < -6) bar.classList.remove("is-tucked");
      last = y;
    });
  }, { capture: true, passive: true });
})();

/* Search page split: the AI overview card stays pinned under the top bar, folds to a default height
   with a toggle, and tells the page frame where the gap between the two cards is so its outline opens there. */
(() => {
  const root = document.documentElement;
  let frame = 0;
  let settleUntil = 0;
  const update = () => {
    frame = 0;
    const overview = document.getElementById("search-ai-overview");
    const bar = document.querySelector(".app-shell .topbar");
    const active = document.body?.dataset.view === "search" && overview && !overview.hidden && overview.offsetParent;
    if (!active) {
      root.classList.remove("has-search-seam");
      return;
    }
    if (bar) {
      root.style.setProperty("--search-topbar-h", `${bar.offsetHeight}px`);
      root.style.setProperty("--search-topbar-lift", "0px");
    }
    let toggle = overview.querySelector(":scope > .search-ai-fold");
    if (!toggle) {
      overview.classList.remove("is-expanded");
      toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "search-ai-fold";
      toggle.addEventListener("click", () => {
        overview.classList.toggle("is-expanded");
        settleUntil = performance.now() + 400;
        queue();
      });
      overview.append(toggle);
    }
    const card = overview.querySelector(".search-ai-overview-card");
    const expanded = overview.classList.contains("is-expanded");
    const clipped = Boolean(card) && !expanded && card.scrollHeight > card.clientHeight + 2;
    overview.classList.toggle("is-clipped", clipped);
    const showToggle = expanded || clipped;
    if (toggle.hidden === showToggle) toggle.hidden = !showToggle;
    const label = expanded ? "Show less" : "Show more";
    if (toggle.textContent !== label) toggle.textContent = label;
    root.style.setProperty("--search-seam-top", `${Math.round(overview.getBoundingClientRect().bottom)}px`);
    root.classList.add("has-search-seam");
    if (performance.now() < settleUntil) queue();
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  const settle = (ms) => { settleUntil = Math.max(settleUntil, performance.now() + ms); queue(); };
  addEventListener("scroll", queue, { capture: true, passive: true });
  addEventListener("resize", queue);
  const start = () => {
    new MutationObserver(() => settle(900)).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "data-view"] });
    const bar = document.querySelector(".app-shell .topbar");
    if (bar) new MutationObserver(() => settle(400)).observe(bar, { attributes: true, attributeFilter: ["class"] });
    queue();
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
