// Counts E-Laag installs for Dev's stats. Each install sends a random anonymous ID with its
// version check; we keep only when that ID was first and last seen.
import { INSTALL_WRITE_GAP_MS, LIVE_MS } from "../../shared/stats";

// Adds a new install, or moves its "last seen" forward. A phone checking often only writes once
// every few minutes, which keeps us far inside D1's free daily writes.
export async function recordInstall(db: D1Database, id: string, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO installs (id, first_seen, last_seen) VALUES (?1, ?2, ?2)
       ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen WHERE installs.last_seen < ?3`,
    )
    .bind(id, now, now - INSTALL_WRITE_GAP_MS)
    .run();
}

// Live installs (seen in the last 10 minutes), every install, and the database's size, which D1
// reports with every query result.
export async function countInstalls(db: D1Database, now: number): Promise<{ live: number; installs: number; dbBytes: number }> {
  const result = await db
    .prepare("SELECT COUNT(*) AS installs, COALESCE(SUM(last_seen >= ?1), 0) AS live FROM installs")
    .bind(now - LIVE_MS)
    .all<{ installs: number; live: number }>();
  const row = result.results[0];
  return {
    live: Number(row?.live ?? 0),
    installs: Number(row?.installs ?? 0),
    dbBytes: Number(result.meta.size_after ?? 0),
  };
}
