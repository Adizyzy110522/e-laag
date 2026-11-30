import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, type PanResponderGestureState, Pressable, useWindowDimensions } from "react-native";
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


/** Screen x of each of `count` cards: one strip copy is `S` px, `drift` loops 0 → S, `offset` is the slide. */
export function cardXs(count: number, S: number, drift: number, offset: number): number[] {
  const step = CAROUSEL.cardW + CAROUSEL.gap;
  const base = (((drift % S) + S) % S) - S + offset;
  return Array.from({ length: count }, (_, i) => base + i * step);
}

/** Entry: hide every card that isn't fully off the left edge, so cards only ever slide in whole. */
export function hiddenForEntry(xs: number[], cardW: number): Set<number> {
  return new Set(xs.flatMap((x, i) => (x + cardW > 0 ? [i] : [])));
}

/** Exit: hide the cards waiting off the left edge, so none trail in behind the leaving ones. */
export function hiddenForExit(xs: number[], cardW: number): Set<number> {
  return new Set(xs.flatMap((x, i) => (x + cardW <= 0 ? [i] : [])));
}

/**
 * How long until every hidden card can be shown without popping in: a card off
 * the left edge can show now; one on screen (or to the right) waits until it
 * has drifted past the right edge.
 */
export function revealAfterMs(hidden: Set<number>, xs: number[], width: number, speed: number): number {
  let ms = 0;
  hidden.forEach((i) => {
    const x = xs[i];
    if (x + CAROUSEL.cardW <= 0 || x >= width) return;
    ms = Math.max(ms, ((width - x) / speed) * 1000);
  });
  return ms;
}

/** Drag and fling tunables. */
export const DRAG = { claimPx: 8, deceleration: 0.997 } as const;

/** A move becomes a carousel drag past the claim distance, and only when mostly sideways. */
export function dragClaims(dx: number, dy: number): boolean {
  return Math.abs(dx) > DRAG.claimPx && Math.abs(dx) > Math.abs(dy);
}

/**
 * Endless, rightward-drifting strip of place photos; tap one to open its place.
 * `visible` false → true plays the entry (in from the left, fast, braking with
 * an ease-out whose speed fades into the drift, so there's no jerk at the
 * hand-off); true → false plays the exit (ease-in, off to the right), then
 * `onExited`. Cards are cut off whole, never by a moving edge: cards that
 * would show partly at the start of a slide are hidden until they're safely
 * off-screen. All motion is native-driven; card positions are worked out from
 * a clock (the native drift value isn't readable from JS).
 *
 * It can be dragged sideways and flung: a second position `pos` is added to the
 * drift. Touching pauses the drift (its exact progress is folded into `pos`, so
 * nothing moves, and the drift restarts from 0 — never a crawl); a fling glides
 * natively, and when it settles the drift resumes. A touch that only stops a
 * glide doesn't open a place.
 */
