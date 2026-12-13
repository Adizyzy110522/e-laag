import { act, render } from "@testing-library/react-native";
import { AppState, Text } from "react-native";
import { PlacesProvider, usePlaces, type PlaceStore, type PlaceFetchers } from "../places";
import { places as samplePlaces, type Place } from "../mock";
import type { Event } from "../../../../shared/events";
import { ORIGINAL_TOWNS, type Town } from "../../../../shared/towns";

// A tiny in-memory stand-in for the phone's key-value store. `initial` is what's saved under
// "elaag-content"; `legacy` is an old "elaag-places" copy from before events.
function fakeStore(initial?: string, legacy?: string): PlaceStore & { saved: string | null; data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set("elaag-content", initial);
  if (legacy !== undefined) data.set("elaag-places", legacy);
  return {
    data,
    get saved() {
      return data.get("elaag-content") ?? null;
    },
    getItemSync: (k: string) => data.get(k) ?? null,
    setItemSync: (k: string, v: string) => void data.set(k, v),
  };
}

const one = (id: string, name = id): Place => ({ ...samplePlaces[0], id, name });
const event = (id: string, title = id): Event => ({
  id,
  areaId: "bato",
  title,
  images: [],
  start: "2026-12-08",
  end: "2026-12-21",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
});

function fakeFetchers(version: number, list: Place[], events: Event[] = [], towns: Town[] = ORIGINAL_TOWNS): PlaceFetchers & { versionCalls: number; placeCalls: number } {
  const f = {
    versionCalls: 0,
    placeCalls: 0,
    fetchVersion: async () => {
      f.versionCalls++;
      return { version, devOnline: null };
    },
    fetchContent: async () => {
      f.placeCalls++;
      return { version, places: list, events, towns };
    },
  };
  return f;
}

let latest: ReturnType<typeof usePlaces>;
function Probe() {
  latest = usePlaces();
  return <Text>{latest.places.map((p) => p.name).join(",")}</Text>;
}

// Mounts the provider, then asks for an update the way the Updates layer would at start-up.
// (The provider itself never checks on its own any more.)
async function mount(store: PlaceStore, fetchers: PlaceFetchers) {
  const r = await render(
    <PlacesProvider store={store} fetchers={fetchers}>
      <Probe />
    </PlacesProvider>,
  );
  await act(async () => {
    void latest.applyUpdate();
  });
  return r;
}

