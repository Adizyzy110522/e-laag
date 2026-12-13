import type { Place } from "../data/mock";
import { AMENITY_KEYS, validatePlace } from "../../../shared/places";
import { validateEvent, type Event } from "../../../shared/events";
import { ORIGINAL_TOWNS, type Town } from "../../../shared/towns";
import { API_URL } from "./api";

export type PlaceList = { version: number; places: Place[] };
/** Everything E-Laag shows, all from the same backend version. */
export type Content = { version: number; places: Place[]; events: Event[]; towns: Town[] };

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

// Tidies the towns (see shared/towns.ts): a broken town is left out on its own, and a photo that
// isn't an https address is dropped. Content from before towns existed (an older backend or saved
// copy) has none; then the three first towns are used, with the order, shown and logos its old
// `badges` held. A list with no usable town counts as none, so Home is never left with no towns.
export function cleanTowns(v: unknown, legacy?: unknown): Town[] {
  const clean: Town[] = [];
  if (Array.isArray(v)) {
    const seen = new Set<string>();
    for (const raw of v) {
      if (typeof raw !== "object" || raw === null) continue;
      const { id, name, shown, logo, cover } = raw as Record<string, unknown>;
      if (typeof id !== "string" || !id || seen.has(id) || typeof name !== "string" || !name || typeof shown !== "boolean") continue;
      seen.add(id);
      const town: Town = { id, name, shown };
      if (typeof logo === "string" && logo.startsWith("https://")) town.logo = logo;
      if (typeof cover === "string" && cover.startsWith("https://")) town.cover = cover;
      clean.push(town);
    }
  }
  if (clean.length) return clean;
  const left = new Map(ORIGINAL_TOWNS.map((t) => [t.id, t]));
  const fromBadges: Town[] = [];
  if (Array.isArray(legacy)) {
    for (const raw of legacy) {
      if (typeof raw !== "object" || raw === null) continue;
      const { areaId, shown, logo } = raw as Record<string, unknown>;
      const town = typeof areaId === "string" ? left.get(areaId) : undefined;
      if (!town || typeof shown !== "boolean") continue;
      left.delete(town.id);
      fromBadges.push(typeof logo === "string" && logo.startsWith("https://") ? { ...town, shown, logo } : { ...town, shown });
    }
  }
  return [...fromBadges, ...left.values()];
}

// GETs one backend path as JSON, giving up after 10 seconds so weak signal can't hang it.
async function getJson(path: string, doFetch: typeof fetch, headers?: Record<string, string>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await doFetch(`${API_URL}${path}`, { signal: controller.signal, ...(headers ? { headers } : {}) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// The backend's data version: a number that goes up whenever the owner changes a place.
// Asking for it is tiny, so E-Laag can check often and only download places when it changed.
// The anonymous install ID rides along, so Dev can count installs and who's on right now.
// Dev's Online/Offline switch rides along too; an older backend that doesn't send it leaves it unknown.
export type VersionCheck = { version: number; devOnline: boolean | null };

export async function fetchVersion(doFetch: typeof fetch = fetch, installId?: string): Promise<VersionCheck> {
  const headers = installId ? { "X-Install-Id": installId } : undefined;
  const body = (await getJson("/v1/version", doFetch, headers)) as { version?: unknown; devOnline?: unknown };
  if (typeof body?.version !== "number") throw new Error("bad version");
  return { version: body.version, devOnline: typeof body.devOnline === "boolean" ? body.devOnline : null };
}

// Every place, event and town in one request, so the two always belong to the same version.
export async function fetchContent(doFetch: typeof fetch = fetch): Promise<Content> {
  const body = await getJson("/v1/content", doFetch);
  const list = cleanPlaceList(body);
  const events = cleanEventList((body as { events?: unknown } | null)?.events);
  if (!list || !events) throw new Error("bad content");
  const { towns, badges } = body as { towns?: unknown; badges?: unknown };
  return { version: list.version, places: list.places, events, towns: cleanTowns(towns, badges) };
}
