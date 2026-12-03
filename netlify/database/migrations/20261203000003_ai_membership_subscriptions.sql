CREATE TABLE IF NOT EXISTS ai_point_subscriptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe')),
  provider_customer_id text NOT NULL,
  provider_subscription_id text NOT NULL,
  pack_id text NOT NULL,
  points_per_cycle integer NOT NULL CHECK (points_per_cycle > 0),
  status text NOT NULL,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_subscription_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_point_subscriptions_active_subject_uidx
  ON ai_point_subscriptions (provider, subject)
  WHERE status IN ('active', 'trialing', 'past_due');

CREATE INDEX IF NOT EXISTS ai_point_subscriptions_subject_recent_idx
  ON ai_point_subscriptions (subject, updated_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS ai_point_subscription_charges (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe')),
  provider_subscription_id text NOT NULL,
  provider_invoice_id text NOT NULL,
  provider_payment_intent_id text,
  points integer NOT NULL CHECK (points > 0),
  points_remaining integer NOT NULL CHECK (points_remaining >= 0),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL CHECK (currency ~ '^[a-z]{3}$'),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (points_remaining <= points),
  UNIQUE (provider, provider_invoice_id)
);

CREATE INDEX IF NOT EXISTS ai_point_subscription_charges_subject_recent_idx
  ON ai_point_subscription_charges (subject, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS ai_point_subscription_charges_payment_intent_idx
  ON ai_point_subscription_charges (provider_payment_intent_id)
  WHERE provider_payment_intent_id IS NOT NULL;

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
      SELECT id, points_remaining
      FROM ai_point_subscription_charges
      WHERE subject = NEW.subject
        AND status = 'paid'
        AND points_remaining > 0
      ORDER BY created_at ASC, id ASC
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
