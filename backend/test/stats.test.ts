import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

async function signIn(): Promise<string> {
  const res = await call("/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "correct horse" }),
  });
  return `Bearer ${((await res.json()) as { token: string }).token}`;
}

const A = "3f2b8c1e-9a4d-4e7f-8b2a-1c3d5e7f9a0b";
const B = "0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d";

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM installs").run();
});

describe("GET /v1/stats", () => {
  it("is for the owner only", async () => {
    const res = await call("/v1/stats");
    expect(res.status).toBe(401);
  });

  it("counts installs, leaves downloads at 0 and reports the database size", async () => {
    for (const id of [A, B]) await call("/v1/version", { headers: { "X-Install-Id": id } });
    const res = await call("/v1/stats", { headers: { Authorization: await signIn() } });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as {
      live: number;
      installs: number;
      downloads: number;
      storage: unknown;
      database: { bytes: number; limitBytes: number };
    };
    expect(body.live).toBe(2);
    expect(body.installs).toBe(2);
    expect(body.downloads).toBe(0);
    // The test Worker has no Cloudflare analytics secrets, so storage is unknown.
    expect(body.storage).toBeNull();
    expect(body.database.limitBytes).toBe(500_000_000);
    expect(body.database.bytes).toBeGreaterThan(0);
  });
});
