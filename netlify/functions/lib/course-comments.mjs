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
      const [person] = await sql`SELECT points FROM campus_people WHERE subject = ${subject}`;
      if (!person || Number(person.points) < 1) {
        return send({ error: "Earn at least 1 point by uploading a course PDF to unlock downloads." }, 403);
      }
      const [file] = await sql`SELECT name, content FROM course_files WHERE id::text = ${id} AND course = ${course}`;
      return file ? send(file) : send({ error: "File unavailable." }, 404);
    }
    const files = await sql`SELECT id, name, subject = ${subject} AS own
      FROM course_files WHERE course = ${course} ORDER BY created_at DESC, id LIMIT 50`;
    const [person] = await sql`SELECT points FROM campus_people WHERE subject = ${subject}`;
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
  const { name, content } = await request.json();
  if (typeof name !== "string" || !/\.pdf$/i.test(name) || name.length > 150 || /[\\/\x00-\x1f]/.test(name) ||
    typeof content !== "string" || content.length > 1398104 || !/^[a-z0-9+/]+={0,2}$/i.test(content)) {
    return send({ error: "Choose a PDF up to 1 MB." }, 400);
  }
  const bytes = Buffer.from(content, "base64");
  if (bytes.length > 1048576 || bytes.subarray(0, 5).toString() !== "%PDF-") {
    return send({ error: "Choose a valid PDF up to 1 MB." }, 400);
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
      FROM inserted WHERE person.subject = inserted.subject
      RETURNING person.points
    )
    SELECT inserted.id, adjusted.points
    FROM inserted CROSS JOIN adjusted CROSS JOIN recorded`;
  return saved
    ? send({ id: saved.id, points: Number(saved.points) || 0, awarded: 1 })
    : send({ error: "Reconnect Google or remove a file before adding another. Limit: 5 PDFs per course." }, 409);
}
