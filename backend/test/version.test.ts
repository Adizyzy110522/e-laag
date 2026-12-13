import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

describe("GET /v1/version", () => {
  it("version starts at 1", async () => {
    const res = await call("/v1/version");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ version: 1, devOnline: false });
  });

  it("unknown route is 404", async () => {
    const res = await call("/v1/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("wrong method is 405", async () => {
    const res = await call("/v1/version", { method: "POST" });
    expect(res.status).toBe(405);
  });
});
