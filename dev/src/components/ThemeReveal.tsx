import { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import type { Point } from "../capture";
import { motion } from "../theme";

// How big the circle must grow, from its centre, to cover every corner of the screen.
export function revealRadius(o: Point, width: number, height: number): number {
  const corners = [[0, 0], [width, 0], [0, height], [width, height]];
  return Math.max(...corners.map(([x, y]) => Math.hypot(x - o.x, y - o.y)));
}

// The day/night reveal, drawn over the app: a picture of the old look, and once the new look has
// been pictured too, a circle of it growing from the switch until it covers the screen. The circle
// is scaled up on the native driver; the picture inside it is scaled down by the same amount, so
// it stays put while the circle's edge sweeps across.
// `onCovered` fires once the old picture is really on screen, so the colours can change under it
// without a blink.
export function ThemeReveal({ from, to, origin, width, height, onCovered, onDone }: {
  from: string;
  to: string | null;
  origin: Point;
  width: number;
  height: number;
  onCovered?(): void;
  onDone(): void;
}) {
  const scale = useRef(new Animated.Value(0.01)).current;
  const inverse = useRef(Animated.divide(1, scale)).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!to) return;
    const grow = Animated.timing(scale, { toValue: 1, duration: motion.base, easing: motion.ease, useNativeDriver: true });
    grow.start(({ finished }) => {
      if (finished) done.current();
    });
    return () => grow.stop();
  }, [to, scale]);

  const r = revealRadius(origin, width, height);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image testID="theme-reveal-old" source={{ uri: from }} onLoad={onCovered} fadeDuration={0} style={{ position: "absolute", left: 0, top: 0, width, height }} />
      {to ? (
        <Animated.View
          style={{
            position: "absolute",
            left: origin.x - r,
            top: origin.y - r,
            width: 2 * r,
            height: 2 * r,
            borderRadius: r,
            overflow: "hidden",
            transform: [{ scale }],
          }}
        >
          <Animated.View style={{ width: 2 * r, height: 2 * r, transform: [{ scale: inverse }] }}>
            <Image
              testID="theme-reveal-new"
              source={{ uri: to }}
              fadeDuration={0}
              style={{ position: "absolute", left: r - origin.x, top: r - origin.y, width, height }}
            />
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}
