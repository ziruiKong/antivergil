ALTER TABLE ai_point_subscriptions
  ADD COLUMN IF NOT EXISTS current_period_start timestamptz;
