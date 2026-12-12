import type { Place } from "../../shared/places";

// Home's rolling list: places changed most recently come first (newest first), then the rest
// in their usual order. `changedAt` maps a place id to when it last changed, in ms.
export function recentlyChanged(places: Place[], changedAt: Record<string, number> = {}, limit = Infinity): Place[] {
  const changed = places.filter((p) => changedAt[p.id] !== undefined).sort((a, b) => changedAt[b.id] - changedAt[a.id]);
  const rest = places.filter((p) => changedAt[p.id] === undefined);
  return [...changed, ...rest].slice(0, limit);
}
