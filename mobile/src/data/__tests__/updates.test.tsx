import { ORIGINAL_TOWNS } from "../../../../shared/towns";
import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import { PlacesProvider, type PlaceFetchers, type PlaceStore } from "../places";
import { PresenceProvider, useDevOnline, useLiveDevStatus } from "../presence";
import { UpdatesProvider, useUpdates } from "../updates";
import type { DownloadSettings, NetworkKind } from "../updatesLogic";
import { places as samples, type Place } from "../mock";

// A screen in view: expo-router's focus effect runs like a plain mount effect here.
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void | (() => void)) => require("react").useEffect(cb, []),
}));

// In-memory phone store for the places.
const fakeStore = (): PlaceStore => {
  const data = new Map<string, string>();
  return { getItemSync: (k) => data.get(k) ?? null, setItemSync: (k, v) => void data.set(k, v) };
};
const place = (id: string, images: string[]): Place => ({ ...samples[0], id, images });

// A backend whose version the test can bump; counts how often each part is asked for.
function backend(version: number, places: Place[] = [place("a", ["p1", "p2"])]) {
  const b: {
    version: number;
    places: Place[];
    down: boolean;
    devOnline: boolean | null;
    versionCalls: number;
    contentCalls: number;
    fetchers: PlaceFetchers;
  } = {
    version,
    places,
    down: false,
    devOnline: null,
    versionCalls: 0,
    contentCalls: 0,
    fetchers: {
      fetchVersion: async () => {
        b.versionCalls++;
        if (b.down) throw new Error("offline");
        return { version: b.version, devOnline: b.devOnline };
      },
      fetchContent: async () => {
        b.contentCalls++;
        if (b.down) throw new Error("offline");
        return { version: b.version, places: b.places, events: [], towns: ORIGINAL_TOWNS };
      },
    },
  };
  return b;
}

// The phone's network, which the test can change; listeners hear about changes.
function network(kind: NetworkKind) {
  const n = {
    kind,
    listeners: [] as ((k: NetworkKind) => void)[],
    set(k: NetworkKind) {
      n.kind = k;
      n.listeners.forEach((l) => l(k));
    },
    getNetwork: async () => n.kind,
    watchNetwork: (cb: (k: NetworkKind) => void) => {
      n.listeners.push(cb);
      return () => {};
    },
  };
  return n;
}

let u: ReturnType<typeof useUpdates>;
let devOnline: boolean | null = null;
function Probe() {
  u = useUpdates();
  devOnline = useDevOnline();
  return null;
}

// Photos "download" only when the test lets them, so a run can be paused mid-way.
function photos(opts: { fail?: string[]; hold?: boolean } = {}) {
  const p = {
    saved: new Set<string>(),
    calls: [] as string[],
    waiting: [] as (() => void)[],
    prefetch: (url: string) => {
      p.calls.push(url);
      const ok = !opts.fail?.includes(url);
      if (ok) p.saved.add(url);
      if (!opts.hold) return Promise.resolve(ok);
      return new Promise<boolean>((res) => p.waiting.push(() => res(ok)));
    },
    isSaved: async (url: string) => p.saved.has(url),
    async release() {
      await act(async () => {
        const w = p.waiting.splice(0);
        w.forEach((f) => f());
      });
    },
  };
  return p;
}

// A pretend live line: the test speaks for the backend's content version.
function liveLine() {
  const l = { version: (_v: number) => {}, openLine: (_s: unknown, _d: unknown, onVersion: (v: number) => void) => {
    l.version = onVersion;
    return () => {};
  } };
  return l;
}
// A screen in view that keeps the live line open, like Home.
function LineWanted() {
  useLiveDevStatus();
  return null;
}

let appStateListeners: ((s: string) => void)[] = [];
let clock = 0;

