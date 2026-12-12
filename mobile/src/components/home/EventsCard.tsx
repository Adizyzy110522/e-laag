import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, motion, palette, radius, type, useTheme } from "../../theme/brand";
import { cardLabel, cardWhen } from "../../data/events";
import type { Event } from "../../../../shared/events";
import { KenBurns } from "../KenBurns";
import { dragClaims } from "./Carousel";

/** Tunables for the Home events card (tune on the device). */
export const EVENTS = {
  intervalMs: 6000, // how long each event stays before the next slides up
  slideMs: 700, // the next event sliding up into place
  photoMs: 3000, // each photo inside an event's own slideshow
  inMs: 650, // the card fading down into place, alongside the carousel's entry
  outMs: 250, // the card fading up out of view
  rise: 12, // how far above its spot the card starts, and drifts back up to as it leaves
  cardH: 240, // the tallest the card grows (Home gives it the space it has, up to this)
  headingH: 26, // a heading above the card ("What's on"), and the space under it
  minH: 96, // below this the screen is too short, and Home leaves the card out
  settleMs: 300, // after a swipe, the slide gliding the rest of the way (or back)
} as const;

/**
 * Where a swipe lands when the finger lets go: 1 = next event, -1 = previous,
 * 0 = spring back. It moves on past a quarter of the card's width, or on a flick.
 */
export function swipeTarget(dx: number, vx: number, width: number): -1 | 0 | 1 {
  if (dx < -width / 4 || vx < -0.5) return 1;
  if (dx > width / 4 || vx > 0.5) return -1;
  return 0;
}

/** One event's photos and words. Text sits on a photo, so it's parchment in both themes. */
function Slide({ e, where, label, active }: { e: Event; where: string; label: string; active: boolean }) {
  return (
    // the solid backing hides the slide below, even before this photo has loaded
    <View testID="events-slide" style={[StyleSheet.absoluteFill, s.slide]}>
      {/* Its own slideshow, starting from the cover; an event with no photos gets a calm calendar tile. */}
      <KenBurns images={e.images} photoMs={EVENTS.photoMs} active={active} icon="calendar-star" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(11,11,12,0)", "rgba(11,11,12,0.75)"]} style={StyleSheet.absoluteFill} />
      <View style={s.text}>
        <Text style={[type.label, s.light]}>{label}</Text>
        <Text numberOfLines={1} style={[s.title, s.light]}>
          {e.title}
        </Text>
        <Text numberOfLines={1} style={[type.caption, s.light]}>
          {where}
        </Text>
      </View>
    </View>
  );
}

/**
 * A live banner for Home's events (today's, or the ones coming up), like the screens in a city
 * square: each event plays its own photo slideshow, and every few seconds the next event slides up
 * from below, pushing the current one up and away. It fades down into place when
 * `visible` turns on (after `delayMs`, if any) and up out of view when it turns off; the slideshow
 * only runs while it's visible. Tapping it hands the showing event to `onPick`.
 *
 * It can also be swiped sideways: the events slide under the finger, and on
 * release the card moves to the next or previous one (or springs back). Each
 * swipe starts the slideshow's wait again.
 */
