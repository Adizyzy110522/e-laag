import type { Town } from "../../../shared/towns";
import type { Area } from "./mock";

// Town helpers for E-Laag. The owner sets the towns in Dev: their order, which ones show, and
// each one's logo and cover. Hidden towns stay off E-Laag, with their places and events.

// The shown towns, in order, as Home draws them: badges on top and cards under Show Areas.
// A town with no cover yet borrows the first photo of its first place that has one, so a shown
// town never looks broken; with no photo at all its card shows the plain surface.
export function shownAreas(towns: Town[], places: { areaId: string; images: string[] }[]): Area[] {
  return towns
    .filter((t) => t.shown)
    .map((t) => {
      const image = t.cover ?? places.find((p) => p.areaId === t.id && p.images.length > 0)?.images[0] ?? "";
      return t.logo ? { id: t.id, name: t.name, image, logo: t.logo } : { id: t.id, name: t.name, image };
    });
}

// Only the things (places, events) in a town that's listed and shown.
export function visibleItems<T extends { areaId: string }>(items: T[], towns: Town[]): T[] {
  const shown = new Set(towns.filter((t) => t.shown).map((t) => t.id));
  return items.filter((x) => shown.has(x.areaId));
}

// A town's name, hidden towns included (a place opened directly still says where it is).
export function townName(towns: Town[], id: string): string {
  return towns.find((t) => t.id === id)?.name ?? "";
}

// Every town's logo and cover, so "Download for offline" saves them with the place photos.
export function townPhotos(towns: Town[]): string[] {
  return towns.flatMap((t) => [t.logo, t.cover].filter((u): u is string => !!u));
}
