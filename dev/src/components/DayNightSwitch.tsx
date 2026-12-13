import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { measureCentre, type ViewHandle } from "../capture";
import { motion, useTheme, useThemeMode } from "../theme";

const TRACK_W = 58;
const TRACK_H = 30;
const KNOB = 24;
const TRAVEL = TRACK_W - KNOB - 6;

// The day/night switch on Home: a little pill whose knob carries a sun by day, slides across and
// turns into a moon at night, with two tiny stars coming out on the track.
export function DayNightSwitch() {
  const t = useTheme();
  const { dark, toggle } = useThemeMode();
  const night = useRef(new Animated.Value(dark ? 1 : 0)).current;
  const self = useRef<ViewHandle>(null);

  useEffect(() => {
    Animated.timing(night, { toValue: dark ? 1 : 0, duration: motion.base, easing: motion.ease, useNativeDriver: true }).start();
  }, [dark, night]);

  const slide = night.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });
  const sun = night.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const moon = night.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });

  return (
    <Pressable
      ref={self}
      testID="day-night"
      accessibilityRole="switch"
      accessibilityLabel="Night mode"
      accessibilityState={{ checked: dark }}
      // The new look grows out from the switch itself.
      onPress={() => void measureCentre(self).then((centre) => toggle(centre))}
      hitSlop={10}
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
        <Animated.View testID={dark ? undefined : "sun"} style={{ position: "absolute", opacity: sun }}>
          <MaterialCommunityIcons name="weather-sunny" size={16} color={t.accent} />
        </Animated.View>
        <Animated.View testID={dark ? "moon" : undefined} style={{ position: "absolute", opacity: moon }}>
          <MaterialCommunityIcons name="weather-night" size={15} color={t.text} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
