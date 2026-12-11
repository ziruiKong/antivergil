-- Students flag catalog or enrollment numbers that look wrong on a course page.
-- Each report records what the page showed, so a fix can be checked against the source.
CREATE TABLE IF NOT EXISTS course_data_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL,
  term text NOT NULL,
  course_code text NOT NULL,
  call_number text,
  field text NOT NULL CHECK (field IN ('seats', 'time', 'location', 'instructor', 'prerequisites', 'description', 'restrictions', 'other')),
  note text NOT NULL DEFAULT '',
  shown jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_through text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'fixed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS course_data_reports_open_idx
  ON course_data_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS course_data_reports_subject_idx
  ON course_data_reports (subject, created_at DESC);
