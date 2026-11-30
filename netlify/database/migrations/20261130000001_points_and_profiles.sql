ALTER TABLE campus_people
  ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 0 CHECK (points >= 0);

CREATE TABLE IF NOT EXISTS campus_profiles (
  subject text PRIMARY KEY REFERENCES campus_people(subject) ON DELETE CASCADE,
  profile jsonb NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_profiles_updated_idx
  ON campus_profiles (updated_at DESC);

CREATE TABLE IF NOT EXISTS campus_point_events (
  id bigserial PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  delta integer NOT NULL CHECK (delta IN (-1, 1)),
  reason text NOT NULL,
  source_id uuid,
  course text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_point_events_subject_recent_idx
  ON campus_point_events (subject, created_at DESC, id DESC);
