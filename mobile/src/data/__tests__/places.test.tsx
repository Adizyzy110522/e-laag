import { act, render } from "@testing-library/react-native";
import { AppState, Text } from "react-native";
import { PlacesProvider, usePlaces, type PlaceStore, type PlaceFetchers } from "../places";
import { places as samplePlaces, type Place } from "../mock";

// A tiny in-memory stand-in for the phone's key-value store.
function fakeStore(initial?: string): PlaceStore & { saved: string | null } {
  const s = {
    saved: initial ?? null,
    getItemSync: () => s.saved,
    setItemSync: (_k: string, v: string) => {
      s.saved = v;
    },
  };
  return s;
}

const one = (id: string, name = id): Place => ({ ...samplePlaces[0], id, name });

function fakeFetchers(version: number, list: Place[]): PlaceFetchers & { versionCalls: number; placeCalls: number } {
  const f = {
    versionCalls: 0,
    placeCalls: 0,
    fetchVersion: async () => {
      f.versionCalls++;
      return version;
    },
    fetchPlaces: async () => {
      f.placeCalls++;
      return { version, places: list };
    },
  };
  return f;
}

let latest: ReturnType<typeof usePlaces>;
function Probe() {
  latest = usePlaces();
  return <Text>{latest.places.map((p) => p.name).join(",")}</Text>;
}

async function mount(store: PlaceStore, fetchers: PlaceFetchers, now = () => 0) {
  const r = await render(
    <PlacesProvider store={store} fetchers={fetchers} now={now}>
      <Probe />
    </PlacesProvider>,
  );
  await act(async () => {});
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
    const store = fakeStore(JSON.stringify({ version: 9, places: [one("x", "Saved")] }));
    await mount(store, fakeFetchers(9, []));
    expect(latest.version).toBe(9);
    expect(latest.places.map((p) => p.name)).toEqual(["Saved"]);
  });

  it("ignores a saved copy that isn't JSON or isn't a place list", async () => {
    await mount(fakeStore("{nope"), fakeFetchers(0, []));
    expect(latest.places.length).toBe(samplePlaces.length);
    await mount(fakeStore(JSON.stringify({ version: 9, places: "x" })), fakeFetchers(0, []));
    expect(latest.places.length).toBe(samplePlaces.length);
  });

  it("leaves a broken place out of the saved copy, keeping the good ones", async () => {
    const { areaId: _gone, ...broken } = one("b", "Broken");
    const store = fakeStore(JSON.stringify({ version: 9, places: [one("g", "Good"), broken] }));
    await mount(store, fakeFetchers(9, []));
    expect(latest.places.map((p) => p.name)).toEqual(["Good"]);
  });

  it("swaps in and saves a newer server list", async () => {
    const store = fakeStore();
    await mount(store, fakeFetchers(5, [one("n", "New")]));
    expect(latest.version).toBe(5);
    expect(latest.places.map((p) => p.name)).toEqual(["New"]);
    expect(JSON.parse(store.saved!).version).toBe(5);
  });

  it("doesn't fetch places when the version is the same", async () => {
    const f = fakeFetchers(0, []);
    await mount(fakeStore(), f);
    expect(f.versionCalls).toBe(1);
    expect(f.placeCalls).toBe(0);
  });

  it("keeps the old list and saved copy when fetching places fails", async () => {
    const saved = JSON.stringify({ version: 3, places: [one("o", "Old")] });
    const store = fakeStore(saved);
    const f: PlaceFetchers = {
      fetchVersion: async () => 4,
      fetchPlaces: async () => {
        throw new Error("offline");
      },
    };
    await mount(store, f);
    expect(latest.places.map((p) => p.name)).toEqual(["Old"]);
    expect(store.saved).toBe(saved);
  });

  it("refresh resolves with the newest places", async () => {
    let version = 0;
    const f: PlaceFetchers = {
      fetchVersion: async () => version,
      fetchPlaces: async () => ({ version, places: [one("f", "Fresh")] }),
    };
    await mount(fakeStore(), f);
    version = 2;
    let got: Place[] = [];
    await act(async () => {
      got = await latest.refresh(true);
    });
    expect(got.map((p) => p.name)).toEqual(["Fresh"]);
  });

  it("makes one version request for two refreshes at once", async () => {
    const f = fakeFetchers(0, []);
    await mount(fakeStore(), f);
    await act(async () => {
      await Promise.all([latest.refresh(true), latest.refresh(true)]);
    });
    expect(f.versionCalls).toBe(2); // the start-up check, then one shared check
  });

  it("refreshes on return to the front after 6 minutes, not after 2", async () => {
    const listeners: ((s: string) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_e, fn: any) => {
      listeners.push(fn);
      return { remove: () => {} } as any;
    });
    let clock = 0;
    const f = fakeFetchers(0, []);
    await mount(fakeStore(), f, () => clock);
    expect(f.versionCalls).toBe(1);

    clock = 2 * 60_000;
    await act(async () => listeners.forEach((l) => l("active")));
    expect(f.versionCalls).toBe(1);

    clock = 6 * 60_000;
    await act(async () => listeners.forEach((l) => l("active")));
    expect(f.versionCalls).toBe(2);
  });
});
