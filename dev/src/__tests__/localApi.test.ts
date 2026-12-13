import { ApiError } from "../api";
import { createLocalApi, type KV } from "../localApi";
import { validateEvent } from "../../../shared/events";

// A stand-in for the phone's key-value store.
function memoryKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
  };
}

const input = {
  areaId: "bato",
  name: "Test Spot",
  category: "Nature Spot",
  images: ["file:///photos/a.jpg"],
  location: { lat: 10.33, lng: 124.79, address: "Poblacion, Bato" },
  hours: [],
  openDays: [],
  amenities: [],
  facilities: [],
  fees: [],
  policies: [],
  contact: { phones: [] },
  verified: "",
};

describe("local data store", () => {
  it("starts with the 24 sample places", async () => {
    const api = createLocalApi(memoryKV());
    const { version, places } = await api.listPlaces();
    expect(version).toBe(1);
    expect(places).toHaveLength(24);
  });

  it("creates a place with a readable id and stamps the change", async () => {
    const api = createLocalApi(memoryKV());
    const place = await api.createPlace(input as never);
    expect(place.id).toMatch(/^bato-test-spot-[0-9a-z]{4}$/);
    const after = await api.listPlaces();
    expect(after.version).toBe(2);
    expect(after.places.some((p) => p.id === place.id)).toBe(true);
    expect(after.changedAt?.[place.id]).toEqual(expect.any(Number));
  });

  it("an update without images keeps the stored photos", async () => {
    const api = createLocalApi(memoryKV());
    const place = await api.createPlace(input as never);
    const { images: _drop, ...noImages } = input;
    const updated = await api.updatePlace(place.id, { ...noImages, name: "Renamed" } as never);
    expect(updated.name).toBe("Renamed");
    expect(updated.images).toEqual(["file:///photos/a.jpg"]);
  });

  it("updating or deleting an unknown place is not_found", async () => {
    const api = createLocalApi(memoryKV());
    await expect(api.updatePlace("nope", input as never)).rejects.toEqual(new ApiError("not_found"));
    await expect(api.deletePlace("nope")).rejects.toEqual(new ApiError("not_found"));
  });

  it("deletes a place", async () => {
    const api = createLocalApi(memoryKV());
    await api.deletePlace("matalom-1");
    const { places, version } = await api.listPlaces();
    expect(places.some((p) => p.id === "matalom-1")).toBe(false);
    expect(version).toBe(2);
  });

  it("rejects an invalid place with field errors", async () => {
    const api = createLocalApi(memoryKV());
    const err = await api.createPlace({ ...input, name: "" } as never).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.kind).toBe("invalid");
    expect(err.fieldErrors.name).toBeTruthy();
  });

  it("keeps changes after the app restarts, without seeding again", async () => {
    const kv = memoryKV();
    const first = createLocalApi(kv);
    await first.deletePlace("matalom-1");
    const created = await first.createPlace(input as never);
    const second = createLocalApi(kv);
    const { places, version } = await second.listPlaces();
    expect(places).toHaveLength(24);
    expect(places.some((p) => p.id === "matalom-1")).toBe(false);
    expect(places.some((p) => p.id === created.id)).toBe(true);
    expect(version).toBe(3);
  });

  it("lists sample inquiries newest first, from both apps, and remembers done ones", async () => {
    const kv = memoryKV();
    const api = createLocalApi(kv);
    const list = await api.listInquiries();
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(new Set(list.map((i) => i.source))).toEqual(new Set(["main", "overseer"]));
    const times = list.map((i) => Date.parse(i.sentAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    await api.setInquiryDone(list[0].id, true);
    const again = await createLocalApi(kv).listInquiries();
    expect(again.find((i) => i.id === list[0].id)?.done).toBe(true);
  });

  it("deletes an inquiry and remembers it", async () => {
    const kv = memoryKV();
    const api = createLocalApi(kv);
    const list = await api.listInquiries();
    await api.deleteInquiry(list[0].id);
    const again = await createLocalApi(kv).listInquiries();
    expect(again.find((i) => i.id === list[0].id)).toBeUndefined();
    expect(again).toHaveLength(list.length - 1);
  });
});

describe("local online switch", () => {
  it("presence starts offline and remembers the switch", async () => {
    const kv = memoryKV();
    expect(await createLocalApi(kv).getPresence()).toBe(false);
    await createLocalApi(kv).setPresence(true);
    expect(await createLocalApi(kv).getPresence()).toBe(true);
  });
});

describe("local events", () => {
  const ev = {
    areaId: "bato",
    title: "Test Fiesta",
    images: [],
    start: "2026-12-20",
    end: "2026-12-21",
    details: "",
    activities: [],
    partnerPlaceIds: [],
    sponsors: [],
  };

  it("starts with the 3 sample events, each valid", async () => {
    const { version, events } = await createLocalApi(memoryKV()).listEvents();
    expect(version).toBe(1);
    expect(events.map((e) => e.areaId).sort()).toEqual(["bato", "hilongos", "matalom"]);
    for (const e of events) {
      const { id: _id, ...rest } = e;
      expect(validateEvent(rest)).toEqual({ ok: true, event: rest });
      expect(e.partnerPlaceIds).toHaveLength(1);
    }
  });

  it("sample partners are real sample places", async () => {
    const api = createLocalApi(memoryKV());
    const ids = new Set((await api.listPlaces()).places.map((p) => p.id));
    for (const e of (await api.listEvents()).events) expect(ids.has(e.partnerPlaceIds[0])).toBe(true);
  });

  it("creates, updates and deletes an event, bumping the shared version each time", async () => {
    const kv = memoryKV();
    const api = createLocalApi(kv);
    const made = await api.createEvent(ev);
    expect(made.id).toMatch(/^bato-test-fiesta-[0-9a-z]{4}$/);
    const renamed = await api.updateEvent(made.id, { ...ev, title: "Renamed" });
    expect(renamed).toEqual({ ...ev, id: made.id, title: "Renamed" });
    expect((await api.listPlaces()).version).toBe(3);
    await api.deleteEvent(made.id);
    const after = await createLocalApi(kv).listEvents();
    expect(after.version).toBe(4);
    expect(after.events.some((e) => e.id === made.id)).toBe(false);
  });

  it("an unknown event is not_found, and an invalid one has field errors", async () => {
    const api = createLocalApi(memoryKV());
    await expect(api.updateEvent("nope", ev)).rejects.toEqual(new ApiError("not_found"));
    await expect(api.deleteEvent("nope")).rejects.toEqual(new ApiError("not_found"));
    const err = await api.createEvent({ ...ev, title: "" }).catch((e) => e);
    expect(err.kind).toBe("invalid");
    expect(err.fieldErrors.title).toBeTruthy();
  });

  it("a phone that saved data before events existed gets the sample events", async () => {
    const kv = memoryKV();
    await createLocalApi(kv).listPlaces();
    const raw = JSON.parse(kv.data.get("elaag-dev-local-data")!);
    delete raw.events;
    kv.data.set("elaag-dev-local-data", JSON.stringify(raw));
    expect((await createLocalApi(kv).listEvents()).events).toHaveLength(3);
  });
});

describe("local towns", () => {
  const ORIGINAL = [
    { id: "matalom", name: "Matalom", shown: true },
    { id: "bato", name: "Bato", shown: true },
    { id: "hilongos", name: "Hilongos", shown: true },
  ];
  const tabango = { id: "tabango", name: "Tabango", shown: false };

  it("starts with the three first towns, shown, in the usual order", async () => {
    expect((await createLocalApi(memoryKV()).listTowns()).towns).toEqual(ORIGINAL);
  });

  it("turns badges saved before towns existed into towns", async () => {
    const kv = memoryKV();
    await createLocalApi(kv).listPlaces();
    const raw = JSON.parse(kv.data.get("elaag-dev-local-data") as string);
    raw.badges = [
      { areaId: "hilongos", shown: false, logo: "file:///photos/h.png" },
      { areaId: "matalom", shown: true },
    ];
    kv.data.set("elaag-dev-local-data", JSON.stringify(raw));
    expect((await createLocalApi(kv).listTowns()).towns).toEqual([
      { id: "hilongos", name: "Hilongos", shown: false, logo: "file:///photos/h.png" },
      { id: "matalom", name: "Matalom", shown: true },
      { id: "bato", name: "Bato", shown: true },
    ]);
  });

  it("saves the list on the phone, with photos still on the phone, and bumps the version", async () => {
    const kv = memoryKV();
    const api = createLocalApi(kv);
    const { version } = await api.listTowns();
    const towns = [{ ...tabango, cover: "file:///photos/c.jpg" }, ...ORIGINAL];
    await expect(api.saveTowns(towns)).resolves.toEqual({ version: version + 1, towns });
    await expect(createLocalApi(kv).listTowns()).resolves.toEqual({ version: version + 1, towns });
  });

  it("won't remove a town that still has places", async () => {
    const api = createLocalApi(memoryKV());
    await expect(api.saveTowns([ORIGINAL[0], ORIGINAL[2]])).rejects.toMatchObject({
      kind: "invalid",
      fieldErrors: { towns: "Bato still has places or events. Hide it instead, or move them first." },
    });
  });

  it("only accepts places in a listed town, hidden ones included", async () => {
    const api = createLocalApi(memoryKV());
    const place = { areaId: "tabango", name: "Kuya's Grill", category: "Restaurant", location: { lat: 11.3, lng: 124.0, address: "Tabango" } };
    await expect(api.createPlace(place as never)).rejects.toMatchObject({ kind: "invalid", fieldErrors: { areaId: "Unknown town." } });
    await api.saveTowns([...ORIGINAL, tabango]);
    await expect(api.createPlace(place as never)).resolves.toMatchObject({ areaId: "tabango" });
  });
});

describe("local stats", () => {
  it("has nothing to count on the phone, so everything is zero and storage is unknown", async () => {
    await expect(createLocalApi(memoryKV()).getStats()).resolves.toEqual({
      live: 0,
      installs: 0,
      downloads: 0,
      storage: null,
      database: { bytes: 0, limitBytes: 500_000_000 },
    });
  });
});
