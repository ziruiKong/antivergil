CREATE TABLE IF NOT EXISTS campus_moderation_strikes (
  id bigserial PRIMARY KEY,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  source_id uuid NOT NULL,
  categories text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS campus_moderation_strikes_subject_source_uidx
  ON campus_moderation_strikes (subject, source_id);

CREATE INDEX IF NOT EXISTS campus_moderation_strikes_subject_recent_idx
  ON campus_moderation_strikes (subject, created_at DESC);

CREATE TABLE IF NOT EXISTS campus_account_restrictions (
  subject text PRIMARY KEY REFERENCES campus_people(subject) ON DELETE CASCADE,
  uploads_muted_until timestamptz,
  community_muted_until timestamptz,
  points_muted_until timestamptz,
  reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION new_york_day_start()
RETURNS timestamptz
LANGUAGE sql
STABLE
AS $$
  SELECT (((now() AT TIME ZONE 'America/New_York')::date)::timestamp AT TIME ZONE 'America/New_York')
$$;

CREATE OR REPLACE FUNCTION enforce_point_earning_limits()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  plaza_points integer;
BEGIN
  IF NEW.delta <= 0 OR NEW.reason IN (
    'points_purchase', 'points_subscription', 'points_refund', 'membership_points_expired'
  ) THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM campus_account_restrictions restriction
    WHERE restriction.subject = NEW.subject
      AND restriction.points_muted_until > now()
  ) THEN
    RETURN NULL;
  END IF;

  IF NEW.reason IN ('plaza_post', 'plaza_reply') THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.subject || ':' || new_york_day_start()::text));
    SELECT COALESCE(SUM(event.delta), 0)::integer
    INTO plaza_points
    FROM campus_point_events event
    WHERE event.subject = NEW.subject
      AND event.reason IN ('plaza_post', 'plaza_reply')
      AND event.delta > 0
      AND event.created_at >= new_york_day_start();
    IF plaza_points >= 5 THEN
      RETURN NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS campus_point_events_earn_limits ON campus_point_events;

CREATE TRIGGER campus_point_events_earn_limits
BEFORE INSERT ON campus_point_events
FOR EACH ROW
EXECUTE FUNCTION enforce_point_earning_limits();

CREATE OR REPLACE FUNCTION record_moderation_strike(
  subject_arg text,
  source_arg uuid,
  categories_arg text[]
)
RETURNS TABLE(
  strike_count integer,
  restriction_active boolean,
  uploads_muted_until timestamptz,
  community_muted_until timestamptz,
  points_muted_until timestamptz
)
LANGUAGE plpgsql
AS $$
DECLARE
  strike_total integer;
  uploads_until timestamptz;
  community_until timestamptz;
  points_until timestamptz;
  reason_text text;
BEGIN
  INSERT INTO campus_moderation_strikes (subject, source_id, categories)
  VALUES (subject_arg, source_arg, COALESCE(categories_arg, '{}'::text[]))
  ON CONFLICT (subject, source_id) DO NOTHING;

  SELECT count(*)::integer
  INTO strike_total
  FROM campus_moderation_strikes strike
  WHERE strike.subject = subject_arg
    AND strike.created_at >= now() - interval '24 hours';

  IF strike_total >= 3 THEN
    uploads_until := now() + interval '3 days';
    community_until := uploads_until;
    points_until := (((now() AT TIME ZONE 'America/New_York')::date + 1)::timestamp AT TIME ZONE 'America/New_York');
    reason_text := 'Third prohibited-content detection in 24 hours';
    INSERT INTO campus_account_restrictions
      (subject, uploads_muted_until, community_muted_until, points_muted_until, reason, updated_at)
    VALUES
      (subject_arg, uploads_until, community_until, points_until, reason_text, now())
    ON CONFLICT (subject) DO UPDATE
    SET uploads_muted_until = GREATEST(campus_account_restrictions.uploads_muted_until, excluded.uploads_muted_until),
      community_muted_until = GREATEST(campus_account_restrictions.community_muted_until, excluded.community_muted_until),
      points_muted_until = GREATEST(campus_account_restrictions.points_muted_until, excluded.points_muted_until),
      reason = excluded.reason,
      updated_at = now();
  END IF;

  RETURN QUERY
  SELECT strike_total,
    COALESCE(restriction.uploads_muted_until > now(), false)
      OR COALESCE(restriction.community_muted_until > now(), false)
      OR COALESCE(restriction.points_muted_until > now(), false),
    restriction.uploads_muted_until,
    restriction.community_muted_until,
    restriction.points_muted_until
  FROM (SELECT 1) seed
  LEFT JOIN campus_account_restrictions restriction ON restriction.subject = subject_arg;
END;
$$;
