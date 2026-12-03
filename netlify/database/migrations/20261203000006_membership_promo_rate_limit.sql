CREATE TABLE IF NOT EXISTS membership_promo_request_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS membership_promo_request_log_ip_idx
  ON membership_promo_request_log (ip_hash, requested_at DESC);
