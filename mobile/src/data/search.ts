import type { Area, Place } from "./mock";

/** Most places the live search index lists at once. */
export const SEARCH_LIMIT = 20;

/**
 * Live search index for Home: areas whose name matches, then places whose
 * name, type or area name matches. Case-insensitive, trimmed, data order.
 */
export function searchIndex(q: string, areas: Area[], places: Place[]): { areas: Area[]; places: Place[] } {
  const s = q.trim().toLowerCase();
  if (!s) return { areas: [], places: [] };
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? "";
  return {
    areas: areas.filter((a) => a.name.toLowerCase().includes(s)),
    places: places
      .filter((p) => `${p.name} ${p.category} ${areaName(p.areaId)}`.toLowerCase().includes(s))
      .slice(0, SEARCH_LIMIT),
  };
}
