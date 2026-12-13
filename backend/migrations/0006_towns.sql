-- Towns: the municipalities E-Laag covers, owned by the owner in Dev. Each town has its badge
-- logo, its Show Areas cover, whether it shows, and its place in the order.
-- The three first towns are carried over from badges (logo, shown, order); a town the owner
-- never saved a badge for shows, after the saved ones, in the usual order.
-- The old badges table is left alone so an older Worker could still read it.
CREATE TABLE towns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo TEXT,
  cover TEXT,
  shown INTEGER NOT NULL,
  sort INTEGER NOT NULL
);

INSERT INTO towns (id, name, logo, cover, shown, sort)
SELECT t.id, t.name, b.logo, NULL, COALESCE(b.shown, 1), COALESCE(b.sort, 100 + t.first)
FROM (
  SELECT 'matalom' AS id, 'Matalom' AS name, 0 AS first
  UNION ALL SELECT 'bato', 'Bato', 1
  UNION ALL SELECT 'hilongos', 'Hilongos', 2
) AS t
LEFT JOIN badges AS b ON b.area_id = t.id;
