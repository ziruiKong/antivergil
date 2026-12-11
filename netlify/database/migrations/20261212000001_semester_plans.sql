-- The Planner's semester plan (which courses go in which semester), one row per account.
-- `updated` is the client's edit time in ms; the newer copy wins so an old tab never overwrites a newer edit.
CREATE TABLE IF NOT EXISTS semester_plans (
  subject text PRIMARY KEY,
  plan jsonb NOT NULL,
  updated bigint NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
