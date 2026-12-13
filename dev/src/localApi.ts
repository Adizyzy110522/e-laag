// Local mode: E-laag: Dev keeps its own copy of places and inquiries on the phone, so it can be
// used before the backend is ready. It follows the same rules as the backend (the shared
// checks, readable ids, photos kept when an update leaves them out), so switching to the live
// backend later changes nothing for the screens.
import { validatePlace, type Place, type PlaceInput } from "../../shared/places";
import { validateEvent, type Event, type EventInput } from "../../shared/events";
import { ORIGINAL_TOWNS, validateTowns, type LegacyBadge, type Town } from "../../shared/towns";
import { newEventId, newPlaceId } from "../../shared/ids";
import { DATABASE_LIMIT_BYTES, type Stats } from "../../shared/stats";
import { ApiError, type Api, type TownList, type EventList, type Inquiry, type PlaceList } from "./api";
import seedPlaces from "./seed/places.json";
import seedEvents from "./seed/events.json";
import { sampleInquiries } from "./seed/inquiries";

export type KV = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

type Data = {
  version: number;
  places: Place[];
  events: Event[];
  changedAt: Record<string, number>;
  inquiries: Inquiry[];
  /** Missing in copies saved before towns existed; see townsOf. */
  towns?: Town[];
  /** Only in copies saved before towns existed: the badge settings, turned into towns on read. */
  badges?: LegacyBadge[];
};

// The towns in a stored copy. A copy from before towns existed keeps its badge settings (order,
// shown, logo) for the three first towns; any town it never saved follows in the usual order.
function townsOf(d: Data): Town[] {
  if (Array.isArray(d.towns)) return d.towns;
  const byId = new Map(ORIGINAL_TOWNS.map((t) => [t.id, t]));
  const fromBadges = (d.badges ?? []).flatMap((b) => {
    const town = byId.get(b.areaId);
    if (!town) return [];
    byId.delete(b.areaId);
    return [b.logo ? { ...town, shown: b.shown, logo: b.logo } : { ...town, shown: b.shown }];
  });
  return [...fromBadges, ...byId.values()];
}

const KEY = "elaag-dev-local-data";

// The phone's key-value store (expo-sqlite), loaded only when first needed.
function phoneKV(): KV {
  const Storage = require("expo-sqlite/kv-store").default as KV;
  return Storage;
}

// Where local mode keeps Dev's Online/Offline switch.
const PRESENCE_KEY = "elaag-dev-presence";

