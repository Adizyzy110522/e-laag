-- E-Laag installs, by a random anonymous ID each app makes for itself. Nothing in here says who
-- someone is: just when an install first and last checked for new content (ms since 1970).
-- Dev's stats count these: live (seen in the last 10 minutes) and installs (every row).
CREATE TABLE installs (
  id TEXT PRIMARY KEY,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX installs_last_seen ON installs(last_seen);
