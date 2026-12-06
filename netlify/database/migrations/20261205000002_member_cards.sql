-- Member cards: every account claims a card the first time it opens the points kiosk.
--   classic  : everyone
--   platinum : the account's own (non-membership) balance has ever reached 1,000 points
--   black    : while a membership is active
-- Platinum stays unlocked once earned; Black is only usable during a membership.
-- Platinum (1,500 points) and Black (5,000 points) can also be bought; a bought card is kept for good.

ALTER TABLE campus_people
  ADD COLUMN IF NOT EXISTS peak_permanent_points integer NOT NULL DEFAULT 0;

-- Backfill the peak from history. Membership credits and their expiry are left out of the
-- running balance. Spends are all counted against it, even ones that were paid from
-- membership points, so this can only under-estimate the true peak, never over-estimate it.
WITH running AS (
  SELECT subject,
    SUM(delta) OVER (PARTITION BY subject ORDER BY created_at, id) AS balance
  FROM campus_point_events
  WHERE reason NOT IN ('points_subscription', 'membership_points_expired')
), history AS (
  SELECT subject, MAX(balance)::integer AS peak
  FROM running
  GROUP BY subject
)
UPDATE campus_people person
SET peak_permanent_points = GREATEST(person.peak_permanent_points, history.peak)
FROM history
WHERE history.subject = person.subject;

-- The FROM clause of an UPDATE cannot refer to the row being updated, so read the balance in a subquery.
UPDATE campus_people person
SET peak_permanent_points = GREATEST(
  person.peak_permanent_points,
  COALESCE((SELECT balance.permanent_points FROM membership_point_balances(person.subject) balance), 0)
);

-- Keep the peak current whenever an account's points change. Row-level AFTER triggers run at
-- the end of the statement, so membership charges written in the same statement as the credit
-- are already visible and their points are not counted as the account's own.
CREATE OR REPLACE FUNCTION track_peak_permanent_points()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_permanent integer;
BEGIN
  IF NEW.points IS NOT DISTINCT FROM OLD.points THEN
    RETURN NULL;
  END IF;
  SELECT permanent_points INTO current_permanent
  FROM membership_point_balances(NEW.subject);
  UPDATE campus_people
  SET peak_permanent_points = current_permanent
  WHERE subject = NEW.subject
    AND peak_permanent_points < current_permanent;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS campus_people_track_peak_points ON campus_people;
CREATE TRIGGER campus_people_track_peak_points
  AFTER UPDATE OF points ON campus_people
  FOR EACH ROW
  EXECUTE FUNCTION track_peak_permanent_points();

CREATE TABLE IF NOT EXISTS campus_member_cards (
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('classic', 'platinum', 'black')),
  card_number text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  purchased boolean NOT NULL DEFAULT false,
  PRIMARY KEY (subject, tier)
);

ALTER TABLE campus_member_cards
  ADD COLUMN IF NOT EXISTS purchased boolean NOT NULL DEFAULT false;
