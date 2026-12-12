// Badges: the municipal logos on E-Laag's Home. The owner sets each town's logo, whether its
// badge shows, and the order, from E-laag: Dev. Like places and events, every app and the
// backend share these rules.
import { AREAS } from "./places";

export type Badge = {
  areaId: string;
  shown: boolean;
  /** An uploaded PNG; no logo means the town's initial is shown instead. */
  logo?: string;
};

export type BadgesCheck = { ok: true; badges: Badge[] } | { ok: false; errors: Record<string, string> };

const fail = (message: string): BadgesCheck => ({ ok: false, errors: { badges: message } });

// The whole list is saved at once, so it must name every town exactly once, in the new order.
export function validateBadges(v: unknown): BadgesCheck {
  if (!Array.isArray(v)) return fail("Badges must be a list.");
  const known = new Set<string>(AREAS.map((a) => a.id));
  const seen = new Set<string>();
  const badges: Badge[] = [];
  for (const raw of v) {
    if (typeof raw !== "object" || raw === null) return fail("Each badge must be an object.");
    const { areaId, shown, logo } = raw as Record<string, unknown>;
    if (typeof areaId !== "string" || !known.has(areaId)) return fail("Unknown town.");
    if (seen.has(areaId)) return fail("A town appears twice.");
    seen.add(areaId);
    if (typeof shown !== "boolean") return fail("Shown must be true or false.");
    if (logo !== undefined && logo !== "" && (typeof logo !== "string" || !logo.startsWith("https://"))) {
      return fail("A logo hasn't uploaded yet. Please try saving again.");
    }
    badges.push(typeof logo === "string" && logo ? { areaId, shown, logo } : { areaId, shown });
  }
  if (seen.size !== known.size) return fail("Every town needs a badge.");
  return { ok: true, badges };
}

// The badges as they stand: the saved ones in their saved order, then any town that has never
// been saved, shown with its placeholder. Saved badges for towns that are gone are left out.
export function resolveBadges(saved: Badge[]): Badge[] {
  const known = new Set<string>(AREAS.map((a) => a.id));
  const kept = saved.filter((b) => known.has(b.areaId));
  const have = new Set(kept.map((b) => b.areaId));
  return [...kept, ...AREAS.filter((a) => !have.has(a.id)).map((a) => ({ areaId: a.id, shown: true }))];
}
