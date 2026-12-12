import { REGION_BOUNDS } from "../../../shared/places";

export type Bounds = [west: number, south: number, east: number, north: number];
export type PanDirection = "up" | "down" | "left" | "right";

export const ZOOM_MIN = 7;
export const ZOOM_MAX = 19;
const PAN_SHARE = 1 / 3; // each arrow press moves the map a third of what's on screen

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Where the map's centre goes when an arrow is pressed: a third of the visible width or height
// in that direction, never outside Region 8.
export function panCenter(visible: Bounds, dir: PanDirection): [number, number] {
  const [w, s, e, n] = visible;
  let lng = (w + e) / 2;
  let lat = (s + n) / 2;
  if (dir === "left") lng -= (e - w) * PAN_SHARE;
  if (dir === "right") lng += (e - w) * PAN_SHARE;
  if (dir === "down") lat -= (n - s) * PAN_SHARE;
  if (dir === "up") lat += (n - s) * PAN_SHARE;
  return [clamp(lng, REGION_BOUNDS[0], REGION_BOUNDS[2]), clamp(lat, REGION_BOUNDS[1], REGION_BOUNDS[3])];
}

// One zoom level in or out, landing on a whole level (a pinch can leave fractions).
export function nextZoom(zoom: number, delta: 1 | -1): number {
  const target = delta > 0 ? Math.floor(zoom) + 1 : Math.ceil(zoom) - 1;
  return clamp(target, ZOOM_MIN, ZOOM_MAX);
}
