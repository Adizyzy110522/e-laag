import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../shared/places";
import { ApiError } from "../src/api";
import { PlaceRow } from "../src/components/PlaceRow";
import { DayNightSwitch } from "../src/components/DayNightSwitch";
import { PresenceSwitch } from "../src/components/PresenceSwitch";
import { EditableName } from "../src/components/EditableName";
import { StatsRow } from "../src/components/StatsRow";
import { Button, ErrorText } from "../src/components/ui";
import { recentlyChanged } from "../src/recent";
import { useSession } from "../src/session";
import { useStats } from "../src/useStats";
import { radius, spacing, type, useTheme } from "../src/theme";

const tidy = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// One of the four tiles on Home: its icon top-left, its title underneath, and a count badge in
// the corner when there's something waiting. Tiles shrink before the place list does.
function Tile({ testID, icon, title, onPress, badge }: { testID: string; icon: string; title: string; onPress: () => void; badge?: number }) {
  const t = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 72,
        maxHeight: 104,
        flexGrow: 1,
        justifyContent: "space-between",
        padding: spacing.sm + 4,
        borderRadius: radius.sm,
        backgroundColor: t.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <MaterialCommunityIcons name={icon as never} size={24} color={t.accent} />
        {badge ? (
          <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: t.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 7 }}>
            <Text testID={testID === "card-inquiries" ? "inquiry-count" : `${testID}-count`} style={[type.button, { color: t.onAccent }]}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>
        {title}
      </Text>
    </Pressable>
  );
}

// Home, top to bottom: the day/night switch, the owner's name, the stats cards, four tiles
// (Municipalities, Add Place, Inquiries, Events), then search and every place with the ones changed
// most recently on top. Everything above the place list stays put; only the list scrolls. Reloads
// whenever it comes back into view, so edits show straight away.
export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [openInquiries, setOpenInquiries] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // While the search box has the keyboard, the stats and tiles step aside so the results show
  // above the keyboard instead of under it.
  const [searching, setSearching] = useState(false);
  const { stats, refresh: refreshStats } = useStats();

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
    await Promise.all([load(), refreshStats()]);
    setRefreshing(false);
  };

  const shown = useMemo(() => {
    const q = tidy(query);
    if (!places || !q) return places ?? [];
    return places.filter((p) => [p.name, p.location.address, p.category].some((f) => tidy(f).includes(q)));
  }, [places, query]);

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[type.label, { color: t.textSecondary }]}>E-laag: Dev</Text>
        {/* Dev's Online/Offline switch and the day/night switch, side by side */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
          <PresenceSwitch />
          <DayNightSwitch />
        </View>
      </View>
      <EditableName />

      {searching ? null : (
        <>
          <View style={{ marginTop: spacing.md }}>
            <StatsRow stats={stats} onPress={() => router.push("/stats")} />
          </View>

          <View style={{ flexShrink: 1, gap: spacing.sm, marginTop: spacing.sm }}>
            <View style={{ flexDirection: "row", gap: spacing.sm, flexShrink: 1 }}>
              <Tile testID="card-areas" icon="map-marker-multiple-outline" title="Municipalities" onPress={() => router.push("/areas")} />
              <Tile testID="card-add" icon="plus-circle-outline" title="Add Place" onPress={() => router.push("/place/new")} />
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm, flexShrink: 1 }}>
              <Tile testID="card-inquiries" icon="message-text-outline" title="Inquiries" onPress={() => router.push("/inquiries")} badge={openInquiries} />
              <Tile testID="card-events" icon="calendar-star" title="Events" onPress={() => router.push("/events")} />
            </View>
          </View>
        </>
      )}

      <Text style={[type.label, { color: t.textSecondary, marginTop: spacing.lg, marginBottom: spacing.sm }]}>Recently changed</Text>
      <TextInput
        testID="search"
        value={query}
        onChangeText={setQuery}
        onFocus={() => setSearching(true)}
        onBlur={() => setSearching(false)}
        placeholder="SEARCH PLACES"
        placeholderTextColor={t.textDecor}
        autoCorrect={false}
        style={[type.body, { color: t.text, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 10, marginBottom: spacing.sm }]}
      />

      <ScrollView
        testID="place-list"
        style={{ flex: 1, minHeight: 160 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accent} />}
        keyboardShouldPersistTaps="handled"
      >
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
    </View>
  );
}
