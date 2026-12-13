import type { Town as ElaagTown } from "../../../shared/towns";
import { loadTowns } from "./townData";

/** n name · p province · b bounding box · r polygons as flat [lng, lat, …] rings, outer ring first. */
export type Town = { n: string; p: string; b: [number, number, number, number]; r: number[][][] };

function inRing(x: number, y: number, ring: number[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The town a pin is in, worked out on the phone from the town borders (no internet needed).
// Null at sea or outside the map.
export function townAt(lng: number, lat: number, towns: Town[] = loadTowns()): string | null {
  for (const t of towns) {
    if (lng < t.b[0] || lng > t.b[2] || lat < t.b[1] || lat > t.b[3]) continue;
    for (const [outer, ...holes] of t.r) {
      if (inRing(lng, lat, outer) && !holes.some((h) => inRing(lng, lat, h))) return t.n;
    }
  }
  return null;
}

// Which of E-Laag's towns (hidden ones included) a map town is, if any.
export function areaForTown(town: string | null, towns: ElaagTown[]): string | null {
  if (!town) return null;
  return towns.find((t) => t.name.toLowerCase() === town.toLowerCase())?.id ?? null;
}
