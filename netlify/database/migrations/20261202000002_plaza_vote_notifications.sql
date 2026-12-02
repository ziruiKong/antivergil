ALTER TABLE campus_plaza_notifications
  DROP CONSTRAINT IF EXISTS campus_plaza_notifications_kind_check;

ALTER TABLE campus_plaza_notifications
  ADD CONSTRAINT campus_plaza_notifications_kind_check
    CHECK (kind IN ('post', 'reply', 'vote'));

ALTER TABLE campus_plaza_notifications
  ADD COLUMN IF NOT EXISTS vote smallint CHECK (vote IN (-1, 1));
