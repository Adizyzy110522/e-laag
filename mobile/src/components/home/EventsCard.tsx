import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, motion, palette, radius, type, useTheme } from "../../theme/brand";
import { cardLabel, cardWhen } from "../../data/events";
import type { Event } from "../../../../shared/events";
import { KEN_BURNS, KenBurns } from "../KenBurns";
import { EventDots } from "./EventDots";

/** Tunables for the Home events card (tune on the device). */
export const EVENTS = {
  intervalMs: 7000, // how long each event stays before the next slides up
  slideMs: 700, // the next event sliding up into place
  claimPx: 10, // how far a drag goes up or down before the banner takes it
  inMs: 650, // the card fading down into place, alongside the carousel's entry
  outMs: 250, // the card fading up out of view
  rise: 12, // how far above its spot the card starts, and drifts back up to as it leaves
  cardH: 240, // the tallest the card grows (Home gives it the space it has, up to this)
  headingH: 26, // a heading above the card ("What's on"), and the space under it
  minH: 96, // below this the screen is too short, and Home leaves the card out
  settleMs: 300, // after a swipe, the slide gliding the rest of the way (or back)
} as const;

/**
 * Where a swipe lands when the finger lets go: 1 = next event (swiped up), -1 = previous
 * (swiped down), 0 = spring back. It moves on past a quarter of the card's height, or on a flick.
 */
export function swipeTarget(dy: number, vy: number, height: number): -1 | 0 | 1 {
  if (dy < -height / 4 || vy < -0.5) return 1;
  if (dy > height / 4 || vy > 0.5) return -1;
  return 0;
}

/** True once a drag is clearly up or down (sideways ones are left to the screen). */
const claimsDrag = (dx: number, dy: number) => Math.abs(dy) > EVENTS.claimPx && Math.abs(dy) > Math.abs(dx);

/**
 * The one photo an event shows on a given visit to the banner (0 = its first time round): each
 * visit gets the next photo for its whole 7 s, back to the cover after the last. None without photos.
 */
export const bannerPhoto = (e: Event, visit: number): string | undefined =>
  e.images.length ? e.images[visit % e.images.length] : undefined;

