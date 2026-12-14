import { useCallback, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Event } from "../../../shared/events";
import { ApiError } from "../../src/api";
import { BannerTicker } from "../../src/components/BannerTicker";
import { EventTabs, type EventTab } from "../../src/components/EventTabs";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { Button, ErrorText } from "../../src/components/ui";
import { groupEvents, rangeText, todayISO } from "../../src/eventDates";
import { useSession } from "../../src/session";
import { useTowns } from "../../src/useTowns";
import { motion, spacing, type, useTheme } from "../../src/theme";


// One event in the list: tap it to edit.
function EventRow({ event, townName }: { event: Event; townName: string }) {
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
        {townName} · {rangeText(event.start, event.end)}
      </Text>
    </Pressable>
  );
}

type Group = Exclude<EventTab, "all">;

// The groups in the order All lists them, with their divider labels and empty-tab wording.
const GROUPS: { key: Group; label: string; empty: string }[] = [
  { key: "upcoming", label: "Coming up", empty: "No upcoming events." },
  { key: "now", label: "Ongoing", empty: "No ongoing events." },
  { key: "ended", label: "Ended", empty: "No ended events." },
];

// A group's divider in the All tab: its label over a hairline.
function Divider({ group, label }: { group: Group; label: string }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text testID={`group-${group}`} style={[type.label, { color: t.textSecondary }]}>
        {label}
      </Text>
      <View testID={`divider-${group}`} style={{ height: 1, backgroundColor: t.hairline, marginTop: spacing.sm }} />
    </View>
  );
}

// Every event, under tabs: All (grouped, with dividers), Coming up, Ongoing and Ended.
export default function EventsList() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useSession();
  const { nameOf } = useTowns();
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<EventTab>("all");
  const [dragging, setDragging] = useState(false); // the "On E-Laag now" card holds still meanwhile
  const shown = useRef(new Animated.Value(1)).current;

  // The list fades in each time the tab changes. It's hidden before the new tab draws, so the new
  // rows never show for a frame ahead of the fade.
  const pick = (next: EventTab) => {
    if (next === tab) return;
    shown.setValue(0);
    setTab(next);
    Animated.timing(shown, { toValue: 1, duration: motion.fast, easing: motion.ease, useNativeDriver: true }).start();
  };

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
  const counts = {
    all: events?.length ?? 0,
    upcoming: groups?.upcoming.length ?? 0,
    now: groups?.now.length ?? 0,
    ended: groups?.ended.length ?? 0,
  };
  const rows = (list: Event[]) => list.map((e) => <EventRow key={e.id} event={e} townName={nameOf(e.areaId)} />);
  const one = tab === "all" ? null : GROUPS.find((g) => g.key === tab)!;

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScreenHeader
        label="E-laag: Dev"
        title="Events"
        right={events ? <BannerTicker events={events} nameOf={nameOf} paused={dragging} /> : null}
      />
      <ScrollView
        onScrollBeginDrag={() => setDragging(true)}
        onScrollEndDrag={() => setDragging(false)}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <View style={{ marginBottom: spacing.lg }}>
          <Button testID="add-event" label="Add event" onPress={() => router.push("/event/new")} />
        </View>
        {error ? (
          <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
            <ErrorText>{error}</ErrorText>
            <Button testID="retry" kind="outline" label="Retry" onPress={load} />
          </View>
        ) : null}
        {/* Kept after a failed reload too: the last list is still there to look through. */}
        {events ? (
          <View style={{ marginBottom: spacing.lg }}>
            <EventTabs value={tab} counts={counts} onChange={pick} />
          </View>
        ) : null}
        <Animated.View style={{ opacity: shown }}>
          {events && events.length === 0 && !error && tab === "all" ? (
            <Text style={[type.body, { color: t.textSecondary }]}>No events yet.</Text>
          ) : null}
          {groups && !one
            ? GROUPS.map(({ key, label }) =>
                groups[key].length === 0 ? null : (
                  <View key={key} style={{ marginBottom: spacing.lg }}>
                    <Divider group={key} label={label} />
                    {rows(groups[key])}
                  </View>
                ),
              )
            : null}
          {groups && one ? (
            groups[one.key].length === 0 ? (
              <Text style={[type.body, { color: t.textSecondary }]}>{one.empty}</Text>
            ) : (
              rows(groups[one.key])
            )
          ) : null}
        </Animated.View>
      </ScrollView>
    </View>
  );
}
