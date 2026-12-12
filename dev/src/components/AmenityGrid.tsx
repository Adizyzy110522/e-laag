import { Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AMENITY_ICONS, AMENITY_KEYS, AMENITY_LABELS, type AmenityKey } from "../../../shared/places";
// Labels use the same small, normal-case style as E-Laag's amenity tiles: the uppercase caption
// style is too wide for a quarter-width tile and splits words like "Restrooms".
import { fonts, radius, spacing, useTheme } from "../theme";

// Every amenity as an icon tile, four to a row. Tap to switch one on or off.
export function AmenityGrid({ values, onChange }: { values: AmenityKey[]; onChange: (v: AmenityKey[]) => void }) {
  const t = useTheme();
  const toggle = (k: AmenityKey) => onChange(values.includes(k) ? values.filter((v) => v !== k) : [...values, k]);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.xs }}>
      {AMENITY_KEYS.map((k) => {
        const on = values.includes(k);
        return (
          <View key={k} style={{ width: "25%", padding: spacing.xs }}>
            <Pressable
              testID={`amenity-${k}`}
              accessibilityRole="checkbox"
              accessibilityLabel={AMENITY_LABELS[k]}
              accessibilityState={{ selected: on, checked: on }}
              onPress={() => toggle(k)}
              style={{
                alignItems: "center",
                gap: 6,
                paddingVertical: 10,
                paddingHorizontal: 4,
                minHeight: 76,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: on ? t.accent : t.border,
                backgroundColor: on ? t.accent : "transparent",
              }}
            >
              <MaterialCommunityIcons name={AMENITY_ICONS[k] as never} size={22} color={on ? t.onAccent : t.text} />
              <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.3, textAlign: "center", color: on ? t.onAccent : t.text }}>
                {AMENITY_LABELS[k]}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
