ALTER TABLE campus_plaza_posts
  ADD COLUMN IF NOT EXISTS tags text[];

UPDATE campus_plaza_posts
SET tags = ARRAY[topic]
WHERE tags IS NULL OR cardinality(tags) = 0;

ALTER TABLE campus_plaza_posts
  ALTER COLUMN tags SET DEFAULT ARRAY[]::text[],
  ALTER COLUMN tags SET NOT NULL;

CREATE INDEX IF NOT EXISTS campus_plaza_posts_tags_idx
  ON campus_plaza_posts USING GIN (tags);
