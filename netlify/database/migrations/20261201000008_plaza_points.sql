CREATE UNIQUE INDEX IF NOT EXISTS campus_point_events_subject_reason_source_uidx
  ON campus_point_events (subject, reason, source_id)
  WHERE source_id IS NOT NULL;

WITH candidates AS (
  SELECT author AS subject, 'plaza_post' AS reason,
    md5('plaza-post:' || id::text)::uuid AS source_id,
    'Plaza discussion'::text AS course
  FROM campus_plaza_posts
  UNION ALL
  SELECT author AS subject, 'plaza_reply' AS reason,
    md5('plaza-reply:' || id::text)::uuid AS source_id,
    'Plaza reply'::text AS course
  FROM campus_plaza_comments
), fresh AS (
  SELECT candidate.*
  FROM candidates candidate
  WHERE NOT EXISTS (
    SELECT 1 FROM campus_point_events event
    WHERE event.subject = candidate.subject
      AND event.reason = candidate.reason
      AND event.source_id = candidate.source_id
  )
), recorded AS (
  INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
  SELECT subject, 1, reason, source_id, course
  FROM fresh
  ON CONFLICT DO NOTHING
  RETURNING subject
), totals AS (
  SELECT subject, count(*)::int AS earned
  FROM recorded
  GROUP BY subject
)
UPDATE campus_people person
SET points = person.points + totals.earned
FROM totals
WHERE person.subject = totals.subject;
