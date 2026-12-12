import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../shared/places";
import { ApiError, type Inquiry } from "../src/api";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { Button, ErrorText } from "../src/components/ui";
import { useSession } from "../src/session";
import { radius, spacing, type, useTheme } from "../src/theme";

type Filter = "open" | "done" | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
  { value: "all", label: "All" },
];

const KIND: Record<Inquiry["kind"], string> = {
  new_place: "New place",
  place_update: "Place update",
  app_bug: "App bug",
  establishment_update: "Establishment update",
};

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Messages for the owner: from E-Laag's Report screen and from establishments via Overseer.
// Open ones show first; marking one done tucks it under "Done".
export default function Inquiries() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [items, setItems] = useState<Inquiry[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, placeList] = await Promise.all([api.listInquiries(), api.listPlaces()]);
      setItems(list);
      setPlaces(placeList.places);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError("Couldn't load inquiries.");
    }
  }, [api, signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggleDone = async (item: Inquiry) => {
    const done = !item.done;
    setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, done } : i)) ?? null);
    try {
      await api.setInquiryDone(item.id, done);
    } catch {
      // Put it back and say so, rather than pretending it saved.
      setItems((list) => list?.map((i) => (i.id === item.id ? { ...i, done: item.done } : i)) ?? null);
      setError("Couldn't save that. Try again.");
    }
  };

  const shown = useMemo(
    () => (items ?? []).filter((i) => (filter === "all" ? true : filter === "done" ? i.done : !i.done)),
    [items, filter],
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Inquiries" />
      <View style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        {FILTERS.map((f) => {
          const on = f.value === filter;
          return (
            <Pressable
              key={f.value}
              testID={`filter-${f.value}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f.value)}
              style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.dot, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : "transparent" }}
            >
              <Text style={[type.label, { color: on ? t.onAccent : t.text }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        {error ? (
          <View style={{ gap: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            {!items ? <Button testID="retry" kind="outline" label="Retry" onPress={load} /> : null}
          </View>
        ) : null}
        {items && shown.length === 0 ? <Text style={[type.body, { color: t.textSecondary }]}>Nothing here.</Text> : null}
        {shown.map((i) => {
          const place = i.placeId ? places.find((p) => p.id === i.placeId) : undefined;
          return (
            <View key={i.id} testID={`inquiry-card-${i.id}`} style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, gap: spacing.xs }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={[type.label, { color: i.source === "overseer" ? t.accent : t.textSecondary }]}>
                  {i.source === "overseer" ? "FROM OVERSEER" : "FROM E-LAAG"}
                </Text>
                <Text style={[type.caption, { color: t.textSecondary }]}>{when(i.sentAt)}</Text>
              </View>
              <Text style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>{KIND[i.kind]}</Text>
              {place ? (
                <Pressable testID={`inquiry-place-${i.id}`} accessibilityRole="link" onPress={() => router.push(`/place/${place.id}`)}>
                  <Text style={[type.bodySmall, { color: t.accent, textDecorationLine: "underline" }]}>{place.name}</Text>
                </Pressable>
              ) : null}
              <Text style={[type.body, { color: t.text }]}>{i.message}</Text>
              <Text style={[type.caption, { color: t.textSecondary }]}>— {i.name}</Text>
              <View style={{ marginTop: spacing.sm }}>
                <Button testID={`done-${i.id}`} kind="outline" label={i.done ? "Reopen" : "Mark done"} onPress={() => void toggleDone(i)} />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
