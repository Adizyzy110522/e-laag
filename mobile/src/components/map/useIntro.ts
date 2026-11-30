import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { INTRO, type IntroPhase } from "../../map/intro";

// Glide: gentle start, long soft landing (no linear start or stop).
const SWEEP_EASE = Easing.bezier(0.45, 0, 0.25, 1);

/**
 * Drives the map's opening each time it opens:
 * wipeUp (red band rises, inverted map below it) → filled (waits for the real
 * map, at most 1.5 s from opening) → scan (band glides down, real map above
 * it) → hud → done. `stop()` freezes it where it is (used when closing
 * mid-opening). "Reduce motion" skips the wipe and scan and fades the HUD in.
 */
export function useIntro(visible: boolean, ready = true) {
  const wipe = useRef(new Animated.Value(0)).current; // band rising: 0 (bottom) → 1 (off the top)
  const progress = useRef(new Animated.Value(0)).current; // band descending: 0 (top) → 1 (off the bottom)
  const hud = useRef(new Animated.Value(0)).current; // HUD entrance 0 → 1
  const [phase, setPhase] = useState<IntroPhase>("wipeUp");
  const [neonOn, setNeonOn] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const anims = useRef<Animated.CompositeAnimation[]>([]);
  const begin = useRef<(() => void) | null>(null); // starts the scan (once) while waiting at "filled"
  const readyNow = useRef(ready);
  readyNow.current = ready;

  const stop = useCallback(() => {
    begin.current = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    anims.current.forEach((a) => a.stop());
    anims.current = [];
  }, []);

  useEffect(() => {
    stop();
    wipe.setValue(0);
    progress.setValue(0);
    hud.setValue(0);
    setPhase("wipeUp");
    setNeonOn(true);
    if (!visible) return;

    let cancelled = false;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    // `then` runs only when the animation really finished (not stopped): the
    // native clock starts on the first UI frame, which a busy phone can delay
    // past any JS timer.
    const run = (a: Animated.CompositeAnimation, then?: () => void) => {
      anims.current.push(a);
      a.start(({ finished }) => finished && !cancelled && then?.());
    };
    const timing = (v: Animated.Value, duration: number, easing = Easing.inOut(Easing.cubic)) =>
      Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true });

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) {
          wipe.setValue(1);
          progress.setValue(1);
          setNeonOn(false);
          setPhase("hud");
          run(timing(hud, INTRO.reducedHudMs));
          at(INTRO.reducedHudMs, () => setPhase("done"));
          return;
        }
        const openedAt = Date.now();
        let begun = false;
        const scan = () => {
          if (begun || cancelled) return;
          begun = true;
          begin.current = null;
          setPhase("scan");
          run(timing(progress, INTRO.scanMs, SWEEP_EASE));
          at(INTRO.scanMs, () => {
            setNeonOn(false); // neon roads fade out via their opacity transition
            setPhase("hud");
            run(timing(hud, INTRO.hudMs));
          });
          at(INTRO.scanMs + INTRO.hudMs, () => setPhase("done"));
        };

        // Leave "wipeUp" (which unparks the real map) only once the inverted
        // map really covers the screen.
        run(timing(wipe, INTRO.wipeUpMs, SWEEP_EASE), () => {
          if (readyNow.current) return scan();
          setPhase("filled");
          begin.current = scan; // the map reporting ready starts it...
          at(Math.max(0, INTRO.readyCapMs - (Date.now() - openedAt)), scan); // ...or the cap
        });
      });

    return () => {
      cancelled = true;
      stop();
    };
  }, [visible, stop, wipe, progress, hud]);

  useEffect(() => {
    if (ready) begin.current?.();
  }, [ready]);

  useEffect(() => stop, [stop]);

  return { wipe, progress, hud, phase, neonOn, stop };
}
