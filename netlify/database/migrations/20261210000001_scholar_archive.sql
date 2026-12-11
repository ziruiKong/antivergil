-- Scholar Publish: student papers with permanent ids (YYMM.NNNN), every version kept, and signed
-- comments on the page. See netlify/functions/lib/scholar-archive.mjs and netlify/functions/papers.mjs.
CREATE TABLE IF NOT EXISTS scholar_works (
  id text PRIMARY KEY CHECK (id ~ '^[0-9]{4}\.[0-9]{4,5}$'),
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  kind text NOT NULL,
  field text NOT NULL,
  field_name text NOT NULL DEFAULT '',
  title text NOT NULL,
  authors jsonb NOT NULL DEFAULT '[]'::jsonb,
  abstract text NOT NULL,
  keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
  courses jsonb NOT NULL DEFAULT '[]'::jsonb,
  licence text NOT NULL DEFAULT 'CC BY 4.0',
  ai_disclosure text NOT NULL DEFAULT '',
  current_version integer NOT NULL DEFAULT 1,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scholar_works_subject_idx ON scholar_works (subject, created_at DESC);
CREATE INDEX IF NOT EXISTS scholar_works_updated_idx ON scholar_works (updated_at DESC);

-- One row per posted PDF. Earlier versions stay readable; readers see the latest by default.
CREATE TABLE IF NOT EXISTS scholar_work_versions (
  work_id text NOT NULL REFERENCES scholar_works(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  note text NOT NULL DEFAULT '',
  words integer NOT NULL DEFAULT 0,
  pages integer NOT NULL DEFAULT 0,
  file_name text NOT NULL,
  size integer NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (work_id, version)
);

-- Signed notes. A note can be pinned to a spot on a page of a given version (x, y as 0–1 of the page).
CREATE TABLE IF NOT EXISTS scholar_work_comments (
  id uuid PRIMARY KEY,
  work_id text NOT NULL REFERENCES scholar_works(id) ON DELETE CASCADE,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  version integer NOT NULL,
  page integer,
  x real CHECK (x IS NULL OR (x >= 0 AND x <= 1)),
  y real CHECK (y IS NULL OR (y >= 0 AND y <= 1)),
  quote text NOT NULL DEFAULT '',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scholar_work_comments_work_idx ON scholar_work_comments (work_id, created_at);
CREATE INDEX IF NOT EXISTS scholar_work_comments_subject_idx ON scholar_work_comments (subject, created_at DESC);
