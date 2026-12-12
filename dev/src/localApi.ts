// Local mode: E-laag: Dev keeps its own copy of places and inquiries on the phone, so it can be
// used before the backend is ready. It follows the same rules as the backend (the shared
// checks, readable ids, photos kept when an update leaves them out), so switching to the live
// backend later changes nothing for the screens.
import { validatePlace, type Place, type PlaceInput } from "../../shared/places";
import { validateEvent, type Event, type EventInput } from "../../shared/events";
import { resolveBadges, validateBadges, type Badge } from "../../shared/badges";
import { newEventId, newPlaceId } from "../../shared/ids";
import { ApiError, type Api, type BadgeList, type EventList, type Inquiry, type PlaceList } from "./api";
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
  /** Missing in copies saved before badges existed; that means nothing saved yet. */
  badges?: Badge[];
};

const KEY = "elaag-dev-local-data";

// The phone's key-value store (expo-sqlite), loaded only when first needed.
function phoneKV(): KV {
  const Storage = require("expo-sqlite/kv-store").default as KV;
  return Storage;
}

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

  function check(input: PlaceInput) {
    const result = validatePlace(input);
    if (!result.ok) throw new ApiError("invalid", result.errors);
    return result.place;
  }

  function checkEvent(input: EventInput) {
    const result = validateEvent(input);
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
      const clean = check(input);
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
      const clean = check("images" in given ? input : ({ ...given, images: old.images } as PlaceInput));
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
      const clean = checkEvent(input);
      const event: Event = { ...clean, id: newEventId(clean.areaId, clean.title) };
      await change((d) => ({ ...d, version: d.version + 1, events: [...d.events, event] }));
      return event;
    },
    updateEvent: async (id: string, input: EventInput) => {
      const d = await load();
      if (!d.events.some((e) => e.id === id)) throw new ApiError("not_found");
      const event: Event = { ...checkEvent(input), id };
      await change((x) => ({ ...x, version: x.version + 1, events: x.events.map((e) => (e.id === id ? event : e)) }));
      return event;
    },
    deleteEvent: async (id: string) => {
      const d = await load();
      if (!d.events.some((e) => e.id === id)) throw new ApiError("not_found");
      await change((x) => ({ ...x, version: x.version + 1, events: x.events.filter((e) => e.id !== id) }));
    },
    listBadges: async (): Promise<BadgeList> => {
      const d = await load();
      return { version: d.version, badges: resolveBadges(d.badges ?? []) };
    },
    saveBadges: async (list: Badge[]): Promise<BadgeList> => {
      // Logos stay on this phone in local mode, so only the rest of each badge is checked.
      const result = validateBadges(list.map(({ logo: _logo, ...b }) => b));
      if (!result.ok) throw new ApiError("invalid", result.errors);
      const logos = new Map(list.map((b) => [b.areaId, b.logo]));
      const badges = result.badges.map((b) => (logos.get(b.areaId) ? { ...b, logo: logos.get(b.areaId) as string } : b));
      const d = await change((x) => ({ ...x, version: x.version + 1, badges }));
      return { version: d.version, badges };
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
  };
}
