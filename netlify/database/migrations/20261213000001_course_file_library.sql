-- Course files become a library: each file has a type (a syllabus, notes, a study guide, a past
-- exam or other), the term and instructor it belongs to, the facts the AI read out of it, and its
-- text for search. Students can ask for a course's syllabus and are told when one arrives.

ALTER TABLE course_files
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'file',
  ADD COLUMN IF NOT EXISTS term text,
  ADD COLUMN IF NOT EXISTS instructor text,
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS facts jsonb,
  ADD COLUMN IF NOT EXISTS body_text text,
  ADD COLUMN IF NOT EXISTS page_count integer,
  ADD COLUMN IF NOT EXISTS byte_size integer;

ALTER TABLE course_files DROP CONSTRAINT IF EXISTS course_files_kind_check;
ALTER TABLE course_files
  ADD CONSTRAINT course_files_kind_check CHECK (kind IN ('syllabus', 'notes', 'study_guide', 'exam', 'file'));

ALTER TABLE course_files DROP CONSTRAINT IF EXISTS course_files_term_check;
ALTER TABLE course_files
  ADD CONSTRAINT course_files_term_check CHECK (term IS NULL OR term ~ '^20[0-9]{2}-(Spring|Summer|Fall)$');

-- Search: course code, title, file name and instructor weigh more than the body text.
ALTER TABLE course_files
  ADD COLUMN IF NOT EXISTS search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(course, '') || ' ' || coalesce(course_title, '') || ' '
      || coalesce(name, '') || ' ' || coalesce(instructor, '')), 'A')
    || setweight(to_tsvector('english', left(coalesce(body_text, ''), 60000)), 'B')
  ) STORED;

CREATE INDEX IF NOT EXISTS course_files_search_idx ON course_files USING gin (search);
CREATE INDEX IF NOT EXISTS course_files_kind_recent_idx ON course_files (kind, created_at DESC);
CREATE INDEX IF NOT EXISTS course_files_course_kind_idx ON course_files (course, kind);

CREATE TABLE IF NOT EXISTS course_syllabus_requests (
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  course text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz,
  PRIMARY KEY (subject, course)
);

CREATE INDEX IF NOT EXISTS course_syllabus_requests_open_idx
  ON course_syllabus_requests (course) WHERE notified_at IS NULL;
