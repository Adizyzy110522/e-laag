import { Animated } from "react-native";

/** Tunables for the launch pop of Home's top row (the town badges, then the icons). */
export const TOP_POP = {
  rise: 14, // how far below its spot each item starts
  overshoot: 3, // how far it jumps past its spot before settling back
  itemMs: 420, // one item's jump
  staggerMs: 90, // between one item starting and the next
  maxMs: 1000, // with many towns, the gap tightens so the whole row stays within this
} as const;

/** How far apart the items start, and how long the whole row takes, for `n` items. */
export function popTiming(n: number): { staggerMs: number; totalMs: number } {
  if (n <= 1) return { staggerMs: 0, totalMs: TOP_POP.itemMs };
  const staggerMs = Math.min(TOP_POP.staggerMs, (TOP_POP.maxMs - TOP_POP.itemMs) / (n - 1));
  return { staggerMs, totalMs: (n - 1) * staggerMs + TOP_POP.itemMs };
}

/**
 * Item `i` of `n` jumping up into place as `v` runs from 0 to 1: it waits its turn, then
 * rises from a little below, overshoots slightly and settles, fading in on the way up. Only
 * plain interpolations, so it runs on the native driver.
 */
export function popStyle(v: Animated.Value, i: number, n: number) {
  const { staggerMs, totalMs } = popTiming(n);
  const start = (i * staggerMs) / totalMs;
  const w = TOP_POP.itemMs / totalMs; // this item's share of the whole row
  const end = Math.min(1, start + w);
  return {
    opacity: v.interpolate({ inputRange: [start, start + w * 0.4], outputRange: [0, 1], extrapolate: "clamp" }),
    transform: [
      {
        translateY: v.interpolate({
          inputRange: [start, start + w * 0.6, start + w * 0.82, end],
          outputRange: [TOP_POP.rise, -TOP_POP.overshoot, 0.8, 0],
          extrapolate: "clamp",
        }),
      },
    ],
  };
}
