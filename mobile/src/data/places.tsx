import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { Place } from "./mock";
import bundled from "./bundled-places.json";
import { cleanPlaceList, fetchPlaces, fetchVersion, isPlaceList, type PlaceList } from "../services/places";

// Where the phone keeps its last good copy of the places.
const KEY = "elaag-places";
// Coming back to the app re-checks the backend only if the last check is at least this old.
const RECHECK_MS = 5 * 60_000;

export type PlaceStore = {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
};
export type PlaceFetchers = {
  fetchVersion(): Promise<number>;
  fetchPlaces(): Promise<PlaceList>;
};

type PlacesValue = {
  places: Place[];
  getPlace(id?: string): Place | undefined;
  version: number;
  // Resolves with the places as they stand after the check (fresh ones if there were any).
  refresh(force?: boolean): Promise<Place[]>;
};

// The places that ship inside the app, so the very first launch works with no signal.
// They get the same tidy-up as anything from the network.
const snapshot: PlaceList = cleanPlaceList(bundled) ?? { version: 0, places: [] };

const findIn = (list: Place[]) => (id?: string) => list.find((p) => p.id === id);

// Used when a screen is shown without the provider (mostly in tests): just the built-in places.
const fallback: PlacesValue = {
  places: snapshot.places,
  getPlace: findIn(snapshot.places),
  version: snapshot.version,
  refresh: async () => snapshot.places,
};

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

const realFetchers: PlaceFetchers = { fetchVersion: () => fetchVersion(), fetchPlaces: () => fetchPlaces() };

// Picks what to show at start-up: the saved copy if it's good and at least as new as the
// built-in snapshot, otherwise the snapshot.
function startingList(store: PlaceStore): PlaceList {
  try {
    const raw = store.getItemSync(KEY);
    if (raw) {
      const saved = cleanPlaceList(JSON.parse(raw));
      if (saved && saved.version >= snapshot.version) return saved;
    }
  } catch {
    // A broken saved copy is simply ignored.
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
  const [list, setList] = useState<PlaceList>(() => startingList(store));
  const current = useRef(list);
  const running = useRef<Promise<Place[]> | null>(null);
  const lastCheck = useRef<number | null>(null);

  // Asks the backend for its version and downloads places only when they changed. Only one
  // check runs at a time; a second caller just waits for the first. Failures stay quiet and
  // the app keeps what it has.
  const refresh = useCallback(
    (force = false): Promise<Place[]> => {
      if (running.current) return running.current;
      if (!force && lastCheck.current !== null && now() - lastCheck.current < RECHECK_MS) {
        return Promise.resolve(current.current.places);
      }
      lastCheck.current = now();
      const job = (async () => {
        try {
          const version = await fetchers.fetchVersion();
          if (version <= current.current.version) return current.current.places;
          const fresh = await fetchers.fetchPlaces();
          if (!isPlaceList(fresh)) return current.current.places;
          store.setItemSync(KEY, JSON.stringify(fresh));
          current.current = fresh;
          setList(fresh);
          return fresh.places;
        } catch {
          // Offline or the backend is busy: keep the places we have.
          return current.current.places;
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

  const value = useMemo<PlacesValue>(
    () => ({ places: list.places, getPlace: findIn(list.places), version: list.version, refresh }),
    [list, refresh],
  );
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export const usePlaces = () => useContext(PlacesContext);
