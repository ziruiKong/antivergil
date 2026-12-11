import { randomUUID } from "node:crypto";
import { reviewUploadedFile } from "./course-comments.mjs";
import { extractPdfTextFromBase64 } from "./pdf-text.mjs";

// Scholar Publish: students post papers as PDFs. Each work gets a permanent id (YYMM.NNNN, like
// arXiv), keeps every version, and collects signed comments. Writes go through /api/schedule?archive
// (signed in); reads are public at /api/papers (netlify/functions/papers.mjs).
// The pure helpers here are shared with the local preview server (serve.mjs).

export const KINDS = { preprint: "Preprint", paper: "Paper", thesis: "Thesis", working: "Working paper", project: "Course project" };
export const LICENCES = ["CC BY 4.0", "CC BY-SA 4.0", "CC BY-NC 4.0", "CC0 1.0", "All rights reserved"];
export const MAX_PDF_BYTES = 4_194_304;
const DAILY_SUBMISSIONS = 10;
const DAILY_COMMENTS = 60;

export function cleanText(value, max, { lines = false } = {}) {
  if (typeof value !== "string") return "";
  let text = value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  text = lines ? text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : text.replace(/\s+/g, " ");
  return text.trim().slice(0, max);
}

const cleanList = (value, max, each, test = () => true) => (Array.isArray(value) ? value : [])
  .map((item) => cleanText(item, each)).filter((item) => item && test(item))
  .filter((item, index, all) => all.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index)
  .slice(0, max);

// Metadata from the submission form. `partial` lets an edit leave fields out.
export function cleanMeta(body, { partial = false } = {}) {
  const meta = {};
  const has = (key) => !partial || body?.[key] !== undefined;
  if (has("title")) {
    meta.title = cleanText(body?.title, 300);
    if (meta.title.length < 3) return { error: "Add a title." };
  }
  if (has("authors")) {
    meta.authors = cleanList(body?.authors, 30, 120, (name) => name.length >= 2);
    if (!meta.authors.length) return { error: "List at least one author." };
  }
  if (has("abstract")) {
    meta.abstract = cleanText(body?.abstract, 5000, { lines: true });
    if (meta.abstract.length < 40) return { error: "Write an abstract of at least a couple of sentences." };
  }
  if (has("kind")) {
    meta.kind = String(body?.kind || "");
    if (!KINDS[meta.kind]) return { error: "Choose what kind of work this is." };
  }
  if (has("field")) {
    meta.field = String(body?.field || "");
    meta.fieldName = cleanText(body?.fieldName, 80);
    if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(meta.field) || !meta.fieldName) return { error: "Choose a field." };
  }
  if (has("keywords")) meta.keywords = cleanList(body?.keywords, 8, 40);
  if (has("courses")) meta.courses = cleanList(body?.courses, 6, 24, (code) => /^[A-Z0-9]{2,10} [A-Z0-9]{2,12}$/.test(code));
  if (has("licence")) {
    meta.licence = String(body?.licence || "CC BY 4.0");
    if (!LICENCES.includes(meta.licence)) return { error: "Choose a licence." };
  }
  if (has("aiDisclosure")) meta.aiDisclosure = cleanText(body?.aiDisclosure, 600, { lines: true });
  return { meta };
}

export function cleanPdf(body) {
  const name = cleanText(body?.fileName, 150);
  const content = body?.content;
  if (!name || /[\\/]/.test(name) || typeof content !== "string" || !content
    || content.length > Math.ceil(MAX_PDF_BYTES / 3) * 4 || !/^[a-z0-9+/]+={0,2}$/i.test(content)) {
    return { error: "Choose a PDF up to 4 MB." };
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length > MAX_PDF_BYTES || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return { error: "That file doesn't look like a valid PDF." };
  }
  return { pdf: { name: /\.pdf$/i.test(name) ? name : `${name}.pdf`, content, size: bytes.length } };
}

