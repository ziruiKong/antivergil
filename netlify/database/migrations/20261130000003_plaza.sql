CREATE TABLE IF NOT EXISTS campus_plaza_posts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  topic text NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 40),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 140),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 6000),
  course jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_plaza_posts_recent_idx
  ON campus_plaza_posts (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS campus_plaza_posts_topic_recent_idx
  ON campus_plaza_posts (topic, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS campus_plaza_comments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES campus_plaza_posts(id) ON DELETE CASCADE,
  author text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_plaza_comments_post_recent_idx
  ON campus_plaza_comments (post_id, created_at, id);

CREATE TABLE IF NOT EXISTS campus_plaza_votes (
  post_id bigint NOT NULL REFERENCES campus_plaza_posts(id) ON DELETE CASCADE,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, subject)
);

CREATE INDEX IF NOT EXISTS campus_plaza_votes_post_idx
  ON campus_plaza_votes (post_id);
