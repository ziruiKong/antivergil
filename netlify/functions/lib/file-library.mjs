import { FILE_KINDS, cleanTerm, syllabusReward, SYLLABUS_POINTS, SYLLABUS_POINTS_PER_ASK, SYLLABUS_POINTS_MAX } from "./syllabus.mjs";

// The syllabus library: every shared course file, searchable across courses by code, title,
// instructor and the text inside the PDF. Signed-in students only; downloads still go through
// the course's own files endpoint and its points rule.
// GET ?library&q=&dept=&term=&kind=syllabus|notes|study_guide|exam|file|all&offset=
const PAGE = 30;

export async function fileLibrary(request, send, sql, subject) {
  if (request.method !== "GET") return send({ error: "Method not allowed." }, 405);
  const params = new URL(request.url).searchParams;
  if (params.has("wanted")) return send(await wantedSyllabi(sql, subject));
  const q = String(params.get("q") || "").normalize("NFKC").replace(/[\x00-\x1f]/g, " ").trim().slice(0, 120);
  const compact = q.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 20);
  // Only a code-like query ("coms4111", "COMS W4111") is matched against course codes directly.
  const codeQuery = /^[A-Z]{2,5}[A-Z]?\d{3,5}[A-Z]?$/.test(compact) || /^[A-Z]{3,5}$/.test(compact) ? compact : "";
  const name = q.replace(/[^\p{L}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const dept = String(params.get("dept") || "").trim().toUpperCase();
  const validDept = /^[A-Z]{2,5}$/.test(dept) ? dept : "";
  const term = cleanTerm(params.get("term"));
  const kindParam = String(params.get("kind") || "syllabus").toLowerCase();
  const kind = kindParam === "all" || FILE_KINDS.includes(kindParam) ? kindParam : "syllabus";
  const offset = Math.max(0, Math.min(600, Number.parseInt(params.get("offset"), 10) || 0));

  const rows = await sql`WITH query AS (
      SELECT CASE WHEN ${q}::text = '' THEN NULL ELSE websearch_to_tsquery('english', ${q}::text) END AS tsq
    ), matched AS (
      SELECT file.id,
        COALESCE(ts_rank(file.search, query.tsq), 0)
          + CASE WHEN ${codeQuery}::text <> '' AND (code.whole LIKE '%' || ${codeQuery}::text || '%' OR code.bare LIKE '%' || ${codeQuery}::text || '%') THEN 1 ELSE 0 END
          + CASE WHEN ${name}::text <> '' AND file.instructor ILIKE '%' || ${name}::text || '%' THEN 0.5 ELSE 0 END AS rank
      FROM course_files file
      CROSS JOIN query
      -- "COMS W4111" also matches "COMS4111": students often drop the W/UN prefix.
      CROSS JOIN LATERAL (SELECT replace(file.course, ' ', '') AS whole,
        split_part(file.course, ' ', 1) || regexp_replace(split_part(file.course, ' ', 2), '^[A-Z]+', '') AS bare) code
      WHERE (${kind}::text = 'all' OR file.kind = ${kind}::text)
        AND (${validDept}::text = '' OR split_part(file.course, ' ', 1) = ${validDept}::text)
        AND (${term}::text = '' OR file.term = ${term}::text)
        AND (${q}::text = ''
          OR file.search @@ query.tsq
          OR (${codeQuery}::text <> '' AND (code.whole LIKE '%' || ${codeQuery}::text || '%' OR code.bare LIKE '%' || ${codeQuery}::text || '%'))
          OR (char_length(${name}::text) >= 3 AND file.instructor ILIKE '%' || ${name}::text || '%'))
      ORDER BY rank DESC, file.created_at DESC, file.id
      LIMIT ${PAGE + 1} OFFSET ${offset}
    )
    SELECT file.id, file.course, file.course_title AS "courseTitle", file.name, file.kind, file.term,
      file.instructor, file.facts, file.page_count AS "pageCount", file.byte_size AS "byteSize",
      file.created_at AS "createdAt", file.subject = ${subject} AS own, matched.rank,
      (file.body_text IS NULL OR (file.kind = 'syllabus' AND file.body_text IS NOT NULL AND file.facts IS NOT NULL
          AND file.facts->>'hoursChecked' IS NULL AND jsonb_typeof(file.facts->'hoursPerWeek') IS DISTINCT FROM 'number')) AS unread,
      CASE WHEN query.tsq IS NULL OR file.body_text IS NULL THEN NULL
        ELSE ts_headline('english', left(file.body_text, 20000), query.tsq,
          'MaxWords=26, MinWords=12, MaxFragments=1, StartSel=<<, StopSel=>>, FragmentDelimiter=" … "')
      END AS snippet
    FROM matched
    JOIN course_files file ON file.id = matched.id
    CROSS JOIN query
    ORDER BY matched.rank DESC, file.created_at DESC, file.id`;

  const result = {
    results: rows.slice(0, PAGE).map(({ rank, ...row }) => row),
    hasMore: rows.length > PAGE,
    offset,
  };
  if (offset === 0) {
    const [counts, terms, depts, wanted, mine, unread] = await Promise.all([
      sql`SELECT kind, count(*)::int AS n, count(DISTINCT course)::int AS courses FROM course_files GROUP BY kind`,
      sql`SELECT DISTINCT term FROM course_files WHERE term IS NOT NULL ORDER BY term DESC LIMIT 12`,
      sql`SELECT split_part(course, ' ', 1) AS dept, count(*)::int AS n FROM course_files
        WHERE (${kind}::text = 'all' OR kind = ${kind}::text)
        GROUP BY 1 ORDER BY n DESC, dept LIMIT 40`,
      // Courses students have asked for that nobody has shared a syllabus for yet.
      sql`SELECT request.course, count(*)::int AS n FROM course_syllabus_requests request
        WHERE request.notified_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM course_files file WHERE file.course = request.course AND file.kind = 'syllabus')
        GROUP BY request.course ORDER BY n DESC, request.course LIMIT 5`,
      sql`SELECT course FROM course_syllabus_requests WHERE subject = ${subject} AND notified_at IS NULL
        ORDER BY created_at DESC LIMIT 20`,
      // Files shared before the library existed and not read yet, and syllabi still without weekly
      // hours; the page reads them in turn.
      sql`SELECT id, course FROM course_files
        WHERE (body_text IS NULL
            AND (facts IS NULL OR (facts->>'readingSince' IS NOT NULL
              AND (facts->>'readingSince')::timestamptz < now() - interval '2 minutes')))
          OR (kind = 'syllabus' AND body_text IS NOT NULL AND facts IS NOT NULL
          AND facts->>'hoursChecked' IS NULL AND jsonb_typeof(facts->'hoursPerWeek') IS DISTINCT FROM 'number')
        ORDER BY created_at LIMIT 12`,
    ]);
    result.facets = {
      kinds: Object.fromEntries(counts.map((row) => [row.kind, { files: row.n, courses: row.courses }])),
      terms: terms.map((row) => row.term),
      depts: depts.map((row) => ({ dept: row.dept, files: row.n })),
      wanted: wanted.map((row) => ({ course: row.course, requests: row.n, reward: syllabusReward(row.n) })),
      myRequests: mine.map((row) => row.course),
      unread: unread.map((row) => ({ id: row.id, course: row.course })),
    };
  }
  return send(result);
}

// GET ?library&wanted: the courses students are waiting on a syllabus for, most asked first, with
// what sharing each one pays the student looking (their own ask doesn't count toward it).
async function wantedSyllabi(sql, subject) {
  const rows = await sql`SELECT request.course, count(*)::int AS requests,
      bool_or(request.subject = ${subject}) AS mine, max(request.created_at) AS "lastAsked",
      min(request.created_at) AS "firstAsked"
    FROM course_syllabus_requests request
    WHERE request.notified_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM course_files file WHERE file.course = request.course AND file.kind = 'syllabus')
    GROUP BY request.course
    ORDER BY requests DESC, "lastAsked" DESC, request.course
    LIMIT 100`;
  return {
    wanted: rows.map((row) => ({
      course: row.course,
      requests: row.requests,
      mine: Boolean(row.mine),
      lastAsked: row.lastAsked,
      firstAsked: row.firstAsked,
      reward: syllabusReward(row.requests - (row.mine ? 1 : 0)),
    })),
    rule: { base: SYLLABUS_POINTS, perAsk: SYLLABUS_POINTS_PER_ASK, max: SYLLABUS_POINTS_MAX },
  };
}