describe("usePlaces", () => {
  it("falls back to the snapshot without a provider", async () => {
    await render(<Probe />);
    expect(latest.places.length).toBe(samplePlaces.length);
    expect(latest.getPlace(samplePlaces[0].id)?.name).toBe(samplePlaces[0].name);
  });

  it("starts from the snapshot when nothing is saved", async () => {
    await mount(fakeStore(), fakeFetchers(0, []));
    expect(latest.version).toBe(0);
    expect(latest.places.length).toBe(samplePlaces.length);
  });

  it("starts from a saved copy with a higher version", async () => {
    const store = fakeStore(JSON.stringify({ version: 9, places: [one("x", "Saved")], events: [event("e", "Saved fiesta")] }));
    await mount(store, fakeFetchers(9, []));
    expect(latest.version).toBe(9);
    expect(latest.places.map((p) => p.name)).toEqual(["Saved"]);
    expect(latest.events.map((e) => e.title)).toEqual(["Saved fiesta"]);
    expect(latest.getEvent("e")?.title).toBe("Saved fiesta");
    expect(latest.getEvent("nope")).toBeUndefined();
  });

  it("ignores a saved copy that isn't JSON or isn't a place list", async () => {
    await mount(fakeStore("{nope"), fakeFetchers(0, []));
    expect(latest.places.length).toBe(samplePlaces.length);
    await mount(fakeStore(JSON.stringify({ version: 9, places: "x" })), fakeFetchers(0, []));
    expect(latest.places.length).toBe(samplePlaces.length);
  });

  it("leaves a broken place out of the saved copy, keeping the good ones", async () => {
    const { areaId: _gone, ...broken } = one("b", "Broken");
    const store = fakeStore(JSON.stringify({ version: 9, places: [one("g", "Good"), broken], events: [] }));
    await mount(store, fakeFetchers(9, []));
    expect(latest.places.map((p) => p.name)).toEqual(["Good"]);
  });

  it("a saved copy from before towns still shows the three first towns, with its badge settings", async () => {
    const badges = [{ areaId: "bato", shown: false }];
    const store = fakeStore(JSON.stringify({ version: 9, places: [one("x", "Saved")], events: [], badges }));
    await mount(store, fakeFetchers(9, []));
    expect(latest.towns.map((t) => [t.id, t.shown])).toEqual([["bato", false], ["matalom", true], ["hilongos", true]]);
    expect(latest.areas.map((a) => a.id)).toEqual(["matalom", "hilongos"]);
  });

  it("downloads, keeps and saves the towns with everything else", async () => {
    const store = fakeStore();
    const towns = [{ id: "tabango", name: "Tabango", shown: true }, ...ORIGINAL_TOWNS];
    await mount(store, fakeFetchers(5, [one("n", "New")], [], towns));
    expect(latest.towns).toEqual(towns);
    expect(JSON.parse(store.saved!)).toMatchObject({ version: 5, towns });
    // And a fresh start reads them back from the phone.
    await mount(store, fakeFetchers(5, []));
    expect(latest.areas.map((a) => a.id)).toEqual(["tabango", "matalom", "bato", "hilongos"]);
  });

  it("keeps places and events in a hidden town out of sight, but still opens them directly", async () => {
    const store = fakeStore();
    const towns = ORIGINAL_TOWNS.map((t) => (t.id === "bato" ? { ...t, shown: false } : t));
    const inBato = { ...one("b", "Bato Grill"), areaId: "bato" };
    const inMatalom = { ...one("m", "Matalom Inn"), areaId: "matalom" };
    const fiesta = { ...event("e", "Bato Fiesta"), areaId: "bato" };
    await mount(store, fakeFetchers(5, [inBato, inMatalom], [fiesta], towns));
    expect(latest.places.map((p) => p.name)).toEqual(["Matalom Inn"]);
    expect(latest.events).toEqual([]);
    expect(latest.getPlace(inBato.id)?.name).toBe("Bato Grill");
    expect(latest.getEvent(fiesta.id)?.title).toBe("Bato Fiesta");
    expect(latest.areas.map((a) => a.id)).toEqual(["matalom", "hilongos"]);
  });

  it("swaps in and saves a newer server list", async () => {
    const store = fakeStore();
    await mount(store, fakeFetchers(5, [one("n", "New")], [event("f", "Fiesta")]));
    expect(latest.version).toBe(5);
    expect(latest.places.map((p) => p.name)).toEqual(["New"]);
    expect(latest.events.map((e) => e.title)).toEqual(["Fiesta"]);
    expect(JSON.parse(store.saved!)).toMatchObject({ version: 5, events: [{ id: "f" }] });
  });

  it("a phone with only the old places copy still downloads content once, events included", async () => {
    const store = fakeStore(undefined, JSON.stringify({ version: 5, places: [one("o", "Old")] }));
    const f = fakeFetchers(5, [one("n", "New")], [event("f", "Fiesta")]);
    await mount(store, f);
    expect(f.placeCalls).toBe(1);
    expect(latest.events.map((e) => e.title)).toEqual(["Fiesta"]);
    expect(JSON.parse(store.saved!)).toMatchObject({ version: 5, places: [{ id: "n" }], events: [{ id: "f" }] });
  });

  it("shows the old places copy while that first download is on its way", async () => {
    const store = fakeStore(undefined, JSON.stringify({ version: 5, places: [one("o", "Old")] }));
    await mount(store, { fetchVersion: async () => ({ version: 5, devOnline: null }), fetchContent: () => new Promise(() => {}) });
    expect(latest.places.map((p) => p.name)).toEqual(["Old"]);
    expect(latest.version).toBe(0);
  });

  it("doesn't fetch places when the version is the same", async () => {
    const f = fakeFetchers(0, []);
    await mount(fakeStore(), f);
    expect(f.versionCalls).toBe(1);
    expect(f.placeCalls).toBe(0);
  });

  it("keeps the old list and saved copy when fetching places fails", async () => {
    const saved = JSON.stringify({ version: 3, places: [one("o", "Old")], events: [event("e", "Old fiesta")] });
    const store = fakeStore(saved);
    const f: PlaceFetchers = {
      fetchVersion: async () => ({ version: 4, devOnline: null }),
      fetchContent: async () => {
        throw new Error("offline");
      },
    };
    await mount(store, f);
    expect(latest.places.map((p) => p.name)).toEqual(["Old"]);
    expect(latest.events.map((e) => e.title)).toEqual(["Old fiesta"]);
    expect(store.saved).toBe(saved);
  });

  it("applyUpdate resolves with the newest places and events", async () => {
    let version = 0;
    const f: PlaceFetchers = {
      fetchVersion: async () => ({ version, devOnline: null }),
      fetchContent: async () => ({ version, places: [one("f", "Fresh")], events: [event("e", "Fresh fiesta")], towns: ORIGINAL_TOWNS }),
    };
    await mount(fakeStore(), f);
    version = 2;
    let got = { content: { places: [] as Place[], events: [] as Event[] }, ok: false };
    await act(async () => {
      got = await latest.applyUpdate();
    });
    expect(got.ok).toBe(true);
    expect(got.content.places.map((p) => p.name)).toEqual(["Fresh"]);
    expect(got.content.events.map((e) => e.title)).toEqual(["Fresh fiesta"]);
  });

  it("applyUpdate says it failed when the backend can't be reached", async () => {
    const f: PlaceFetchers = {
      fetchVersion: async () => {
        throw new Error("offline");
      },
      fetchContent: async () => {
        throw new Error("offline");
      },
    };
    await mount(fakeStore(), f);
    let ok = true;
    await act(async () => {
      ok = (await latest.applyUpdate()).ok;
    });
    expect(ok).toBe(false);
  });

  it("makes one version request for two updates at once", async () => {
    const f = fakeFetchers(0, []);
    await mount(fakeStore(), f);
    await act(async () => {
      await Promise.all([latest.applyUpdate(), latest.applyUpdate()]);
    });
    expect(f.versionCalls).toBe(2); // the mount's update, then one shared check
  });

  it("doesn't check or download by itself, on open or on return to the front", async () => {
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_e, fn: any) => {
      listeners.push(fn);
      return { remove: () => {} } as any;
    });
    const f = fakeFetchers(5, [one("n", "New")]);
    await render(
      <PlacesProvider store={fakeStore()} fetchers={f}>
        <Probe />
      </PlacesProvider>,
    );
    await act(async () => listeners.forEach((l) => l("active")));
    expect(f.versionCalls).toBe(0);
    expect(f.placeCalls).toBe(0);
  });

  it("checkVersion reports the server version without downloading", async () => {
    const f = fakeFetchers(5, [one("n", "New")]);
    await render(
      <PlacesProvider store={fakeStore()} fetchers={f}>
        <Probe />
      </PlacesProvider>,
    );
    let v: unknown = null;
    await act(async () => {
      v = await latest.checkVersion();
    });
    expect(v).toEqual({ version: 5, devOnline: null });
    expect(f.placeCalls).toBe(0);
  });

  it("checkVersion is null when the backend fails", async () => {
    const f: PlaceFetchers = {
      fetchVersion: async () => {
        throw new Error("offline");
      },
      fetchContent: async () => ({ version: 0, places: [], events: [], towns: ORIGINAL_TOWNS }),
    };
    await render(
      <PlacesProvider store={fakeStore()} fetchers={f}>
        <Probe />
      </PlacesProvider>,
    );
    let v: unknown = 1;
    await act(async () => {
      v = await latest.checkVersion();
    });
    expect(v).toBeNull();
  });
});
