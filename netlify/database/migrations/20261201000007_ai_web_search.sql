ALTER TABLE campus_ai_profiles
  ADD COLUMN IF NOT EXISTS allow_web_search boolean NOT NULL DEFAULT true;
