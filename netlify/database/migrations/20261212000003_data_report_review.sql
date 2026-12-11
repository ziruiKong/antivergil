-- Review of reported data problems: who looked at a report, when, and what they found.
ALTER TABLE course_data_reports ADD COLUMN IF NOT EXISTS review_note text NOT NULL DEFAULT '';
ALTER TABLE course_data_reports ADD COLUMN IF NOT EXISTS reviewed_by text;
ALTER TABLE course_data_reports ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
CREATE INDEX IF NOT EXISTS course_data_reports_section_idx
  ON course_data_reports (term, course_code, call_number, field);