async function mount({
  b,
  n,
  ph = photos(),
  settings = { auto: true, network: "wifi" },
  confirm = async () => true,
  line,
}: {
  line?: ReturnType<typeof liveLine>;
  b: ReturnType<typeof backend>;
  n: ReturnType<typeof network>;
  ph?: ReturnType<typeof photos>;
  settings?: DownloadSettings;
  confirm?: () => Promise<boolean>;
}) {
  const saved: DownloadSettings[] = [];
  const confirmMobile = jest.fn(confirm);
  const view = await render(
    <PresenceProvider {...(line ? { openLine: line.openLine } : {})}>
    {line ? <LineWanted /> : null}
    <PlacesProvider store={fakeStore()} fetchers={b.fetchers}>
      <UpdatesProvider
        getNetwork={n.getNetwork}
        watchNetwork={n.watchNetwork}
        confirmMobile={confirmMobile}
        prefetch={ph.prefetch}
        isSaved={ph.isSaved}
        settingsStore={{ load: () => settings, save: (s) => void saved.push(s) }}
        now={() => clock}
      >
        <Probe />
      </UpdatesProvider>
    </PlacesProvider>
    </PresenceProvider>,
  );
  await flush();
  return { saved, confirmMobile, unmount: view.unmount };
}

const flush = () => act(async () => {});
const comeBack = () => act(async () => appStateListeners.forEach((l) => l("active")));

