ALTER TABLE ai_point_purchases
  ADD COLUMN IF NOT EXISTS points_remaining integer;

UPDATE ai_point_purchases
SET points_remaining = points
WHERE points_remaining IS NULL;

ALTER TABLE ai_point_purchases
  ALTER COLUMN points_remaining SET DEFAULT 0,
  ALTER COLUMN points_remaining SET NOT NULL;

ALTER TABLE ai_point_purchases
  DROP CONSTRAINT IF EXISTS ai_point_purchases_points_remaining_check;

ALTER TABLE ai_point_purchases
  ADD CONSTRAINT ai_point_purchases_points_remaining_check
  CHECK (points_remaining >= 0 AND points_remaining <= points);

CREATE OR REPLACE FUNCTION consume_ai_point_purchase()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  needed integer;
  purchase record;
  deducted integer;
BEGIN
  IF NEW.delta >= 0 OR NEW.reason IN ('points_purchase', 'points_refund') THEN
    RETURN NEW;
  END IF;

  needed := -NEW.delta;

  FOR purchase IN
    SELECT id, points_remaining
    FROM ai_point_purchases
    WHERE subject = NEW.subject
      AND status = 'paid'
      AND points_remaining > 0
    ORDER BY created_at ASC, id ASC
    FOR UPDATE
  LOOP
    deducted := LEAST(needed, purchase.points_remaining);
    UPDATE ai_point_purchases
    SET points_remaining = points_remaining - deducted
    WHERE id = purchase.id;
    needed := needed - deducted;
    EXIT WHEN needed = 0;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS campus_point_events_consume_purchase ON campus_point_events;

CREATE TRIGGER campus_point_events_consume_purchase
AFTER INSERT ON campus_point_events
FOR EACH ROW
EXECUTE FUNCTION consume_ai_point_purchase();
