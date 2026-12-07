import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";

// Plan boards, synced per account so the same plans open in any browser.
// Each plan is one row; the copy with the newer `updated` time wins, and a deleted
// plan leaves a row with no board so other browsers drop it too.
export const config = { path: "/api/plans" };

const MAX_PLANS = 80;
const MAX_PLAN_BYTES = 240000;
const MAX_BODY_BYTES = 2000000;
const idPattern = /^[\w-]{1,64}$/;

const validTime = (t) => Number.isSafeInteger(t) && t > 1500000000000 && t < Date.now() + 86400000;
function validBoard(board, id) {
  return board && typeof board === "object" && !Array.isArray(board)
    && board.id === id
    && typeof board.name === "string" && board.name.length <= 200
    && Array.isArray(board.nodes) && board.nodes.length <= 400
    && Array.isArray(board.edges) && board.edges.length <= 1200
    && (board.sections == null || (Array.isArray(board.sections) && board.sections.length <= 200));
}

export default async function plans(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  const allowedOrigin = origin && [requestOrigin, "https://antivergil.cc"].includes(origin);
  const headers = { "Cache-Control": "no-store", Vary: "Origin" };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
  }
  const send = (data, status = 200) => Response.json(data, { status, headers });
  if (origin && !allowedOrigin) return send({ error: "Origin not allowed." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

  const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!token) return send({ error: "Sign in to sync plans." }, 401);
  try {
    const { sql } = getDatabase();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [session] = await sql`SELECT google_subject AS subject FROM course_schedule_sessions
      WHERE token_hash = ${tokenHash} AND expires_at > now()`;
    if (!session) return send({ error: "Your session expired. Sign in again." }, 401);
    const subject = session.subject;
    await sql`CREATE TABLE IF NOT EXISTS plan_boards (
      subject text NOT NULL,
      id text NOT NULL,
      board jsonb,
      updated bigint NOT NULL,
      changed timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (subject, id))`;

    const list = async () => {
      const rows = await sql`SELECT id, board, updated FROM plan_boards WHERE subject = ${subject} ORDER BY updated DESC`;
      return rows.map((row) => ({ id: row.id, board: row.board, updated: Number(row.updated), deleted: !row.board }));
    };
    if (request.method === "GET") return send({ plans: await list() });
    if (request.method !== "POST") return send({ error: "Method not allowed." }, 405);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return send({ error: "Too much to sync at once." }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return send({ error: "Invalid JSON." }, 400); }
    const upserts = Array.isArray(body?.upserts) ? body.upserts : [];
    const deletes = Array.isArray(body?.deletes) ? body.deletes : [];
    if (upserts.length > MAX_PLANS || deletes.length > MAX_PLANS * 4) return send({ error: "Too many plans." }, 400);
    for (const item of upserts) {
      if (!idPattern.test(item?.id || "") || !validTime(item.updated) || !validBoard(item.board, item.id)) return send({ error: "Invalid plan." }, 400);
      if (JSON.stringify(item.board).length > MAX_PLAN_BYTES) return send({ error: `“${String(item.board.name).slice(0, 40)}” is too large to sync.` }, 413);
    }
    for (const item of deletes) {
      if (!idPattern.test(item?.id || "") || !validTime(item.updated)) return send({ error: "Invalid deletion." }, 400);
    }
    const [{ count }] = await sql`SELECT count(*)::int AS count FROM plan_boards WHERE subject = ${subject} AND board IS NOT NULL`;
    if (count + upserts.length > MAX_PLANS * 2) return send({ error: `You can sync up to ${MAX_PLANS} plans.` }, 400);

    // Newer edits win; an older copy arriving late never overwrites a newer one.
    for (const item of upserts) {
      await sql`INSERT INTO plan_boards (subject, id, board, updated)
        VALUES (${subject}, ${item.id}, ${JSON.stringify(item.board)}::jsonb, ${item.updated})
        ON CONFLICT (subject, id) DO UPDATE SET board = excluded.board, updated = excluded.updated, changed = now()
        WHERE plan_boards.updated < excluded.updated`;
    }
    for (const item of deletes) {
      await sql`INSERT INTO plan_boards (subject, id, board, updated)
        VALUES (${subject}, ${item.id}, NULL, ${item.updated})
        ON CONFLICT (subject, id) DO UPDATE SET board = NULL, updated = excluded.updated, changed = now()
        WHERE plan_boards.updated <= excluded.updated`;
    }
    return send({ plans: await list() });
  } catch (error) {
    console.error("Plan sync failed", error?.code || error?.name);
    return send({ error: "Plan sync is temporarily unavailable." }, 503);
  }
}
