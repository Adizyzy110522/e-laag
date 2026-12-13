import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Place } from "../../../shared/places";
import { EVENT_PARTNERS_MAX } from "../../../shared/events";
import { radius, spacing, type, useTheme } from "../theme";

const tidy = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// The places taking part in an event. With nothing typed it lists the event's own town; search
// by name to find a place anywhere. Tap the × on a chip to take it off. A partner whose place was
// deleted shows as "Deleted place" so it can be removed. `places` is "loading" or "failed" until
// the list arrives, and then no partner is ever called deleted.
export function PartnerPicker({
  places,
  areaId,
  townName,
  value,
  onChange,
}: {
  places: Place[] | "loading" | "failed";
  areaId: string;
  /** A town's name from its id, from the stored town list. */
  townName: (areaId: string) => string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useTheme();
  const [query, setQuery] = useState("");
  const q = tidy(query);
  const full = value.length >= EVENT_PARTNERS_MAX;
  const list = Array.isArray(places) ? places : [];
  const matches = full
    ? []
    : list.filter((p) => !value.includes(p.id) && (q ? tidy(p.name).includes(q) : p.areaId === areaId && areaId !== "")).slice(0, 8);

  return (
    <View style={{ gap: spacing.sm }}>
      {value.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {value.map((id) => {
            const p = list.find((x) => x.id === id);
            // Only call it deleted once the places list has really loaded.
            const name = p ? p.name : Array.isArray(places) ? "Deleted place" : id;
            return (
              <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: 4, borderRadius: radius.dot, borderWidth: 1, borderColor: t.accent }}>
                <Text style={[type.caption, { color: t.text }]}>{name}</Text>
                <Pressable testID={`partner-remove-${id}`} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} onPress={() => onChange(value.filter((x) => x !== id))} hitSlop={8}>
                  <MaterialCommunityIcons name="close" size={18} color={t.accent} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
      {places === "failed" ? <Text style={[type.bodySmall, { color: t.accentOnSurface }]}>Couldn't load places.</Text> : null}
      {places === "loading" ? <Text style={[type.bodySmall, { color: t.textSecondary }]}>Loading places…</Text> : null}
      <TextInput
        testID="partner-search"
        value={query}
        onChangeText={setQuery}
        editable={!full}
        placeholder={full ? `Up to ${EVENT_PARTNERS_MAX} places` : "SEARCH PLACES"}
        placeholderTextColor={t.textDecor}
        autoCorrect={false}
        style={[type.body, { color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, backgroundColor: t.surface }]}
      />
      {matches.map((p) => (
        <Pressable
          key={p.id}
          testID={`partner-${p.id}`}
          accessibilityRole="button"
          onPress={() => {
            onChange([...value, p.id]);
            setQuery("");
          }}
          style={({ pressed }) => ({ paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: t.hairline, opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={[type.body, { color: t.text }]}>{p.name}</Text>
          <Text style={[type.bodySmall, { color: t.textSecondary }]}>
            {p.category} · {townName(p.areaId)}
          </Text>
        </Pressable>
      ))}
      {q && !full && matches.length === 0 ? <Text style={[type.bodySmall, { color: t.textSecondary }]}>No places match “{query.trim()}”.</Text> : null}
    </View>
  );
}
