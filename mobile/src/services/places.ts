import type { Place } from "../data/mock";
import { AMENITY_KEYS, validatePlace } from "../../../shared/places";
import { validateEvent, type Event } from "../../../shared/events";
import type { Badge } from "../../../shared/badges";
import { API_URL } from "./api";

export type PlaceList = { version: number; places: Place[] };
/** Everything E-Laag shows, all from the same backend version. */
export type Content = { version: number; places: Place[]; events: Event[]; badges: Badge[] };

const TIMEOUT_MS = 10_000;

// Checks that something from the network (or the phone's saved copy) really is a place list,
// so a bad reply can never replace good places with junk.
export function isPlaceList(v: unknown): v is PlaceList {
  if (typeof v !== "object" || v === null) return false;
  const { version, places } = v as { version?: unknown; places?: unknown };
  if (typeof version !== "number" || !Array.isArray(places)) return false;
  return places.every(
    (p) =>
      typeof p === "object" &&
      p !== null &&
      typeof (p as Place).id === "string" &&
      typeof (p as Place).name === "string" &&
      Array.isArray((p as Place).images),
  );
}

// Tidies a place list from the network, the phone's saved copy or the built-in snapshot.
// Each place goes through the same rules Dev uses when saving, which fills any missing lists
// with [] so a page never reads undefined. A place that still doesn't pass is left out on its
// own, so one bad row can't block every other update. An amenity this version of the app
// doesn't know (from a newer backend) is skipped rather than throwing the whole place away.
// Returns null when the thing isn't a place list at all.
export function cleanPlaceList(v: unknown): PlaceList | null {
  if (typeof v !== "object" || v === null) return null;
  const { version, places } = v as { version?: unknown; places?: unknown };
  if (typeof version !== "number" || !Array.isArray(places)) return null;
  const known = new Set<string>(AMENITY_KEYS);
  const clean: Place[] = [];
  for (const raw of places) {
    if (typeof raw !== "object" || raw === null) continue;
    const { id, amenities } = raw as { id?: unknown; amenities?: unknown };
    if (typeof id !== "string" || !id) continue;
    const check = validatePlace({
      ...raw,
      amenities: Array.isArray(amenities) ? amenities.filter((a) => known.has(a as string)) : amenities,
    });
    if (check.ok) clean.push({ id, ...check.place } as Place);
  }
  return { version, places: clean };
}

// Tidies an event list the same way: each event goes through the rules Dev saves with, and
// one that doesn't pass (or has no id) is left out on its own. Null when it isn't a list at all.
export function cleanEventList(v: unknown): Event[] | null {
  if (!Array.isArray(v)) return null;
  const clean: Event[] = [];
  for (const raw of v) {
    if (typeof raw !== "object" || raw === null) continue;
    const { id } = raw as { id?: unknown };
    if (typeof id !== "string" || !id) continue;
    const check = validateEvent(raw);
    if (check.ok) clean.push({ id, ...check.event });
  }
  return clean;
}

// Tidies the badges (the town logos on Home): a broken one is left out on its own, and
// anything that isn't a list counts as "nothing saved yet", which shows every town's initial.
// That also covers a saved copy from before badges existed.
export function cleanBadges(v: unknown): Badge[] {
  if (!Array.isArray(v)) return [];
  const clean: Badge[] = [];
  for (const raw of v) {
    if (typeof raw !== "object" || raw === null) continue;
    const { areaId, shown, logo } = raw as Record<string, unknown>;
    if (typeof areaId !== "string" || !areaId || typeof shown !== "boolean") continue;
    clean.push(typeof logo === "string" && logo ? { areaId, shown, logo } : { areaId, shown });
  }
  return clean;
}

// GETs one backend path as JSON, giving up after 10 seconds so weak signal can't hang it.
async function getJson(path: string, doFetch: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await doFetch(`${API_URL}${path}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// The backend's data version: a number that goes up whenever the owner changes a place.
// Asking for it is tiny, so E-Laag can check often and only download places when it changed.
export async function fetchVersion(doFetch: typeof fetch = fetch): Promise<number> {
  const body = (await getJson("/v1/version", doFetch)) as { version?: unknown };
  if (typeof body?.version !== "number") throw new Error("bad version");
  return body.version;
}

// Every place, event and badge in one request, so the two always belong to the same version.
export async function fetchContent(doFetch: typeof fetch = fetch): Promise<Content> {
  const body = await getJson("/v1/content", doFetch);
  const list = cleanPlaceList(body);
  const events = cleanEventList((body as { events?: unknown } | null)?.events);
  if (!list || !events) throw new Error("bad content");
  return { version: list.version, places: list.places, events, badges: cleanBadges((body as { badges?: unknown }).badges) };
}
