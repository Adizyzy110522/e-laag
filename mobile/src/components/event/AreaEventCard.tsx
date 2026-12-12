import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, palette, type } from "../../theme/brand";
import type { Event } from "../../../../shared/events";
import { PlacePhoto } from "../PlacePhoto";

/**
 * A wide card for one event on an area's page: its cover photo (or a calm calendar tile when it
 * has none), a small "On now" / "Coming up" label and the title. It sits on a photo, so the text
 * is parchment in both themes, like the place cards below it.
 */
export function AreaEventCard({ event, label, onPress }: { event: Event; label: string; onPress: () => void }) {
  return (
    <Pressable
      testID="area-event"
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${label}`}
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
    >
      <PlacePhoto
        uri={event.images[0] ?? ""}
        icon="calendar-star"
        fallbackTestID="area-event-fallback"
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={["rgba(11,11,12,0)", "rgba(11,11,12,0.75)"]} style={StyleSheet.absoluteFill} />
      <Feather name="arrow-up-right" size={20} color={palette.parchment} style={s.arrow} />
      <View style={s.text}>
        <Text numberOfLines={1} style={[type.label, s.light]}>
          {label}
        </Text>
        <Text numberOfLines={2} style={[s.title, s.light]}>
          {event.title}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { height: 132, overflow: "hidden", backgroundColor: palette.inkSurface, justifyContent: "flex-end" },
  arrow: { position: "absolute", top: 12, right: 12 },
  text: { padding: 14, paddingRight: 40, gap: 4 },
  light: { color: palette.parchment },
  title: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: -0.4 },
});
