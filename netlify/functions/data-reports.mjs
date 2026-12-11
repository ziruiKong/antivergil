import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";
import { isAdminSubject } from "./lib/admins.mjs";

// Signed-in students report course data that looks wrong (seats, times, rooms…).
// Reports are stored for review; nothing here changes the published catalog.
const FIELDS = new Set(["seats", "time", "location", "instructor", "prerequisites", "description", "restrictions", "other"]);
const DAILY_LIMIT = 20;
const STATUSES = new Set(["open", "confirmed", "fixed", "dismissed"]);

/** One report as the review page sees it. `reporters` counts students who flagged the same thing. */
export function reviewRow(row) {
  return {
    id: Number(row.id),
    term: row.term,
    code: row.course_code,
    callNumber: row.call_number || "",
    field: row.field,
    note: row.note,
    shown: row.shown && typeof row.shown === "object" ? row.shown : {},
    dataThrough: row.data_through || null,
    status: row.status,
    reviewNote: row.review_note || "",
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at || null,
    reporters: Number(row.reporters) || 1,
  };
}

/** Validates a status change from the review page. */
export function cleanReviewPatch(body) {
  const ids = [...new Set((Array.isArray(body?.ids) ? body.ids : [body?.id]).map(Number))]
    .filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 100);
  const status = String(body?.status || "");
  if (!ids.length || !STATUSES.has(status)) return null;
  return { ids, status, note: clean(body?.note, 500) };
}

