import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { validatePlace } from "../../shared/places";
import { places as samples } from "../../mobile/src/data/mock";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

describe("errors are always JSON", () => {
  it("a broken % escape in the path is 400 JSON, not a crash page", async () => {
    const res = await call("/v1/places/%E0%A4%A", { method: "DELETE" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request" });
  });

  it("a database failure is 500 JSON", async () => {
    await env.DB.exec("DROP TABLE places");
    const res = await call("/v1/places");
    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "server_error" });
  });

  it("405 says which methods are allowed", async () => {
    const res = await call("/v1/places", { method: "PATCH" });
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("GET, POST");
  });

  it("a blocked sign-in sends a Retry-After header", async () => {
    const signIn = () =>
      call("/v1/session", {
        method: "POST",
        headers: { "CF-Connecting-IP": "10.9.9.9" },
        body: JSON.stringify({ password: "wrong" }),
      });
    for (let i = 0; i < 5; i++) await signIn();
    const res = await signIn();
    expect(res.status).toBe(429);
    const { retryAfter } = (await res.json()) as { retryAfter: number };
    expect(res.headers.get("Retry-After")).toBe(String(retryAfter));
  });
});

describe("sample data", () => {
  // Dev must be able to re-save every seeded place, so each one has to pass the shared rules.
  it("every sample place passes validatePlace", () => {
    for (const p of samples) {
      const r = validatePlace(p);
      expect(r.ok, p.id).toBe(true);
    }
  });
});
