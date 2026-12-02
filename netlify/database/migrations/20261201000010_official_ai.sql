CREATE TABLE IF NOT EXISTS campus_ai_official_charges (
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  cost_points integer NOT NULL DEFAULT 1 CHECK (cost_points = 1),
  provider text NOT NULL,
  model text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, request_id)
);

CREATE INDEX IF NOT EXISTS campus_ai_official_charges_recent_idx
  ON campus_ai_official_charges (subject, created_at DESC);
