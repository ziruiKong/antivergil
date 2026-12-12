-- Plaza questions can mark one reply as the best answer, and students can opt in to be matched
-- at random with someone in one of their courses.

ALTER TABLE campus_plaza_posts
  ADD COLUMN IF NOT EXISTS best_comment_id bigint REFERENCES campus_plaza_comments(id) ON DELETE SET NULL;

-- Only people who joined can be matched, and only on the courses they chose to list.
CREATE TABLE IF NOT EXISTS campus_buddy_pool (
  subject text PRIMARY KEY REFERENCES campus_people(subject) ON DELETE CASCADE,
  courses text[] NOT NULL DEFAULT '{}',
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 140),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_buddy_pool_courses_idx
  ON campus_buddy_pool USING gin (courses);

-- Who you were shown, so the next match is someone new.
CREATE TABLE IF NOT EXISTS campus_buddy_matches (
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  other text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  courses text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, other)
);

CREATE INDEX IF NOT EXISTS campus_buddy_matches_recent_idx
  ON campus_buddy_matches (subject, created_at DESC);
