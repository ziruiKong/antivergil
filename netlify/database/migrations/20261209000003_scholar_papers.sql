-- Scholar paper lists and journal lookups, fetched by the backend and stored so visitors never
-- spend OpenAlex's small per-IP daily budget. See netlify/functions/lib/scholar-papers.mjs.
CREATE TABLE IF NOT EXISTS scholar_cache (
  key text PRIMARY KEY,
  kind text NOT NULL,
  query text NOT NULL,
  payload jsonb NOT NULL,
  source text NOT NULL DEFAULT 'openalex',
  fetched_at timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 0,
  last_hit_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scholar_cache_fetched_idx ON scholar_cache (fetched_at);
