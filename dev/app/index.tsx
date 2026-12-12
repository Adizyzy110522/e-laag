import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../shared/places";
import { ApiError } from "../src/api";
import { PlaceRow } from "../src/components/PlaceRow";
import { Button, ErrorText } from "../src/components/ui";
import { recentlyChanged } from "../src/recent";
import { useSession } from "../src/session";
import { radius, spacing, type, useTheme } from "../src/theme";

const tidy = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// One of the big cards at the top of Home.
function Card({ testID, icon, title, note, onPress, badge }: { testID: string; icon: string; title: string; note: string; onPress: () => void; badge?: number }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        backgroundColor: t.surface,
        borderWidth: 1,
        borderColor: t.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <MaterialCommunityIcons name={icon as never} size={28} color={t.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[type.sectionTitle, { color: t.text, fontSize: 18 }]}>{title}</Text>
        <Text style={[type.bodySmall, { color: t.textSecondary }]}>{note}</Text>
      </View>
      {badge ? (
        <View style={{ minWidth: 28, height: 28, borderRadius: 14, backgroundColor: t.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}>
          <Text testID={`${testID === "card-inquiries" ? "inquiry-count" : `${testID}-count`}`} style={[type.button, { color: t.onAccent }]}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Home: Municipalities, Add Place, Inquiries, Events and Badges, then every place with the ones changed most
// recently on top. Reloads whenever it comes back into view, so edits show straight away.
export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [openInquiries, setOpenInquiries] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await api.listPlaces();
      setPlaces(recentlyChanged(list.places, list.changedAt));
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError(e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load places.");
    }
    // Inquiries are a bonus on Home: if they can't load, the badge just stays hidden.
    api.listInquiries().then(
      (list) => setOpenInquiries(list.filter((i) => !i.done).length),
      () => setOpenInquiries(0),
    );
  }, [api, signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const shown = useMemo(() => {
    const q = tidy(query);
    if (!places || !q) return places ?? [];
    return places.filter((p) => [p.name, p.location.address, p.category].some((f) => tidy(f).includes(q)));
  }, [places, query]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.background }}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accent} />}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[type.label, { color: t.textSecondary }]}>E-laag: Dev</Text>
      <Text style={[type.pageTitle, { color: t.text, marginTop: spacing.sm, marginBottom: spacing.lg }]}>Home</Text>

      <View style={{ gap: spacing.md, marginBottom: spacing.xl }}>
        <Card testID="card-areas" icon="map-marker-multiple-outline" title="Municipalities" note="Places by town" onPress={() => router.push("/areas")} />
        <Card testID="card-add" icon="plus-circle-outline" title="Add Place" note="Put a new place on E-Laag" onPress={() => router.push("/place/new")} />
        <Card
          testID="card-inquiries"
          icon="message-text-outline"
          title="Inquiries"
          note="From E-Laag and Overseer"
          onPress={() => router.push("/inquiries")}
          badge={openInquiries}
        />
        <Card testID="card-events" icon="calendar-star" title="Events" note="Fiestas, bazaars and more" onPress={() => router.push("/events")} />
        <Card testID="card-badges" icon="shield-star-outline" title="Badges" note="Town logos on E-Laag's Home" onPress={() => router.push("/badges")} />
      </View>

      <Text style={[type.label, { color: t.textSecondary, marginBottom: spacing.sm }]}>Recently changed</Text>
      <TextInput
        testID="search"
        value={query}
        onChangeText={setQuery}
        placeholder="SEARCH PLACES"
        placeholderTextColor={t.textDecor}
        autoCorrect={false}
        style={[type.body, { color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, marginBottom: spacing.sm }]}
      />

      {error ? (
        <View style={{ paddingVertical: spacing.md, gap: spacing.md }}>
          <ErrorText>{error}</ErrorText>
          <Button testID="retry" kind="outline" label="Retry" onPress={load} />
        </View>
      ) : null}
      {places && shown.length === 0 && !error ? (
        <Text style={[type.body, { color: t.textSecondary, paddingVertical: spacing.md }]}>
          {query.trim() ? `No places match “${query.trim()}”.` : "No places yet."}
        </Text>
      ) : null}
      {shown.map((p) => (
        <PlaceRow key={p.id} place={p} onPress={() => router.push(`/place/${p.id}`)} />
      ))}
    </ScrollView>
  );
}