beforeEach(() => {
  clock = 0;
  appStateListeners = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e, fn: any) => {
    appStateListeners.push(fn);
    return { remove: () => {} } as any;
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("auto on Wi-Fi with a newer version downloads by itself and reports progress up to 1", async () => {
  const b = backend(5);
  const ph = photos({ hold: true });
  await mount({ b, n: network("wifi"), ph });
  expect(b.contentCalls).toBe(1);
  expect(u.icon).toBe("downloading");
  const seen = [u.progress];
  await ph.release();
  seen.push(u.progress);
  await ph.release();
  seen.push(u.progress);
  expect(seen).toEqual([1 / 3, 2 / 3, 1]);
  expect(u.icon).toBe("done");
});

it("auto on mobile data with Wi-Fi only shows the red icon and downloads nothing", async () => {
  const b = backend(5);
  const ph = photos();
  await mount({ b, n: network("mobile"), ph });
  expect(u.icon).toBe("available");
  expect(b.contentCalls).toBe(0);
  expect(ph.calls).toEqual([]);
});

it("tapping the red icon on mobile data asks first, and Not now calms the icon", async () => {
  const b = backend(5);
  const { confirmMobile } = await mount({ b, n: network("mobile"), confirm: async () => false });
  await act(async () => u.tapIcon());
  expect(confirmMobile).toHaveBeenCalledTimes(1);
  expect(u.icon).toBe("availableCalm");
  expect(b.contentCalls).toBe(0);
});

it("a newer version after Not now makes the icon glow again", async () => {
  const b = backend(5);
  await mount({ b, n: network("mobile"), confirm: async () => false });
  await act(async () => u.tapIcon());
  expect(u.icon).toBe("availableCalm");
  b.version = 6;
  clock = 6 * 60_000;
  await comeBack();
  expect(u.icon).toBe("available");
});

it("Download after the prompt downloads over mobile data and ends with done, then hidden after 1.5 s", async () => {
  jest.useFakeTimers();
  const b = backend(5);
  const ph = photos();
  await mount({ b, n: network("mobile"), ph, confirm: async () => true });
  await act(async () => u.tapIcon());
  await flush();
  expect(b.contentCalls).toBe(1);
  expect(ph.calls).toEqual(["p1", "p2"]);
  expect(u.icon).toBe("done");
  await act(async () => jest.advanceTimersByTime(1500));
  expect(u.icon).toBe("hidden");
});

it("auto off holds everything back until the icon is tapped", async () => {
  const b = backend(5);
  const ph = photos();
  const { confirmMobile } = await mount({ b, n: network("wifi"), ph, settings: { auto: false, network: "wifi" } });
  expect(b.contentCalls).toBe(0);
  expect(ph.calls).toEqual([]);
  expect(u.icon).toBe("available");
  await act(async () => u.tapIcon());
  await flush();
  expect(confirmMobile).not.toHaveBeenCalled();
  expect(b.contentCalls).toBe(1);
  expect(ph.calls).toEqual(["p1", "p2"]);
});

it("no version change on Wi-Fi fills missing photos quietly (icon stays hidden)", async () => {
  const b = backend(0);
  const ph = photos({ hold: true });
  await mount({ b, n: network("wifi"), ph });
  expect(b.contentCalls).toBe(0);
  expect(ph.calls.length).toBeGreaterThan(0);
  expect(u.icon).toBe("hidden");
  await ph.release();
});

it("a photo that failed isn't retried on the next return to the front, but Download for Offline retries it", async () => {
  const b = backend(5);
  const ph = photos({ fail: ["p2"] });
  await mount({ b, n: network("wifi"), ph });
  expect(ph.calls).toEqual(["p1", "p2"]);
  clock = 6 * 60_000;
  await comeBack();
  await flush();
  expect(ph.calls).toEqual(["p1", "p2"]);
  await act(async () => u.downloadAll());
  await flush();
  expect(ph.calls).toEqual(["p1", "p2", "p2"]);
});

it("losing Wi-Fi mid-download stops before the next photo and shows the red icon", async () => {
  const b = backend(5);
  const ph = photos({ hold: true });
  const n = network("wifi");
  await mount({ b, n, ph });
  await act(async () => n.set("mobile"));
  await ph.release();
  await flush();
  expect(ph.calls).toEqual(["p1"]);
  expect(u.icon).toBe("available");
});

it("returning to the front during a download doesn't start a second one", async () => {
  const b = backend(5);
  const ph = photos({ hold: true });
  await mount({ b, n: network("wifi"), ph });
  clock = 6 * 60_000;
  await comeBack();
  await flush();
  expect(b.contentCalls).toBe(1);
  expect(ph.calls).toEqual(["p1"]);
  const before = u.progress;
  await ph.release();
  expect(u.progress).toBeGreaterThan(before);
  await ph.release();
  expect(ph.calls).toEqual(["p1", "p2"]);
});

it("switching auto off mid-download lets it finish and starts nothing new", async () => {
  jest.useFakeTimers();
  const b = backend(5);
  const ph = photos({ hold: true });
  await mount({ b, n: network("wifi"), ph });
  await act(async () => u.setAuto(false));
  await ph.release();
  await ph.release();
  expect(ph.calls).toEqual(["p1", "p2"]);
  await act(async () => jest.advanceTimersByTime(1500)); // the check mark has gone
  b.version = 6;
  clock = 6 * 60_000;
  await comeBack();
  expect(b.contentCalls).toBe(1);
  expect(u.icon).toBe("available");
});

it("offline: no check, icon hidden", async () => {
  const b = backend(5);
  await mount({ b, n: network("none") });
  expect(b.versionCalls).toBe(0);
  expect(u.icon).toBe("hidden");
});

it("Download for Offline offline says it couldn't check and is ready again", async () => {
  const b = backend(5);
  b.down = true;
  const ph = photos();
  await mount({ b, n: network("none"), ph });
  await act(async () => u.downloadAll());
  await flush();
  expect(u.status).toBe("Couldn't check for updates. Try again with a connection.");
  expect(u.busy).toBe(false);
  expect(ph.calls).toEqual([]);
});

it("Download for Offline shows its progress and ends ready", async () => {
  const b = backend(5);
  const ph = photos({ hold: true });
  await mount({ b, n: network("mobile"), ph, settings: { auto: false, network: "both" } });
  let done: Promise<void> | undefined;
  await act(async () => {
    done = u.downloadAll();
  });
  await flush();
  expect(u.status).toBe("Saving photos 0/2…");
  await ph.release();
  expect(u.status).toBe("Saving photos 1/2…");
  await ph.release();
  await act(async () => done);
  expect(u.status).toBe("Ready for offline");
});

it("settings changes are saved", async () => {
  const { saved } = await mount({ b: backend(0), n: network("none") });
  await act(async () => u.setAuto(false));
  await act(async () => u.setNetwork("both"));
  expect(u.settings).toEqual({ auto: false, network: "both" });
  expect(saved.at(-1)).toEqual({ auto: false, network: "both" });
});

describe("downloads start as soon as they're allowed", () => {
  it("Wi-Fi coming back with an update waiting downloads it by itself", async () => {
    const b = backend(5);
    const n = network("mobile");
    await mount({ b, n });
    expect(u.icon).toBe("available");
    await act(async () => n.set("wifi"));
    await flush();
    expect(b.contentCalls).toBe(1);
  });

  it("turning Automatic Downloads on with an update waiting downloads it", async () => {
    const b = backend(5);
    await mount({ b, n: network("wifi"), settings: { auto: false, network: "wifi" } });
    expect(b.contentCalls).toBe(0);
    await act(async () => u.setAuto(true));
    await flush();
    expect(b.contentCalls).toBe(1);
  });

  it("opened offline, then online: it checks and downloads straight away", async () => {
    const b = backend(5);
    const n = network("none");
    await mount({ b, n });
    expect(b.versionCalls).toBe(0);
    await act(async () => n.set("wifi"));
    await flush();
    expect(b.contentCalls).toBe(1);
  });

  it("an update found while a photo top-up runs is downloaded once the top-up ends", async () => {
    const b = backend(0, [place("a", ["p1"])]);
    const ph = photos({ hold: true });
    const n = network("mobile");
    await mount({ b, n, ph, settings: { auto: true, network: "both" } });
    // a photo top-up of the built-in places is running; the owner publishes, and a check finds it
    b.version = 5;
    clock = 6 * 60_000;
    await comeBack();
    await flush();
    while (ph.waiting.length) await ph.release();
    await flush();
    await ph.release();
    await flush();
    expect(b.contentCalls).toBe(1);
  });
});

describe("Settings stays in the loop during automatic downloads", () => {
  it("the status line follows an automatic download", async () => {
    const b = backend(5);
    const ph = photos({ hold: true });
    await mount({ b, n: network("wifi"), ph });
    expect(u.status).toBe("Saving photos 0/2…");
    await ph.release();
    expect(u.status).toBe("Saving photos 1/2…");
    await ph.release();
    expect(u.status).toBe("Ready for offline");
  });

  it("Download for Offline during an automatic download says so, and two taps run it once", async () => {
    const b = backend(5);
    const ph = photos({ hold: true });
    await mount({ b, n: network("wifi"), ph });
    await act(async () => {
      void u.downloadAll();
      void u.downloadAll();
    });
    expect(u.status).toBe("Finishing the current download…");
    while (ph.waiting.length) await ph.release();
    await flush();
    while (ph.waiting.length) await ph.release();
    await flush();
    // the automatic run and one manual run: version asked at start-up + twice by applyUpdate
    expect(b.versionCalls).toBe(3);
  });
});

describe("checking in every 5 minutes while E-Laag is on screen", () => {
  const MIN = 60_000;
  // React Native's test mock doesn't give AppState a plain currentState, so each test sets one
  // and the original goes back afterwards.
  const original = Object.getOwnPropertyDescriptor(AppState, "currentState");
  const setAppState = (state: string) =>
    Object.defineProperty(AppState, "currentState", { value: state, configurable: true, writable: true });
  afterEach(() => {
    if (original) Object.defineProperty(AppState, "currentState", original);
    jest.useRealTimers();
  });
  // Moves the test clock and the timers forward together, then lets the checks finish.
  const wait = async (ms: number) => {
    clock += ms;
    await act(async () => jest.advanceTimersByTime(ms));
    await flush();
  };

  it("asks for the version every 5 minutes while active", async () => {
    jest.useFakeTimers();
    setAppState("active");
    const b = backend(1);
    await mount({ b, n: network("wifi") });
    const start = b.versionCalls;
    await wait(5 * MIN);
    expect(b.versionCalls).toBe(start + 1);
    await wait(5 * MIN);
    expect(b.versionCalls).toBe(start + 2);
  });

  it("doesn't start a photo top-up on a timed check-in", async () => {
    jest.useFakeTimers();
    setAppState("active");
    const b = backend(1);
    const ph = photos();
    let lookups = 0;
    const isSaved = ph.isSaved;
    ph.isSaved = async (url: string) => {
      lookups++;
      return isSaved(url);
    };
    await mount({ b, n: network("wifi"), ph });
    await wait(1500); // the first run's check mark goes
    const before = { lookups, versionCalls: b.versionCalls };
    await wait(5 * MIN);
    expect(b.versionCalls).toBe(before.versionCalls + 1);
    expect(lookups).toBe(before.lookups);
  });

  it("still downloads a new version found on a timed check-in", async () => {
    jest.useFakeTimers();
    setAppState("active");
    const b = backend(1);
    await mount({ b, n: network("wifi") });
    const contentBefore = b.contentCalls;
    b.version = 2;
    await wait(5 * MIN);
    expect(b.contentCalls).toBe(contentBefore + 1);
  });

  it("stays quiet in the background", async () => {
    jest.useFakeTimers();
    setAppState("background");
    const b = backend(1);
    await mount({ b, n: network("wifi") });
    const start = b.versionCalls;
    await wait(5 * MIN);
    expect(b.versionCalls).toBe(start);
  });

  it("stops once the screen is gone", async () => {
    jest.useFakeTimers();
    setAppState("active");
    const b = backend(1);
    const { unmount } = await mount({ b, n: network("wifi") });
    const start = b.versionCalls;
    await act(async () => unmount());
    await wait(10 * MIN);
    expect(b.versionCalls).toBe(start);
  });
});

describe("Dev's online status from the check-in", () => {
  it("Dev's status is unknown until a check reaches the backend", async () => {
    const b = backend(1);
    b.devOnline = true;
    const n = network("none");
    await mount({ b, n });
    expect(devOnline).toBeNull();
    await act(async () => n.set("wifi"));
    await flush();
    expect(devOnline).toBe(true);
  });

  it("an offline open leaves it unknown", async () => {
    const b = backend(1);
    b.devOnline = true;
    await mount({ b, n: network("none") });
    expect(devOnline).toBeNull();
  });

  it("a later check can flip it", async () => {
    const b = backend(1);
    b.devOnline = true;
    await mount({ b, n: network("wifi") });
    expect(devOnline).toBe(true);
    b.devOnline = false;
    clock += 10 * 60_000;
    await comeBack();
    await flush();
    expect(devOnline).toBe(false);
  });
});

it("a newer version heard on the live line downloads straight away", async () => {
  const b = backend(5);
  const line = liveLine();
  await mount({ b, n: network("wifi"), line });
  expect(b.contentCalls).toBe(1);
  // The owner hides an event in Dev a moment later: no 5-minute wait.
  b.version = 6;
  await act(async () => line.version(6));
  await flush();
  expect(b.contentCalls).toBe(2);
});

it("a version on the line that isn't newer asks the backend nothing", async () => {
  const b = backend(5);
  const line = liveLine();
  await mount({ b, n: network("wifi"), line });
  const calls = b.versionCalls;
  await act(async () => line.version(5));
  await act(async () => line.version(4));
  await flush();
  expect(b.versionCalls).toBe(calls);
});

it("a newer version still follows the Downloads settings", async () => {
  const b = backend(5);
  const line = liveLine();
  await mount({ b, n: network("mobile"), line });
  b.version = 6;
  await act(async () => line.version(6));
  await flush();
  expect(b.contentCalls).toBe(0);
  expect(u.icon).toBe("available");
});

it("a version heard after the app has gone does nothing", async () => {
  const b = backend(5);
  const line = liveLine();
  const { unmount } = await mount({ b, n: network("wifi"), line });
  const calls = b.versionCalls;
  await act(async () => unmount());
  await act(async () => line.version(7));
  expect(b.versionCalls).toBe(calls);
});
