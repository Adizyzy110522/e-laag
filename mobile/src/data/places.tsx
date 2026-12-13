import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Place } from "./mock";
import type { Event } from "../../../shared/events";
import type { Town } from "../../../shared/towns";
import { shownAreas, visibleItems } from "./towns";
import type { Area } from "./mock";
import bundled from "./bundled-places.json";
import bundledEvents from "./bundled-events.json";
import bundledTowns from "./bundled-towns.json";
import { cleanEventList, cleanPlaceList, cleanTowns, fetchContent, fetchVersion, type Content, type VersionCheck } from "../services/places";
import { getInstallId } from "./installId";

// Where the phone keeps its last good copy of the places and events.
const KEY = "elaag-content";
// Where older versions of E-Laag kept places only, before there were events.
const LEGACY_KEY = "elaag-places";

export type PlaceStore = {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
};
export type PlaceFetchers = {
  fetchVersion(): Promise<VersionCheck>;
  fetchContent(): Promise<Content>;
};

type PlacesValue = {
  /** The places in shown towns: what lists, search and the carousel show. */
  places: Place[];
  /** The events in shown towns. */
  events: Event[];
  /** Every town the owner set in Dev, hidden ones included, in order. */
  towns: Town[];
  /** The shown towns, in order, ready for Home's badges and Show Areas. */
  areas: Area[];
  getPlace(id?: string): Place | undefined;
  getEvent(id?: string): Event | undefined;
  version: number;
  /** The backend's version number and Dev's status (a few bytes), or null when it can't be reached. Downloads nothing. */
  checkVersion(): Promise<VersionCheck | null>;
  /**
   * Downloads, saves and shows newer content if the backend has any. `ok` is false when the
   * backend couldn't be reached or sent something broken; the app then keeps what it has.
   */
  applyUpdate(): Promise<{ content: Content; ok: boolean }>;
};

// Tidies anything that claims to be saved or downloaded content; null when it isn't.
// A copy saved before towns existed has none (maybe badges); cleanTowns fills them in.
function cleanContent(v: unknown): Content | null {
  const list = cleanPlaceList(v);
  const extra = (v ?? {}) as { events?: unknown; towns?: unknown; badges?: unknown };
  const events = cleanEventList(extra.events);
  return list && events ? { version: list.version, places: list.places, events, towns: cleanTowns(extra.towns, extra.badges) } : null;
}

// The places, events and towns that ship inside the app, so the very first launch works with
// no signal. They get the same tidy-up as anything from the network. If the files weren't
// saved from the same version, the snapshot counts as version 0 so the first check online
// downloads everything fresh.
const snapshot: Content = (() => {
  const list = cleanPlaceList(bundled) ?? { version: 0, places: [] };
  const events = cleanEventList(bundledEvents.events) ?? [];
  const towns = cleanTowns((bundledTowns as { towns?: unknown }).towns, (bundledTowns as { badges?: unknown }).badges);
  const agree = bundledEvents.version === list.version && bundledTowns.version === list.version;
  return { version: agree ? list.version : 0, places: list.places, events, towns };
})();

const findIn =
  <T extends { id: string }>(list: T[]) =>
  (id?: string) =>
    list.find((x) => x.id === id);

type Actions = Pick<PlacesValue, "checkVersion" | "applyUpdate">;

// Lists show only what's in shown towns; getPlace and getEvent still find anything, so a page
// opened directly (say, from a link) still works.
const valueOf = (c: Content, actions: Actions): PlacesValue => ({
  places: visibleItems(c.places, c.towns),
  events: visibleItems(c.events, c.towns),
  towns: c.towns,
  areas: shownAreas(c.towns, c.places),
  getPlace: findIn(c.places),
  getEvent: findIn(c.events),
  version: c.version,
  ...actions,
});

// Used when a screen is shown without the provider (mostly in tests): just the built-in content.
const fallback: PlacesValue = valueOf(snapshot, {
  checkVersion: async () => null,
  applyUpdate: async () => ({ content: snapshot, ok: true }),
});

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

const realFetchers: PlaceFetchers = {
  fetchVersion: () => fetchVersion(fetch, getInstallId()),
  fetchContent: () => fetchContent(),
};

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
    if (legacy && legacy.version >= snapshot.version) return { version: 0, places: legacy.places, events: snapshot.events, towns: snapshot.towns };
  }
  return snapshot;
}

// Holds the places, events and towns. It never goes to the network by itself: the Updates
// layer decides when to check and when downloading is allowed (see updates.tsx).
export function PlacesProvider({
  children,
  store = realStore,
  fetchers = realFetchers,
}: {
  children: ReactNode;
  store?: PlaceStore;
  fetchers?: PlaceFetchers;
}) {
  const [content, setContent] = useState<Content>(() => startingContent(store));
  const current = useRef(content);
  const running = useRef<Promise<{ content: Content; ok: boolean }> | null>(null);

  const checkVersion = useCallback(async (): Promise<VersionCheck | null> => {
    try {
      return await fetchers.fetchVersion();
    } catch {
      return null;
    }
  }, [fetchers]);

  // Asks the backend for its version and downloads places and events only when they changed.
  // Only one runs at a time; a second caller just waits for the first. On failure the app keeps
  // what it has.
  const applyUpdate = useCallback((): Promise<{ content: Content; ok: boolean }> => {
    if (running.current) return running.current;
    const job = (async () => {
      try {
        const { version } = await fetchers.fetchVersion();
        if (version <= current.current.version) return { content: current.current, ok: true };
        const fresh = cleanContent(await fetchers.fetchContent());
        if (!fresh) return { content: current.current, ok: false };
        store.setItemSync(KEY, JSON.stringify(fresh));
        current.current = fresh;
        setContent(fresh);
        return { content: fresh, ok: true };
      } catch {
        // Offline or the backend is busy: keep what we have.
        return { content: current.current, ok: false };
      } finally {
        running.current = null;
      }
    })();
    running.current = job;
    return job;
  }, [fetchers, store]);

  const value = useMemo<PlacesValue>(
    () => valueOf(content, { checkVersion, applyUpdate }),
    [content, checkVersion, applyUpdate],
  );
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export const usePlaces = () => useContext(PlacesContext);
