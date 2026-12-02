ALTER TABLE campus_plaza_posts
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE TABLE IF NOT EXISTS campus_plaza_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  actor text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post', 'reply')),
  post_id bigint NOT NULL REFERENCES campus_plaza_posts(id) ON DELETE CASCADE,
  comment_id bigint REFERENCES campus_plaza_comments(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX IF NOT EXISTS campus_plaza_notifications_recipient_recent_idx
  ON campus_plaza_notifications (recipient, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS campus_plaza_notifications_unread_idx
  ON campus_plaza_notifications (recipient, created_at DESC)
  WHERE read_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS campus_plaza_notifications_post_once_idx
  ON campus_plaza_notifications (recipient, post_id)
  WHERE kind = 'post';

CREATE UNIQUE INDEX IF NOT EXISTS campus_plaza_notifications_reply_once_idx
  ON campus_plaza_notifications (recipient, comment_id)
  WHERE kind = 'reply';
