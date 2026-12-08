-- Plaza news channels: headlines pulled from public feeds and APIs, refreshed on a schedule.
-- Old items are deleted on every refresh (see netlify/functions/lib/plaza-news.mjs).
CREATE TABLE IF NOT EXISTS plaza_news (
  id text PRIMARY KEY,
  channel text NOT NULL,
  source_id text NOT NULL,
  source_name text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  url text NOT NULL,
  image text NOT NULL DEFAULT '',
  author text NOT NULL DEFAULT '',
  discussion_url text NOT NULL DEFAULT '',
  score integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plaza_news_channel_time_idx
  ON plaza_news (channel, (COALESCE(published_at, first_seen_at)) DESC);

CREATE TABLE IF NOT EXISTS plaza_news_meta (
  key text PRIMARY KEY,
  refreshed_at timestamptz NOT NULL DEFAULT 'epoch',
  report jsonb
);

-- Columbia news also appears in the Plaza feed as posts by a "Columbia News" account,
-- so students can reply and vote. Each story is posted once; the map records which.
INSERT INTO campus_people (subject, invite_code, display_name, points)
VALUES ('bot:columbia-news', 'COLUMBIANEWS', 'Columbia News', 0)
ON CONFLICT (subject) DO UPDATE SET display_name = excluded.display_name;

CREATE TABLE IF NOT EXISTS plaza_news_posts (
  news_id text PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES campus_plaza_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plaza_news_posts_post_idx ON plaza_news_posts (post_id);
