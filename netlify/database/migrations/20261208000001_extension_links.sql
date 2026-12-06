-- One-time hand-off codes that link the Vergil browser extension to a signed-in website account.
-- The extension keeps device_code (only its hash is stored); the user confirms user_code on antivergil.cc.
CREATE TABLE IF NOT EXISTS extension_link_requests (
  device_hash text PRIMARY KEY,
  user_code text NOT NULL UNIQUE,
  browser text NOT NULL CHECK (browser IN ('chrome', 'edge')),
  approved_subject text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS extension_link_requests_expiry_idx
  ON extension_link_requests (expires_at);
