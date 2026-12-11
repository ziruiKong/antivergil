import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";

// The Planner's semester plan, synced per account so it survives a reload and opens in any browser.
// GET returns the saved plan; PUT { plan, updated } stores it unless the server already has a newer copy.
export const config = { path: "/api/semester-plan" };

export const MAX_SEMESTERS = 12;
const MAX_COURSES_PER_SEMESTER = 16;
const CODE = /^[A-Z]{2,5} ?[A-Z]{0,2}\d{3,5}[A-Z]?$/;

function cleanCode(value) {
  const code = String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 24);
  return CODE.test(code) ? code : "";
}

// Returns a normalized plan, or null when the shape is not a semester plan at all.
export function cleanSemesterPlan(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!Array.isArray(value.semesters) || !value.semesters.length || value.semesters.length > MAX_SEMESTERS) return null;
  const seen = new Set();
  const semesters = value.semesters.map((semester) => {
    if (!Array.isArray(semester)) return [];
    const codes = [];
    for (const item of semester) {
      const code = cleanCode(item);
      if (!code || seen.has(code)) continue; // a course sits in one semester only
      seen.add(code);
      codes.push(code);
      if (codes.length === MAX_COURSES_PER_SEMESTER) break;
    }
    return codes;
  });
  const target = Number.isInteger(value.target) && value.target >= 0 && value.target < semesters.length ? value.target : 0;
  const programId = typeof value.programId === "string" && /^[\w-]{1,80}$/.test(value.programId) ? value.programId : "";
  const startTerm = typeof value.startTerm === "string" && /^20\d{2}-(Spring|Fall)$/.test(value.startTerm) ? value.startTerm : "";
  return { version: 1, semesters, target, ...(programId ? { programId } : {}), ...(startTerm ? { startTerm } : {}) };
}

const validTime = (t) => Number.isSafeInteger(t) && t > 1500000000000 && t < Date.now() + 86400000;

export default async function semesterPlan(request) {
  const origin = request.headers.get("origin") || "";
  const allowed = origin === "https://antivergil.cc" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": allowed ? origin : "https://antivergil.cc",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    Vary: "Origin",
  };
  const send = (body, status = 200) => Response.json(body, { headers, status });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (!["GET", "PUT"].includes(request.method)) return send({ error: "Method not allowed" }, 405);

  const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!token) return send({ error: "Sign in to sync your semester plan." }, 401);
  try {
    const { sql } = getDatabase();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [user] = await sql`SELECT google_subject AS subject FROM course_schedule_sessions
      WHERE token_hash = ${tokenHash} AND expires_at > now()`;
    if (!user) return send({ error: "Your session expired. Sign in again." }, 401);

    const current = async () => {
      const [row] = await sql`SELECT plan, updated FROM semester_plans WHERE subject = ${user.subject}`;
      return row ? { plan: row.plan, updated: Number(row.updated) } : { plan: null, updated: 0 };
    };
    if (request.method === "GET") return send(await current());

    const raw = await request.text();
    if (raw.length > 20000) return send({ error: "Semester plan is too large." }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return send({ error: "Invalid JSON." }, 400); }
    const plan = cleanSemesterPlan(body?.plan);
    if (!plan || !validTime(body?.updated)) return send({ error: "Invalid semester plan." }, 400);
    // Newer edits win; a stale tab gets the newer copy back instead of overwriting it.
    await sql`INSERT INTO semester_plans (subject, plan, updated)
      VALUES (${user.subject}, ${JSON.stringify(plan)}::jsonb, ${body.updated})
      ON CONFLICT (subject) DO UPDATE SET plan = excluded.plan, updated = excluded.updated, changed_at = now()
      WHERE semester_plans.updated < excluded.updated`;
    return send(await current());
  } catch (error) {
    console.error("Semester plan sync failed", error?.code || error?.name);
    return send({ error: "Semester plan sync is temporarily unavailable." }, 503);
  }
}
