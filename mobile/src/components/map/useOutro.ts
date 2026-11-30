import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { OUTRO, type OutroPhase } from "../../map/intro";

/**
 * Drives the map's closing: hudOut (skipped if the HUD never appeared) →
 * fade (map zooms in while a black overlay fades in) → reveal (the overlay
 * fades out over the details page) → `onDone()`. Extra `close()` calls are
 * ignored. "Reduce motion": no zoom, HUD leaves during the fade.
 */
export function useOutro(opts: {
  visible: boolean;
  hud: Animated.Value;
  hudShown: boolean;
  zoomIn: (durationMs: number) => void;
  onDone: () => void;
}) {
  const black = useRef(new Animated.Value(0)).current; // overlay opacity 0 → 1 → 0
  const [phase, setPhase] = useState<OutroPhase>("idle");
  const closing = useRef(false);
  const live = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const anims = useRef<Animated.CompositeAnimation[]>([]);
  const latest = useRef(opts);
  latest.current = opts;

  const stopAll = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    anims.current.forEach((a) => a.stop());
    anims.current = [];
  }, []);

  useEffect(() => {
    stopAll();
    closing.current = false;
    black.setValue(0);
    setPhase("idle");
  }, [opts.visible, stopAll, black]);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stopAll();
    };
  }, [stopAll]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const at = (ms: number, fn: () => void) =>
      timers.current.push(setTimeout(() => live.current && fn(), ms));
    const run = (v: Animated.Value, toValue: number, duration: number) => {
      const a = Animated.timing(v, { toValue, duration, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
      anims.current.push(a);
      a.start();
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (!live.current || !closing.current) return;
        const { hud, hudShown } = latest.current;
        const fade = () => {
          setPhase("fade");
          if (!reduced) latest.current.zoomIn(OUTRO.fadeMs);
          run(black, 1, OUTRO.fadeMs);
          at(OUTRO.fadeMs, () => {
            setPhase("reveal");
            run(black, 0, OUTRO.revealMs);
            at(OUTRO.revealMs, () => latest.current.onDone());
          });
        };
        if (reduced) {
          run(hud, 0, OUTRO.fadeMs);
          return fade();
        }
        if (!hudShown) return fade();
        setPhase("hudOut");
        run(hud, 0, OUTRO.hudOutMs);
        at(OUTRO.hudOutMs, fade);
      });
  }, [black]);

  return { phase, black, close };
}
