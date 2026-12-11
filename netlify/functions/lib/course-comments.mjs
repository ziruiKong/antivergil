import { randomUUID } from "node:crypto";

const blockedModerationCategories = new Set([
  "political_sensitive",
  "profanity_abuse",
  "sexual_content",
  "gambling",
  "drug_abuse",
  "violence",
  "harassment_hate",
  "credible_threats",
  "sexual_exploitation",
  "non_consensual_intimate_content",
  "privacy_doxxing",
  "self_harm_instruction",
  "malware",
  "serious_illegal_instruction",
]);

function moderationFailure(message = "The official file safety review is temporarily unavailable. The file was not uploaded.", code = "FILE_REVIEW_UNAVAILABLE") {
  const error = new Error(message);
  error.status = 502;
  error.code = code;
  return error;
}

function reviewCoursePdf(request, name, content) {
  return reviewUploadedFile(request, { name, content, mimeType: "application/pdf", label: "Course PDF" });
}

// The official AI safety gate for every user upload: PDFs are reviewed as extracted text,
// images (png, jpeg, webp, gif) are reviewed visually. Throws when the file must not be stored.
export async function reviewUploadedFile(request, { name, content, mimeType, label = "Upload" }) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization) throw moderationFailure("Sign in again before uploading a file.", "FILE_REVIEW_UNAUTHORIZED");
  const isImage = /^image\//.test(mimeType);

  const response = await fetch(new URL("/api/ai", request.url), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body: JSON.stringify({
      action: "moderate",
      useOfficial: true,
      officialRequestId: randomUUID(),
      ...(isImage
        ? { messages: [{ role: "user", content: [
            { type: "text", text: `Review this image uploaded to a university community discussion in full. Filename: ${name}` },
            { type: "image", mimeType, data: content },
          ] }] }
        : { messages: [{ role: "user", content: `Review this uploaded ${label} in full.` }], document: { name, content } }),
    }),
    signal: AbortSignal.timeout(55000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = moderationFailure(
      result?.error || "The official file safety review could not complete. The file was not uploaded.",
      result?.code || "FILE_REVIEW_UNAVAILABLE",
    );
    error.status = response.status;
    error.restriction = result?.restriction || null;
    throw error;
  }

  const match = String(result?.text || "").match(/\{[\s\S]*\}/);
  if (!match) {
    throw moderationFailure("The official file safety review returned an unverifiable result. The file was not uploaded.");
  }
  let verdict;
  try {
    verdict = JSON.parse(match[0]);
  } catch {
    throw moderationFailure("The official file safety review returned an unverifiable result. The file was not uploaded.");
  }

  const categories = Array.isArray(verdict?.categories)
    ? verdict.categories.map((category) => String(category || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const blocked = categories.filter((category) => (
    blockedModerationCategories.has(category)
    || /political|propaganda|abuse|profan|harass|hate|threat|sexual|doxx|privacy|malware|illegal|self.?harm/.test(category)
  ));
  if (verdict?.allowed !== true || blocked.length) {
    console.warn(`${label} blocked by community guidelines`, {
      categories: blocked.slice(0, 8),
      reviewedCharacters: Number(verdict?.reviewedCharacters) || 0,
    });
    const restriction = result?.moderation?.restrictions || result?.moderation || null;
    const lift = result?.moderation?.restrictions?.uploadsMutedUntil;
    const liftLabel = lift
      ? new Date(lift).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : "";
    const error = new Error(
      `This file conflicts with the Antivergil Community Guidelines and was not uploaded.${liftLabel ? ` Uploads and community posting are paused until ${liftLabel}.` : ""}`,
    );
    error.status = 422;
    error.code = "FILE_BLOCKED";
    error.restriction = restriction;
    throw error;
  }
}

export async function courseComments(request, send, sql, subject) {
  const params = new URL(request.url).searchParams;
  const course = params.get("reviews");
  if (!/^[A-Z0-9]{2,10} [A-Z0-9]{2,12}$/.test(course || "")) return send({ error: "Invalid course code." }, 400);
  if (params.has("files")) return courseFiles(request, send, sql, subject, course, params.get("file"));
  if (request.method === "GET") {
    const comments = await sql`SELECT 'Anonymous student' AS author, body, rating
      FROM course_comments WHERE course = ${course} AND subject <> ${subject}
      ORDER BY updated_at DESC, subject LIMIT 50`;
    const [own] = await sql`SELECT body, rating
      FROM course_comments WHERE subject = ${subject} AND course = ${course}`;
    return send({ comments, own: own || null });
  }
  if (request.method === "DELETE") {
    await sql`DELETE FROM course_comments WHERE subject = ${subject} AND course = ${course}`;
    return send({ deleted: true });
  }
  if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
  const [communityRestriction] = await sql`SELECT community_muted_until AS "communityMutedUntil", reason
    FROM campus_account_restrictions
    WHERE subject = ${subject} AND community_muted_until > now()`;
  if (communityRestriction) {
    const lift = new Date(communityRestriction.communityMutedUntil)
      .toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    return send({
      error: `Community posting is paused until ${lift}.`,
      code: "COMMUNITY_MUTED",
      restriction: communityRestriction,
    }, 423);
  }
  if (Number(request.headers.get("content-length")) > 12000) return send({ error: "Comment is too long." }, 413);
  const { body, rating } = await request.json();
  const comment = typeof body === "string" ? body.trim() : "";
  if (!comment || comment.length > 1000) return send({ error: "Enter a comment of up to 1,000 characters." }, 400);
  if (rating != null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    return send({ error: "Choose a rating from 1 to 5." }, 400);
  }
  const [saved] = await sql`INSERT INTO course_comments (subject, course, body, rating)
    SELECT subject, ${course}, ${comment}, ${rating ?? null} FROM campus_people WHERE subject = ${subject}
    ON CONFLICT (subject, course) DO UPDATE SET body = excluded.body,
      rating = CASE WHEN ${rating !== undefined} THEN excluded.rating ELSE course_comments.rating END, updated_at = now()
    RETURNING body, rating`;
  return saved ? send({ own: saved }) : send({ error: "Reconnect Google to post a comment." }, 401);
}

async function courseFiles(request, send, sql, subject, course, id) {
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return send({ error: "Invalid file." }, 400);
  if (request.method === "GET") {
    if (id) {
      const [person] = await sql`SELECT campus_usable_points(${subject}) AS points`;
      if (!person || Number(person.points) < 1) {
        return send({ error: "Earn at least 1 point by uploading a course PDF to unlock downloads." }, 403);
      }
      const [file] = await sql`SELECT name, content FROM course_files WHERE id::text = ${id} AND course = ${course}`;
      return file ? send(file) : send({ error: "File unavailable." }, 404);
    }
    const files = await sql`SELECT id, name, subject = ${subject} AS own
      FROM course_files WHERE course = ${course} ORDER BY created_at DESC, id LIMIT 50`;
    const [person] = await sql`SELECT campus_usable_points(${subject}) AS points`;
    return send({ files, points: Number(person?.points) || 0 });
  }
  if (request.method === "DELETE" && id) {
    const [result] = await sql`WITH removed AS (
        DELETE FROM course_files
        WHERE id::text = ${id} AND subject = ${subject} AND course = ${course}
        RETURNING id, subject, course,
          ((created_at AT TIME ZONE 'America/New_York')::date =
            (now() AT TIME ZONE 'America/New_York')::date) AS same_day
      ), recorded AS (
        INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
        SELECT removed.subject, -1, 'same_day_file_delete', removed.id, removed.course
        FROM removed
        WHERE removed.same_day AND EXISTS (
          SELECT 1 FROM campus_point_events awarded
          WHERE awarded.subject = removed.subject AND awarded.source_id = removed.id AND awarded.delta = 1
        )
        RETURNING id
      ), adjusted AS (
        UPDATE campus_people person SET points = GREATEST(0, person.points - 1)
        FROM removed
        WHERE person.subject = removed.subject AND removed.same_day AND EXISTS (
          SELECT 1 FROM campus_point_events awarded
          WHERE awarded.subject = removed.subject AND awarded.source_id = removed.id AND awarded.delta = 1
        )
        RETURNING person.points
      )
      SELECT EXISTS(SELECT 1 FROM removed) AS deleted,
        EXISTS(SELECT 1 FROM recorded) AS reversed,
        COALESCE((SELECT points FROM adjusted),
          (SELECT points FROM campus_people WHERE subject = ${subject}), 0) AS points`;
    return send({
      deleted: Boolean(result?.deleted),
      reversed: Boolean(result?.reversed),
      points: Number(result?.points) || 0,
    });
  }
  if (request.method !== "PUT" || id) return send({ error: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length")) > 1400000) return send({ error: "PDF exceeds 1 MB." }, 413);
  const [restriction] = await sql`SELECT uploads_muted_until AS "uploadsMutedUntil",
      community_muted_until AS "communityMutedUntil",
      points_muted_until AS "pointsMutedUntil", reason
    FROM campus_account_restrictions
    WHERE subject = ${subject} AND uploads_muted_until > now()`;
  if (restriction) {
    const lift = new Date(restriction.uploadsMutedUntil)
      .toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    return send({
      error: `File uploads are paused until ${lift}.`,
      code: "UPLOADS_MUTED",
      restriction,
    }, 423);
  }
  const { name, content } = await request.json();
  if (typeof name !== "string" || !/\.pdf$/i.test(name) || name.length > 150 || /[\\/\x00-\x1f]/.test(name) ||
    typeof content !== "string" || content.length > 1398104 || !/^[a-z0-9+/]+={0,2}$/i.test(content)) {
    return send({ error: "Choose a PDF up to 1 MB." }, 400);
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length > 1048576 || bytes.subarray(0, 5).toString() !== "%PDF-") {
    return send({ error: "Choose a valid PDF up to 1 MB." }, 400);
  }
  try {
    await reviewCoursePdf(request, name, content);
  } catch (error) {
    return send({
      error: error?.message || "The official file safety review failed. The file was not uploaded.",
      code: error?.code || "FILE_REVIEW_UNAVAILABLE",
    }, Number(error?.status) || 502);
  }
  const [saved] = await sql`WITH inserted AS (
      INSERT INTO course_files (subject, course, name, content)
      SELECT subject, ${course}, ${name}, ${content} FROM campus_people
      WHERE subject = ${subject}
        AND (SELECT count(*) FROM course_files
          WHERE subject = ${subject} AND course = ${course}) < 5
      RETURNING id, subject
    ), recorded AS (
      INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
      SELECT subject, 1, 'file_upload', id, ${course} FROM inserted
      RETURNING id
    ), adjusted AS (
      UPDATE campus_people person SET points = person.points + 1
      FROM inserted
      JOIN recorded ON recorded.id = inserted.id
      WHERE person.subject = inserted.subject
      RETURNING person.points
    )
    SELECT inserted.id,
      COALESCE(
        (SELECT points FROM adjusted),
        (SELECT points FROM campus_people WHERE subject = ${subject}),
        0
      ) AS points,
      EXISTS(SELECT 1 FROM recorded) AS awarded
    FROM inserted`;
  return saved
    ? send({ id: saved.id, points: Number(saved.points) || 0, awarded: Boolean(saved.awarded) })
    : send({ error: "Reconnect Google or remove a file before adding another. Limit: 5 PDFs per course." }, 409);
}
