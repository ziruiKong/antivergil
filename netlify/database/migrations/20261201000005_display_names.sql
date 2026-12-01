ALTER TABLE campus_people
  ADD COLUMN IF NOT EXISTS display_name_change_count integer NOT NULL DEFAULT 0
  CHECK (display_name_change_count >= 0);

ALTER TABLE campus_point_events
  DROP CONSTRAINT IF EXISTS campus_point_events_delta_check;

ALTER TABLE campus_point_events
  ADD CONSTRAINT campus_point_events_delta_nonzero CHECK (delta <> 0);
