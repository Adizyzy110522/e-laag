import { ReactNode, useEffect, useRef } from "react";
import { Animated, ViewStyle } from "react-native";
import { motion } from "../theme/brand";

// Fades up when it appears, fades out (drifting slightly up) when the page is left.
// `index` staggers the exit so cards leave one after another.
export function Reveal({
  delay = 0,
  index = 0,
  exit,
  children,
  style,
}: {
  delay?: number;
  index?: number;
  exit: Animated.Value;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: motion.base,
      delay,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = Math.min(index, 7) * 0.06;
  const out = exit.interpolate({
    inputRange: [s, s + 0.5],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: Animated.multiply(
            v,
            out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          ),
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
            {
              translateY: out.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -16],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
