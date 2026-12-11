-- Images and PDFs attached to Plaza posts (see netlify/functions/lib/plaza-files.mjs).
-- Every file passes the official AI safety review before it is stored here.
CREATE TABLE IF NOT EXISTS campus_plaza_files (
  id uuid PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  name text NOT NULL,
  mime_type text NOT NULL,
  size integer NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_plaza_files_subject_idx ON campus_plaza_files (subject, created_at DESC);
