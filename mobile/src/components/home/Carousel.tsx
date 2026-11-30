import { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { radius, useTheme } from "../../theme/brand";
import type { Place } from "../../data/mock";

/** Tunables for the Home carousel (tune on the device). */
export const CAROUSEL = {
  entryMs: 1400, // fast in from the left, braking into the drift
  exitMs: 700, // slow to fast, off to the right
  speed: 36, // drift, px per second
  cardW: 120,
  cardH: 160,
  gap: 12,
} as const;

export type CarouselItem = { placeId: string; image: string };

/** One photo per place (its first), shuffled. Places without photos are skipped. */
export function carouselItems(places: Place[], random: () => number = Math.random): CarouselItem[] {
  const items = places.filter((p) => p.images.length > 0).map((p) => ({ placeId: p.id, image: p.images[0] }));
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Endless, rightward-drifting strip of place photos; tap one to open its place.
 * `visible` false → true plays the entry (in from the left, fast, braking with
 * an ease-out whose speed fades into the drift, so there's no jerk at the
 * hand-off); true → false plays the exit (ease-in, off to the right).
 * The strip is repeated so wrapping is seamless. All motion is native-driven.
 */
export function Carousel({
  items,
  visible,
  opacity,
  onPick,
}: {
  items: CarouselItem[];
  visible: boolean;
  opacity?: Animated.WithAnimatedValue<number>;
  onPick: (placeId: string) => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const step = CAROUSEL.cardW + CAROUSEL.gap;
  const S = items.length * step; // one copy of the strip
  // enough copies that the viewport is always covered while wrapping
  const copies = S > 0 ? Math.max(2, Math.ceil(width / S) + 1) : 0;

  const drift = useRef(new Animated.Value(0)).current; // 0 → S, looped
  // Slides a screen-wide window (the strip drifts inside it): −width = all off
  // to the left, 0 = in place, +width = all off to the right.
  const offset = useRef(new Animated.Value(-width)).current;
  const fade = useRef(new Animated.Value(1)).current; // reduce motion fades instead
  const slide = useRef<Animated.CompositeAnimation | null>(null);
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  const off = useRef(true); // fully off-screen (never shown, or the exit finished)

  useEffect(() => {
    let cancelled = false;
    slide.current?.stop();
    if (!visible && off.current) return; // already gone: nothing to do
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) {
          offset.setValue(0);
          off.current = !visible;
          slide.current = Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 300, useNativeDriver: true });
          slide.current.start();
          return;
        }
        fade.setValue(1);
        if (visible) {
          // from fully off: start at the left edge; mid-exit: turn around from where it is
          if (off.current) offset.setValue(-width);
          off.current = false;
          slide.current = Animated.timing(offset, {
            toValue: 0,
            duration: CAROUSEL.entryMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          });
          slide.current.start();
          if (!loop.current && S > 0) {
            // restart from the top of the strip: the timing is sized for a full lap, so
            // starting mid-lap would crawl (native loops also repeat from the start value)
            drift.setValue(0);
            loop.current = Animated.loop(
              Animated.timing(drift, {
                toValue: S,
                duration: (S / CAROUSEL.speed) * 1000,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
            );
            loop.current.start();
          }
        } else {
          // keeps drifting while it leaves; once fully off, the drift stops too
          slide.current = Animated.timing(offset, {
            toValue: width,
            duration: CAROUSEL.exitMs,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          });
          slide.current.start(({ finished }) => {
            if (!finished || cancelled) return;
            off.current = true;
            loop.current?.stop();
            loop.current = null;
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, width, S, drift, offset, fade]);

  useEffect(
    () => () => {
      slide.current?.stop();
      loop.current?.stop();
    },
    [],
  );

  const stripX = useMemo(() => Animated.add(Animated.modulo(drift, Math.max(S, 1)), -S), [drift, S]);

  if (copies === 0) return null;
  const strip = Array.from({ length: copies }, (_, c) => items.map((it) => ({ ...it, key: `${c}-${it.placeId}` }))).flat();

  return (
    <Animated.View
      testID="home-carousel"
      pointerEvents={visible ? "auto" : "none"}
      style={{
        height: CAROUSEL.cardH,
        overflow: "hidden",
        opacity: opacity ? Animated.multiply(opacity, fade) : fade,
      }}
    >
      <Animated.View
        testID="carousel-window"
        style={{ width, height: CAROUSEL.cardH, overflow: "hidden", transform: [{ translateX: offset }] }}
      >
      <Animated.View style={{ flexDirection: "row", gap: CAROUSEL.gap, transform: [{ translateX: stripX }] }}>
        {strip.map((it) => (
          <Pressable
            key={it.key}
            testID="carousel-card"
            accessibilityLabel={it.placeId}
            onPress={() => onPick(it.placeId)}
          >
            <Image
              source={it.image}
              contentFit="cover"
              style={{
                width: CAROUSEL.cardW,
                height: CAROUSEL.cardH,
                borderRadius: radius.sm,
                backgroundColor: t.surface,
              }}
            />
          </Pressable>
        ))}
      </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
