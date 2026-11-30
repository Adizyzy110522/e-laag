// Swiping sideways on a Place's content switches between its two tabs.

export type PlaceTab = "images" | "details";

const DISTANCE = 60; // px: a swipe this long switches, however slow
const SPEED = 0.4; // px/ms: a flick this fast switches, however short
const CLAIM = 16; // px moved before a sideways drag counts as a swipe

/** The tab to show after a swipe that moved `dx` px at `vx` px/ms (left is negative). */
export function swipeTab(current: PlaceTab, dx: number, vx: number): PlaceTab {
  // The drag and the flick must point the same way: a drag one way that's flicked back the
  // other way at release is a change of mind, not a swipe.
  const left = dx < 0 && vx <= 0 && (dx <= -DISTANCE || vx <= -SPEED);
  const right = dx > 0 && vx >= 0 && (dx >= DISTANCE || vx >= SPEED);
  if (current === "images" && left) return "details";
  if (current === "details" && right) return "images";
  return current;
}

/** Only a clearly sideways move is a swipe; anything more upright is left to scrolling. */
export function swipeClaims(dx: number, dy: number): boolean {
  return Math.abs(dx) > CLAIM && Math.abs(dx) > 1.5 * Math.abs(dy);
}