export const countWords = (text) => (String(text || "").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

// The next free id for this month: 2612.0001, 2612.0002, …
export function paperIdPrefix(date = new Date()) {
  return `${String(date.getUTCFullYear() % 100).padStart(2, "0")}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
export const paperId = (prefix, n) => `${prefix}.${String(n).padStart(4, "0")}`;
export const validPaperId = (id) => /^\d{4}\.\d{4,5}$/.test(String(id || ""));

export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts.at(-1)[0] : "")).toUpperCase() || "?";
}

function liftLabel(value) {
  return new Date(value).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Read the text of the PDF (word and page counts), then run the official AI safety review.
async function checkPdf(request, pdf) {
  let text;
  try {
    text = await extractPdfTextFromBase64(pdf.content);
  } catch (error) {
    return { error: error?.message || "The PDF text could not be read.", status: 422 };
  }
  try {
    await reviewUploadedFile(request, { name: pdf.name, content: pdf.content, mimeType: "application/pdf", label: "Scholar submission" });
  } catch (error) {
    return {
      error: error?.message || "The official file safety review failed. Nothing was posted.",
      code: error?.code || "FILE_REVIEW_UNAVAILABLE",
      restriction: error?.restriction || undefined,
      status: Number(error?.status) || 502,
    };
  }
  return { words: countWords(text.text), pages: text.pageCount };
}

// Rows come back as stored (w.*); this gives them the API's names.
export function shapeWork(w) {
  return {
    id: w.id, kind: w.kind, field: w.field, fieldName: w.field_name, title: w.title, authors: w.authors || [],
    abstract: w.abstract, keywords: w.keywords || [], courses: w.courses || [], licence: w.licence,
    aiDisclosure: w.ai_disclosure || "", version: w.current_version, createdAt: w.created_at, updatedAt: w.updated_at,
    withdrawnAt: w.withdrawn_at || null, withdrawnReason: w.withdrawn_reason || null,
    ...(w.comment_count !== undefined ? { commentCount: Number(w.comment_count) || 0 } : {}),
  };
}

// Public reads: the list (search and filters), one work with its history and comments, or a PDF.
export async function archivePublic(sql, params) {
  const pdfId = params.get("pdf");
  if (pdfId) {
    if (!validPaperId(pdfId)) return null;
    const version = Number(params.get("v")) || null;
    const [file] = await sql`SELECT v.file_name AS name, v.content, v.version
      FROM scholar_work_versions v JOIN scholar_works w ON w.id = v.work_id
      WHERE v.work_id = ${pdfId} AND v.version = COALESCE(${version}::int, w.current_version)`;
    return file ? { file } : null;
  }
  const id = params.get("id");
  if (id) {
    if (!validPaperId(id)) return null;
    const [row] = await sql`SELECT w.*, owner.display_name AS posted_by
      FROM scholar_works w JOIN campus_people owner ON owner.subject = w.subject WHERE w.id = ${id}`;
    if (!row) return null;
    const work = { ...shapeWork(row), postedBy: row.posted_by || "Student" };
    const versions = await sql`SELECT version, note, words, pages, file_name AS "fileName", size, created_at AS "createdAt"
      FROM scholar_work_versions WHERE work_id = ${id} ORDER BY version DESC`;
    const comments = await sql`SELECT c.id::text AS id, c.version, c.page, c.x, c.y, c.quote, c.body, c.created_at AS "createdAt",
        COALESCE(NULLIF(p.display_name, ''), 'Student') AS name, (c.subject = w.subject) AS "isAuthor"
      FROM scholar_work_comments c
      JOIN scholar_works w ON w.id = c.work_id
      JOIN campus_people p ON p.subject = c.subject
      WHERE c.work_id = ${id} ORDER BY c.created_at`;
    return { work: { ...work, versions, comments: comments.map((c) => ({ ...c, initials: initialsOf(c.name) })) } };
  }
  const rows = (await sql`SELECT w.*,
      (SELECT count(*)::int FROM scholar_work_comments c WHERE c.work_id = w.id) AS comment_count
    FROM scholar_works w
    WHERE w.withdrawn_at IS NULL
    ORDER BY w.updated_at DESC LIMIT 400`).map(shapeWork);
  return listWorks(rows, params);
}

// Search and filter live works (newest first); shared with the local preview server.
export function listWorks(rows, params) {
  const words = cleanText(params.get("q"), 160).split(" ").filter(Boolean).slice(0, 8);
  const field = String(params.get("field") || "");
  const kind = String(params.get("kind") || "");
  const course = cleanText(params.get("course"), 24).toUpperCase();

  const haystack = (w) => [w.title, w.abstract, w.fieldName, KINDS[w.kind], ...(w.authors || []), ...(w.keywords || []), ...(w.courses || []), w.id].join(" ").toLowerCase();
  const matched = rows.filter((w) => words.every((word) => haystack(w).includes(word.toLowerCase()))
    && (!course || (w.courses || []).some((code) => code.replace(/\s+/g, "") === course.replace(/\s+/g, ""))));
  const facet = (key) => matched.reduce((acc, w) => { acc[w[key]] = (acc[w[key]] || 0) + 1; return acc; }, {});
  const fields = matched.reduce((acc, w) => { acc[w.field] ||= { id: w.field, name: w.fieldName, count: 0 }; acc[w.field].count += 1; return acc; }, {});
  const list = matched.filter((w) => (!field || w.field === field) && (!kind || w.kind === kind));
  return {
    list: list.slice(0, 100).map((w) => ({ ...w, abstract: w.abstract.length > 420 ? `${w.abstract.slice(0, 420)}…` : w.abstract })),
    total: list.length,
    facets: { kinds: facet("kind"), fields: Object.values(fields).sort((a, b) => b.count - a.count) },
  };
}

// Signed-in reads and writes: /api/schedule?archive (GET = my works; PUT with an action).
export async function scholarArchive(request, send, sql, subject) {
  if (request.method === "GET") {
    const works = (await sql`SELECT w.* FROM scholar_works w WHERE w.subject = ${subject} ORDER BY w.updated_at DESC`).map(shapeWork);
    const comments = await sql`SELECT id::text AS id FROM scholar_work_comments WHERE subject = ${subject}`;
    return send({ works, myComments: comments.map((c) => c.id) });
  }
  if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length")) > 6_000_000) return send({ error: "That PDF is too large. The limit is 4 MB." }, 413);
  const body = await request.json().catch(() => ({}));
  const action = String(body?.action || "");

  const [restriction] = await sql`SELECT uploads_muted_until AS "uploadsMutedUntil", community_muted_until AS "communityMutedUntil", reason
    FROM campus_account_restrictions
    WHERE subject = ${subject} AND (community_muted_until > now() OR (${["submit", "version"].includes(action)} AND uploads_muted_until > now()))`;
  if (restriction && action !== "uncomment") {
    const until = [restriction.uploadsMutedUntil, restriction.communityMutedUntil].filter((v) => v && new Date(v) > new Date()).sort().at(-1);
    return send({ error: `Posting is paused until ${liftLabel(until)}.`, code: "COMMUNITY_MUTED", restriction }, 423);
  }

  const ownWork = async (id) => {
    if (!validPaperId(id)) return null;
    const [work] = await sql`SELECT id, current_version AS version, withdrawn_at AS "withdrawnAt" FROM scholar_works WHERE id = ${id} AND subject = ${subject}`;
    return work || null;
  };

  if (action === "submit") {
    if (body?.agree !== true) return send({ error: "Confirm the work follows the community guidelines." }, 400);
    const { meta, error } = cleanMeta(body);
    if (error) return send({ error }, 400);
    const { pdf, error: pdfError } = cleanPdf(body);
    if (pdfError) return send({ error: pdfError }, 400);
    const [usage] = await sql`SELECT count(*)::int AS count FROM scholar_work_versions v JOIN scholar_works w ON w.id = v.work_id
      WHERE w.subject = ${subject} AND v.created_at > now() - interval '1 day'`;
    if (Number(usage?.count) >= DAILY_SUBMISSIONS) return send({ error: `You can post up to ${DAILY_SUBMISSIONS} versions a day. Try again tomorrow.` }, 429);
    const checked = await checkPdf(request, pdf);
    if (checked.error) return send({ error: checked.error, code: checked.code, restriction: checked.restriction }, checked.status);
    const prefix = paperIdPrefix();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [{ next }] = await sql`SELECT COALESCE(max(split_part(id, '.', 2)::int), 0) + 1 + ${attempt}::int AS next
        FROM scholar_works WHERE id LIKE ${`${prefix}.%`}`;
      const id = paperId(prefix, next);
      try {
        const [work] = await sql`INSERT INTO scholar_works (id, subject, kind, field, field_name, title, authors, abstract,
            keywords, courses, licence, ai_disclosure)
          SELECT ${id}, subject, ${meta.kind}, ${meta.field}, ${meta.fieldName}, ${meta.title}, ${JSON.stringify(meta.authors)}::jsonb,
            ${meta.abstract}, ${JSON.stringify(meta.keywords)}::jsonb, ${JSON.stringify(meta.courses)}::jsonb, ${meta.licence}, ${meta.aiDisclosure}
          FROM campus_people WHERE subject = ${subject}
          RETURNING id`;
        if (!work) return send({ error: "Reconnect your account to post." }, 401);
        await sql`INSERT INTO scholar_work_versions (work_id, version, note, words, pages, file_name, size, content)
          VALUES (${id}, 1, ${cleanText(body?.note, 300) || "First version"}, ${checked.words}, ${checked.pages}, ${pdf.name}, ${pdf.size}, ${pdf.content})`;
        return send({ id, version: 1 });
      } catch (error) {
        if (error?.code !== "23505") throw error;
      }
    }
    return send({ error: "Could not assign a permanent link. Try again." }, 503);
  }

  if (action === "version") {
    const work = await ownWork(body?.id);
    if (!work) return send({ error: "Only the author can post a new version." }, 403);
    if (work.withdrawnAt) return send({ error: "This work was withdrawn." }, 409);
    const { pdf, error: pdfError } = cleanPdf(body);
    if (pdfError) return send({ error: pdfError }, 400);
    const note = cleanText(body?.note, 300);
    if (note.length < 3) return send({ error: "Say what changed in this version." }, 400);
    const { meta, error } = cleanMeta(body?.meta || {}, { partial: true });
    if (error) return send({ error }, 400);
    const checked = await checkPdf(request, pdf);
    if (checked.error) return send({ error: checked.error, code: checked.code, restriction: checked.restriction }, checked.status);
    const version = work.version + 1;
    await sql`INSERT INTO scholar_work_versions (work_id, version, note, words, pages, file_name, size, content)
      VALUES (${work.id}, ${version}, ${note}, ${checked.words}, ${checked.pages}, ${pdf.name}, ${pdf.size}, ${pdf.content})`;
    await sql`UPDATE scholar_works SET current_version = ${version}, updated_at = now(),
        title = COALESCE(${meta.title ?? null}, title), abstract = COALESCE(${meta.abstract ?? null}, abstract),
        authors = COALESCE(${meta.authors ? JSON.stringify(meta.authors) : null}::jsonb, authors)
      WHERE id = ${work.id}`;
    return send({ id: work.id, version });
  }

  if (action === "edit") {
    const work = await ownWork(body?.id);
    if (!work) return send({ error: "Only the author can edit this work." }, 403);
    const { meta, error } = cleanMeta(body?.meta || {}, { partial: true });
    if (error) return send({ error }, 400);
    const json = (value) => (value ? JSON.stringify(value) : null);
    await sql`UPDATE scholar_works SET updated_at = now(),
        title = COALESCE(${meta.title ?? null}, title), abstract = COALESCE(${meta.abstract ?? null}, abstract),
        authors = COALESCE(${json(meta.authors)}::jsonb, authors), keywords = COALESCE(${json(meta.keywords)}::jsonb, keywords),
        courses = COALESCE(${json(meta.courses)}::jsonb, courses), kind = COALESCE(${meta.kind ?? null}, kind),
        field = COALESCE(${meta.field ?? null}, field), field_name = COALESCE(${meta.fieldName ?? null}, field_name),
        licence = COALESCE(${meta.licence ?? null}, licence), ai_disclosure = COALESCE(${meta.aiDisclosure ?? null}, ai_disclosure)
      WHERE id = ${work.id}`;
    return send({ id: work.id });
  }

  if (action === "withdraw") {
    const work = await ownWork(body?.id);
    if (!work) return send({ error: "Only the author can withdraw this work." }, 403);
    const reason = cleanText(body?.reason, 500, { lines: true });
    if (reason.length < 10) return send({ error: "Say briefly why you are withdrawing it." }, 400);
    await sql`UPDATE scholar_works SET withdrawn_at = COALESCE(withdrawn_at, now()), withdrawn_reason = ${reason}, updated_at = now() WHERE id = ${work.id}`;
    return send({ id: work.id, withdrawn: true });
  }

  if (action === "delete") {
    const work = await ownWork(body?.id);
    if (!work) return send({ error: "Only the author can delete this work." }, 403);
    await sql`DELETE FROM scholar_works WHERE id = ${work.id} AND subject = ${subject}`;
    return send({ id: work.id, deleted: true });
  }

  if (action === "comment") {
    if (!validPaperId(body?.id)) return send({ error: "Unknown work." }, 404);
    const text = cleanText(body?.body, 2000, { lines: true });
    if (text.length < 2) return send({ error: "Write a comment first." }, 400);
    const [usage] = await sql`SELECT count(*)::int AS count FROM scholar_work_comments WHERE subject = ${subject} AND created_at > now() - interval '1 day'`;
    if (Number(usage?.count) >= DAILY_COMMENTS) return send({ error: "You've reached today's comment limit." }, 429);
    const page = Number.isInteger(body?.page) && body.page > 0 && body.page < 5000 ? body.page : null;
    const spot = (v) => (page && Number.isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 10000) / 10000 : null);
    const x = spot(body?.x), y = spot(body?.y);
    const id = randomUUID();
    const [saved] = await sql`INSERT INTO scholar_work_comments (id, work_id, subject, version, page, x, y, quote, body)
      SELECT ${id}::uuid, w.id, ${subject}, LEAST(GREATEST(${Number(body?.version) || 0}::int, 1), w.current_version), ${page}, ${x}, ${y}, ${cleanText(body?.quote, 500)}, ${text}
      FROM scholar_works w WHERE w.id = ${body.id} AND w.withdrawn_at IS NULL
      RETURNING id::text AS id`;
    if (!saved) return send({ error: "This work isn't open for comments." }, 404);
    return send({ id: saved.id });
  }

  if (action === "uncomment") {
    const id = String(body?.commentId || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return send({ error: "Unknown comment." }, 404);
    const deleted = await sql`DELETE FROM scholar_work_comments c USING scholar_works w
      WHERE c.id = ${id}::uuid AND w.id = c.work_id AND (c.subject = ${subject} OR w.subject = ${subject})
      RETURNING c.id`;
    return deleted.length ? send({ deleted: true }) : send({ error: "You can delete only your own comments, or comments on your work." }, 403);
  }

  return send({ error: "Unknown action." }, 400);
}
