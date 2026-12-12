import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AREAS, type Place } from "../../../shared/places";
import { ApiError } from "../../src/api";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { Button, ErrorText } from "../../src/components/ui";
import { useSession } from "../../src/session";
import { radius, spacing, type, useTheme } from "../../src/theme";

// The towns E-Laag covers, each with how many places it has. Tap one to see its places.
export default function Areas() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPlaces((await api.listPlaces()).places);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError("Couldn't load places.");
    }
  }, [api, signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Municipalities" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
        {error ? (
          <View style={{ gap: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}
        {AREAS.map((a) => {
          const n = places?.filter((p) => p.areaId === a.id).length;
          return (
            <Pressable
              key={a.id}
              testID={`area-${a.id}`}
              accessibilityRole="button"
              onPress={() => router.push(`/areas/${a.id}`)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                padding: spacing.md,
                borderRadius: radius.md,
                backgroundColor: t.surface,
                borderWidth: 1,
                borderColor: t.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ flex: 1 }}>
                <Text style={[type.sectionTitle, { color: t.text, fontSize: 18 }]}>{a.name}</Text>
                <Text style={[type.bodySmall, { color: t.textSecondary }]}>{n === undefined ? " " : `${n} ${n === 1 ? "place" : "places"}`}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={24} color={t.textSecondary} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
