import { Animated } from "react-native";
import { TOP_POP, popStyle, popTiming } from "../topPop";

const at = (v: Animated.Value, x: number, style: ReturnType<typeof popStyle>) => {
  v.setValue(x);
  const y = (style.transform[0].translateY as unknown as { __getValue: () => number }).__getValue();
  const o = (style.opacity as unknown as { __getValue: () => number }).__getValue();
  return { y, o };
};

test("a few items: each pops in turn, 90 ms apart, 420 ms each", () => {
  expect(popTiming(5)).toEqual({ staggerMs: 90, totalMs: 4 * 90 + 420 });
});

test("many towns: the stagger tightens so the whole pop stays within a second", () => {
  const { staggerMs, totalMs } = popTiming(14);
  expect(totalMs).toBeLessThanOrEqual(TOP_POP.maxMs);
  expect(staggerMs).toBeGreaterThan(0);
  expect(popTiming(1)).toEqual({ staggerMs: 0, totalMs: TOP_POP.itemMs });
});

test("every item starts hidden a little below its spot and ends in place", () => {
  const v = new Animated.Value(0);
  for (let i = 0; i < 5; i++) {
    const st = popStyle(v, i, 5);
    expect(at(v, 0, st)).toEqual({ y: TOP_POP.rise, o: 0 });
    expect(at(v, 1, st)).toEqual({ y: 0, o: 1 });
  }
});

test("they go one by one: the first has all but landed before the last one starts moving", () => {
  const v = new Animated.Value(0);
  const { staggerMs, totalMs } = popTiming(5);
  const lastStart = (4 * staggerMs) / totalMs;
  expect(Math.abs(at(v, lastStart, popStyle(v, 0, 5)).y)).toBeLessThan(1); // settling within a pixel
  expect(at(v, lastStart, popStyle(v, 4, 5))).toEqual({ y: TOP_POP.rise, o: 0 });
});

test("on the way up it overshoots a little above its spot, then settles", () => {
  const v = new Animated.Value(0);
  const ys = Array.from({ length: 41 }, (_, k) => at(v, k / 40, popStyle(v, 0, 5)).y);
  expect(Math.min(...ys)).toBeLessThan(-TOP_POP.overshoot * 0.8);
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(-TOP_POP.overshoot);
});
