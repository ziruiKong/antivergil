CREATE TABLE IF NOT EXISTS campus_ai_profiles (
  subject text PRIMARY KEY,
  provider text NOT NULL,
  model text NOT NULL,
  custom_endpoint text,
  encrypted_api_key text,
  key_iv text,
  key_tag text,
  input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0,
  request_count bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campus_ai_usage (
  id bigserial PRIMARY KEY,
  subject text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  action text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_ai_usage_subject_created_idx
  ON campus_ai_usage (subject, created_at DESC);
