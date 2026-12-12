-- Daily free AI allowance: a charge with cost_points = 0 came from the day's free messages.
ALTER TABLE campus_ai_official_charges DROP CONSTRAINT IF EXISTS campus_ai_official_charges_cost_points_check;
ALTER TABLE campus_ai_official_charges ADD CONSTRAINT campus_ai_official_charges_cost_points_check CHECK (cost_points IN (0, 1));
CREATE INDEX IF NOT EXISTS campus_ai_official_charges_free_idx
  ON campus_ai_official_charges (subject, created_at DESC) WHERE cost_points = 0;
