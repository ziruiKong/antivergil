CREATE TABLE IF NOT EXISTS campus_groups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  created_by text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campus_group_members (
  group_id bigint NOT NULL REFERENCES campus_groups(id) ON DELETE CASCADE,
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_id bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, subject)
);

CREATE INDEX IF NOT EXISTS campus_group_members_subject_idx
  ON campus_group_members (subject, group_id);

CREATE TABLE IF NOT EXISTS campus_group_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id bigint NOT NULL REFERENCES campus_groups(id) ON DELETE CASCADE,
  sender text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  attachment jsonb,
  file_data text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS campus_group_messages_group_recent_idx
  ON campus_group_messages (group_id, id DESC);

CREATE TABLE IF NOT EXISTS campus_chat_pins (
  subject text NOT NULL REFERENCES campus_people(subject) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('announcement', 'friend', 'group')),
  target_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, kind, target_id)
);

CREATE INDEX IF NOT EXISTS campus_chat_pins_subject_created_idx
  ON campus_chat_pins (subject, created_at);
