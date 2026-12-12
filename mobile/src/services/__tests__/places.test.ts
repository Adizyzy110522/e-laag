import { places as samples } from "../../data/mock";
import { API_URL } from "../api";
import { cleanBadges, cleanEventList, cleanPlaceList, fetchContent, fetchVersion, isPlaceList } from "../places";
import type { Event } from "../../../../shared/events";

const fiesta: Event = {
  id: "bato-fiesta",
  areaId: "bato",
  title: "Bato Fiesta",
  images: [],
  start: "2026-12-08",
  end: "2026-12-21",
  details: "",
  activities: [{ title: "Parade", date: "2026-12-12", time: "08:00", venue: "Port" }],
  partnerPlaceIds: [],
  sponsors: [],
};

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

describe("fetchContent", () => {
  it("returns the version, places and events from one request", async () => {
    const { fn, calls } = fakeFetch(200, { version: 3, places: samples, events: [fiesta] });
    await expect(fetchContent(fn)).resolves.toEqual({ version: 3, places: samples, events: [fiesta], badges: [] });
    expect(calls).toEqual([`${API_URL}/v1/content`]);
  });

  it("includes the badges, cleaned", async () => {
    const badges = [{ areaId: "bato", shown: false, logo: "https://api.test/v1/photos/1-a.png" }, { areaId: 7 }];
    const { fn } = fakeFetch(200, { version: 3, places: samples, events: [], badges });
    expect((await fetchContent(fn)).badges).toEqual([badges[0]]);
  });

  it("cleans both lists, leaving out what can't be shown", async () => {
    const { title: _t, ...noTitle } = fiesta;
    const { fn } = fakeFetch(200, { version: 3, places: samples, events: [fiesta, { ...noTitle, id: "bad" }] });
    expect((await fetchContent(fn)).events).toEqual([fiesta]);
  });

  it("throws on a server error or something that isn't content", async () => {
    await expect(fetchContent(fakeFetch(500, {}).fn)).rejects.toThrow();
    await expect(fetchContent(fakeFetch(200, { version: 3, places: "x", events: [] }).fn)).rejects.toThrow();
    await expect(fetchContent(fakeFetch(200, { version: 3, places: samples, events: "x" }).fn)).rejects.toThrow();
  });

  it("gives up after 10 seconds on a stalled connection", async () => {
    jest.useFakeTimers();
    try {
      const stalled = jest.fn(
        (_u: string, init: RequestInit) =>
          new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
      ) as unknown as typeof fetch;
      const p = fetchContent(stalled).catch((e) => e);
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

describe("cleanEventList", () => {
  it("drops events that fail the shared rules or have no id, and keeps the rest", () => {
    const { id: _id, ...noId } = fiesta;
    const late = { ...fiesta, id: "late", activities: [{ ...fiesta.activities[0], date: "2027-01-01" }] };
    expect(cleanEventList([fiesta, noId, late, "junk", null])).toEqual([fiesta]);
  });

  it("fills missing lists so the Event page never reads undefined", () => {
    const { sponsors: _s, partnerPlaceIds: _p, ...bare } = fiesta;
    expect(cleanEventList([bare])).toEqual([fiesta]);
  });

  it("returns null for something that isn't a list", () => {
    expect(cleanEventList("x")).toBeNull();
    expect(cleanEventList(undefined)).toBeNull();
  });
});

describe("cleanBadges", () => {
  it("keeps good badges in order, dropping broken ones and bad logos", () => {
    expect(
      cleanBadges([
        { areaId: "hilongos", shown: true, logo: "https://x/l.png" },
        { areaId: "bato", shown: "yes" },
        { shown: true },
        { areaId: "matalom", shown: false, logo: 5 },
        { areaId: "tacloban", shown: true },
      ]),
    ).toEqual([
      { areaId: "hilongos", shown: true, logo: "https://x/l.png" },
      { areaId: "matalom", shown: false },
      // A town this app doesn't know yet is kept; Home simply has no area for it.
      { areaId: "tacloban", shown: true },
    ]);
  });

  it("treats anything that isn't a list as no badges saved", () => {
    expect(cleanBadges(undefined)).toEqual([]);
    expect(cleanBadges({})).toEqual([]);
  });
});
