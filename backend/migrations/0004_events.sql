-- Events (fiestas, bazaars, night markets), stored like places: the town gets its own column,
-- the rest of the event is JSON. Changes bump the same meta.version as places.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  area_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
