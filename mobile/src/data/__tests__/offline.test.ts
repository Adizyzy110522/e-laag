import { PHOTO_TIMEOUT_MS, saveAllPhotos } from "../offline";
import { places as samples, type Place } from "../mock";
import type { Event } from "../../../../shared/events";

const place = (id: string, images: string[]): Place => ({ ...samples[0], id, images });

it("saves every photo once, in order, reporting progress", async () => {
  const seen: string[] = [];
  const progress: [number, number][] = [];
  const result = await saveAllPhotos(
    [place("a", ["1", "2"]), place("b", ["2", "3"])],
    async (url) => {
      seen.push(url);
      return true;
    },
    (done, total) => progress.push([done, total]),
  );
  expect(seen).toEqual(["1", "2", "3"]);
  expect(progress).toEqual([[1, 3], [2, 3], [3, 3]]);
  expect(result).toMatchObject({ saved: 3, failed: 0 });
});

it("counts a photo that fails and keeps going", async () => {
  const result = await saveAllPhotos(
    [place("a", ["ok", "bad", "boom", "ok2"])],
    async (url) => {
      if (url === "boom") throw new Error("offline");
      return url !== "bad";
    },
    () => {},
  );
  expect(result).toMatchObject({ saved: 2, failed: 2 });
});

it("saves event photos and activity photos too, each once", async () => {
  const fiesta: Event = {
    id: "f",
    areaId: "bato",
    title: "Fiesta",
    images: ["2", "e1"],
    start: "2026-12-08",
    end: "2026-12-21",
    details: "",
    activities: [
      { title: "A", date: "2026-12-12", time: "08:00", venue: "Plaza", image: "a1" },
      { title: "B", date: "2026-12-12", time: "09:00", venue: "Plaza" },
      { title: "C", date: "2026-12-13", time: "09:00", venue: "Plaza", image: "e1" },
    ],
    partnerPlaceIds: [],
    sponsors: [],
  };
  const seen: string[] = [];
  const result = await saveAllPhotos(
    [place("a", ["1", "2"])],
    async (url) => {
      seen.push(url);
      return true;
    },
    () => {},
    [fiesta],
  );
  expect(seen).toEqual(["1", "2", "e1", "a1"]);
  expect(result).toMatchObject({ saved: 4, failed: 0 });
});

it("saves the town logos too, each once", async () => {
  const urls: string[] = [];
  await saveAllPhotos(
    [place("x", ["p1"])],
    async (u) => (urls.push(u), true),
    () => {},
    [],
    ["l1", "p1", "l2"],
  );
  expect(urls).toEqual(["p1", "l1", "l2"]);
});

it("skips photos already on the phone and counts only the rest", async () => {
  const seen: string[] = [];
  const progress: [number, number][] = [];
  await saveAllPhotos(
    [place("a", ["1", "2", "3"])],
    async (url) => {
      seen.push(url);
      return true;
    },
    (done, total) => progress.push([done, total]),
    [],
    [],
    { isSaved: async (url) => url === "1" },
  );
  expect(seen).toEqual(["2", "3"]);
  expect(progress).toEqual([[1, 2], [2, 2]]);
});

it("treats a saved-check that throws as not saved", async () => {
  const seen: string[] = [];
  await saveAllPhotos([place("a", ["1"])], async (url) => (seen.push(url), true), () => {}, [], [], {
    isSaved: async () => {
      throw new Error("no cache");
    },
  });
  expect(seen).toEqual(["1"]);
});

it("skips urls in the skip set", async () => {
  const seen: string[] = [];
  await saveAllPhotos([place("a", ["1", "2"])], async (url) => (seen.push(url), true), () => {}, [], [], {
    skip: new Set(["2"]),
  });
  expect(seen).toEqual(["1"]);
});

it("stops before the next photo when keepGoing turns false", async () => {
  const seen: string[] = [];
  let go = true;
  const result = await saveAllPhotos(
    [place("a", ["1", "2", "3"])],
    async (url) => {
      seen.push(url);
      go = false;
      return true;
    },
    () => {},
    [],
    [],
    { keepGoing: () => go },
  );
  expect(seen).toEqual(["1"]);
  expect(result).toMatchObject({ saved: 1, stopped: true });
});

it("lists the urls that failed", async () => {
  const result = await saveAllPhotos([place("a", ["ok", "bad"])], async (url) => url === "ok", () => {});
  expect(result).toEqual({ saved: 1, failed: 1, failedUrls: ["bad"], stopped: false });
});

it("says how many photos are left before saving the first", async () => {
  const totals: number[] = [];
  await saveAllPhotos([place("a", ["1", "2"])], async () => true, () => {}, [], [], {
    skip: new Set(["1"]),
    onStart: (t) => totals.push(t),
  });
  expect(totals).toEqual([1]);
});

describe("a photo that never finishes", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("counts as failed after the time limit, and the rest still save", async () => {
    const run = saveAllPhotos(
      [place("a", ["hang", "ok"])],
      (url) => (url === "hang" ? new Promise<boolean>(() => {}) : Promise.resolve(true)),
      () => {},
    );
    await jest.advanceTimersByTimeAsync(PHOTO_TIMEOUT_MS);
    await expect(run).resolves.toMatchObject({ saved: 1, failed: 1, failedUrls: ["hang"], stopped: false });
  });

  it("a saved-check that never answers counts as not saved", async () => {
    const seen: string[] = [];
    const run = saveAllPhotos(
      [place("a", ["x"])],
      async (url) => {
        seen.push(url);
        return true;
      },
      () => {},
      [],
      [],
      { isSaved: () => new Promise<boolean>(() => {}) },
    );
    await jest.advanceTimersByTimeAsync(PHOTO_TIMEOUT_MS);
    await expect(run).resolves.toMatchObject({ saved: 1 });
    expect(seen).toEqual(["x"]);
  });
});
