import type { Badge } from "../../../shared/badges";
import type { Area } from "./mock";

// Turns the badges the owner saved in Dev into the areas Home's badge row draws: in the saved
// order, hidden towns left out, each with its logo (or none, for the initial). A badge for a
// town this app doesn't know yet is skipped, and an area the list doesn't mention keeps
// showing at the end. With nothing saved, every area shows as it is.
export function badgeAreas(areas: Area[], badges: Badge[]): Area[] {
  const byId = new Map(areas.map((a) => [a.id, a]));
  const mentioned = new Set(badges.map((b) => b.areaId));
  const out: Area[] = [];
  for (const b of badges) {
    const area = byId.get(b.areaId);
    if (!area || !b.shown) continue;
    const { logo: _old, ...rest } = area;
    out.push(b.logo ? { ...rest, logo: b.logo } : rest);
  }
  return [...out, ...areas.filter((a) => !mentioned.has(a.id))];
}
