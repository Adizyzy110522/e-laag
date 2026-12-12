-- Badges: the municipal logos on E-Laag's Home, one row per town. A town without a row shows
-- with its placeholder in the usual order, so nothing changes until the owner saves from Dev.
CREATE TABLE badges (
  area_id TEXT PRIMARY KEY,
  logo TEXT,
  shown INTEGER NOT NULL,
  sort INTEGER NOT NULL
);
