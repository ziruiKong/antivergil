-- Members choose which card they use at the kiosk. The card chosen last is in use;
-- an account that never chose uses the best card it holds.
ALTER TABLE campus_member_cards
  ADD COLUMN IF NOT EXISTS selected_at timestamptz;
