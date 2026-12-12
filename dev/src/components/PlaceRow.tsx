import { Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Place } from "../../../shared/places";
import { spacing, type, useTheme } from "../theme";

// One place in a list: tap to edit it. With onDelete, a bin button sits on the right.
export function PlaceRow({ place, onPress, onDelete }: { place: Place; onPress: () => void; onDelete?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: t.hairline }}>
      <Pressable
        testID="place-row"
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => ({ flex: 1, paddingVertical: spacing.md, opacity: pressed ? 0.6 : 1 })}
      >
        <Text style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>{place.name}</Text>
        <Text style={[type.bodySmall, { color: t.textSecondary }]} numberOfLines={1}>
          {place.category} · {place.location.address}
        </Text>
      </Pressable>
      {onDelete ? (
        <Pressable
          testID={`delete-${place.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${place.name}`}
          onPress={onDelete}
          hitSlop={8}
          style={{ padding: spacing.sm }}
        >
          <MaterialCommunityIcons name="trash-can-outline" size={22} color={t.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}
