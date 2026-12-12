import { randomUUID } from "node:crypto";
import { extractPdfTextFromBase64, PdfTextError } from "./pdf-text.mjs";
import {
  cleanCourseTitle, cleanInstructor, chosenKind as uploadKind, cleanTerm, finalKind, instructorKey, maxBytesFor,
  parseSyllabusFacts, plainSyllabusFacts, requestNoticeBody, storedFacts, uploadPoints, syllabusReward,
} from "./syllabus.mjs";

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

function reviewCoursePdf(request, name, content, course = null) {
  return reviewUploadedFile(request, { name, content, mimeType: "application/pdf", label: "Course PDF", course });
}

// With the course in view, a file that fits it is judged by the course's subject; only these stay
// blocked even when the review allows the file.
const alwaysBlocked = /exploit|non_consensual|doxx|privacy|malware|credible_threat|self_harm|serious_illegal/;

// The official AI safety gate for every user upload: PDFs are reviewed as extracted text,
// images (png, jpeg, webp, gif) are reviewed visually. Throws when the file must not be stored.
export async function reviewUploadedFile(request, { name, content, mimeType, label = "Upload", course = null }) {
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
      ...(course ? { context: JSON.stringify({ upload: "course_material", ...course }) } : {}),
      ...(isImage
        ? { messages: [{ role: "user", content: [
            { type: "text", text: `Review this image uploaded to a university community discussion in full. Filename: ${name}` },
            { type: "image", mimeType, data: content },
          ] }] }
        : { messages: [{ role: "user", content: `Review this uploaded ${label} in full.` }], document: { name, content } }),
    }),
    signal: AbortSignal.timeout(34000),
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
  const courseFit = Boolean(course) && verdict?.allowed === true;
  const blocked = categories.filter((category) => (courseFit
    ? alwaysBlocked.test(category)
    : blockedModerationCategories.has(category)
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

const OFFICIAL_SUBJECT = "official:antivergil";

async function isOfficialAdmin(sql, subject) {
  const admins = new Set(String(process.env.ANTIVERGIL_OFFICIAL_EMAIL || "")
    .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
  if (!admins.size) return false;
  const [identity] = await sql`SELECT lower(email) AS email FROM course_alert_recipients WHERE subject = ${subject}`;
  return Boolean(identity?.email && admins.has(identity.email));
}

// Reads what an uploaded file is and, for a syllabus, its grading, exams, workload and textbooks.
// Runs beside the safety review on the official AI at no cost to the student. A failed read never
// blocks an upload: the file is then stored as the type the student chose, without facts.
async function readCourseFileFacts(request, { name, course, text }) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization || !text) return null;
  try {
    const response = await fetch(new URL("/api/ai", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authorization },
      body: JSON.stringify({
        action: "syllabus",
        useOfficial: true,
        officialRequestId: randomUUID(),
        messages: [{
          role: "user",
          content: JSON.stringify({ course, filename: name, documentText: text.slice(0, 45000) }),
        }],
      }),
      signal: AbortSignal.timeout(34000),
    });
    if (!response.ok) return null;
    const result = await response.json().catch(() => null);
    return parseSyllabusFacts(result?.text);
  } catch {
    return null;
  }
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
    // A syllabus is pinned first, newest term first; everything else follows by date.
    const files = await sql`SELECT id, name, subject = ${subject} AS own, kind, term, instructor,
        facts, page_count AS "pageCount", byte_size AS "byteSize", created_at AS "createdAt",
        (body_text IS NULL OR (kind = 'syllabus' AND body_text IS NOT NULL AND facts IS NOT NULL
          AND facts->>'hoursChecked' IS NULL AND jsonb_typeof(facts->'hoursPerWeek') IS DISTINCT FROM 'number')) AS unread
      FROM course_files WHERE course = ${course}
      ORDER BY (kind = 'syllabus') DESC, term DESC NULLS LAST, created_at DESC, id LIMIT 50`;
    const [person] = await sql`SELECT campus_usable_points(${subject}) AS points,
        EXISTS(SELECT 1 FROM course_syllabus_requests
          WHERE subject = ${subject} AND course = ${course} AND notified_at IS NULL) AS requested,
        (SELECT count(*)::int FROM course_syllabus_requests
          WHERE course = ${course} AND notified_at IS NULL) AS "requestCount"`;
    return send({
      files,
      points: Number(person?.points) || 0,
      syllabusRequested: Boolean(person?.requested),
      syllabusRequests: Number(person?.requestCount) || 0,
      // What sharing a syllabus pays this student: their own ask doesn't count toward it.
      syllabusReward: syllabusReward((Number(person?.requestCount) || 0) - (person?.requested ? 1 : 0)),
    });
  }
  if (request.method === "DELETE" && id) {
    // The owner can remove a file; so can the official account, which handles instructor takedowns.
    const admin = await isOfficialAdmin(sql, subject);
    const [result] = await sql`WITH removed AS (
        DELETE FROM course_files
        WHERE id::text = ${id} AND course = ${course} AND (subject = ${subject} OR ${admin}::boolean)
        RETURNING id, subject, course,
          ((created_at AT TIME ZONE 'America/New_York')::date =
            (now() AT TIME ZONE 'America/New_York')::date) AS same_day
      ), awarded AS (
        SELECT removed.id, removed.subject, removed.course, COALESCE(SUM(event.delta), 0)::int AS earned
        FROM removed
        JOIN campus_point_events event ON event.subject = removed.subject AND event.source_id = removed.id
        WHERE removed.same_day AND removed.subject = ${subject}
        GROUP BY removed.id, removed.subject, removed.course
        HAVING COALESCE(SUM(event.delta), 0) > 0
      ), recorded AS (
        INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
        SELECT subject, -earned, 'same_day_file_delete', id, course FROM awarded
        RETURNING delta
      ), adjusted AS (
        UPDATE campus_people person SET points = GREATEST(0, person.points + recorded.delta)
        FROM recorded
        WHERE person.subject = ${subject}
        RETURNING person.points
      )
      SELECT EXISTS(SELECT 1 FROM removed) AS deleted,
        COALESCE((SELECT -delta FROM recorded LIMIT 1), 0) AS reversed,
        COALESCE((SELECT points FROM adjusted),
          (SELECT points FROM campus_people WHERE subject = ${subject}), 0) AS points`;
    if (!result?.deleted) return send({ error: "You can only remove files you shared." }, 404);
    return send({
      deleted: true,
      reversed: Number(result.reversed) || 0,
      points: Number(result.points) || 0,
    });
  }
  if (request.method !== "PUT" || id) return send({ error: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length")) > 4400000) return send({ error: "A syllabus can be up to 3 MB; other PDFs up to 1 MB." }, 413);
  const body = await request.json().catch(() => ({}));

  // Ask for this course's syllabus, or withdraw the request.
  if (body?.action === "syllabus-request") {
    if (body.on === false) {
      await sql`DELETE FROM course_syllabus_requests WHERE subject = ${subject} AND course = ${course}`;
    } else {
      await sql`INSERT INTO course_syllabus_requests (subject, course) VALUES (${subject}, ${course})
        ON CONFLICT (subject, course) DO UPDATE SET created_at = now(), notified_at = NULL`;
    }
    const [count] = await sql`SELECT count(*)::int AS n FROM course_syllabus_requests
      WHERE course = ${course} AND notified_at IS NULL`;
    const requests = Number(count?.n) || 0;
    return send({
      syllabusRequested: body.on !== false,
      syllabusRequests: requests,
      syllabusReward: syllabusReward(requests - (body.on !== false ? 1 : 0)),
    });
  }

  // Files shared before the library existed were never read. The first student to see one asks for
  // it to be read now: the file's type, term, instructor and facts are filled in once.
  if (body?.action === "read-file") {
    const fileId = String(body.fileId || "");
    if (!/^[0-9a-f-]{36}$/i.test(fileId)) return send({ error: "Invalid file." }, 400);
    // Claim the file so two viewers never read it at once. A claim that is two minutes old was cut
    // off (the function hit its time limit) and can be taken again.
    const [claimed] = await sql`UPDATE course_files SET facts = jsonb_build_object('readingSince', now())
      WHERE id::text = ${fileId} AND course = ${course} AND body_text IS NULL
        AND (facts IS NULL OR (facts->>'readingSince' IS NOT NULL
          AND (facts->>'readingSince')::timestamptz < now() - interval '2 minutes'))
      RETURNING name, content, kind`;
    if (!claimed) {
      // A syllabus read before the AI estimated weekly hours: ask again for the hours alone.
      const [estimating] = await sql`UPDATE course_files SET facts = facts || jsonb_build_object('hoursChecked', true)
        WHERE id::text = ${fileId} AND course = ${course} AND (kind = 'syllabus' AND body_text IS NOT NULL AND facts IS NOT NULL
          AND facts->>'hoursChecked' IS NULL AND jsonb_typeof(facts->'hoursPerWeek') IS DISTINCT FROM 'number')
        RETURNING name, body_text AS "bodyText", facts`;
      if (estimating) {
        const read = await readCourseFileFacts(request, { name: estimating.name, course, text: estimating.bodyText });
        if (!read) {
          await sql`UPDATE course_files SET facts = facts - 'hoursChecked' WHERE id::text = ${fileId}`;
          return send({ error: "The AI couldn't read this file right now.", code: "FILE_READ_UNAVAILABLE" }, 503);
        }
        const facts = {
          ...estimating.facts,
          hoursPerWeek: read.hoursPerWeek,
          hoursEstimated: read.hoursEstimated,
          workload: estimating.facts.workload || read.workload,
          hoursChecked: true,
        };
        const [file] = await sql`UPDATE course_files SET facts = ${JSON.stringify(facts)}::jsonb
          WHERE id::text = ${fileId} AND course = ${course}
          RETURNING id, name, subject = ${subject} AS own, kind, term, instructor,
            course_title AS "courseTitle", facts, page_count AS "pageCount", byte_size AS "byteSize",
            created_at AS "createdAt", false AS unread`;
        return send({ file });
      }
      const [current] = await sql`SELECT id, name, subject = ${subject} AS own, kind, term, instructor,
          course_title AS "courseTitle", facts, page_count AS "pageCount", byte_size AS "byteSize",
          created_at AS "createdAt", (body_text IS NULL OR (kind = 'syllabus' AND body_text IS NOT NULL AND facts IS NOT NULL
          AND facts->>'hoursChecked' IS NULL AND jsonb_typeof(facts->'hoursPerWeek') IS DISTINCT FROM 'number')) AS unread
        FROM course_files WHERE id::text = ${fileId} AND course = ${course}`;
      return current ? send({ file: current }) : send({ error: "File unavailable." }, 404);
    }
    let extracted = { text: "", pageCount: null };
    try {
      extracted = await extractPdfTextFromBase64(claimed.content);
    } catch {}
    let facts = extracted.text ? await readCourseFileFacts(request, { name: claimed.name, course, text: extracted.text }) : null;
    if (extracted.text && !facts) {
      // The AI read failed: release the claim so a later visit tries again.
      await sql`UPDATE course_files SET facts = NULL WHERE id::text = ${fileId} AND body_text IS NULL`;
      return send({ error: "The AI couldn't read this file right now.", code: "FILE_READ_UNAVAILABLE" }, 503);
    }
    if (facts?.containsStudentRecord) facts = null;
    const bytes = Buffer.byteLength(claimed.content, "base64");
    // Only a file still marked as a plain file changes type; a type someone chose stays.
    const kind = claimed.kind === "file" && facts ? finalKind("auto", facts) : claimed.kind;
    const courseTitle = cleanCourseTitle(body?.courseTitle) || null;
    const [file] = await sql`UPDATE course_files SET
        kind = ${kind}::text,
        term = COALESCE(term, ${facts?.term || null}::text),
        instructor = COALESCE(instructor, ${facts?.instructor || null}::text),
        course_title = COALESCE(course_title, ${courseTitle}::text),
        facts = ${JSON.stringify(storedFacts(kind, facts))}::jsonb,
        body_text = ${extracted.text.slice(0, 100000)},
        page_count = ${extracted.pageCount || null}::int,
        byte_size = ${bytes}::int
      WHERE id::text = ${fileId} AND course = ${course}
      RETURNING id, name, subject = ${subject} AS own, kind, term, instructor,
        course_title AS "courseTitle", facts, page_count AS "pageCount", byte_size AS "byteSize",
        created_at AS "createdAt", false AS unread`;
    return send({ file });
  }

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
  const { name, content } = body || {};
  const chosenKind = uploadKind(body?.kind);
  const limit = maxBytesFor(chosenKind);
  const limitLabel = `${limit / 1048576} MB`;
  if (typeof name !== "string" || !/\.pdf$/i.test(name) || name.length > 150 || /[\\/\x00-\x1f]/.test(name) ||
    typeof content !== "string" || content.length > Math.ceil(limit / 3) * 4 || !/^[a-z0-9+/]+={0,2}$/i.test(content)) {
    return send({ error: `Choose a PDF up to ${limitLabel}.` }, 400);
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length > limit || bytes.subarray(0, 5).toString() !== "%PDF-") {
    return send({ error: `Choose a valid PDF up to ${limitLabel}.` }, 400);
  }
  let extracted = null;
  try {
    extracted = await extractPdfTextFromBase64(content);
  } catch (error) {
    return send({
      error: error instanceof PdfTextError ? error.message : "The PDF text could not be read. Try exporting it again.",
      code: "FILE_UNREADABLE",
    }, 422);
  }
  let facts = null;
  try {
    [, facts] = await Promise.all([
      reviewCoursePdf(request, name, content, {
        course,
        courseTitle: cleanCourseTitle(body?.courseTitle),
        department: cleanCourseTitle(body?.department).slice(0, 80),
        fileKind: chosenKind === "auto" ? "course file" : chosenKind,
      }),
      readCourseFileFacts(request, { name, course, text: extracted.text }),
    ]);
  } catch (error) {
    if (error?.name === "TimeoutError") {
      return send({
        error: "The safety check took too long, so the file was not uploaded. Try again in a moment.",
        code: "FILE_REVIEW_TIMEOUT",
      }, 504);
    }
    return send({
      error: error?.message || "The official file safety review failed. The file was not uploaded.",
      code: error?.code || "FILE_REVIEW_UNAVAILABLE",
    }, Number(error?.status) || 502);
  }
  if (facts?.containsStudentRecord) {
    return send({
      error: "This file shows a student's personal records (grades, ID numbers or contact details). Remove them and upload again.",
      code: "FILE_PERSONAL_INFO",
    }, 422);
  }
  // Without the AI read, the plain-text reading fills in what it can; it never overrides the chosen type.
  if (!facts) facts = { ...plainSyllabusFacts(extracted.text), isSyllabus: undefined };
  const kind = finalKind(chosenKind, facts);
  if (bytes.length > maxBytesFor(kind)) {
    return send({ error: "This file doesn't read as a syllabus, and other PDFs are limited to 1 MB." }, 413);
  }
  const term = cleanTerm(body?.term) || facts?.term || null;
  const instructor = cleanInstructor(body?.instructor) || facts?.instructor || null;
  const courseTitle = cleanCourseTitle(body?.courseTitle) || null;
  // Left blank, the file takes the title the AI gave it.
  const storedName = body?.autoTitle === true && facts?.title ? `${facts.title}.pdf` : name;

  // The same syllabus (course, term and instructor) shared again earns nothing.
  let duplicate = false;
  if (kind === "syllabus") {
    const existing = await sql`SELECT term, instructor FROM course_files
      WHERE course = ${course} AND kind = 'syllabus'`;
    duplicate = existing.some((row) => (row.term || null) === term
      && instructorKey(row.instructor) === instructorKey(instructor));
  }
  // Every other student waiting for this syllabus adds a point (see syllabusReward).
  let asks = 0;
  if (kind === "syllabus" && !duplicate) {
    const [waiting] = await sql`SELECT count(*)::int AS n FROM course_syllabus_requests
      WHERE course = ${course} AND notified_at IS NULL AND subject <> ${subject}`;
    asks = Number(waiting?.n) || 0;
  }
  const points = uploadPoints(kind, duplicate, asks);
  const [saved] = await sql`WITH inserted AS (
      INSERT INTO course_files (subject, course, name, content, kind, term, instructor, course_title,
        facts, body_text, page_count, byte_size)
      SELECT subject, ${course}, ${storedName}::text, ${content}, ${kind}::text, ${term}::text, ${instructor}::text, ${courseTitle}::text,
        ${JSON.stringify(storedFacts(kind, facts))}::jsonb, ${extracted.text.slice(0, 100000)},
        ${extracted.pageCount || null}::int, ${bytes.length}::int
      FROM campus_people
      WHERE subject = ${subject}
        AND (SELECT count(*) FROM course_files
          WHERE subject = ${subject} AND course = ${course}) < 5
      RETURNING id, subject
    ), recorded AS (
      INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
      SELECT subject, ${points}::int, ${kind === "syllabus" ? "syllabus_upload" : "file_upload"}::text, id, ${course}
      FROM inserted WHERE ${points}::int > 0
      RETURNING source_id, delta
    ), adjusted AS (
      UPDATE campus_people person SET points = person.points + recorded.delta
      FROM inserted
      JOIN recorded ON recorded.source_id = inserted.id
      WHERE person.subject = inserted.subject
      RETURNING person.points
    )
    SELECT inserted.id,
      COALESCE(
        (SELECT points FROM adjusted),
        (SELECT points FROM campus_people WHERE subject = ${subject}),
        0
      ) AS points,
      COALESCE((SELECT delta FROM recorded LIMIT 1), 0) AS awarded
    FROM inserted`;
  if (!saved) return send({ error: "Reconnect Google or remove a file before adding another. Limit: 5 PDFs per course." }, 409);

  // Tell everyone who asked for this syllabus, from the official account, once.
  let notified = 0;
  if (kind === "syllabus") {
    try {
      const message = requestNoticeBody({ course, term, instructor });
      const rows = await sql`WITH due AS (
          UPDATE course_syllabus_requests SET notified_at = now()
          WHERE course = ${course} AND notified_at IS NULL
          RETURNING subject
        )
        INSERT INTO campus_messages (sender, recipient, body, attachment)
        SELECT ${OFFICIAL_SUBJECT}::text, due.subject, ${message}::text,
          ${JSON.stringify({ kind: "syllabus", course, fileId: saved.id, term, instructor })}::jsonb
        FROM due
        WHERE due.subject <> ${subject} AND due.subject <> ${OFFICIAL_SUBJECT}
        RETURNING id`;
      notified = rows.length;
    } catch (error) {
      console.error("Syllabus request notice failed", error?.code || error?.name);
    }
  }
  return send({
    id: saved.id,
    name: storedName,
    kind,
    term,
    instructor,
    facts: storedFacts(kind, facts),
    duplicate,
    points: Number(saved.points) || 0,
    awarded: Number(saved.awarded) || 0,
    asks,
    notified,
  });
}
