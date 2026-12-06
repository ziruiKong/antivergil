-- Google Calendar access granted at sign-in. The refresh token is stored encrypted, so the site
-- can hand the browser a short-lived access token without asking the user to authorize again.
CREATE TABLE IF NOT EXISTS campus_google_calendar_access (
  subject text PRIMARY KEY,
  refresh_token_enc text NOT NULL,
  scope text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
