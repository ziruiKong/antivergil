CREATE TABLE IF NOT EXISTS membership_promo_tokens (
  email text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  subject text NOT NULL,
  expires_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz
);

CREATE INDEX IF NOT EXISTS membership_promo_tokens_expiry_idx
  ON membership_promo_tokens (expires_at);

CREATE TABLE IF NOT EXISTS membership_promo_grants (
  subject text PRIMARY KEY REFERENCES campus_people(subject) ON DELETE CASCADE,
  email text NOT NULL,
  source text NOT NULL DEFAULT 'seven_day_promo'
    CHECK (source IN ('seven_day_promo')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS membership_promo_grants_expiry_idx
  ON membership_promo_grants (ends_at DESC);
