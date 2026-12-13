import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { countInstalls, recordInstall } from "../src/installs";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);
const versionWith = (id: string) => call("/v1/version", { headers: { "X-Install-Id": id } });

const A = "3f2b8c1e-9a4d-4e7f-8b2a-1c3d5e7f9a0b";
const B = "0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d";
const MIN = 60_000;

const rows = async () =>
  (await env.DB.prepare("SELECT id, first_seen, last_seen FROM installs ORDER BY id").all<{ id: string; first_seen: number; last_seen: number }>())
    .results;

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM installs").run();
});

describe("recordInstall", () => {
  it("moves last_seen forward at most every 4 minutes, and keeps first_seen", async () => {
    await recordInstall(env.DB, A, 0);
    await recordInstall(env.DB, A, MIN);
    expect(await rows()).toEqual([{ id: A, first_seen: 0, last_seen: 0 }]);
    await recordInstall(env.DB, A, 4 * MIN + 1);
    expect(await rows()).toEqual([{ id: A, first_seen: 0, last_seen: 4 * MIN + 1 }]);
  });
});

describe("countInstalls", () => {
  it("counts installs seen in the last 10 minutes as live, and all of them as installs", async () => {
    const now = 100 * MIN;
    await recordInstall(env.DB, A, now - 9 * MIN);
    await recordInstall(env.DB, B, now - 11 * MIN);
    const c = await countInstalls(env.DB, now);
    expect(c.live).toBe(1);
    expect(c.installs).toBe(2);
    expect(c.dbBytes).toBeGreaterThan(0);
  });

  it("is zero with no installs", async () => {
    const c = await countInstalls(env.DB, 0);
    expect(c.live).toBe(0);
    expect(c.installs).toBe(0);
  });
});

describe("GET /v1/version with an install ID", () => {
  it("records the install and answers the same as ever", async () => {
    const res = await versionWith(A);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 1, devOnline: false });
    expect((await rows()).map((r) => r.id)).toEqual([A]);
  });

  it("ignores a missing or malformed ID", async () => {
    for (const res of [await call("/v1/version"), await versionWith("abc"), await versionWith("a".repeat(2000))]) {
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ version: 1, devOnline: false });
    }
    expect(await rows()).toEqual([]);
  });

  it("still answers when the installs table is missing (deployed before the migration)", async () => {
    await env.DB.prepare("DROP TABLE installs").run();
    try {
      const res = await versionWith(A);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ version: 1, devOnline: false });
    } finally {
      await env.DB.prepare(
        "CREATE TABLE installs (id TEXT PRIMARY KEY, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL)",
      ).run();
    }
  });
});
