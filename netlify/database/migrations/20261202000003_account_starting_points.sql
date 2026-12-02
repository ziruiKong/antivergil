ALTER TABLE campus_people
  ALTER COLUMN points SET DEFAULT 5;

UPDATE campus_people person
SET points = 5
WHERE person.subject <> 'official:antivergil'
  AND person.points = 0
  AND NOT EXISTS (
    SELECT 1
    FROM campus_point_events event
    WHERE event.subject = person.subject
  );