export function EventsCard({
  events,
  areaName,
  visible,
  delayMs = 0,
  height,
  heading,
  opacity,
  onPick,
}: {
  events: Event[];
  areaName: (areaId: string) => string;
  visible: boolean;
  delayMs?: number;
  /** The card's own height; a heading, if any, sits above it. */
  height: number;
  /** A small label above the card that moves and fades with it. */
  heading?: string;
  /** Home's own exit/return fade, multiplied in. */
  opacity?: Animated.WithAnimatedValue<number>;
  onPick: (e: Event) => void;
}) {
  const t = useTheme();
  const [index, setIndex] = useState(0);
  const [coming, setComing] = useState<number | null>(null); // the event sliding up from below
  const show = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(0)).current; // 0 → 1 as the next event slides into place
  const drag = useRef(new Animated.Value(0)).current; // how far the slides are dragged sideways
  const [dragging, setDragging] = useState(false);
  const [swipes, setSwipes] = useState(0); // counts finished swipes, so the slideshow waits again
  const { width: windowW } = useWindowDimensions();
  const [cardW, setCardW] = useState(0);
  const width = cardW || windowW; // the window's width until the card has been measured
  // if the list got shorter, start again from the first event
  const i = index < events.length ? index : 0;
  const count = events.length;

  // The drag handlers are made once, so they read the latest values from here
  const landing = useRef<number | null>(null); // where a swipe that's still gliding will land
  const now = useRef({ visible, count, i, width });
  now.current = { visible, count, i, width };
  const pan = useMemo(() => {
    const settle = (dx: number, vx: number) => {
      const { visible: on, count: n, i: at, width: w } = now.current;
      const t = on ? swipeTarget(dx, vx, w) : 0; // hidden mid-drag: just go back
      landing.current = (at + t + n) % n;
      Animated.timing(drag, { toValue: -t * w, duration: EVENTS.settleMs, easing: motion.ease, useNativeDriver: true }).start(
        () => {
          landing.current = null;
          setIndex((at + t + n) % n);
          setDragging(false); // the slide moves back to the middle once it shows the new event (below)
          setSwipes((k) => k + 1);
        },
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => now.current.visible && now.current.count > 1 && dragClaims(g.dx, g.dy),
      onPanResponderGrant: () => {
        drag.setValue(0);
        setDragging(true); // stops the slideshow's timer and any fade in progress
      },
      onPanResponderMove: (_, g) => drag.setValue(g.dx),
      // keep the swipe once it's ours; otherwise the screen can take it mid-drag and it springs back
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => settle(g.dx, g.vx),
      onPanResponderTerminate: (_, g) => settle(g.dx, g.vx),
    });
  }, [drag]);

  // After a swipe, re-centre the slides in the same frame they switch to the new event
  useLayoutEffect(() => {
    if (!dragging) drag.setValue(0);
  }, [dragging, drag]);

  // Load every photo ahead, so the next event (and its slideshow) never arrives blank
  useEffect(() => {
    const photos = events.flatMap((e) => e.images);
    if (photos.length) Image.prefetch(photos, "disk");
  }, [events]);

  // Fade the whole card down into place (after any delay), or up out of view
  useEffect(() => {
    const rise = Animated.timing(show, { toValue: 1, duration: EVENTS.inMs, easing: motion.ease, useNativeDriver: true });
    const anim = visible
      ? delayMs > 0
        ? Animated.sequence([Animated.delay(delayMs), rise])
        : rise
      : Animated.timing(show, { toValue: 0, duration: EVENTS.outMs, easing: motion.ease, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [visible, delayMs, show]);

  // The banner: wait, slide the next event up into place, then make it the current one
  useEffect(() => {
    if (!visible || count < 2 || dragging) return;
    let fade: Animated.CompositeAnimation | null = null;
    const id = setTimeout(() => {
      const n = (i + 1) % count;
      slideUp.setValue(0);
      setComing(n);
      fade = Animated.timing(slideUp, { toValue: 1, duration: EVENTS.slideMs, easing: motion.ease, useNativeDriver: true });
      fade.start(({ finished }) => {
        if (!finished) return;
        setIndex(n);
        setComing(null);
      });
    }, EVENTS.intervalMs);
    return () => {
      clearTimeout(id);
      fade?.stop();
      setComing(null); // a half-done slide is dropped; the current event stays
    };
  }, [visible, i, count, slideUp, dragging, swipes]);

  if (!count) return null;
  const e = events[i];
  const top = coming !== null && coming < count ? events[coming] : null;
  // "Happening today · Until Dec 14", or "Coming up · Jan 5" with the dates for one that hasn't started
  const where = (x: Event) => `${areaName(x.areaId)} · ${cardWhen(x, new Date())}`;
  const label = (x: Event) => cardLabel(x, new Date());

  return (
    // While hidden, touches pass through to the search list below, and screen readers skip it
    <Animated.View
      testID="events-card-wrap"
      pointerEvents={visible ? "box-none" : "none"}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={!visible}
      style={{
        height: height + (heading ? EVENTS.headingH : 0),
        opacity: Animated.multiply(show, opacity ?? 1),
        // the same value moves it: down from a little above as it fades in, back up as it fades out
        transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [-EVENTS.rise, 0] }) }],
      }}
      {...pan.panHandlers}
    >
      {heading ? (
        <Text numberOfLines={1} style={[type.label, s.heading, { color: t.textSecondary }]}>
          {heading}
        </Text>
      ) : null}
      <Pressable
        testID="events-card"
        pointerEvents={visible ? "auto" : "none"}
        accessibilityRole="button"
        accessibilityLabel={`${e.title}, ${where(e)}`}
        // a tap while a swipe is still gliding opens the event that's arriving
        onPress={() => onPick(events[landing.current ?? i] ?? e)}
        onLayout={(ev) => setCardW(ev.nativeEvent.layout.width)}
        style={({ pressed }) => [s.card, { height }, pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
      >
        {/* The current slide always stays mounted (Android drops a touch whose view
            disappears), and while dragging its neighbours sit on either side */}
        <Animated.View
          testID="events-current"
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateX: drag },
                // while the next event slides up, this one is pushed up and away
                { translateY: top && !dragging ? slideUp.interpolate({ inputRange: [0, 1], outputRange: [0, -height] }) : 0 },
              ],
            },
          ]}
        >
          <Slide e={e} where={where(e)} label={label(e)} active={visible} />
          {dragging &&
            [-1, 1].map((d) => {
              const x = events[(i + d + count) % count];
              return (
                <View key={d} style={{ position: "absolute", top: 0, bottom: 0, left: d * width, width }}>
                  <Slide e={x} where={where(x)} label={label(x)} active={false} />
                </View>
              );
            })}
        </Animated.View>
        {top && !dragging && (
          <Animated.View
            testID="events-fade"
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ translateY: slideUp.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] },
            ]}
          >
            {/* Its slideshow starts once it lands, so its cover never jumps at the handover */}
            <Slide e={top} where={where(top)} label={label(top)} active={false} />
          </Animated.View>
        )}
        {count > 1 && (
          <View style={s.dots}>
            {events.map((x, k) => (
              <View key={x.id} testID="events-dot" style={[s.dot, { opacity: k === (coming ?? i) ? 1 : 0.4 }]} />
            ))}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  slide: { backgroundColor: palette.inkSurface },
  heading: { height: EVENTS.headingH - 10, marginBottom: 10 },
  card: {
    borderRadius: radius.sm, // gently rounded, like the carousel's cards
    overflow: "hidden",
    backgroundColor: palette.inkSurface,
  },
  text: { position: "absolute", left: 16, right: 56, bottom: 16, gap: 4 },
  light: { color: palette.parchment },
  title: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: -0.4 },
  dots: { position: "absolute", right: 16, bottom: 20, flexDirection: "row", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: radius.dot, backgroundColor: palette.parchment },
});
