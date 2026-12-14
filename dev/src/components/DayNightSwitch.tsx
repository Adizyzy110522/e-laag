import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { centreOf, measureRect, type ViewHandle } from "../capture";
import { motion, useTheme, useThemeMode } from "../theme";

const TRACK_W = 58;
const TRACK_H = 30;
const KNOB = 24;
const TRAVEL = TRACK_W - KNOB - 6;

// What the switch looks like: a little pill whose knob carries a sun by day, slides across and turns
// into a moon at night, with two tiny stars coming out on the track. `night` runs 0 (day) to 1 (night).
// The live switch and its floating copy (see below) both draw this, from the same `night`.
function SwitchFace({ night, ids }: { night: Animated.Value; ids?: { dark: boolean } }) {
  const t = useTheme();
  const slide = night.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });
  const sun = night.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const moon = night.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });
  return (
    <View
      style={{
        width: TRACK_W,
        height: TRACK_H,
        borderRadius: TRACK_H / 2,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        backgroundColor: t.background,
        justifyContent: "center",
        paddingHorizontal: 3,
      }}
    >
      {/* Two small stars, out only at night, on the side the knob leaves. */}
      <Animated.View style={{ position: "absolute", left: 10, top: 8, opacity: moon }}>
        <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: t.text }} />
        <View style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: t.text, marginTop: 6, marginLeft: 7 }} />
      </Animated.View>
      <Animated.View
        style={{
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: t.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.border,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ translateX: slide }],
        }}
      >
        <Animated.View testID={ids && !ids.dark ? "sun" : undefined} style={{ position: "absolute", opacity: sun }}>
          <MaterialCommunityIcons name="weather-sunny" size={16} color={t.accent} />
        </Animated.View>
        <Animated.View testID={ids?.dark ? "moon" : undefined} style={{ position: "absolute", opacity: moon }}>
          <MaterialCommunityIcons name="weather-night" size={15} color={t.text} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// The day/night switch on Home. Tapping it starts the reveal from the switch's middle, and hands the
// theme a floating copy of the switch to keep live above the reveal's pictures, so the knob slides
// across once, smoothly, instead of jumping back under a frozen picture of itself.
export function DayNightSwitch() {
  const { dark, toggle } = useThemeMode();
  const night = useRef(new Animated.Value(dark ? 1 : 0)).current;
  const self = useRef<ViewHandle>(null);

  useEffect(() => {
    Animated.timing(night, { toValue: dark ? 1 : 0, duration: motion.base, easing: motion.ease, useNativeDriver: true }).start();
  }, [dark, night]);

  const press = async () => {
    const box = await measureRect(self);
    if (!box) return toggle(undefined, undefined);
    const copy = (
      <View testID="day-night-floating" style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height }}>
        <SwitchFace night={night} />
      </View>
    );
    toggle(centreOf(box), copy);
  };

  return (
    <Pressable
      ref={self}
      testID="day-night"
      accessibilityRole="switch"
      accessibilityLabel="Night mode"
      accessibilityState={{ checked: dark }}
      onPress={() => void press()}
      hitSlop={10}
    >
      <SwitchFace night={night} ids={{ dark }} />
    </Pressable>
  );
}
