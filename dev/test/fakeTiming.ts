import { Animated } from "react-native";

/**
 * Jest finishes native-driver animations almost at once, so code that waits
 * for an animation's `finished` callback can't be timed in tests. This
 * stand-in for `Animated.timing` finishes exactly `duration` ms after `start`
 * (on fake timers), jumps the value to `toValue`, and reports
 * `finished: false` when stopped first, like the real thing.
 */
export function fakeTiming(
  value: Animated.Value | Animated.ValueXY | Animated.Color,
  config: Animated.TimingAnimationConfig,
): Animated.CompositeAnimation {
  let id: ReturnType<typeof setTimeout> | undefined;
  let done: Parameters<Animated.CompositeAnimation["start"]>[0];
  const stop = () => {
    if (id === undefined) return;
    clearTimeout(id);
    id = undefined;
    done?.({ finished: false });
  };
  return {
    start(callback) {
      done = callback;
      id = setTimeout(() => {
        id = undefined;
        (value as Animated.Value).setValue(config.toValue as number);
        done?.({ finished: true });
      }, config.duration ?? 0);
    },
    stop,
    reset: stop,
    // read by Animated.sequence / loop when composing; JS-driven keeps them on the timer path
    _isUsingNativeDriver: () => false,
  } as Animated.CompositeAnimation;
}

/** Use `fakeTiming` for every `Animated.timing` in the current test. */
export const useFakeTiming = () => jest.spyOn(Animated, "timing").mockImplementation(fakeTiming);

/**
 * Native-driver springs don't move JS values in Jest (and they pull every value they're wired to
 * into the native graph, where `setValue` no longer reaches the props). This runs each spring on
 * the JS side instead, so with fake timers it steps frame by frame, overshoot and all.
 */
export function useJsSpring() {
  const real = Animated.spring;
  return jest.spyOn(Animated, "spring").mockImplementation((v, cfg) => real(v, { ...cfg, useNativeDriver: false }));
}
