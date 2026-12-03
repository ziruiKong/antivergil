CREATE OR REPLACE FUNCTION campus_usable_points(subject_arg text)
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT GREATEST(
    0,
    COALESCE(person.points, 0) - COALESCE(expired.points, 0)
  )::integer
  FROM campus_people person
  LEFT JOIN LATERAL (
    SELECT SUM(charge.points_remaining)::integer AS points
    FROM ai_point_subscription_charges charge
    LEFT JOIN ai_point_subscriptions subscription
      ON subscription.provider = charge.provider
      AND subscription.provider_subscription_id = charge.provider_subscription_id
    WHERE charge.subject = person.subject
      AND charge.status = 'paid'
      AND NOT (
        subscription.status IN ('active', 'trialing', 'past_due')
        AND subscription.current_period_end > now()
      )
  ) expired ON true
  WHERE person.subject = subject_arg
$$;

CREATE OR REPLACE FUNCTION consume_ai_point_purchase()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  needed integer;
  purchase record;
  subscription_charge record;
  deducted integer;
BEGIN
  IF NEW.delta >= 0 OR NEW.reason IN ('points_purchase', 'points_subscription', 'points_refund') THEN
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

  IF needed > 0 THEN
    FOR subscription_charge IN
      SELECT charge.id, charge.points_remaining
      FROM ai_point_subscription_charges charge
      JOIN ai_point_subscriptions subscription
        ON subscription.provider = charge.provider
        AND subscription.provider_subscription_id = charge.provider_subscription_id
      WHERE charge.subject = NEW.subject
        AND charge.status = 'paid'
        AND charge.points_remaining > 0
        AND subscription.status IN ('active', 'trialing', 'past_due')
        AND subscription.current_period_end > now()
      ORDER BY charge.created_at ASC, charge.id ASC
      FOR UPDATE
    LOOP
      deducted := LEAST(needed, subscription_charge.points_remaining);
      UPDATE ai_point_subscription_charges
      SET points_remaining = points_remaining - deducted
      WHERE id = subscription_charge.id;
      needed := needed - deducted;
      EXIT WHEN needed = 0;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;