export function Carousel({
  items,
  visible,
  opacity,
  onPick,
  onExited,
}: {
  items: CarouselItem[];
  visible: boolean;
  opacity?: Animated.WithAnimatedValue<number>;
  onPick: (placeId: string) => void;
  /** The row has fully left (or was already gone when told to leave). */
  onExited?: () => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { cardW, cardH, gap, speed } = CAROUSEL;
  const step = cardW + gap;
  const S = items.length * step; // one copy of the strip
  // enough copies that the viewport is always covered while wrapping
  const copies = S > 0 ? Math.max(2, Math.ceil(width / S) + 1) : 0;
  const count = copies * items.length;

  const drift = useRef(new Animated.Value(0)).current; // 0 → S, looped
  const offset = useRef(new Animated.Value(-width)).current; // entry/exit slide
  const fade = useRef(new Animated.Value(1)).current; // reduce motion fades instead
  const slide = useRef<Animated.CompositeAnimation | null>(null);
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  const driftT0 = useRef(Date.now()); // when the drift last started from 0
  const off = useRef(true); // fully off-screen (never shown, or the exit finished)
  const reveal = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null); // pending "show again" after a reposition
  const latest = useRef({ onExited });
  latest.current = { onExited };
  const pos = useRef(new Animated.Value(0)).current; // dragged + glided distance
  const posKnown = useRef(0); // JS mirror of `pos` (exact whenever it isn't gliding)
  const dragDx = useRef(0); // the finger's offset during a drag
  const glide = useRef<Animated.CompositeAnimation | null>(null);
  const dragging = useRef(false);
  const drifting = useRef(false); // the drift loop is running (the clock applies)
  const leaving = useRef(false); // from an exit's start until the next entry
  const entering = useRef(false); // the entry slide is running (positions aren't the drift's yet)
  const reducedRef = useRef(false);
  const stoppedGlide = useRef(false); // this touch only stopped a glide: no tap
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const posNow = () => posKnown.current + dragDx.current;

  // before the first entry the strip waits off to the left; hide whatever isn't fully off
  const [hidden, setHidden] = useState<Set<number>>(() => hiddenForEntry(cardXs(count, S || 1, 0, -width), cardW));
  // the drift's distance since it last started from 0 (0 while paused)
  const driftNow = useCallback(
    () => (drifting.current ? ((Date.now() - driftT0.current) / 1000) * speed : 0),
    [speed],
  );

  // On a device, an animation's exact position comes back a frame or two after
  // it's asked for (stopAnimation), and a setValue stops whatever is running on
  // that value. So nothing that depends on the position (starting a fling or the
  // drift, applying a drag move, an exit's hidden cards) runs until every read
  // in flight has landed.
  const pendingReads = useRef(0);
  const afterReads = useRef<(() => void)[]>([]);
  const touching = useRef(false);
  const whenKnown = useCallback((fn: () => void) => {
    if (pendingReads.current === 0) fn();
    else afterReads.current.push(fn);
  }, []);
  const readValue = useCallback(
    (v: Animated.Value, use: (value: number) => void) => {
      pendingReads.current++;
      v.stopAnimation((value) => {
        use(value);
        if (--pendingReads.current > 0) return;
        if (dragging.current) pos.setValue(posNow()); // catch up with moves made meanwhile
        const queued = afterReads.current;
        afterReads.current = [];
        queued.forEach((fn) => fn());
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pos],
  );

  // show the hidden cards once each is safely off-screen — decided only while
  // the strip moves at plain drift speed (re-decided whenever it goes back to that)
  const scheduleReveal = useCallback(() => {
    if (reveal.current) clearTimeout(reveal.current);
    reveal.current = null;
    // Not during the entry slide either: the strip is still braking in from the left, so a card
    // timed as if it were already in place would pop in at the right edge mid-slide.
    if (dragging.current || glide.current || touching.current || pendingReads.current > 0 || leaving.current || entering.current) return;
    setHidden((h) => {
      if (h.size === 0) return h;
      const wait = revealAfterMs(h, cardXs(count, S, posNow() + driftNow(), 0), width, speed);
      if (wait === 0) return new Set();
      reveal.current = setTimeout(() => setHidden(new Set()), wait);
      return h;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, S, width, speed, driftNow]);

  // a hand on the strip: cards waiting to be revealed show now, so none can be
  // dragged into view as a hole
  const revealForTouch = useCallback(() => {
    if (off.current || leaving.current) return;
    if (reveal.current) clearTimeout(reveal.current);
    reveal.current = null;
    setHidden((h) => (h.size === 0 ? h : new Set()));
  }, []);

  const startDrift = useCallback(() => {
    whenKnown(() => {
      if (loop.current || S <= 0 || reducedRef.current) return;
      if (touching.current || dragging.current || glide.current) return;
      driftT0.current = Date.now();
      drifting.current = true;
      loop.current = Animated.loop(
        Animated.timing(drift, { toValue: S, duration: (S / speed) * 1000, easing: Easing.linear, useNativeDriver: true }),
      );
      loop.current.start();
      scheduleReveal();
    });
  }, [S, speed, drift, whenKnown, scheduleReveal]);

  // pause: fold the drift's exact progress into `pos` (drift + pos is unchanged), drift back to 0
  const pauseDrift = useCallback(() => {
    if (!loop.current) return;
    loop.current.stop();
    loop.current = null;
    drifting.current = false;
    readValue(drift, (d) => {
      posKnown.current += d;
      drift.setValue(0);
      pos.setValue(posNow());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drift, pos, readValue]);

  // stop a glide where it is, then continue once its exact position is known
  const stopGlide = useCallback(
    (then?: () => void) => {
      const g = glide.current;
      if (g) {
        glide.current = null;
        g.stop();
        readValue(pos, (v) => {
          posKnown.current = v;
        });
      }
      if (then) whenKnown(then);
    },
    [pos, readValue, whenKnown],
  );

  const endDrag = useCallback(
    (g: PanResponderGestureState) => {
      dragging.current = false;
      touching.current = false; // released: the finger is up (this runs before onTouchEnd)
      posKnown.current += dragDx.current;
      dragDx.current = 0;
      if (leaving.current) return;
      if (Math.abs(g.vx) <= 0.05) return startDrift();
      whenKnown(() => {
        if (leaving.current || touching.current || dragging.current) return;
        const a = Animated.decay(pos, { velocity: g.vx, deceleration: DRAG.deceleration, useNativeDriver: true });
        glide.current = a;
        a.start(({ finished }) => {
          if (glide.current !== a) return;
          glide.current = null;
          if (!finished) return;
          readValue(pos, (v) => {
            posKnown.current = v;
          });
          if (visibleRef.current && !leaving.current) startDrift();
        });
      });
    },
    [pos, startDrift, whenKnown, readValue],
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => visibleRef.current && !leaving.current && dragClaims(g.dx, g.dy),
        onPanResponderGrant: () => {
          dragging.current = true;
          dragDx.current = 0;
          stopGlide();
          pauseDrift();
          revealForTouch();
        },
        onPanResponderMove: (_, g) => {
          if (leaving.current) return;
          dragDx.current = g.dx;
          if (pendingReads.current === 0) pos.setValue(posNow());
        },
        onPanResponderRelease: (_, g) => endDrag(g),
        onPanResponderTerminate: (_, g) => endDrag(g),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopGlide, pauseDrift, endDrag, revealForTouch, pos],
  );

  // any touch pauses the drift; one that lands on a glide just stops it (no tap)
  const onTouchStart = () => {
    touching.current = true;
    stoppedGlide.current = glide.current !== null;
    stopGlide();
    pauseDrift();
    revealForTouch();
  };
  const onTouchEnd = () => {
    touching.current = false;
    if (dragging.current || glide.current || leaving.current || !visibleRef.current) return;
    startDrift();
  };

  useEffect(() => {
    let cancelled = false;
    slide.current?.stop();
    if (reveal.current) clearTimeout(reveal.current);
    if (!visible && off.current) {
      latest.current.onExited?.();
      return;
    }
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        reducedRef.current = reduced;
        if (reduced) {
          offset.setValue(0);
          setHidden(new Set());
          slide.current = Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 300, useNativeDriver: true });
          slide.current.start(({ finished }) => {
            if (!finished || cancelled) return;
            off.current = !visible;
            if (!visible) latest.current.onExited?.();
          });
          if (visible) off.current = false;
          return;
        }
        if (!visible) fade.setValue(1);
        if (visible) {
          leaving.current = false;
          const begin = () => {
          entering.current = true;
          startDrift(); // waits for pending reads; skipped under a finger or a glide
          slide.current = Animated.timing(offset, {
            toValue: 0,
            duration: CAROUSEL.entryMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          });
          slide.current.start(({ finished }) => {
            entering.current = false;
            if (!finished || cancelled) return;
            scheduleReveal(); // landed: now the waiting cards can be timed from the drift alone
          });
          };
          if (!off.current) return begin(); // mid-exit: turn around from where it is
          off.current = false;
          // From fully off: blank the row, then reposition it (the native moves land
          // at once, the hidden cards only on React's next commit — showing it in
          // between would flash cards), restart the drift from the top of the strip
          // (its timing is sized for a full lap; a mid-lap start would crawl), and
          // wait at the left. Show it again a couple of frames later and go.
          fade.setValue(0);
          if (!loop.current && S > 0) drift.setValue(0);
          offset.setValue(-width);
          setHidden(hiddenForEntry(cardXs(count, S, posNow() + driftNow(), -width), cardW));
          frame.current = requestAnimationFrame(() => {
            frame.current = requestAnimationFrame(() => {
              frame.current = null;
              if (cancelled) return;
              fade.setValue(1);
              begin();
            });
          });
        } else {
          leaving.current = true;
          // a glide stops where it is first, so the exit starts from the true position
          stopGlide(() => {
            if (cancelled) return;
            // the cards waiting off the left edge stay hidden; the visible ones leave whole
            setHidden((h) => new Set([...h, ...hiddenForExit(cardXs(count, S, posNow() + driftNow(), 0), cardW)]));
            slide.current = Animated.timing(offset, {
              toValue: width + cardW,
              duration: CAROUSEL.exitMs,
              easing: Easing.in(Easing.cubic),
              useNativeDriver: true,
            });
            slide.current.start(({ finished }) => {
              if (!finished || cancelled) return;
              off.current = true;
              loop.current?.stop(); // fully gone: stop drifting
              loop.current = null;
              drifting.current = false;
              latest.current.onExited?.();
            });
          });
        }
      });
    return () => {
      cancelled = true;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, width, S, count, cardW, speed, drift, offset, fade, driftNow, startDrift, stopGlide, scheduleReveal]);

  useEffect(
    () => () => {
      slide.current?.stop();
      loop.current?.stop();
      glide.current?.stop();
      if (reveal.current) clearTimeout(reveal.current);
    },
    [],
  );

  const translateX = useMemo(
    () => Animated.add(Animated.add(Animated.modulo(Animated.add(drift, pos), Math.max(S, 1)), -S), offset),
    [drift, pos, offset, S],
  );

  if (copies === 0) return null;
  const strip = Array.from({ length: copies }, (_, c) => items.map((it) => ({ ...it, key: `${c}-${it.placeId}` }))).flat();

  return (
    <Animated.View
      testID="home-carousel"
      pointerEvents={visible ? "auto" : "none"}
      style={{ height: cardH, opacity: opacity ? Animated.multiply(opacity, fade) : fade }}
      {...pan.panHandlers}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <Animated.View testID="carousel-strip" style={{ flexDirection: "row", gap, transform: [{ translateX }] }}>
        {strip.map((it, i) => {
          const isHidden = hidden.has(i);
          return (
            <Pressable
              key={it.key}
              testID="carousel-card"
              accessibilityLabel={it.placeId}
              pointerEvents={isHidden ? "none" : "auto"}
              style={{ opacity: isHidden ? 0 : 1 }}
              onPress={() => !stoppedGlide.current && onPick(it.placeId)}
            >
              <Image
                source={it.image}
                contentFit="cover"
                style={{ width: cardW, height: cardH, borderRadius: radius.sm, backgroundColor: t.surface }}
              />
            </Pressable>
          );
        })}
      </Animated.View>
    </Animated.View>
  );
}
