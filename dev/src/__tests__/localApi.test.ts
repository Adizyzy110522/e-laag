import { ApiError } from "../api";
import { createLocalApi, type KV } from "../localApi";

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
});
