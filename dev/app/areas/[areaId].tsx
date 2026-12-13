import { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../../shared/places";
import { ApiError } from "../../src/api";
import { PlaceRow } from "../../src/components/PlaceRow";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { Button, ErrorText } from "../../src/components/ui";
import { useSession } from "../../src/session";
import { useTowns } from "../../src/useTowns";
import { spacing, type, useTheme } from "../../src/theme";

// One town's places: tap a place to edit it, or the bin to delete it (after a confirm).
export default function AreaPlaces() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const { areaId } = useLocalSearchParams<{ areaId: string }>();
  const { towns } = useTowns();
  const area = towns.find((x) => x.id === areaId);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPlaces((await api.listPlaces()).places.filter((p) => p.areaId === areaId));
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError("Couldn't load places.");
    }
  }, [api, signOut, areaId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const confirmDelete = (p: Place) =>
    Alert.alert(`Delete ${p.name}?`, "This removes it from E-Laag for everyone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deletePlace(p.id);
            setPlaces((list) => list?.filter((x) => x.id !== p.id) ?? null);
          } catch (e) {
            if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
            if (e instanceof ApiError && e.kind === "not_found") return void load(); // already gone
            setError("Couldn't delete. Try again.");
          }
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="Municipality" title={area?.name ?? "Unknown town"} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        {error ? (
          <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}
        {places && places.length === 0 ? (
          <Text style={[type.body, { color: t.textSecondary }]}>No places in {area?.name ?? "this town"} yet.</Text>
        ) : null}
        {places?.map((p) => (
          <PlaceRow key={p.id} place={p} onPress={() => router.push(`/place/${p.id}`)} onDelete={() => confirmDelete(p)} />
        ))}
      </ScrollView>
    </View>
  );
}
