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
