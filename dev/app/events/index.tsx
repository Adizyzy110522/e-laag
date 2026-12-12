import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AREAS } from "../../../shared/places";
import type { Event } from "../../../shared/events";
import { ApiError } from "../../src/api";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { Button, ErrorText } from "../../src/components/ui";
import { groupEvents, rangeText, todayISO } from "../../src/eventDates";
import { useSession } from "../../src/session";
import { spacing, type, useTheme } from "../../src/theme";

const townName = (areaId: string) => AREAS.find((a) => a.id === areaId)?.name ?? "Unknown town";

// One event in the list: tap it to edit.
function EventRow({ event }: { event: Event }) {
  const t = useTheme();
  return (
    <Pressable
      testID={`event-row-${event.id}`}
      accessibilityRole="button"
      onPress={() => router.push(`/event/${event.id}`)}
      style={({ pressed }) => ({
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: t.hairline,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={[type.sectionTitle, { color: t.text, fontSize: 17 }]}>{event.title}</Text>
      <Text style={[type.bodySmall, { color: t.textSecondary }]} numberOfLines={1}>
        {townName(event.areaId)} · {rangeText(event.start, event.end)}
      </Text>
    </Pressable>
  );
}

// Every event, split into what's on now, what's coming up and what has ended.
export default function EventsList() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setEvents((await api.listEvents()).events);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "unauthorized") return void signOut("expired");
      setError(e instanceof ApiError && e.kind === "offline" ? "No connection, try again." : "Couldn't load events.");
    }
  }, [api, signOut]);

  // Reload whenever the list comes back into view, so a saved edit shows straight away.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const groups = events ? groupEvents(events, todayISO()) : null;
  const sections: { key: keyof NonNullable<typeof groups>; label: string }[] = [
    { key: "now", label: "On now" },
    { key: "upcoming", label: "Coming up" },
    { key: "ended", label: "Ended" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader label="E-laag: Dev" title="Events" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <View style={{ marginBottom: spacing.lg }}>
          <Button testID="add-event" label="Add event" onPress={() => router.push("/event/new")} />
        </View>
        {error ? (
          <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}
        {events && events.length === 0 && !error ? (
          <Text style={[type.body, { color: t.textSecondary }]}>No events yet.</Text>
        ) : null}
        {groups
          ? sections.map(({ key, label }) =>
              groups[key].length === 0 ? null : (
                <View key={key} style={{ marginBottom: spacing.lg }}>
                  <Text testID={`group-${key}`} style={[type.label, { color: t.textSecondary }]}>
                    {label}
                  </Text>
                  {groups[key].map((e) => (
                    <EventRow key={e.id} event={e} />
                  ))}
                </View>
              ),
            )
          : null}
      </ScrollView>
    </View>
  );
}
