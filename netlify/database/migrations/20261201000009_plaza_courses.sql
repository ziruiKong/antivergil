ALTER TABLE campus_plaza_posts
  ADD COLUMN IF NOT EXISTS courses jsonb;

UPDATE campus_plaza_posts
SET courses = CASE
  WHEN course IS NULL THEN '[]'::jsonb
  WHEN jsonb_typeof(course) = 'array' THEN COALESCE((
    SELECT jsonb_agg(item ORDER BY ordinality)
    FROM jsonb_array_elements(course) WITH ORDINALITY AS entries(item, ordinality)
    WHERE ordinality <= 2
  ), '[]'::jsonb)
  ELSE jsonb_build_array(course)
END
WHERE courses IS NULL;

ALTER TABLE campus_plaza_posts
  ALTER COLUMN courses SET DEFAULT '[]'::jsonb,
  ALTER COLUMN courses SET NOT NULL;

ALTER TABLE campus_plaza_posts
  DROP CONSTRAINT IF EXISTS campus_plaza_posts_courses_limit;

ALTER TABLE campus_plaza_posts
  ADD CONSTRAINT campus_plaza_posts_courses_limit
  CHECK (
    jsonb_typeof(courses) = 'array'
    AND jsonb_array_length(courses) <= 2
  );