export function createLocalApi(store: KV = phoneKV()): Api {
  let cache: Data | null = null;

  async function load(): Promise<Data> {
    if (cache) return cache;
    const raw = await store.getItem(KEY);
    if (raw) {
      cache = JSON.parse(raw) as Data;
      // Saved before events existed: give it the sample events, the same way a first launch does.
      if (!Array.isArray(cache.events)) cache = { ...cache, events: seedEvents as Event[] };
    } else {
      // First launch: start from the sample places, events and inquiries, once.
      cache = {
        version: 1,
        places: seedPlaces as Place[],
        events: seedEvents as Event[],
        changedAt: {},
        inquiries: sampleInquiries,
      };
      await store.setItem(KEY, JSON.stringify(cache));
    }
    return cache;
  }

  // Applies one change, bumps the version and saves straight away.
  async function change(fn: (d: Data) => Data): Promise<Data> {
    const next = fn(await load());
    cache = next;
    await store.setItem(KEY, JSON.stringify(next));
    return next;
  }

  // The ids places and events may use: every listed town, hidden ones too.
  const ids = (d: Data) => townsOf(d).map((t) => t.id);

  function check(input: PlaceInput, d: Data) {
    const result = validatePlace(input, ids(d));
    if (!result.ok) throw new ApiError("invalid", result.errors);
    return result.place;
  }

  function checkEvent(input: EventInput, d: Data) {
    const result = validateEvent(input, ids(d));
    if (!result.ok) throw new ApiError("invalid", result.errors);
    return result.event;
  }

  const unsupported = async () => {
    throw new ApiError("server");
  };

  return {
    signIn: unsupported as Api["signIn"],
    listPlaces: async (): Promise<PlaceList> => {
      const d = await load();
      return { version: d.version, places: d.places, changedAt: d.changedAt };
    },
    createPlace: async (input: PlaceInput) => {
      const clean = check(input, await load());
      const place = { ...clean, id: newPlaceId(clean.areaId, clean.name) } as Place;
      await change((d) => ({
        ...d,
        version: d.version + 1,
        places: [...d.places, place],
        changedAt: { ...d.changedAt, [place.id]: Date.now() },
      }));
      return place;
    },
    updatePlace: async (id: string, input: PlaceInput) => {
      const d = await load();
      const old = d.places.find((p) => p.id === id);
      if (!old) throw new ApiError("not_found");
      // Like the backend: an update that leaves photos out keeps the ones already there.
      const given = input as Record<string, unknown>;
      const clean = check("images" in given ? input : ({ ...given, images: old.images } as PlaceInput), d);
      const place = { ...clean, id } as Place;
      await change((x) => ({
        ...x,
        version: x.version + 1,
        places: x.places.map((p) => (p.id === id ? place : p)),
        changedAt: { ...x.changedAt, [id]: Date.now() },
      }));
      return place;
    },
    deletePlace: async (id: string) => {
      const d = await load();
      if (!d.places.some((p) => p.id === id)) throw new ApiError("not_found");
      await change((x) => {
        const { [id]: _gone, ...changedAt } = x.changedAt;
        return { ...x, version: x.version + 1, places: x.places.filter((p) => p.id !== id), changedAt };
      });
    },
    // Events share the one version number with places, just like on the backend.
    listEvents: async (): Promise<EventList> => {
      const d = await load();
      return { version: d.version, events: d.events };
    },
    createEvent: async (input: EventInput) => {
      const clean = checkEvent(input, await load());
      const event: Event = { ...clean, id: newEventId(clean.areaId, clean.title) };
      await change((d) => ({ ...d, version: d.version + 1, events: [...d.events, event] }));
      return event;
    },
    updateEvent: async (id: string, input: EventInput) => {
      const d = await load();
      if (!d.events.some((e) => e.id === id)) throw new ApiError("not_found");
      const event: Event = { ...checkEvent(input, d), id };
      await change((x) => ({ ...x, version: x.version + 1, events: x.events.map((e) => (e.id === id ? event : e)) }));
      return event;
    },
    deleteEvent: async (id: string) => {
      const d = await load();
      if (!d.events.some((e) => e.id === id)) throw new ApiError("not_found");
      await change((x) => ({ ...x, version: x.version + 1, events: x.events.filter((e) => e.id !== id) }));
    },
    // Nothing reaches a phone-only copy, so there's nothing to count and no storage to read.
    getStats: async (): Promise<Stats> => ({
      live: 0,
      installs: 0,
      downloads: 0,
      storage: null,
      database: { bytes: 0, limitBytes: DATABASE_LIMIT_BYTES },
    }),
    listTowns: async (): Promise<TownList> => {
      const d = await load();
      return { version: d.version, towns: townsOf(d) };
    },
    saveTowns: async (list: Town[]): Promise<TownList> => {
      // Logos and covers stay on this phone in local mode, so only the rest of each town is checked.
      const result = validateTowns(list.map(({ logo: _logo, cover: _cover, ...t }) => t));
      if (!result.ok) throw new ApiError("invalid", result.errors);
      const d0 = await load();
      const keep = new Set(result.towns.map((t) => t.id));
      const inUse = townsOf(d0).find(
        (t) => !keep.has(t.id) && (d0.places.some((p) => p.areaId === t.id) || d0.events.some((e) => e.areaId === t.id)),
      );
      if (inUse) {
        throw new ApiError("invalid", { towns: `${inUse.name} still has places or events. Hide it instead, or move them first.` });
      }
      const photos = new Map(list.map((t) => [t.id, t]));
      const towns = result.towns.map((t) => {
        const { logo, cover } = photos.get(t.id) as Town;
        return { ...t, ...(logo ? { logo } : {}), ...(cover ? { cover } : {}) };
      });
      const d = await change((x) => {
        const { badges: _old, ...rest } = x;
        return { ...rest, version: x.version + 1, towns };
      });
      return { version: d.version, towns };
    },
    // In local mode photos stay on this phone, so "uploading" keeps the phone address.
    uploadPhoto: async (uri: string) => uri,
    listInquiries: async () => {
      const d = await load();
      return [...d.inquiries].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
    },
    setInquiryDone: async (id: string, done: boolean) => {
      await change((d) => ({ ...d, inquiries: d.inquiries.map((i) => (i.id === id ? { ...i, done } : i)) }));
    },
    deleteInquiry: async (id: string) => {
      await change((d) => ({ ...d, inquiries: d.inquiries.filter((i) => i.id !== id) }));
    },
    // The Online/Offline switch, kept on the phone in local mode. Starts offline.
    getPresence: async () => (await store.getItem(PRESENCE_KEY)) === "1",
    setPresence: async (online: boolean) => {
      await store.setItem(PRESENCE_KEY, online ? "1" : "0");
      return online;
    },
  };
}
