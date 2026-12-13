import type { Area, Place } from "./mock";
import type { Event } from "../../../shared/events";
import { eventHasEnded } from "./events";

/** Most places (and, separately, events) the live search index lists at once. */
export const SEARCH_LIMIT = 20;

/**
 * Live search index for Home: areas whose name matches, then events (the ones that haven't ended,
 * like the All events page) whose title, town or activity matches, then places whose name, type
 * or area name matches. Case-insensitive, trimmed, data order.
 */
export function searchIndex(
  q: string,
  areas: Area[],
  places: Place[],
  events: Event[] = [],
  now: Date = new Date(),
): { areas: Area[]; events: Event[]; places: Place[] } {
  const s = q.trim().toLowerCase();
  if (!s) return { areas: [], events: [], places: [] };
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? "";
  return {
    areas: areas.filter((a) => a.name.toLowerCase().includes(s)),
    events: events
      .filter((e) => !eventHasEnded(e, now))
      .filter((e) => `${e.title} ${areaName(e.areaId)} ${e.activities.map((a) => a.title).join(" ")}`.toLowerCase().includes(s))
      .slice(0, SEARCH_LIMIT),
    places: places
      .filter((p) => `${p.name} ${p.category} ${areaName(p.areaId)}`.toLowerCase().includes(s))
      .slice(0, SEARCH_LIMIT),
  };
}
