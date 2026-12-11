import { randomUUID } from "node:crypto";
import { reviewUploadedFile } from "./course-comments.mjs";

// Files attached to Plaza posts: images and PDFs. Every upload passes the official AI safety
// review before it is stored; stored files are served publicly by netlify/functions/plaza-file.mjs.
const FILE_TYPES = {
  "image/png": { maxBytes: 1_150_000, magic: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/jpeg": { maxBytes: 1_150_000, magic: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/webp": { maxBytes: 1_150_000, magic: (bytes) => bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP" },
  "image/gif": { maxBytes: 1_150_000, magic: (bytes) => /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString("latin1")) },
  "application/pdf": { maxBytes: 2_097_152, magic: (bytes) => bytes.subarray(0, 5).toString("latin1") === "%PDF-" },
};
const DAILY_UPLOADS = 20;

function liftLabel(value) {
  return new Date(value).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export async function plazaFileUpload(request, send, sql, subject) {
  if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length")) > 3_000_000) return send({ error: "File is too large." }, 413);
  const [restriction] = await sql`SELECT uploads_muted_until AS "uploadsMutedUntil",
      community_muted_until AS "communityMutedUntil", reason
    FROM campus_account_restrictions
    WHERE subject = ${subject} AND (uploads_muted_until > now() OR community_muted_until > now())`;
  if (restriction) {
    const until = [restriction.uploadsMutedUntil, restriction.communityMutedUntil]
      .filter((value) => value && new Date(value) > new Date()).sort().at(-1);
    return send({ error: `File uploads are paused until ${liftLabel(until)}.`, code: "UPLOADS_MUTED", restriction }, 423);
  }
  const { name, mimeType, content } = await request.json().catch(() => ({}));
  const type = FILE_TYPES[mimeType];
  if (!type || typeof name !== "string" || !name.trim() || name.length > 150 || /[\\/\x00-\x1f]/.test(name)
    || typeof content !== "string" || !content || content.length > Math.ceil(type.maxBytes / 3) * 4 + 4
    || !/^[a-z0-9+/]+={0,2}$/i.test(content)) {
    return send({ error: "Choose an image (PNG, JPEG, WebP, GIF) up to 1 MB or a PDF up to 2 MB." }, 400);
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length > type.maxBytes || !type.magic(bytes)) {
    return send({ error: "That file doesn't look like a valid image or PDF." }, 400);
  }
  const [usage] = await sql`SELECT count(*)::int AS count FROM campus_plaza_files
    WHERE subject = ${subject} AND created_at > now() - interval '1 day'`;
  if (Number(usage?.count) >= DAILY_UPLOADS) {
    return send({ error: `You can upload up to ${DAILY_UPLOADS} files a day. Try again tomorrow.` }, 429);
  }
  try {
    await reviewUploadedFile(request, { name: name.trim(), content, mimeType, label: "Plaza attachment" });
  } catch (error) {
    return send({
      error: error?.message || "The official file safety review failed. The file was not uploaded.",
      code: error?.code || "FILE_REVIEW_UNAVAILABLE",
      ...(error?.restriction ? { restriction: error.restriction } : {}),
    }, Number(error?.status) || 502);
  }
  const id = randomUUID();
  const [saved] = await sql`INSERT INTO campus_plaza_files (id, subject, name, mime_type, size, content)
    SELECT ${id}::uuid, subject, ${name.trim()}, ${mimeType}, ${bytes.length}, ${content}
    FROM campus_people WHERE subject = ${subject}
    RETURNING id::text AS id`;
  if (!saved) return send({ error: "Reconnect Google to upload files." }, 401);
  return send({
    file: {
      id: saved.id,
      name: name.trim(),
      mimeType,
      size: bytes.length,
      url: new URL(`/api/plaza-file/${saved.id}`, request.url).href,
    },
  });
}

export async function readPlazaFile(sql, id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) return null;
  const [file] = await sql`SELECT name, mime_type AS "mimeType", content
    FROM campus_plaza_files WHERE id = ${id}::uuid`;
  return file || null;
}
