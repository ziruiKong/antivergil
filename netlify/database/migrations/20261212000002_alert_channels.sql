-- Seat alerts on more channels than email: browser push and the extension's alert feed.
CREATE TABLE IF NOT EXISTS course_alert_push_subscriptions (
  endpoint text PRIMARY KEY,
  subject text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_ok_at timestamptz
);
CREATE INDEX IF NOT EXISTS course_alert_push_subscriptions_subject ON course_alert_push_subscriptions (subject);

-- Email stays on by default; a student who only wants push can turn it off.
CREATE TABLE IF NOT EXISTS course_alert_channels (
  subject text PRIMARY KEY,
  email boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE course_alert_deliveries ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
CREATE INDEX IF NOT EXISTS course_alert_deliveries_subject_id ON course_alert_deliveries (subject, id);
