-- Revoke sessions that may have been minted through the account-wide 24-hour grant.
DELETE FROM course_schedule_sessions;

-- Email verification is now required for every new sign-in; no reusable grant is kept.
DROP TABLE IF EXISTS email_verification_grants;
