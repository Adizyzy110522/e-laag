import { places as samples } from "../../data/mock";
import { API_URL } from "../api";
import { cleanPlaceList, fetchPlaces, fetchVersion, isPlaceList } from "../places";

function fakeFetch(status: number, body: unknown) {
  const calls: string[] = [];
  const fn = jest.fn(async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("fetchVersion", () => {
  it("asks the backend for the data version", async () => {
    const { fn, calls } = fakeFetch(200, { version: 7 });
    await expect(fetchVersion(fn)).resolves.toBe(7);
    expect(calls).toEqual([`${API_URL}/v1/version`]);
  });

  it("throws on a bad answer", async () => {
    await expect(fetchVersion(fakeFetch(500, {}).fn)).rejects.toThrow();
    await expect(fetchVersion(fakeFetch(200, { version: "x" }).fn)).rejects.toThrow();
  });
});

describe("fetchPlaces", () => {
  it("returns the version and places", async () => {
    const { fn, calls } = fakeFetch(200, { version: 3, places: samples });
    await expect(fetchPlaces(fn)).resolves.toEqual({ version: 3, places: samples });
    expect(calls).toEqual([`${API_URL}/v1/places`]);
  });

  it("throws on a server error or something that isn't a place list", async () => {
    await expect(fetchPlaces(fakeFetch(500, {}).fn)).rejects.toThrow();
    await expect(fetchPlaces(fakeFetch(200, { version: 3, places: "x" }).fn)).rejects.toThrow();
  });

  it("gives up after 10 seconds on a stalled connection", async () => {
    jest.useFakeTimers();
    try {
      const stalled = jest.fn(
        (_u: string, init: RequestInit) =>
          new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
      ) as unknown as typeof fetch;
      const p = fetchPlaces(stalled).catch((e) => e);
      await jest.advanceTimersByTimeAsync(10_500);
      expect(await p).toBeInstanceOf(Error);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("isPlaceList", () => {
  it("accepts a real list and rejects junk", () => {
    expect(isPlaceList({ version: 1, places: samples })).toBe(true);
    expect(isPlaceList({ version: 1, places: [] })).toBe(true);
    for (const bad of [null, {}, { version: 1 }, { version: "1", places: [] }, { version: 1, places: [{ name: "No id", images: [] }] }]) {
      expect(isPlaceList(bad)).toBe(false);
    }
  });
});

describe("cleanPlaceList", () => {
  const good = samples[0];

  it("drops a place the screens can't show and keeps the rest", () => {
    const { areaId: _gone, ...noArea } = good;
    const out = cleanPlaceList({ version: 4, places: [{ ...noArea, id: "bad" }, samples[1], { id: 5 }] });
    expect(out?.version).toBe(4);
    expect(out?.places.map((p) => p.id)).toEqual([samples[1].id]);
  });

  it("fills missing lists so pages never read undefined", () => {
    const { amenities: _a, hours: _h, policies: _p, ...bare } = good;
    const p = cleanPlaceList({ version: 1, places: [bare] })!.places[0];
    expect(p.id).toBe(good.id);
    expect(p.amenities).toEqual([]);
    expect(p.hours).toEqual([]);
    expect(p.policies).toEqual([]);
  });

  it("keeps a place whose amenity this app doesn't know, skipping that amenity", () => {
    const p = cleanPlaceList({ version: 1, places: [{ ...good, amenities: ["wifi", "hoverboards"] }] })!.places[0];
    expect(p.amenities).toEqual(["wifi"]);
  });

  it("returns null for something that isn't a place list at all", () => {
    expect(cleanPlaceList(null)).toBeNull();
    expect(cleanPlaceList({ version: "1", places: [] })).toBeNull();
    expect(cleanPlaceList({ version: 1, places: "x" })).toBeNull();
  });
});
