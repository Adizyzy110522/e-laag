import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string) => exports.default.fetch(`https://api.test${path}`);

describe("content", () => {
  it("returns places and events with the current version, for anyone", async () => {
    const res = await call("/v1/content");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: number; places: unknown[]; events: unknown[] };
    const { version } = (await (await call("/v1/version")).json()) as { version: number };
    expect(body.version).toBe(version);
    expect(body.places).toHaveLength(24);
    expect(body.events).toEqual([]);
  });
});
