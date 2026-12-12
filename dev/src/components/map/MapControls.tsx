import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { darkTheme, motion, radius, spacing, type } from "../../theme";
import type { MapMode } from "../../map/style";
import type { PanDirection } from "../../map/nav";

// The map is always dark, so its buttons use the dark colours too.
const d = darkTheme;
const SIZE = 36; // small enough that the open panel fits the 280 px map in the form
const GAP = 6;

type Props = {
  mode: MapMode;
  onMode: (m: MapMode) => void;
  onZoom: (delta: 1 | -1) => void;
  onPan: (dir: PanDirection) => void;
  onPin?: () => void; // only when there's a pin
  onMe?: () => void; // only when the phone knows where it is
  onExpand?: () => void; // the small map: open full screen
  onClose?: () => void; // the full-screen map: back to the form
};

// Buttons over the map: Map/Satellite at the top right, expand (or close) at the top left, and
// NAV at the bottom right, which opens zoom, move, go-to-pin and go-to-me buttons. Handy in the
// emulator, where there's no pinch, and for small, exact moves on a phone.
export function MapControls({ mode, onMode, onZoom, onPan, onPin, onMe, onExpand, onClose }: Props) {
  const [open, setOpen] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!open) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: motion.fast, easing: motion.ease, useNativeDriver: true }).start();
  }, [open, fade]);
  const appear = { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] };

  return (
    <>
      <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm, flexDirection: "row", backgroundColor: d.surface, borderRadius: radius.md, borderWidth: 1, borderColor: d.border, overflow: "hidden" }}>
        {(["map", "satellite"] as const).map((m) => (
          <Pressable
            key={m}
            testID={`map-mode-${m}`}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === m }}
            onPress={() => onMode(m)}
            style={{ paddingHorizontal: spacing.sm + 2, paddingVertical: 6, backgroundColor: mode === m ? d.accent : "transparent" }}
          >
            <Text style={[type.caption, { fontSize: 10, letterSpacing: 1.2, color: mode === m ? d.onAccent : d.text }]}>{m === "map" ? "MAP" : "SATELLITE"}</Text>
          </Pressable>
        ))}
      </View>

      {onExpand || onClose ? (
        <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm }}>
          <Round
            testID={onClose ? "map-close" : "map-expand"}
            icon={onClose ? "close" : "arrow-expand"}
            label={onClose ? "Close the full-screen map" : "Open the map full screen"}
            onPress={(onClose ?? onExpand)!}
          />
        </View>
      ) : null}

      {/* Bottom right: the arrow pad (when open) beside a column of zoom, pin and me buttons,
          with NAV at its foot. Laid out side by side so it all fits the small map. */}
      <View style={{ position: "absolute", right: spacing.sm, bottom: spacing.sm, flexDirection: "row", alignItems: "flex-end", gap: GAP }}>
        {open ? (
          <Animated.View style={[{ gap: GAP / 2, alignItems: "center" }, appear]}>
            <Round testID="nav-up" icon="chevron-up" label="Move up" onPress={() => onPan("up")} />
            <View style={{ flexDirection: "row", gap: SIZE + GAP }}>
              <Round testID="nav-left" icon="chevron-left" label="Move left" onPress={() => onPan("left")} />
              <Round testID="nav-right" icon="chevron-right" label="Move right" onPress={() => onPan("right")} />
            </View>
            <Round testID="nav-down" icon="chevron-down" label="Move down" onPress={() => onPan("down")} />
          </Animated.View>
        ) : null}
        <View style={{ alignItems: "center", gap: GAP }}>
          {open ? (
            <Animated.View style={[{ gap: GAP, alignItems: "center" }, appear]}>
              {onMe ? <Round testID="nav-me" icon="crosshairs-gps" label="Go to where I am" onPress={onMe} /> : null}
              {onPin ? <Round testID="nav-pin" icon="map-marker" label="Go to the pin" onPress={onPin} /> : null}
              <Round testID="nav-zoom-in" icon="plus" label="Zoom in" onPress={() => onZoom(1)} />
              <Round testID="nav-zoom-out" icon="minus" label="Zoom out" onPress={() => onZoom(-1)} />
            </Animated.View>
          ) : null}
          <Pressable
            testID="map-nav"
            accessibilityRole="button"
            accessibilityLabel={open ? "Close the map buttons" : "Open the map buttons"}
            onPress={() => setOpen((o) => !o)}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: open ? d.surface : d.accent, borderWidth: 1, borderColor: open ? d.border : d.accent, alignItems: "center", justifyContent: "center" }}
          >
            {open ? <MaterialCommunityIcons name="close" size={20} color={d.text} /> : <Text style={[type.caption, { fontSize: 11, letterSpacing: 1.4, color: d.onAccent }]}>NAV</Text>}
          </Pressable>
        </View>
      </View>
    </>
  );
}

function Round({ testID, icon, label, onPress }: { testID: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
    >
      <MaterialCommunityIcons name={icon} size={20} color={d.text} />
    </Pressable>
  );
}
