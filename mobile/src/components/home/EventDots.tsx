import { useEffect, useLayoutEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { palette, radius } from "../../theme/brand";

/** Tunables for the banner's vertical page dots. */
export const DOTS = {
  size: 6,
  gap: 14, // from one dot's centre to the next
  faintScale: 0.67, // the dots either side of the current one
  faintOpacity: 0.45,
  edgeScale: 0.4, // a dot one step further out, arriving or leaving
  follow: 0.5, // how much of a drag the dots follow before the card lets go
  // "Apple bounce": about 0.6 of critical damping, so one soft overshoot and settle
  spring: { stiffness: 180, damping: 16, mass: 1 },
} as const;

const spring = (v: Animated.Value, toValue: number) =>
  Animated.spring(v, { toValue, ...DOTS.spring, useNativeDriver: true });

/**
 * The banner's position dots, stacked down its right edge to match the up/down slides.
 *
 * With three or more events, three dots show: the current one solid in the middle, the ones
 * either side smaller and fainter. Moving on scrolls the column: the dot below springs up into
 * the middle and turns solid, and a new faint one rises in underneath (going back mirrors it).
 * Two events get two dots; one event gets none.
 *
 * `drag` is the banner's drag in pixels; the dots follow it halfway, then spring the rest of the
 * way once the card moves on (`via: "swipe"`).
 */
export function EventDots({
  count,
  active,
  via,
  drag,
  height,
}: {
  count: number;
  active: number;
  via: "auto" | "swipe";
  drag: Animated.Value;
  height: number;
}) {
  const { gap, faintOpacity, faintScale, edgeScale, follow } = DOTS;
  // How far the column sits from rest, in pixels; springs back to 0 after each change.
  const shift = useRef(new Animated.Value(0)).current;
  // Two events: 0 when the first is current, 1 for the second.
  const pair = useRef(new Animated.Value(active === 1 ? 1 : 0)).current;
  const last = useRef(active);

  // A new current event: jump the column one step the other way (so nothing visibly moves),
  // then spring it home. After a swipe the dots already followed the finger part of the way.
  useLayoutEffect(() => {
    const from = last.current;
    last.current = active;
    if (from === active || count < 3) return;
    const step = (active - from + count) % count === 1 ? 1 : (from - active + count) % count === 1 ? -1 : 0;
    if (!step) return shift.setValue(0);
    shift.setValue(step * gap * (via === "swipe" ? 1 - follow : 1));
    const a = spring(shift, 0);
    a.start();
    return () => a.stop();
  }, [active, count, via, gap, follow, shift]);

  useEffect(() => {
    if (count !== 2) return;
    const a = spring(pair, active === 1 ? 1 : 0);
    a.start();
    return () => a.stop();
  }, [active, count, pair]);

  if (count < 2) return null;

  const dot = (key: string, testID: string, y: Animated.AnimatedInterpolation<number> | Animated.AnimatedNode, opacity: unknown, scale: unknown) => (
    <Animated.View
      key={key}
      testID={testID}
      style={{
        position: "absolute",
        top: 0,
        width: DOTS.size,
        height: DOTS.size,
        borderRadius: radius.dot,
        backgroundColor: palette.parchment,
        opacity: opacity as number,
        transform: [{ translateY: y as unknown as number }, { scale: scale as number }],
      }}
    />
  );

  const box = { position: "absolute" as const, right: 16, top: height / 2 - DOTS.size / 2, width: DOTS.size, height: DOTS.size };

  if (count === 2) {
    const solidFirst = pair.interpolate({ inputRange: [0, 1], outputRange: [1, faintOpacity] });
    const solidSecond = pair.interpolate({ inputRange: [0, 1], outputRange: [faintOpacity, 1] });
    const sizeFirst = pair.interpolate({ inputRange: [0, 1], outputRange: [1, faintScale] });
    const sizeSecond = pair.interpolate({ inputRange: [0, 1], outputRange: [faintScale, 1] });
    return (
      <View pointerEvents="none" style={box}>
        {dot("first", "events-dot", new Animated.Value(-gap / 2), solidFirst, sizeFirst)}
        {dot("second", "events-dot", new Animated.Value(gap / 2), solidSecond, sizeSecond)}
      </View>
    );
  }

  // Each of the five slots (two of them hidden, ready to arrive or leave) works out its size and
  // fade from where it is right now, so the whole column is one native animation.
  const followed = drag.interpolate({ inputRange: [-height, height], outputRange: [-gap * follow, gap * follow], extrapolate: "clamp" });
  const moved = Animated.add(shift, followed);
  const range = [-2 * gap, -gap, 0, gap, 2 * gap];
  return (
    <View pointerEvents="none" style={box}>
      {[-2, -1, 0, 1, 2].map((slot) => {
        const y = Animated.add(moved, slot * gap);
        return dot(
          String(slot),
          Math.abs(slot) === 2 ? "events-dot-edge" : "events-dot",
          y,
          y.interpolate({ inputRange: range, outputRange: [0, faintOpacity, 1, faintOpacity, 0], extrapolate: "clamp" }),
          y.interpolate({ inputRange: range, outputRange: [edgeScale, faintScale, 1, faintScale, edgeScale], extrapolate: "clamp" }),
        );
      })}
    </View>
  );
}
