-- Inquiries: reports sent from E-Laag (and later Overseer) for the owner to read in Dev.
CREATE TABLE inquiries (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  place_id TEXT,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX inquiries_sent_at ON inquiries (sent_at);

-- When each connection sent an inquiry, used only for the send limits. It's kept apart from
-- the messages and cleared after a day.
CREATE TABLE inquiry_sends (
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX inquiry_sends_ip_at ON inquiry_sends (ip, at);
CREATE INDEX inquiry_sends_at ON inquiry_sends (at);

-- How many inquiries were saved each UTC day, for the 500-a-day limit. One small row per day,
-- so checking the limit reads one row instead of the whole day's send log.
CREATE TABLE inquiry_days (
  day TEXT PRIMARY KEY, -- "2026-12-12"
  n INTEGER NOT NULL
);
