import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { motion, type, useTheme } from "../theme";

export type EventTab = "all" | "upcoming" | "now" | "ended";

// The tabs in order, with their (uppercase) labels.
export const EVENT_TABS: { key: EventTab; label: string }[] = [
  { key: "all", label: "ALL" },
  { key: "upcoming", label: "COMING UP" },
  { key: "now", label: "ONGOING" },
  { key: "ended", label: "ENDED" },
];

const HEIGHT = 50;
const PAD = 3;

/**
 * The pill of tabs on the Events page. Each tab shows its label with its count underneath; a Carmine
 * thumb slides under the chosen one.
 */
export function EventTabs({ value, counts, onChange }: {
  value: EventTab;
  counts: Record<EventTab, number>;
  onChange(tab: EventTab): void;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const index = EVENT_TABS.findIndex((x) => x.key === value);
  const at = useRef(new Animated.Value(index)).current;
  const seg = width > 0 ? (width - PAD * 2) / EVENT_TABS.length : 0;

  useEffect(() => {
    Animated.timing(at, { toValue: index, duration: motion.fast, easing: motion.ease, useNativeDriver: true }).start();
  }, [index, at]);

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        backgroundColor: t.surface,
        flexDirection: "row",
        padding: PAD,
      }}
    >
      {seg > 0 ? (
        <Animated.View
          style={{
            position: "absolute",
            top: PAD,
            left: PAD,
            width: seg,
            height: HEIGHT - PAD * 2 - StyleSheet.hairlineWidth * 2,
            borderRadius: (HEIGHT - PAD * 2) / 2,
            backgroundColor: t.accent,
            transform: [{ translateX: Animated.multiply(at, seg) }],
          }}
        />
      ) : null}
      {EVENT_TABS.map(({ key, label }) => {
        const chosen = key === value;
        const colour = chosen ? t.onAccent : t.textSecondary;
        return (
          <Pressable
            key={key}
            testID={`events-tab-${key}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: chosen }}
            onPress={() => onChange(key)}
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={[type.label, { fontSize: 9, letterSpacing: 1, color: colour }]} numberOfLines={1}>
              {label}
            </Text>
            <Text testID="tab-count" style={[type.bodySmall, { fontSize: 12, lineHeight: 15, color: colour }]}>
              {counts[key]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