function clean(value, max) {
  return String(value ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function shownSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const snapshot = {};
  for (const key of ["enrolled", "capacity"]) {
    const number = Number(value[key]);
    if (Number.isFinite(number) && number >= 0 && number < 100000) snapshot[key] = Math.round(number);
  }
  for (const key of ["meets", "location", "instructor", "title"]) {
    const text = clean(value[key], 200);
    if (text) snapshot[key] = text;
  }
  return snapshot;
}

export const config = { path: "/api/data-reports" };

export default async function dataReports(request) {
  const origin = request.headers.get("origin") || "";
  const allowed = origin === "https://antivergil.cc" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": allowed ? origin : "https://antivergil.cc",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    Vary: "Origin",
  };
  const send = (body, status = 200) => Response.json(body, { headers, status });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (!["GET", "POST", "PATCH"].includes(request.method)) return send({ error: "Method not allowed" }, 405);

  const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!token) return send({ error: "Sign in to report a data problem." }, 401);
  const { sql } = getDatabase();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [user] = await sql`SELECT google_subject AS subject FROM course_schedule_sessions WHERE token_hash = ${tokenHash} AND expires_at > now()`;
  if (!user) return send({ error: "Your session expired. Sign in again." }, 401);

  const params = new URL(request.url).searchParams;
  const admin = isAdminSubject(user.subject);

  // Review queue (admins only): every student's reports, grouped counts for the tabs.
  if (request.method === "GET" && params.has("review")) {
    if (!admin) return send({ error: "Only site admins can review reports." }, 403);
    const status = params.get("status") || "open";
    const statusFilter = STATUSES.has(status) ? status : null; // anything else = all
    const term = /^\d{4}-(Spring|Summer|Fall|Winter)$/.test(params.get("term") || "") ? params.get("term") : null;
    const field = FIELDS.has(params.get("field") || "") ? params.get("field") : null;
    const code = clean(params.get("q"), 24).toUpperCase() || null;
    const rows = await sql`
      SELECT r.id, r.term, r.course_code, r.call_number, r.field, r.note, r.shown, r.data_through, r.status,
        r.review_note, r.reviewed_at, r.created_at, r.resolved_at,
        count(*) OVER (PARTITION BY r.term, r.course_code, coalesce(r.call_number, ''), r.field) AS reporters
      FROM course_data_reports r
      WHERE (${statusFilter}::text IS NULL OR r.status = ${statusFilter})
        AND (${term}::text IS NULL OR r.term = ${term})
        AND (${field}::text IS NULL OR r.field = ${field})
        AND (${code}::text IS NULL OR replace(r.course_code, ' ', '') LIKE '%' || replace(${code}, ' ', '') || '%')
      ORDER BY r.created_at DESC LIMIT 300`;
    const counts = await sql`SELECT status, count(*)::int AS count FROM course_data_reports GROUP BY status`;
    return send({
      reports: rows.map(reviewRow),
      counts: Object.fromEntries(counts.map((row) => [row.status, row.count])),
    });
  }

  if (request.method === "PATCH") {
    if (!admin) return send({ error: "Only site admins can review reports." }, 403);
    const patch = cleanReviewPatch(await request.json().catch(() => null));
    if (!patch) return send({ error: "Choose reports and a status." }, 400);
    const resolved = patch.status === "fixed" || patch.status === "dismissed";
    const rows = await sql`
      UPDATE course_data_reports SET status = ${patch.status},
        review_note = CASE WHEN ${patch.note} = '' THEN review_note ELSE ${patch.note} END,
        reviewed_by = ${user.subject}, reviewed_at = now(),
        resolved_at = CASE WHEN ${resolved} THEN coalesce(resolved_at, now()) ELSE NULL END
      WHERE id = ANY(${patch.ids}::bigint[])
      RETURNING id, status, review_note, reviewed_at, resolved_at`;
    return send({ updated: rows.map((row) => ({ id: Number(row.id), status: row.status, reviewNote: row.review_note, reviewedAt: row.reviewed_at, resolvedAt: row.resolved_at })) });
  }

  if (request.method === "GET") {
    const rows = await sql`
      SELECT id, term, course_code, call_number, field, note, status, review_note, created_at, resolved_at
      FROM course_data_reports WHERE subject = ${user.subject}
      ORDER BY created_at DESC LIMIT 50`;
    return send({
      reports: rows.map((row) => ({
        id: Number(row.id),
        term: row.term,
        code: row.course_code,
        callNumber: row.call_number,
        field: row.field,
        note: row.note,
        status: row.status,
        reviewNote: row.review_note || "",
        createdAt: row.created_at,
        resolvedAt: row.resolved_at,
      })),
      admin,
    });
  }

  const raw = await request.text();
  if (raw.length > 6000) return send({ error: "Report is too long." }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return send({ error: "Invalid JSON." }, 400); }

  const term = clean(body?.term, 24);
  const code = clean(body?.code, 24).toUpperCase();
  const callNumber = clean(body?.callNumber, 12);
  const field = clean(body?.field, 24);
  const note = clean(body?.note, 1000);
  const dataThrough = clean(body?.dataThrough, 32) || null;
  if (!/^\d{4}-(Spring|Summer|Fall|Winter)$/.test(term)) return send({ error: "Unknown term." }, 400);
  if (!/^[A-Z]{2,5} ?[A-Z]{0,2}\d{3,5}[A-Z]?$/.test(code)) return send({ error: "Unknown course code." }, 400);
  if (callNumber && !/^\d{4,6}$/.test(callNumber)) return send({ error: "Unknown call number." }, 400);
  if (!FIELDS.has(field)) return send({ error: "Choose what looks wrong." }, 400);
  if (field === "other" && note.length < 4) return send({ error: "Describe what looks wrong." }, 400);

  const [{ count }] = await sql`
    SELECT count(*)::int AS count FROM course_data_reports
    WHERE subject = ${user.subject} AND created_at > now() - interval '1 day'`;
  if (count >= DAILY_LIMIT) return send({ error: "Daily report limit reached. Thank you for the help." }, 429);

  const [duplicate] = await sql`
    SELECT id FROM course_data_reports
    WHERE subject = ${user.subject} AND term = ${term} AND course_code = ${code}
      AND coalesce(call_number, '') = ${callNumber} AND field = ${field} AND status = 'open'
      AND created_at > now() - interval '1 day'
    LIMIT 1`;
  if (duplicate) return send({ ok: true, id: Number(duplicate.id), duplicate: true });

  const [row] = await sql`
    INSERT INTO course_data_reports (subject, term, course_code, call_number, field, note, shown, data_through)
    VALUES (${user.subject}, ${term}, ${code}, ${callNumber || null}, ${field}, ${note},
      ${JSON.stringify(shownSnapshot(body?.shown))}::jsonb, ${dataThrough})
    RETURNING id`;
  return send({ ok: true, id: Number(row.id) }, 201);
}
