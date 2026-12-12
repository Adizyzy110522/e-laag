import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("schema", () => {
  // The sign-in clean-up deletes old attempts by time alone. Without an index on `at` that
  // reads the whole table on every sign-in, which an attack could use to burn the daily
  // D1 read allowance that E-Laag's public reads share.
  it("login_attempts has an index on at", async () => {
    const plan = await env.DB.prepare("EXPLAIN QUERY PLAN DELETE FROM login_attempts WHERE at < ?").bind(0).all<{
      detail: string;
    }>();
    expect(plan.results.map((r) => r.detail).join(" ")).toMatch(/USING (COVERING )?INDEX login_attempts_at/);
  });

  it("has an events table shaped like places", async () => {
    const cols = await env.DB.prepare("PRAGMA table_info(events)").all<{ name: string }>();
    expect(cols.results.map((c) => c.name)).toEqual(["id", "area_id", "data", "updated_at"]);
  });
});
