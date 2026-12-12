import { Animated, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { fonts, useTheme } from "../../theme/brand";
import type { Area } from "../../data/mock";

/** Tunables for Home's municipal badges. */
export const BADGES = {
  size: 28, // each round badge, the same height as the icons on the right
  gap: 8, // space between badges while there are only a few
  stackFrom: 5, // from this many towns on, the badges overlap instead
  overlap: 10, // how far each badge tucks under the one before it when stacked
} as const;

/**
 * The towns E-Laag covers, as small round badges in Home's top-left corner. Each shows the
 * town's municipal logo, or its initial in a Carmine circle until it has one. A few sit in a
 * row; once there are many they overlap like a stack. Display only: nothing to tap.
 *
 * `pop(i)`, when given, is badge i's own launch animation (Home's jump-up intro).
 */
export function Badges({ areas, pop }: { areas: Area[]; pop?: (i: number) => object }) {
  const t = useTheme();
  if (!areas.length) return null;
  const stacked = areas.length >= BADGES.stackFrom;
  return (
    <View
      testID="badges"
      accessible
      accessibilityLabel={`Towns on E-Laag: ${areas.map((a) => a.name).join(", ")}`}
      style={s.row}
    >
      {areas.map((a, i) => (
        <Animated.View
          key={a.id}
          testID={pop ? `top-pop-${i}` : undefined}
          // the jump moves the whole badge, gap and all
          style={pop?.(i)}
        >
          <View
            testID={`badge-${a.id}`}
            style={[
              s.badge,
              // logos are PNGs that may be see-through, so only the placeholder gets the Carmine fill
              { backgroundColor: a.logo ? "transparent" : t.accent },
              { marginLeft: i === 0 ? 0 : stacked ? -BADGES.overlap : BADGES.gap },
              // stacked badges get a ring in the page colour, so each one reads apart from the next
              stacked && { borderWidth: 2, borderColor: t.background },
            ]}
          >
            {a.logo ? (
              <Image testID={`badge-logo-${a.id}`} source={{ uri: a.logo }} contentFit="cover" style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={[s.initial, { color: t.onAccent }]}>{a.name.charAt(0).toUpperCase()}</Text>
            )}
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  badge: {
    width: BADGES.size,
    height: BADGES.size,
    borderRadius: BADGES.size / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: fonts.bold, fontSize: 13 },
});
