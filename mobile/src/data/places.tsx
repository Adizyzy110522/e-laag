import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { Place } from "./mock";
import type { Event } from "../../../shared/events";
import type { Badge } from "../../../shared/badges";
import bundled from "./bundled-places.json";
import bundledEvents from "./bundled-events.json";
import bundledBadges from "./bundled-badges.json";
import { cleanBadges, cleanEventList, cleanPlaceList, fetchContent, fetchVersion, type Content } from "../services/places";

// Where the phone keeps its last good copy of the places and events.
const KEY = "elaag-content";
// Where older versions of E-Laag kept places only, before there were events.
const LEGACY_KEY = "elaag-places";
// Coming back to the app re-checks the backend only if the last check is at least this old.
const RECHECK_MS = 5 * 60_000;

export type PlaceStore = {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
};
export type PlaceFetchers = {
  fetchVersion(): Promise<number>;
  fetchContent(): Promise<Content>;
};

type PlacesValue = {
  places: Place[];
  events: Event[];
  /** The town badges the owner set in Dev; empty until any are saved. */
  badges: Badge[];
  getPlace(id?: string): Place | undefined;
  getEvent(id?: string): Event | undefined;
  version: number;
  // Resolves with the places and events as they stand after the check (fresh ones if any).
  refresh(force?: boolean): Promise<Content>;
};

// Tidies anything that claims to be saved or downloaded content; null when it isn't.
// Badges are optional: a copy saved before badges existed just has none.
function cleanContent(v: unknown): Content | null {
  const list = cleanPlaceList(v);
  const events = cleanEventList((v as { events?: unknown } | null)?.events);
  const badges = cleanBadges((v as { badges?: unknown } | null)?.badges);
  return list && events ? { version: list.version, places: list.places, events, badges } : null;
}

// The places, events and badges that ship inside the app, so the very first launch works with
// no signal. They get the same tidy-up as anything from the network. If the files weren't
// saved from the same version, the snapshot counts as version 0 so the first check online
// downloads everything fresh.
const snapshot: Content = (() => {
  const list = cleanPlaceList(bundled) ?? { version: 0, places: [] };
  const events = cleanEventList(bundledEvents.events) ?? [];
  const badges = cleanBadges(bundledBadges.badges);
  const agree = bundledEvents.version === list.version && bundledBadges.version === list.version;
  return { version: agree ? list.version : 0, places: list.places, events, badges };
})();

const findIn =
  <T extends { id: string }>(list: T[]) =>
  (id?: string) =>
    list.find((x) => x.id === id);

const valueOf = (c: Content, refresh: PlacesValue["refresh"]): PlacesValue => ({
  places: c.places,
  events: c.events,
  badges: c.badges,
  getPlace: findIn(c.places),
  getEvent: findIn(c.events),
  version: c.version,
  refresh,
});

// Used when a screen is shown without the provider (mostly in tests): just the built-in content.
const fallback: PlacesValue = valueOf(snapshot, async () => snapshot);

const PlacesContext = createContext<PlacesValue>(fallback);

// The real key-value store is loaded lazily, inside a try, so tests and odd platforms never
// touch native code here.
const realStore: PlaceStore = {
  getItemSync: (k) => {
    try {
      return require("expo-sqlite/kv-store").default.getItemSync(k);
    } catch {
      return null;
    }
  },
  setItemSync: (k, v) => {
    try {
      require("expo-sqlite/kv-store").default.setItemSync(k, v);
    } catch {
      // Not saving is fine: the app just downloads again next time.
    }
  },
};

const realFetchers: PlaceFetchers = { fetchVersion: () => fetchVersion(), fetchContent: () => fetchContent() };

const read = (store: PlaceStore, key: string): unknown => {
  try {
    const raw = store.getItemSync(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // a broken saved copy is simply ignored
  }
};

// Picks what to show at start-up: the saved copy if it's good and at least as new as the
// built-in snapshot, otherwise the snapshot. A phone that only has the older places-only copy
// shows those places but counts as version 0, so its first check online fetches the events too.
function startingContent(store: PlaceStore): Content {
  const saved = cleanContent(read(store, KEY));
  if (saved && saved.version >= snapshot.version) return saved;
  if (!saved) {
    const legacy = cleanPlaceList(read(store, LEGACY_KEY));
    if (legacy && legacy.version >= snapshot.version) return { version: 0, places: legacy.places, events: snapshot.events, badges: snapshot.badges };
  }
  return snapshot;
}

export function PlacesProvider({
  children,
  store = realStore,
  fetchers = realFetchers,
  now = Date.now,
}: {
  children: ReactNode;
  store?: PlaceStore;
  fetchers?: PlaceFetchers;
  now?: () => number;
}) {
  const [content, setContent] = useState<Content>(() => startingContent(store));
  const current = useRef(content);
  const running = useRef<Promise<Content> | null>(null);
  const lastCheck = useRef<number | null>(null);

  // Asks the backend for its version and downloads places and events only when they changed. Only one
  // check runs at a time; a second caller just waits for the first. Failures stay quiet and
  // the app keeps what it has.
  const refresh = useCallback(
    (force = false): Promise<Content> => {
      if (running.current) return running.current;
      if (!force && lastCheck.current !== null && now() - lastCheck.current < RECHECK_MS) {
        return Promise.resolve(current.current);
      }
      lastCheck.current = now();
      const job = (async () => {
        try {
          const version = await fetchers.fetchVersion();
          if (version <= current.current.version) return current.current;
          const fresh = cleanContent(await fetchers.fetchContent());
          if (!fresh) return current.current;
          store.setItemSync(KEY, JSON.stringify(fresh));
          current.current = fresh;
          setContent(fresh);
          return fresh;
        } catch {
          // Offline or the backend is busy: keep what we have.
          return current.current;
        } finally {
          running.current = null;
        }
      })();
      running.current = job;
      return job;
    },
    [fetchers, store, now],
  );

  // Check once on open, then whenever the app comes back to the front.
  useEffect(() => {
    refresh(true);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo<PlacesValue>(() => valueOf(content, refresh), [content, refresh]);
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export const usePlaces = () => useContext(PlacesContext);