/** One event's photos and words. Text sits on a photo, so it's parchment in both themes. */
function Slide({
  e,
  photos,
  lone = false,
  where,
  label,
  active,
}: {
  e: Event;
  /** This visit's photo (or, for a lone event, all its photos). */
  photos: string[];
  /** The only event on the banner: its photos take turns every 7 s instead. */
  lone?: boolean;
  where: string;
  label: string;
  active: boolean;
}) {
  return (
    // the solid backing hides the slide below, even before this photo has loaded
    <View testID="events-slide" style={[StyleSheet.absoluteFill, s.slide]}>
      {/* This visit's photo slowly zooming for the whole 7 s (a lone event's photos take turns);
          an event with no photos gets a calm calendar tile. */}
      <KenBurns
        images={photos}
        photoMs={EVENTS.intervalMs - KEN_BURNS.fadeMs}
        active={active}
        loop={lone}
        icon="calendar-star"
        style={StyleSheet.absoluteFill}
      />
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
 * It can also be swiped up (next event) or down (previous): the events slide under the
 * finger, the same way they move on their own, and on release the card moves on (or springs
 * back). Each swipe starts the wait again.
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
  const drag = useRef(new Animated.Value(0)).current; // how far the slides are dragged up or down
  const [dragging, setDragging] = useState(false);
  const [swipes, setSwipes] = useState(0); // counts finished swipes, so the slideshow waits again
  // How the last change of event happened, so the dots know whether they followed a finger
  const [via, setVia] = useState<"auto" | "swipe">("auto");
  // if the list got shorter, start again from the first event
  const i = index < events.length ? index : 0;
  const count = events.length;

  // How many turns each event has had on the banner, so its next turn shows its next photo. Kept in
  // memory only: every launch starts again from the covers.
  const visits = useRef<Record<string, number>>({});
  const visitOf = (x: Event) => visits.current[x.id] ?? 0;
  const turnDone = (x: Event | undefined) => {
    if (x) visits.current[x.id] = (visits.current[x.id] ?? 0) + 1;
  };

  // The drag handlers are made once, so they read the latest values from here
  const landing = useRef<number | null>(null); // where a swipe that's still gliding will land
  // Where the finger went down, and whether it has since moved too far for a tap
  const touch = useRef({ x: 0, y: 0, moved: false });
  const now = useRef({ visible, count, i, height, events });
  now.current = { visible, count, i, height, events };
  const pan = useMemo(() => {
    const settle = (dy: number, vy: number) => {
      const { visible: on, count: n, i: at, height: h, events: list } = now.current;
      const t = on ? swipeTarget(dy, vy, h) : 0; // hidden mid-drag: just go back
      landing.current = (at + t + n) % n;
      Animated.timing(drag, { toValue: -t * h, duration: EVENTS.settleMs, easing: motion.ease, useNativeDriver: true }).start(
        () => {
          landing.current = null;
          if (t !== 0) turnDone(list[at]); // the event swiped away has had its turn
          setIndex((at + t + n) % n);
          setVia("swipe");
          setDragging(false); // the slide moves back to the middle once it shows the new event (below)
          setSwipes((k) => k + 1);
        },
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => now.current.visible && now.current.count > 1 && claimsDrag(g.dx, g.dy),
      onPanResponderGrant: () => {
        drag.setValue(0);
        setDragging(true); // stops the slideshow's timer and any fade in progress
      },
      onPanResponderMove: (_, g) => drag.setValue(g.dy),
      // keep the swipe once it's ours; otherwise the screen can take it mid-drag and it springs back
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => settle(g.dy, g.vy),
      onPanResponderTerminate: (_, g) => settle(g.dy, g.vy),
    });
  }, [drag]);

  // After a swipe, re-centre the slides in the same frame they switch to the new event
  useLayoutEffect(() => {
    if (!dragging) drag.setValue(0);
  }, [dragging, drag]);

  // Once no event is sliding up (it landed, or was dropped), the current one sits back in the
  // middle, in the same frame it switches over
  useLayoutEffect(() => {
    if (coming === null) slideUp.setValue(0);
  }, [coming, slideUp]);

  // Load each event's photo for this turn and its next one ahead, so an event never arrives blank
  useEffect(() => {
    const photos = [...new Set(events.flatMap((e) => [bannerPhoto(e, visitOf(e)), bannerPhoto(e, visitOf(e) + 1)]))].filter(
      (x): x is string => x !== undefined,
    );
    if (photos.length) Image.prefetch(photos, "disk");
    // `visitOf` reads a ref; a new turn always comes with a new `i`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, i]);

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
      setVia("auto");
      fade = Animated.timing(slideUp, { toValue: 1, duration: EVENTS.slideMs, easing: motion.ease, useNativeDriver: true });
      fade.start(({ finished }) => {
        if (!finished) return;
        turnDone(now.current.events[i]); // the event that slid away has had its turn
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
  // This turn's photo, or all of them for a lone event (they take turns on their own)
  const photosOf = (x: Event) => (count === 1 ? x.images : [bannerPhoto(x, visitOf(x))].filter((p): p is string => p !== undefined));
  // The current event pushes up and away while the next one slides up from below
  const slideOut = slideUp.interpolate({ inputRange: [0, 1], outputRange: [0, -height] });
  const slideIn = slideUp.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  type Role = "current" | "neighbour" | "incoming";
  const slide = (x: Event, key: string, role: Role, testID: string | undefined, offset: number) => ({
    e: x,
    key,
    role,
    testID,
    offset,
    photos: photosOf(x),
  });
  const below = events[(i + 1) % count];
  const above = events[(i - 1 + count) % count];
  const slides = [
    slide(e, e.id, "current", "events-current", 0),
    // while dragging: the previous event waits above, the next one below. The one below keeps its
    // event's key, so a swipe up keeps its view; with two events the one above is the same event
    // and needs a key of its own.
    ...(dragging
      ? [
          slide(above, above.id === below.id ? `above-${above.id}` : above.id, "neighbour" as Role, undefined, -height),
          slide(below, below.id, "neighbour" as Role, undefined, height),
        ]
      : []),
    // The next event is drawn ahead, waiting out of sight below the card, so it's ready (photo and
    // all) the moment it starts sliding up: made only as the slide began, it rose as an empty strip.
    ...(count > 1 && !dragging ? [slide(below, below.id, "incoming", "events-fade", 0)] : []),
  ];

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
        onTouchStart={(ev) => (touch.current = { x: ev.nativeEvent.pageX, y: ev.nativeEvent.pageY, moved: false })}
        onTouchMove={(ev) => {
          const { x, y } = touch.current;
          if (Math.hypot(ev.nativeEvent.pageX - x, ev.nativeEvent.pageY - y) > EVENTS.claimPx) touch.current.moved = true;
        }}
        // a drag that isn't a swipe (sideways) isn't a tap either; a tap while a swipe is still
        // gliding opens the event that's arriving
        onPress={() => {
          if (!touch.current.moved) onPick(events[landing.current ?? i] ?? e);
        }}
        style={({ pressed }) => [s.card, { height }, pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
      >
        {/* Every slide lives in this one layer, keyed by its event, so the slide that slides up is
            the very view that stays once it lands (re-filling the old one made its photo reload,
            which blinked). The current slide always stays mounted (Android drops a touch whose
            view disappears); while dragging its neighbours wait above and below. The layer is
            always tied to the drag value, and each slide to the slide-up value (both put back to
            0 afterwards): swapping either for a plain 0 can leave a slide parked off the card on
            Android. */}
        <Animated.View testID="events-drag" style={[StyleSheet.absoluteFill, { transform: [{ translateY: drag }] }]}>
          {slides.map((x) => (
            <Animated.View
              key={x.key}
              testID={x.testID}
              pointerEvents={x.role === "incoming" ? "none" : "auto"}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: x.offset,
                height,
                transform: [{ translateY: x.role === "incoming" ? slideIn : slideOut }],
              }}
            >
              <Slide
                e={x.e}
                photos={x.photos}
                lone={count === 1}
                where={where(x.e)}
                label={label(x.e)}
                // the arriving slide's zoom starts once it lands, so its photo never jumps at the handover
                active={x.role === "current" && visible}
              />
            </Animated.View>
          ))}
        </Animated.View>
        {/* Where we are in the list: dots down the right edge, springing along as events change */}
        <EventDots count={count} active={coming ?? i} via={via} drag={drag} height={height} />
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
});
