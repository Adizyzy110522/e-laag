-- Places: the fields we look up by get their own columns; the rest of the place is JSON.
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  area_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- One number that goes up on every change, so apps can ask "anything new?" cheaply.
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO meta (key, value) VALUES ('version', '1');

-- Failed sign-ins per IP, used to slow down password guessing.
CREATE TABLE login_attempts (
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_attempts_ip_at ON login_attempts (ip, at);
-- Lets the clean-up of old attempts find them by time without reading the whole table.
CREATE INDEX login_attempts_at ON login_attempts (at);
