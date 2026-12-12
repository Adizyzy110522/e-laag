import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { places as samples } from "../../mobile/src/data/mock";

const getPlaces = async () => {
  const res = await exports.default.fetch("https://api.test/v1/places");
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  return (await res.json()) as { version: number; places: { id: string }[] };
};

describe("GET /v1/places", () => {
  it("seeded with the 24 sample places in order", async () => {
    const body = await getPlaces();
    expect(body.version).toBe(1);
    expect(body.places).toHaveLength(24);
    expect(body.places[0].id).toBe("matalom-1");
    expect(body.places[23].id).toBe("hilongos-8");
    expect(body.places.map((p) => p.id)).toEqual(samples.map((p) => p.id));
  });

  it("a seeded place round-trips intact", async () => {
    const body = await getPlaces();
    const want = samples.find((p) => p.id === "matalom-5")!;
    expect(want.images).toHaveLength(7);
    expect(body.places.find((p) => p.id === "matalom-5")).toEqual(want);
  });
});
