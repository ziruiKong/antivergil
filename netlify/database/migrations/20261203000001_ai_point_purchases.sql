CREATE TABLE IF NOT EXISTS ai_point_purchases (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe')),
  provider_event_id text NOT NULL,
  provider_session_id text NOT NULL,
  provider_payment_intent_id text,
  pack_id text NOT NULL,
  points integer NOT NULL CHECK (points > 0),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL CHECK (currency ~ '^[a-z]{3}$'),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded', 'disputed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_session_id)
);

CREATE INDEX IF NOT EXISTS ai_point_purchases_subject_recent_idx
  ON ai_point_purchases (subject, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS ai_point_purchases_payment_intent_idx
  ON ai_point_purchases (provider_payment_intent_id)
  WHERE provider_payment_intent_id IS NOT NULL;
