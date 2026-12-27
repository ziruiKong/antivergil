#!/usr/bin/env node
/**
 * 极简静态服务器（零依赖）。在项目目录运行：
 *   node serve.mjs            # 默认 http://localhost:8000
 *   node serve.mjs 9000       # 指定端口
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fetchAllNews, fillMissingImages, newsPayload, pruneNewsItems } from "./netlify/functions/lib/plaza-news.mjs";
import { answer as answerScholar, normaliseRequest as scholarRequest } from "./netlify/functions/lib/scholar-papers.mjs";
import { createPreviewArchive } from "./serve-archive.mjs";
import { handleLocalAi } from "./local-ai.mjs";
import { extractPdfTextFromBase64 } from "./netlify/functions/lib/pdf-text.mjs";
import {
  cleanCourseTitle, cleanInstructor, chosenKind as uploadKind, cleanTerm, finalKind, instructorKey, maxBytesFor,
  plainSyllabusFacts, rankLibrary, storedFacts, uploadPoints, syllabusReward,
  SYLLABUS_POINTS, SYLLABUS_POINTS_PER_ASK, SYLLABUS_POINTS_MAX,
} from "./netlify/functions/lib/syllabus.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2]) || 8000;
const SYNC_INTERVAL_MINUTES = Math.max(1, Number(process.env.DATA_SYNC_INTERVAL_MINUTES) || 60);
const previewDataReports = [];
let previewSemesterPlan = { plan: null, updated: 0 };
const SYNC_INTERVAL_MS = SYNC_INTERVAL_MINUTES * 60_000;
const SYNC_ENABLED = process.env.DATA_SYNC_ENABLED !== "0";
const STATUS_FILE = path.join(__dirname, "data", "sync-status.json");
let syncRunning = false;
let syncTimer = null;
let nextSyncAt = null;
const culpaCache = new Map();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

function readSyncStatus() {
  try {
    return JSON.parse(fs.readFileSync(STATUS_FILE, "utf8"));
  } catch (_) {
    return { status: "pending", term: "2027-Spring", intervalMinutes: SYNC_INTERVAL_MINUTES };
  }
}

function scheduleSync(delayMs) {
  if (!SYNC_ENABLED) return;
  clearTimeout(syncTimer);
  nextSyncAt = new Date(Date.now() + delayMs).toISOString();
  syncTimer = setTimeout(runSync, delayMs);
}

function runSync() {
  if (syncRunning) return;
  syncRunning = true;
  console.log(`[data-sync] starting (${SYNC_INTERVAL_MINUTES} minute schedule)`);
  const child = spawn(process.execPath, [path.join(__dirname, "sync-data.mjs")], {
    cwd: __dirname,
    env: {
      ...process.env,
      DATA_SYNC_INTERVAL_MINUTES: String(SYNC_INTERVAL_MINUTES),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => process.stdout.write(`[data-sync] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[data-sync] ${chunk}`));
  child.on("error", (error) => {
    console.error(`[data-sync] could not start: ${error.message}`);
  });
  child.on("exit", (code) => {
    syncRunning = false;
    console.log(`[data-sync] finished with code ${code}`);
    scheduleSync(SYNC_INTERVAL_MS);
  });
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "columbia-course-planner/1.0",
    },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function getCulpaCourse(code) {
  const normalized = String(code || "").trim().toUpperCase();
  const cached = culpaCache.get(normalized);
  if (cached && Date.now() - cached.createdAt < 6 * 60 * 60 * 1000) return cached.value;

  const searchUrl = `https://culpa.info/api/course/search?queryString=${encodeURIComponent(normalized)}&maxResults=10`;
  const results = await fetchJson(searchUrl);
  const match = results.find((item) =>
    String(item.course_header?.course_code || "").toUpperCase() === normalized);
  if (!match) {
    const value = { ok: false, code: normalized, reviews: [], reviewCount: 0 };
    culpaCache.set(normalized, { createdAt: Date.now(), value });
    return value;
  }

  const courseId = match.course_header.course_id;
  const [card, reviews] = await Promise.all([
    fetchJson(`https://culpa.info/api/course_page/card/${courseId}`),
    fetchJson(`https://culpa.info/api/review/course/${courseId}?page=1&sort_key=recent`),
  ]);
  const value = {
    ok: true,
    code: match.course_header.course_code,
    courseId,
    courseName: match.course_header.course_name,
    reviewCount: card.course_summary?.num_reviews ?? reviews.number_of_reviews ?? 0,
    averageRating: card.course_summary?.avg_rating ?? null,
    reviews: (reviews.reviews || []).slice(0, 5).map((review) => ({
      id: review.review_id,
      rating: review.rating,
      content: review.content,
      workload: review.workload,
      date: review.submission_date,
      professor: [review.professor_header?.first_name, review.professor_header?.last_name].filter(Boolean).join(" "),
      agreeCount: review.agree_count,
      disagreeCount: review.disagree_count,
    })),
  };
  culpaCache.set(normalized, { createdAt: Date.now(), value });
  return value;
}

// ---------------------------------------------------------------------------
// Local preview backend. The test account a localhost sign-in creates has no real session,
// so schedule-cloud.js sends it here instead. State lives in .preview-state.tmp (gitignored).
// It mirrors the shapes of netlify/functions/schedule.mjs and billing.mjs closely enough for
// the points kiosk and member cards to be exercised end to end.
const PREVIEW_STATE_FILE = path.join(__dirname, ".preview-state.tmp");
const previewArchive = createPreviewArchive(__dirname);
const PREVIEW_PACKS = [
  { id: "quick", label: "Quick", points: 50, amountCents: 100, currency: "usd" },
  { id: "starter", label: "Starter", points: 300, amountCents: 500, currency: "usd" },
  { id: "plus", label: "Plus", points: 800, amountCents: 1000, currency: "usd" },
  { id: "member", label: "Supporter", points: 2000, amountCents: 2000, currency: "usd", recurring: true, note: "2,000 points every month" },
];
const CARD_TIERS = ["classic", "platinum", "black"];
const PLATINUM_PEAK_POINTS = 1000;
const CARD_PRICES = { platinum: 1500, black: 5000 };

function freshPreviewState() {
  return { permanent: 0, membership: 0, peak: 0, member: null, cards: {}, events: [], schedules: {} };
}

function readPreviewState() {
  try { return { ...freshPreviewState(), ...JSON.parse(fs.readFileSync(PREVIEW_STATE_FILE, "utf8")) }; }
  catch (_) { return freshPreviewState(); }
}

function writePreviewState(state) {
  state.peak = Math.max(state.peak, state.permanent);
  fs.writeFileSync(PREVIEW_STATE_FILE, JSON.stringify(state, null, 2));
}

function previewMember(state) {
  if (state.member && Date.parse(state.member.currentPeriodEnd) <= Date.now()) {
    state.member = null;
    state.membership = 0;
  }
  return Boolean(state.member);
}

function previewEvent(state, delta, reason) {
  state.events.unshift({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), delta, reason, course: null, createdAt: new Date().toISOString() });
  state.events = state.events.slice(0, 200);
}

function previewCardNumber() {
  const digits = Array.from({ length: 7 }, () => Math.floor(Math.random() * 10)).join("");
  return `9${digits.slice(0, 3)} ${digits.slice(3, 7)}`;
}

function previewCardState(state) {
  const member = previewMember(state);
  const trial = member && state.member?.source === "promo";
  const earned = { classic: true, platinum: state.peak >= PLATINUM_PEAK_POINTS, black: member };
  const available = CARD_TIERS.filter((tier) => earned[tier] || state.cards[tier]?.purchased);
  const eligibleTier = available[available.length - 1];
  const held = available.filter((tier) => state.cards[tier]);
  const chosen = held.filter((tier) => state.cards[tier].selectedAt)
    .sort((a, b) => new Date(state.cards[b].selectedAt) - new Date(state.cards[a].selectedAt))[0];
  const activeTier = chosen || held[held.length - 1] || null;
  return {
    member,
    trial,
    canBuy: !trial,
    peakPermanentPoints: state.peak,
    platinumThreshold: PLATINUM_PEAK_POINTS,
    prices: CARD_PRICES,
    available,
    eligibleTier,
    activeTier,
    needsClaim: !state.cards[eligibleTier],
    cards: state.cards,
  };
}

function previewPoints(state) {
  previewMember(state);
  const earned = state.events.filter((event) => event.delta > 0 && !/^points_/.test(event.reason));
  return {
    points: state.permanent + state.membership,
    permanentPoints: state.permanent,
    membershipPoints: state.membership,
    lifetimePoints: earned.reduce((sum, event) => sum + event.delta, 0),
    eventCount: state.events.length,
    spentPoints: state.events.filter((event) => event.delta < 0).reduce((sum, event) => sum - event.delta, 0),
    dailyPlazaPoints: 0,
    dailyPlazaCap: 5,
    restriction: null,
    events: state.events,
    leaderboard: [],
    membershipStartedAt: state.memberSince || null,
    subscription: state.member,
  };
}

function startPreviewMembership(state) {
  const now = new Date();
  state.member = {
    provider: "stripe",
    packId: "member",
    status: "active",
    pointsPerCycle: 2000,
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: new Date(now.getTime() + 30 * 86400_000).toISOString(),
    cancelAtPeriodEnd: false,
    source: "stripe",
  };
  state.memberSince ||= now.toISOString();
  state.membership = 2000;
  previewEvent(state, 2000, "points_subscription");
}

function endPreviewMembership(state) {
  if (!state.member) return;
  if (state.membership) previewEvent(state, -state.membership, "membership_points_expired");
  state.member = null;
  state.membership = 0;
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 4_600_000) break;
  }
  try { return raw ? JSON.parse(raw) : {}; } catch (_) { return {}; }
}

// A one-page PDF with a line of text, so preview downloads open as real files.
function previewSamplePdf(text) {
  const stream = `BT /F1 18 Tf 72 720 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const at = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1").toString("base64");
}

// Sample syllabi so the preview library has something to browse. Placeholder instructors only.
const PREVIEW_SYLLABI = [
  { course: "COMS W4111", courseTitle: "Introduction to Databases", term: "2026-Fall",
    facts: { summary: "Relational design, SQL, query processing and transactions, with a two-part project.",
      grading: [{ item: "Project (2 parts)", weight: 30 }, { item: "Midterm", weight: 25 }, { item: "Final exam", weight: 35 }, { item: "Homework", weight: 10 }],
      exams: [{ name: "Midterm", date: "2026-10-21", when: "Oct 21, in class" }, { name: "Final exam", date: "2026-12-16", when: "Dec 16" }],
      hoursPerWeek: 9, workload: "Weekly readings plus a homework every two weeks; the project peaks in November.",
      textbooks: ["Database System Concepts, Silberschatz, Korth & Sudarshan"] } },
  { course: "COMS W3134", courseTitle: "Data Structures in Java", term: "2026-Fall",
    facts: { summary: "Lists, trees, hashing, graphs and sorting, implemented in Java.",
      grading: [{ item: "Programming assignments", weight: 40 }, { item: "Midterm", weight: 25 }, { item: "Final exam", weight: 35 }],
      exams: [{ name: "Midterm", date: "", when: "Week 8" }, { name: "Final exam", date: "", when: "Finals week" }],
      hoursPerWeek: 10, workload: "Five programming assignments, about one every two weeks.", textbooks: ["Data Structures and Algorithm Analysis in Java, Weiss"] } },
  { course: "ECON UN1105", courseTitle: "Principles of Economics", term: "2026-Spring",
    facts: { summary: "Supply and demand, market structure, macroeconomic aggregates and policy.",
      grading: [{ item: "Problem sets", weight: 15 }, { item: "Recitation", weight: 5 }, { item: "Midterm 1", weight: 20 }, { item: "Midterm 2", weight: 20 }, { item: "Final exam", weight: 40 }],
      exams: [{ name: "Midterm 1", date: "2026-02-24", when: "Feb 24" }, { name: "Midterm 2", date: "2026-04-02", when: "Apr 2" }],
      hoursPerWeek: 6, workload: "Weekly problem sets and a recitation.", textbooks: ["Principles of Economics, Mankiw"] } },
  { course: "STAT UN1201", courseTitle: "Calc-Based Intro to Statistics", term: "2026-Fall",
    facts: { summary: "Probability, sampling distributions, estimation and hypothesis testing with calculus.",
      grading: [{ item: "Homework", weight: 20 }, { item: "Midterm", weight: 35 }, { item: "Final exam", weight: 45 }],
      exams: [{ name: "Midterm", date: "", when: "Week 7" }], hoursPerWeek: 7, workload: "", textbooks: [] } },
];

function seedPreviewLibrary(state) {
  if (state.librarySeeded === 4) return;
  if (state.librarySeeded) for (const files of Object.values(state.courseFiles || {})) {
    for (let i = files.length - 1; i >= 0; i -= 1) if (files[i].id.startsWith("syl-") || files[i].id === "old-qmss-gr5070") files.splice(i, 1);
  }
  state.courseFiles ||= {};
  for (const item of PREVIEW_SYLLABI) {
    const files = state.courseFiles[item.course] ||= [];
    files.push({
      id: `syl-${item.course.replace(/\W+/g, "-").toLowerCase()}`,
      name: `${item.course} syllabus (preview sample).pdf`,
      content: previewSamplePdf(`${item.course} syllabus - local preview sample`),
      own: false, kind: "syllabus", term: item.term, instructor: "Sample Instructor",
      courseTitle: item.courseTitle, facts: item.facts, pageCount: 6, byteSize: 182000,
      text: `${item.facts.summary} ${item.facts.grading.map((row) => row.item).join(" ")} ${item.facts.textbooks.join(" ")}`,
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    });
  }
  // A file shared before the library existed: never read, the way old uploads arrive in production.
  (state.courseFiles["QMSS GR5070"] ||= []).push({
    id: "old-qmss-gr5070", name: "QMSS GR5070 Fall26.pdf", own: false, kind: "file", unread: true,
    content: previewSamplePdf("QMSS GR5070 Syllabus Fall 2026 Midterm exam 30% Final project 50% Participation 20%"),
    createdAt: new Date(Date.now() - 86400000 * 20).toISOString(),
  });
  state.librarySeeded = 4;
}

const previewFileView = ({ content, text, ...file }) => ({ kind: "file", term: null, instructor: null, facts: null, pageCount: null, byteSize: null, ...file, unread: file.unread === true });

// Syllabus requests from other students, for the preview's Most wanted page. Sample counts only.
const PREVIEW_ASKS = {
  "PSYC UN1001": { requests: 9, days: 12 }, "MATH UN1101": { requests: 7, days: 9 }, "ECON UN3211": { requests: 5, days: 6 },
  "COMS W4701": { requests: 4, days: 4 }, "BIOL UN2005": { requests: 3, days: 3 }, "CHEM UN1403": { requests: 2, days: 2 },
  "PHYS UN1401": { requests: 1, days: 0 },
};
function previewWanted(state, all) {
  const mine = state.syllabusRequests || {};
  const courses = new Set([...Object.keys(PREVIEW_ASKS), ...Object.keys(mine)]);
  return [...courses]
    .filter((course) => !all.some((file) => file.course === course && file.kind === "syllabus"))
    .map((course) => {
      const others = PREVIEW_ASKS[course]?.requests || 0;
      const first = new Date(Date.now() - 86400000 * (PREVIEW_ASKS[course]?.days ?? 0) - 3600000).toISOString();
      return { course, requests: others + (mine[course] ? 1 : 0), mine: Boolean(mine[course]), firstAsked: first, lastAsked: mine[course] || first, reward: syllabusReward(others) };
    })
    .sort((a, b) => b.requests - a.requests || a.course.localeCompare(b.course));
}

// The syllabus library for the preview account, searched in memory the way Postgres ranks it.
function previewFileLibrary(send, state, params) {
  seedPreviewLibrary(state);
  const all = Object.entries(state.courseFiles || {}).flatMap(([course, files]) => files.map((file) => ({ kind: "file", ...file, course })));
  if (params.has("wanted")) {
    return send({ wanted: previewWanted(state, all), rule: { base: SYLLABUS_POINTS, perAsk: SYLLABUS_POINTS_PER_ASK, max: SYLLABUS_POINTS_MAX } });
  }
  const kind = String(params.get("kind") || "syllabus");
  const ranked = rankLibrary(all, { q: params.get("q") || "", dept: params.get("dept") || "", term: params.get("term") || "", kind });
  const offset = Math.max(0, Number(params.get("offset")) || 0);
  const q = String(params.get("q") || "").trim().toLowerCase();
  const results = ranked.slice(offset, offset + 30).map((file) => {
    const view = previewFileView(file);
    if (q && file.text) {
      const at = file.text.toLowerCase().indexOf(q.split(/\s+/)[0]);
      const from = at > 50 ? file.text.lastIndexOf(" ", at - 50) + 1 : 0;
      if (at >= 0) view.snippet = `${file.text.slice(from, at)}<<${file.text.slice(at, at + q.split(/\s+/)[0].length)}>>${file.text.slice(at + q.split(/\s+/)[0].length, at + 120)}`;
    }
    return view;
  });
  const kinds = {};
  for (const file of all) {
    kinds[file.kind] ||= { files: 0, courses: new Set() };
    kinds[file.kind].files += 1;
    kinds[file.kind].courses.add(file.course);
  }
  const deptCounts = {};
  for (const file of all) if (kind === "all" || file.kind === kind) deptCounts[file.course.split(" ")[0]] = (deptCounts[file.course.split(" ")[0]] || 0) + 1;
  const requests = state.syllabusRequests || {};
  writePreviewState(state);
  return send({
    results,
    hasMore: ranked.length > offset + 30,
    offset,
    ...(offset === 0 ? { facets: {
      kinds: Object.fromEntries(Object.entries(kinds).map(([key, value]) => [key, { files: value.files, courses: value.courses.size }])),
      terms: [...new Set(all.map((file) => file.term).filter(Boolean))].sort().reverse(),
      depts: Object.entries(deptCounts).sort((a, b) => b[1] - a[1]).map(([dept, files]) => ({ dept, files })),
      wanted: previewWanted(state, all).slice(0, 5).map(({ course, requests, reward }) => ({ course, requests, reward })),
      myRequests: Object.keys(requests),
      unread: all.filter((file) => file.unread).slice(0, 12).map((file) => ({ id: file.id, course: file.course })),
    } } : {}),
  });
}

// Course Materials and Reviews for the preview account. Every course starts with one sample
// file from "another student"; uploads, downloads, removals and reviews then work end to end.
// Uploads are read with the same plain-text reading production falls back to (no AI here).
async function previewCourseCommunity(req, send, state, params, body) {
  const code = String(params.get("reviews") || "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, 40);
  if (!code) return send({ error: "Choose a course." }, 400);
  seedPreviewLibrary(state);
  state.courseFiles ||= {};
  state.courseReviews ||= {};
  state.syllabusRequests ||= {};
  const total = () => state.permanent + state.membership;
  if (params.has("files")) {
    const files = state.courseFiles[code] ||= [];
    if (!files.some((file) => file.id.startsWith("sample-"))) files.push({
      id: `sample-${code.replace(/\W+/g, "-").toLowerCase()}`,
      name: `${code} study guide (preview sample).pdf`,
      content: previewSamplePdf(`${code} study guide - local preview sample`),
      own: false, kind: "study_guide",
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    });
    const id = params.get("file");
    const listing = () => ({
      files: [...files].sort((a, b) => (b.kind === "syllabus") - (a.kind === "syllabus") || String(b.term || "").localeCompare(String(a.term || "")) || String(b.createdAt).localeCompare(String(a.createdAt))).map(previewFileView),
      points: total(),
      syllabusRequested: Boolean(state.syllabusRequests[code]),
      syllabusRequests: (state.syllabusRequests[code] ? 1 : 0) + (PREVIEW_ASKS[code]?.requests || 0),
      syllabusReward: syllabusReward(PREVIEW_ASKS[code]?.requests || 0),
    });
    if (req.method === "GET" && id) {
      const file = files.find((item) => item.id === id);
      if (!file) return send({ error: "That file is no longer available." }, 404);
      writePreviewState(state);
      return send({ name: file.name, content: file.content });
    }
    if (req.method === "GET") {
      writePreviewState(state);
      return send(listing());
    }
    // Old files are read on first sight. Production asks the AI; here the plain-text reading stands in.
    if (req.method === "PUT" && body.action === "read-file") {
      const file = files.find((item) => item.id === String(body.fileId || ""));
      if (!file) return send({ error: "File unavailable." }, 404);
      if (file.unread) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const extracted = await extractPdfTextFromBase64(file.content).catch(() => ({ text: "", pageCount: null }));
        const facts = { ...plainSyllabusFacts(extracted.text), kind: /syllabus/i.test(`${file.name} ${extracted.text}`) ? "syllabus" : "file", hoursPerWeek: 8, hoursEstimated: true };
        const kind = file.kind === "file" ? finalKind("auto", facts) : file.kind;
        Object.assign(file, {
          unread: false, kind, term: file.term || facts.term || null, instructor: file.instructor || facts.instructor || null,
          courseTitle: file.courseTitle || cleanCourseTitle(body.courseTitle) || null, facts: storedFacts(kind, facts),
          pageCount: extracted.pageCount || null, byteSize: Buffer.byteLength(file.content, "base64"), text: extracted.text.slice(0, 20000),
        });
        writePreviewState(state);
      }
      return send({ file: previewFileView(file) });
    }
    if (req.method === "PUT" && body.action === "syllabus-request") {
      if (body.on === false) delete state.syllabusRequests[code];
      else state.syllabusRequests[code] = new Date().toISOString();
      writePreviewState(state);
      const { syllabusRequested, syllabusRequests, syllabusReward: reward } = listing();
      return send({ syllabusRequested, syllabusRequests, syllabusReward: reward });
    }
    if (req.method === "PUT") {
      const name = String(body.name || "").replace(/[\\/\x00-\x1f]/g, "-").slice(0, 150);
      const content = String(body.content || "");
      const bytes = Buffer.from(content, "base64");
      const chosen = uploadKind(body.kind);
      const limit = maxBytesFor(chosen);
      if (!/\.pdf$/i.test(name) || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return send({ error: "Only PDF files can be shared." }, 400);
      if (bytes.length > limit) return send({ error: `Choose a PDF up to ${limit / 1048576} MB.` }, 413);
      if (files.filter((file) => file.own).length >= 5) return send({ error: "Remove a file before adding another. Limit: 5 PDFs per course." }, 409);
      let extracted;
      try { extracted = await extractPdfTextFromBase64(content); }
      catch (error) { return send({ error: error.message || "The PDF text could not be read.", code: "FILE_UNREADABLE" }, 422); }
      const facts = { ...plainSyllabusFacts(extracted.text), isSyllabus: undefined };
      const kind = finalKind(chosen, facts);
      const term = cleanTerm(body.term) || facts.term || null;
      const instructor = cleanInstructor(body.instructor) || facts.instructor || null;
      const duplicate = kind === "syllabus" && files.some((file) => file.kind === "syllabus" && (file.term || null) === term && instructorKey(file.instructor) === instructorKey(instructor));
      const asks = kind === "syllabus" && !duplicate ? PREVIEW_ASKS[code]?.requests || 0 : 0;
      const points = uploadPoints(kind, duplicate, asks);
      const file = {
        id: `own-${Date.now().toString(36)}`, name, content, own: true, kind, term, instructor,
        courseTitle: cleanCourseTitle(body.courseTitle) || null, facts: storedFacts(kind, facts),
        pageCount: extracted.pageCount || null, byteSize: bytes.length, text: extracted.text.slice(0, 20000),
        createdAt: new Date().toISOString(), awarded: points,
      };
      files.unshift(file);
      if (points) { state.permanent += points; previewEvent(state, points, kind === "syllabus" ? "syllabus_upload" : "course_file_upload"); }
      const notified = kind === "syllabus" && state.syllabusRequests[code] ? 0 : 0;
      if (kind === "syllabus") delete state.syllabusRequests[code];
      writePreviewState(state);
      return send({ ok: true, id: file.id, kind, term, instructor, facts: file.facts, duplicate, awarded: points, asks, notified, points: total() });
    }
    if (req.method === "DELETE") {
      const index = files.findIndex((item) => item.id === id && item.own);
      if (index < 0) return send({ error: "You can only remove files you shared." }, 404);
      const [removed] = files.splice(index, 1);
      const sameDay = new Date(removed.createdAt).toDateString() === new Date().toDateString();
      const reversed = sameDay ? Math.min(state.permanent, Number(removed.awarded ?? 1)) : 0;
      if (reversed) { state.permanent -= reversed; previewEvent(state, -reversed, "course_file_removed"); }
      writePreviewState(state);
      return send({ ok: true, reversed, points: total() });
    }
    return send({ error: "Method not allowed." }, 405);
  }
  const reviews = state.courseReviews[code] ||= { own: null };
  if (req.method === "PUT") {
    const text = String(body.body || "").trim().slice(0, 1000);
    if (!text) return send({ error: "Write a comment first." }, 400);
    const rating = Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5 ? body.rating : null;
    reviews.own = { body: text, rating, createdAt: new Date().toISOString() };
  } else if (req.method === "DELETE") {
    reviews.own = null;
  }
  writePreviewState(state);
  return send({ own: reviews.own, comments: [] });
}

const LOCAL_AI_SESSION_FILE = path.join(__dirname, ".local-ai-session");
const OFFICIAL_AI_URL = "https://antivergil-schedule.netlify.app/api/ai";
// Same value as ANTIVERGIL_AI_DEV_KEY in Netlify: makes the test account's Official AI free and unlimited.
const LOCAL_AI_DEV_KEY_FILE = path.join(__dirname, ".local-ai-dev-key");

function localAiDevKey() {
  try { return fs.readFileSync(LOCAL_AI_DEV_KEY_FILE, "utf8").trim(); } catch { return ""; }
}

function localAiToken() {
  let raw = "";
  try { raw = fs.readFileSync(LOCAL_AI_SESSION_FILE, "utf8").trim(); } catch { return ""; }
  if (raw.startsWith("{")) {
    try { raw = String(JSON.parse(raw).token || ""); } catch { return ""; }
  }
  return /^[\w-]{43}$/.test(raw) ? raw : "";
}

async function forwardOfficialAi(req, res) {
  const token = localAiToken();
  if (!token) {
    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error: "Local preview: AI needs a session token." }));
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const target = new URL(OFFICIAL_AI_URL);
  target.search = new URL(req.url, "http://localhost").search;
  const upstream = await fetch(target, {
    method: req.method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(localAiDevKey() ? { "X-Antivergil-Dev-Key": localAiDevKey() } : {}),
      ...(req.headers["content-type"] ? { "Content-Type": req.headers["content-type"] } : {}),
    },
    body: ["GET", "HEAD"].includes(req.method) ? undefined : body,
    signal: AbortSignal.timeout(90_000),
  });
  res.writeHead(upstream.status, {
    "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(Buffer.from(await upstream.arrayBuffer()));
}

const previewAlerts = { watches: [], email: true, push: new Map(), feed: [] };
// The public half of .local-vapid-keys (node vapid-keys.mjs), so the preview can subscribe like the live site.
function previewVapidPublicKey() {
  try { return fs.readFileSync(new URL("./.local-vapid-keys", import.meta.url), "utf8").match(/^VAPID_PUBLIC_KEY=(\S+)$/m)?.[1] || null; }
  catch { return null; }
}

async function handlePreviewApi(req, res, urlPath) {
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  };
  const host = String(req.headers.host || "").split(":")[0];
  if (!["localhost", "127.0.0.1"].includes(host)) return send({ error: "Preview API is local only." }, 403);
  const params = new URL(req.url, "http://localhost").searchParams;
  const body = ["POST", "PUT"].includes(req.method) ? await readJsonBody(req) : {};
  const state = readPreviewState();

  if (urlPath === "/api/preview/billing") {
    if (req.method === "GET") return send({ configured: true, packs: PREVIEW_PACKS });
    if (body.action === "portal") {
      if (!state.member) return send({ error: "No active membership was found." }, 404);
      endPreviewMembership(state);
      writePreviewState(state);
      return send({ url: "/points/add/" });
    }
    const pack = PREVIEW_PACKS.find((item) => item.id === String(body.packId || ""));
    if (!pack) return send({ error: "Choose a valid points package." }, 400);
    if (pack.recurring) {
      if (state.member) return send({ error: "Your membership is already active." }, 409);
      startPreviewMembership(state);
    } else {
      state.permanent += pack.points;
      previewEvent(state, pack.points, "points_purchase");
    }
    writePreviewState(state);
    return send({ url: "/points/?checkout=success&session_id=preview" });
  }

  // Seat alerts (netlify/functions/lib/course-alerts.mjs), kept in memory for this run.
  if (params.has("alerts")) {
    const alerts = previewAlerts;
    if (req.method === "GET" && params.has("feed")) {
      const since = Number(params.get("since")) || 0;
      return send({ alerts: alerts.feed.filter((item) => item.id > since) });
    }
    if (req.method === "GET") {
      return send({ watches: alerts.watches, ready: false, email: alerts.email, pushKey: previewVapidPublicKey(), pushEndpoints: [...alerts.push.keys()] });
    }
    if (req.method !== "PUT") return send({ error: "Method not allowed." }, 405);
    if (body.channel === "email") { alerts.email = Boolean(body.enabled); return send({ email: alerts.email }); }
    if (body.channel === "push") {
      if (body.enabled === false) { alerts.push.delete(String(body.endpoint || "")); return send({ push: false }); }
      const { validPushEndpoint } = await import("./netlify/functions/lib/web-push.mjs");
      const endpoint = String(body.subscription?.endpoint || "");
      if (!validPushEndpoint(endpoint) || !body.subscription?.keys?.p256dh) return send({ error: "This browser sent an invalid push subscription." }, 400);
      alerts.push.set(endpoint, { label: String(body.label || "") });
      return send({ push: true });
    }
    const term = String(body.term || "");
    const callNumber = String(body.callNumber || "");
    if (!/^\d{4}-(Spring|Summer|Fall)$/.test(term) || !/^\d{4,6}$/.test(callNumber) || typeof body.enabled !== "boolean") return send({ error: "Invalid section." }, 400);
    alerts.watches = alerts.watches.filter((watch) => !(watch.term === term && watch.callNumber === callNumber));
    if (body.enabled) {
      alerts.watches.push({ term, callNumber });
      // A sample delivery, so the extension feed has something to show in the preview.
      alerts.feed.push({ id: alerts.feed.length + 1, title: `Seats reopened · call ${callNumber}`, body: "Preview alert · 39/40 → 38/40", url: "https://antivergil.cc/", tag: `seat-${term}-${callNumber}`, term, callNumber, at: new Date().toISOString() });
    }
    return send({ enabled: body.enabled, ready: false });
  }

  const action = params.get("preview");
  if (action) {
    if (req.method !== "POST") return send({ error: "Method not allowed." }, 405);
    if (action === "earn") { state.permanent += 250; previewEvent(state, 250, "preview_bonus"); }
    else if (action === "spend") {
      const amount = Math.min(250, state.permanent + state.membership);
      const fromMembership = Math.min(amount, state.membership);
      state.membership -= fromMembership;
      state.permanent -= amount - fromMembership;
      if (amount) previewEvent(state, -amount, "ai_message");
    }
    else if (action === "member-on") { if (!state.member) startPreviewMembership(state); }
    else if (action === "trial-on") {
      if (!state.member) {
        const now = new Date();
        state.member = {
          provider: "promo", packId: "member-promo-7-day", status: "active", pointsPerCycle: 0,
          currentPeriodStart: now.toISOString(),
          currentPeriodEnd: new Date(now.getTime() + 7 * 86400_000).toISOString(),
          cancelAtPeriodEnd: true, source: "promo",
        };
        state.memberSince ||= now.toISOString();
      }
    }
    else if (action === "member-off") endPreviewMembership(state);
    else if (action === "reset") Object.assign(state, freshPreviewState());
    else return send({ error: "Unknown preview action." }, 400);
    writePreviewState(state);
    return send({ points: previewPoints(state), card: previewCardState(state) });
  }

  // Google Calendar access needs a real Google sign-in, which the preview account does not have.
  if (params.has("gcal")) return send({ connected: false });

  if (params.has("card")) {
    if (req.method === "POST") {
      const tier = String(body.tier || "");
      if (!CARD_TIERS.includes(tier)) return send({ error: "Choose a valid card." }, 400);
      if (body.use) {
        const current = previewCardState(state);
        if (!state.cards[tier] || !current.available.includes(tier)) return send({ error: "You can only use a card you hold.", ...current }, 403);
        state.cards[tier].selectedAt = new Date().toISOString();
        writePreviewState(state);
        return send(previewCardState(state));
      }
      if (body.buy) {
        const price = CARD_PRICES[tier];
        if (!price) return send({ error: "This card cannot be bought." }, 400);
        if (previewCardState(state).trial) return send({ error: "Trial members can try the Black card, but buying cards with points needs a full membership.", ...previewCardState(state) }, 403);
        if (state.cards[tier]) return send({ error: "You already have this card.", ...previewCardState(state) }, 409);
        if (state.permanent + state.membership < price) return send({ error: `You need ${price.toLocaleString("en-US")} points to buy this card.`, ...previewCardState(state) }, 402);
        const fromMembership = Math.min(price, state.membership);
        state.membership -= fromMembership;
        state.permanent -= price - fromMembership;
        previewEvent(state, -price, "member_card_purchase");
        state.cards[tier] = { number: previewCardNumber(), claimedAt: new Date().toISOString(), purchased: true, selectedAt: new Date().toISOString() };
        writePreviewState(state);
        return send(previewCardState(state));
      }
      if (!previewCardState(state).available.includes(tier)) return send({ error: "This card is not unlocked yet." }, 403);
      state.cards[tier] ||= { number: previewCardNumber(), claimedAt: new Date().toISOString(), selectedAt: new Date().toISOString() };
    }
    const card = previewCardState(state);
    writePreviewState(state);
    return send(card);
  }

  if (params.has("points")) {
    const points = previewPoints(state);
    writePreviewState(state);
    return send(points);
  }

  if ([...params.keys()].length === 0) {
    if (req.method === "GET") {
      return send({ schedules: Object.entries(state.schedules).map(([term, row]) => ({ term, ...row })), calendar: null });
    }
    if (req.method === "PUT" && body.term) {
      const row = { sections: Array.isArray(body.sections) ? body.sections : [], revision: (Number(body.revision) || 0) + 1 };
      if (body.term !== "_calendar") state.schedules[body.term] = row;
      writePreviewState(state);
      return send({ term: body.term, ...row });
    }
  }
  if (params.has("reviews")) return previewCourseCommunity(req, send, state, params, body);
  if (params.has("library")) return previewFileLibrary(send, state, params);
  if (params.has("name") && req.method === "GET") return send({ name: null });
  if (params.has("profile") && req.method === "GET") return send({ profile: state.profile || null, updatedAt: state.profileUpdatedAt || null });
  if (params.has("profile") && req.method === "PUT") {
    // Local preview keeps the study profile in its state file, like the cloud profile row.
    const next = body.profile && typeof body.profile === "object" ? body.profile : null;
    if (!next && !body.avatarUrl) return send({ error: "Complete your study profile first." }, 400);
    state.profile = { ...(state.profile || {}), ...(next || {}), ...(body.avatarUrl && !(body.onlyIfMissing && state.profile?.avatarUrl) ? { avatarUrl: body.avatarUrl } : {}) };
    state.profileUpdatedAt = new Date().toISOString();
    writePreviewState(state);
    return send({ profile: state.profile });
  }
  return send({ error: "This feature is not available in the local preview." }, 501);
}

const localScholarRows = new Map();
const localScholarStore = {
  get: async (key) => localScholarRows.get(key) || null,
  put: async (key, row) => { localScholarRows.set(key, row); },
  touch: async () => {},
};

// Local stand-in for netlify/functions/news.mjs: same sources and pruning, kept in memory.
const localNews = { items: new Map(), refreshedAt: null, refreshing: null };
async function localNewsStore() {
  const stale = !localNews.refreshedAt || Date.now() - Date.parse(localNews.refreshedAt) > 30 * 60_000;
  if (stale && !localNews.refreshing) {
    localNews.refreshing = fetchAllNews().then(async ({ items }) => {
      // Same as the database refresh: keep known pictures, look up new stories' pages first.
      for (const item of items) if (!item.image && localNews.items.get(item.id)?.image) item.image = localNews.items.get(item.id).image;
      await fillMissingImages(items, { later: (item) => localNews.items.has(item.id) });
      const now = new Date().toISOString();
      for (const item of items) {
        const known = localNews.items.get(item.id);
        localNews.items.set(item.id, { ...item, firstSeenAt: known?.firstSeenAt || now, publishedAt: item.publishedAt || known?.publishedAt || null });
      }
      localNews.items = new Map(pruneNewsItems([...localNews.items.values()]).map((item) => [item.id, item]));
      localNews.refreshedAt = now;
    }).finally(() => { localNews.refreshing = null; });
  }
  if (!localNews.refreshedAt) await localNews.refreshing;
  const items = [...localNews.items.values()].sort((a, b) =>
    Date.parse(b.publishedAt || b.firstSeenAt) - Date.parse(a.publishedAt || a.firstSeenAt));
  return newsPayload({ items, refreshedAt: localNews.refreshedAt });
}

const server = http.createServer(async (req, res) => {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const cleanPath = urlPath.replace(/\/+$/, "") || "/";
  if (cleanPath === "/home" || cleanPath === "/lobby") urlPath = "/home.html";
  else if (cleanPath === "/about") urlPath = "/about.html";
  else if (cleanPath === "/about/careers" || cleanPath === "/careers") urlPath = "/careers.html";
  else if (cleanPath === "/devlog") urlPath = "/devlog.html";
  else if (cleanPath === "/login") urlPath = "/login.html";
  else if (cleanPath === "/membership") urlPath = "/membership.html";
  else if (cleanPath === "/privacy") urlPath = "/privacy-policy.html";
  else if (cleanPath === "/guidelines") urlPath = "/guidelines.html";
  else if (cleanPath === "/contact") urlPath = "/contact.html";
  else if (cleanPath === "/features") urlPath = "/features.html";
  else if (cleanPath === "/guide") urlPath = "/guide.html";
  else if (cleanPath === "/onboarding") urlPath = "/profile.html";
  else if (cleanPath === "/extension-link") urlPath = "/extension-link.html";
  else if (cleanPath === "/extension") urlPath = "/extension.html";
  else if (cleanPath === "/browse-preview") urlPath = "/browse-preview.html";
  else if (cleanPath === "/skills") urlPath = "/skills.html";
  else if (cleanPath === "/academic") urlPath = "/academic.html";
  else if (cleanPath === "/posts") urlPath = "/posts.html";
  else if (cleanPath === "/today") urlPath = "/today.html";
  else if (cleanPath === "/reports") urlPath = "/reports.html";
  // Course permalinks (/course/coms-w3107/?term=…) are client routes, like on the live site.
  else if (/^\/course\/[^/.]+$/.test(cleanPath)) urlPath = "/index.html";
  // The Lab and each of its tabs (/lab/, /lab/campus/, …).
  else if (/^\/lab(\/[a-z-]+)?$/.test(cleanPath)) urlPath = "/index.html";
  // Scholar Publish: a paper's permanent link (/p/2612.0417) and the submission page.
  else if (/^\/(p\/\d{4}\.\d{4,5}|scholar\/archive\/new)$/.test(cleanPath)) urlPath = "/index.html";
  else if (new Set([
    "/board",
    "/browse",
    "/rankings",
    "/ranking",
    "/enrollment",
    "/analysis",
    "/planner",
    "/calendar",
    "/scholar",
    "/scholar/stacks",
    "/scholar/resources",
    "/scholar/library",
    "/scholar/journals",
    "/scholar/archive",
    "/syllabi",
    "/plan",
    "/map",
    "/history",
    "/account",
    "/profile",
    "/points",
    "/points/add",
    "/me",
    "/community",
    "/plaza",
    "/plaza/tag",
    "/search",
    "/instructor",
    "/department",
  ]).has(cleanPath)) urlPath = "/index.html";
  if (urlPath === "/api/papers") {
    try { previewArchive.publicApi(req, res); }
    catch (error) { res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify({ error: error.message })); }
    return;
  }
  if (urlPath === "/api/preview/schedule" && new URL(req.url, "http://localhost").searchParams.has("archive")) {
    try { await previewArchive.signedApi(req, res); }
    catch (error) { res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify({ error: error.message })); }
    return;
  }
  // Local stand-in for netlify/functions/semester-plan.mjs: one plan, kept in memory for this run.
  if (urlPath === "/api/preview/semester-plan") {
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
    if (req.method === "GET") return send(200, previewSemesterPlan);
    if (req.method !== "PUT") return send(405, { error: "Method not allowed" });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, { error: "Invalid JSON." }); }
    const { cleanSemesterPlan } = await import("./netlify/functions/semester-plan.mjs");
    const plan = cleanSemesterPlan(body?.plan);
    if (!plan || !Number.isSafeInteger(body?.updated)) return send(400, { error: "Invalid semester plan." });
    if (body.updated > previewSemesterPlan.updated) previewSemesterPlan = { plan, updated: body.updated };
    return send(200, previewSemesterPlan);
  }
  // Local stand-in for netlify/functions/data-reports.mjs: reports stay in memory for this run.
  if (urlPath === "/api/preview/data-reports") {
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
    const params = new URL(req.url, "http://localhost").searchParams;
    // The preview user is an admin here, so the review page (/reports/) can be tried locally.
    if (req.method === "GET" && params.has("review")) {
      const status = params.get("status") || "open";
      const q = String(params.get("q") || "").toUpperCase().replace(/\s+/g, "");
      const rows = previewDataReports.filter((report) => (status === "all" || report.status === status)
        && (!params.get("field") || report.field === params.get("field"))
        && (!params.get("term") || report.term === params.get("term"))
        && (!q || String(report.code).replace(/\s+/g, "").includes(q)))
        .map((report) => ({ ...report, reporters: previewDataReports.filter((other) => other.term === report.term && other.code === report.code && (other.callNumber || "") === (report.callNumber || "") && other.field === report.field).length }));
      const counts = {};
      for (const report of previewDataReports) counts[report.status] = (counts[report.status] || 0) + 1;
      return send(200, { reports: rows.slice().reverse(), counts });
    }
    if (req.method === "PATCH") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const { cleanReviewPatch } = await import("./netlify/functions/data-reports.mjs");
      const patch = cleanReviewPatch(JSON.parse(raw || "{}"));
      if (!patch) return send(400, { error: "Choose reports and a status." });
      const updated = previewDataReports.filter((report) => patch.ids.includes(report.id));
      for (const report of updated) {
        report.status = patch.status;
        if (patch.note) report.reviewNote = patch.note;
        report.reviewedAt = new Date().toISOString();
        report.resolvedAt = ["fixed", "dismissed"].includes(patch.status) ? report.resolvedAt || report.reviewedAt : null;
      }
      return send(200, { updated: updated.map(({ id, status }) => ({ id, status })) });
    }
    if (req.method === "GET") return send(200, { reports: previewDataReports.slice().reverse(), admin: true });
    if (req.method !== "POST") return send(405, { error: "Method not allowed" });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, { error: "Invalid JSON." }); }
    if (!body?.code || !body?.field) return send(400, { error: "Choose what looks wrong." });
    const report = { id: previewDataReports.length + 1, ...body, status: "open", createdAt: new Date().toISOString() };
    previewDataReports.push(report);
    console.log(`[data-report] ${report.term} ${report.code} ${report.callNumber || ""} · ${report.field}: ${report.note || ""}`);
    return send(201, { ok: true, id: report.id });
  }
  if (urlPath === "/api/preview/schedule" || urlPath === "/api/preview/billing") {
    try { await handlePreviewApi(req, res, urlPath); }
    catch (error) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
  // The assistant: Claude, Codex or DeepSeek on this computer (local-ai.mjs).
  if (await handleLocalAi(req, res)) return;
  // For evals/run-ai-evals.mjs only (the page no longer uses it): forward to the real /api/ai, signed with the developer's own
  // antivergil.cc session token kept in .local-ai-session (git-ignored, never sent to the page).
  if (urlPath === "/api/preview/ai") {
    try { await forwardOfficialAi(req, res); }
    catch (error) {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "AI could not be reached from the local preview." }));
    }
    return;
  }
  // Local stand-in for netlify/functions/scholar-papers.mjs: same fetching and fallbacks, stored in memory.
  if (urlPath === "/api/scholar-papers") {
    const params = new URL(req.url, "http://localhost").searchParams;
    const request = scholarRequest(params.get("kind"), params.get("q"));
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
    if (!request) return send(400, { error: "Unknown request." });
    try {
      const row = await answerScholar(localScholarStore, request);
      return send(200, request.kind === "sources"
        ? { ...row.payload, source: row.source, fetchedAt: row.fetchedAt, stale: row.stale }
        : { list: row.payload, source: row.source, fetchedAt: row.fetchedAt, stale: row.stale });
    } catch (error) {
      return send(503, { error: "The paper index is unavailable right now.", limit: Boolean(error?.limit) });
    }
  }
  if (urlPath === "/api/news") {
    try {
      const payload = await localNewsStore();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(payload));
    } catch (error) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "News is unavailable right now." }));
    }
    return;
  }
  if (urlPath === "/api/culpa-course") {
    const requestUrl = new URL(req.url, "http://localhost");
    const code = requestUrl.searchParams.get("code") || "";
    try {
      const payload = await getCulpaCourse(code);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(payload));
    } catch (_) {
      res.writeHead(502, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ ok: false, error: "CULPA is temporarily unavailable." }));
    }
    return;
  }
  if (urlPath === "/api/data-status") {
    const payload = {
      ...readSyncStatus(),
      intervalMinutes: SYNC_INTERVAL_MINUTES,
      nextSyncAt: nextSyncAt || readSyncStatus().nextSyncAt || null,
      syncRunning,
      serverTime: new Date().toISOString(),
    };
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(payload));
    return;
  }
  const filePath = path.join(__dirname, urlPath);
  // 防目录穿越
  const rel = path.relative(__dirname, filePath);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    // Opt-in for browser checks: PREVIEW_LOCAL_USER=1 signs every page in as a local test
    // account (the same kind a localhost email sign-in creates) before the page's own scripts run.
    if (ext === ".html" && process.env.PREVIEW_LOCAL_USER === "1") {
      const user = JSON.stringify({ name: "Preview Student", email: "preview.student@columbia.edu", picture: null, provider: "local" });
      const profile = JSON.stringify({ version: 1, email: "preview.student@columbia.edu", stage: "undergraduate", school: "columbia-college", major: "Computer Science", interests: ["Computer Science"], workload: "exploratory", startYear: 2025, graduationYear: 2029, avatarUrl: "/assets/favicon.png", updatedAt: new Date().toISOString() });
      const script = `<script>try{if(!localStorage.getItem("cu-auth-user"))localStorage.setItem("cu-auth-user",${JSON.stringify(user)});var k="antivergil-profile-v1:preview.student@columbia.edu";if(!localStorage.getItem(k))localStorage.setItem(k,${JSON.stringify(profile)})}catch(e){}</script>`;
      data = Buffer.from(String(data).replace(/<head([^>]*)>/i, (tag) => tag + script));
    }
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": [".html", ".js", ".json"].includes(ext) ? "no-cache" : "public, max-age=3600",
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`Columbia Course Planner 已启动：http://localhost:${PORT}`);
  console.log(`数据同步：每 ${SYNC_INTERVAL_MINUTES} 分钟一次`);
  console.log("按 Ctrl+C 停止。");
  scheduleSync(2_000);
});
