ALTER TABLE ai_point_subscriptions
  DROP CONSTRAINT IF EXISTS ai_point_subscriptions_provider_check;
ALTER TABLE ai_point_subscriptions
  ADD CONSTRAINT ai_point_subscriptions_provider_check
  CHECK (provider IN ('stripe', 'promo'));

ALTER TABLE ai_point_subscription_charges
  DROP CONSTRAINT IF EXISTS ai_point_subscription_charges_provider_check;
ALTER TABLE ai_point_subscription_charges
  ADD CONSTRAINT ai_point_subscription_charges_provider_check
  CHECK (provider IN ('stripe', 'promo'));

ALTER TABLE ai_point_subscription_charges
  DROP CONSTRAINT IF EXISTS ai_point_subscription_charges_status_check;
ALTER TABLE ai_point_subscription_charges
  ADD CONSTRAINT ai_point_subscription_charges_status_check
  CHECK (status IN ('paid', 'refunded', 'expired'));

WITH eligible AS (
  SELECT grant_record.subject, grant_record.email,
    grant_record.starts_at, grant_record.ends_at,
    CASE WHEN grant_record.ends_at > now() THEN 'active' ELSE 'expired' END AS status
  FROM membership_promo_grants grant_record
  WHERE NOT EXISTS (
    SELECT 1
    FROM ai_point_subscriptions subscription
    WHERE subscription.provider = 'promo'
      AND subscription.provider_subscription_id = 'promo:' || grant_record.subject
  )
), inserted_subscriptions AS (
  INSERT INTO ai_point_subscriptions
    (subject, provider, provider_customer_id, provider_subscription_id,
      pack_id, points_per_cycle, status, current_period_start,
      current_period_end, cancel_at_period_end)
  SELECT subject, 'promo', 'promo', 'promo:' || subject,
    'member-promo-7-day', 2000, status, starts_at, ends_at, true
  FROM eligible
  ON CONFLICT (provider, provider_subscription_id) DO NOTHING
  RETURNING subject, provider_subscription_id, status, current_period_start, current_period_end
), inserted_charges AS (
  INSERT INTO ai_point_subscription_charges
    (subject, provider, provider_subscription_id, provider_invoice_id,
      provider_payment_intent_id, points, points_remaining, amount_cents,
      currency, status, period_start, period_end)
  SELECT subject, 'promo', provider_subscription_id,
    'promo:' || subject, NULL, 2000,
    CASE WHEN status = 'active' THEN 2000 ELSE 0 END,
    2000, 'usd',
    CASE WHEN status = 'active' THEN 'paid' ELSE 'expired' END,
    current_period_start, current_period_end
  FROM inserted_subscriptions
  ON CONFLICT (provider, provider_invoice_id) DO NOTHING
  RETURNING subject, status
), credited AS (
  UPDATE campus_people person
  SET points = person.points + 2000
  FROM inserted_charges charge
  WHERE person.subject = charge.subject AND charge.status = 'paid'
  RETURNING person.subject
), recorded AS (
  INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
  SELECT subject, 2000, 'points_subscription',
    md5('membership-promo:' || subject)::uuid, '7-day Supporter'
  FROM credited
  ON CONFLICT DO NOTHING
  RETURNING subject
)
SELECT count(*) AS credited FROM credited;

CREATE OR REPLACE FUNCTION expire_membership_points(subject_arg text)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  expired_points integer;
  current_points integer;
  deducted integer;
BEGIN
  SELECT COALESCE(SUM(charge.points_remaining), 0)::integer
  INTO expired_points
  FROM ai_point_subscription_charges charge
  LEFT JOIN ai_point_subscriptions subscription
    ON subscription.provider = charge.provider
    AND subscription.provider_subscription_id = charge.provider_subscription_id
  WHERE charge.subject = subject_arg
    AND charge.status = 'paid'
    AND charge.points_remaining > 0
    AND NOT (
      subscription.status IN ('active', 'trialing', 'past_due')
      AND subscription.current_period_end > now()
    );

  IF expired_points <= 0 THEN
    RETURN 0;
  END IF;

  UPDATE ai_point_subscription_charges charge
  SET status = 'expired', points_remaining = 0
  FROM ai_point_subscriptions subscription
  WHERE charge.subject = subject_arg
    AND charge.status = 'paid'
    AND charge.points_remaining > 0
    AND subscription.provider = charge.provider
    AND subscription.provider_subscription_id = charge.provider_subscription_id
    AND NOT (
      subscription.status IN ('active', 'trialing', 'past_due')
      AND subscription.current_period_end > now()
    );

  SELECT points INTO current_points
  FROM campus_people
  WHERE subject = subject_arg;
  deducted := LEAST(expired_points, GREATEST(current_points, 0));

  IF deducted > 0 THEN
    UPDATE campus_people
    SET points = GREATEST(0, points - deducted)
    WHERE subject = subject_arg;
    INSERT INTO campus_point_events (subject, delta, reason, course)
    VALUES (subject_arg, -deducted, 'membership_points_expired', 'Membership ended');
  END IF;

  RETURN deducted;
END;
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
  IF NEW.delta >= 0 OR NEW.reason IN (
    'points_purchase', 'points_subscription', 'points_refund', 'membership_points_expired'
  ) THEN
    RETURN NEW;
  END IF;

  needed := -NEW.delta;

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

  IF needed > 0 THEN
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
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION membership_point_balances(subject_arg text)
RETURNS TABLE(permanent_points integer, membership_points integer)
LANGUAGE sql
STABLE
AS $$
  SELECT
    GREATEST(0, person.points - COALESCE(expired.points, 0) - COALESCE(active.points, 0))::integer,
    COALESCE(active.points, 0)::integer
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
  LEFT JOIN LATERAL (
    SELECT SUM(charge.points_remaining)::integer AS points
    FROM ai_point_subscription_charges charge
    JOIN ai_point_subscriptions subscription
      ON subscription.provider = charge.provider
      AND subscription.provider_subscription_id = charge.provider_subscription_id
    WHERE charge.subject = person.subject
      AND charge.status = 'paid'
      AND charge.points_remaining > 0
      AND subscription.status IN ('active', 'trialing', 'past_due')
      AND subscription.current_period_end > now()
  ) active ON true
  WHERE person.subject = subject_arg
$$;
