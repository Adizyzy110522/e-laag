import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, type, useTheme } from "../src/theme/brand";
import { SearchField } from "../src/components/ui";
import { Reveal } from "../src/components/Reveal";
import { AreaEventCard } from "../src/components/event/AreaEventCard";
import { areas } from "../src/data/mock";
import { usePlaces } from "../src/data/places";
import { allEvents, areaEventLabel } from "../src/data/events";
import type { Event } from "../../shared/events";

const inOut = Easing.bezier(0.65, 0, 0.35, 1);

/**
 * Every event that's on now or coming up, opened from Home's events banner. The event the
 * banner was showing (`first`) is pinned at the top; the rest follow under "On now" and
 * "Coming up". Search matches an event's title or its town.
 */
export default function AllEventsScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const t = useTheme();
  const router = useRouter();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { events } = usePlaces();
  const [q, setQ] = useState("");
  const [runKey, setRunKey] = useState(0); // bumped on return, so the fade-up plays again
  const [entered, setEntered] = useState(false); // after the intro, cards from filtering appear without delay
  const exit = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);
  const firstFocus = useRef(true);

  const town = (e: Event) => areas.find((a) => a.id === e.areaId)?.name ?? "";
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hit = (e: Event) =>
      !needle || e.title.toLowerCase().includes(needle) || town(e).toLowerCase().includes(needle);
    const g = allEvents(events, first, new Date());
    return {
      pinned: g.first && hit(g.first) ? g.first : null,
      onNow: g.onNow.filter(hit),
      comingUp: g.comingUp.filter(hit),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, first, q]);

  const runExit = (then: () => void) => {
    leaving.current = true;
    Animated.timing(exit, { toValue: 1, duration: 550, easing: inOut, useNativeDriver: true }).start(() => then());
  };

  // Tapping an event: fade out, then open it
  const open = (id: string) => {
    if (leaving.current) return;
    runExit(() => router.push(`/event/${id}`));
  };

  // Any way of leaving this page (arrow, Android back, swipe) fades out first
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e: any) => {
        if (leaving.current) return;
        e.preventDefault();
        runExit(() => navigation.dispatch(e.data.action));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation],
  );

  // Coming back from an event: reset and replay the fade-up
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
      } else {
        leaving.current = false;
        exit.setValue(0);
        setEntered(false);
        setRunKey((k) => k + 1);
      }
      const timer = setTimeout(() => setEntered(true), 1500);
      return () => clearTimeout(timer);
    }, [exit]),
  );

  // Cards stagger in one after another, across the groups
  let n = 0;
  const card = (e: Event) => {
    const i = n++;
    return (
      <Reveal key={e.id} exit={exit} index={i} delay={entered ? 0 : 240 + i * 70}>
        <AreaEventCard event={e} label={`${town(e)} · ${areaEventLabel(e, new Date())}`} onPress={() => open(e.id)} />
      </Reveal>
    );
  };
  const group = (title: string, list: Event[], delay: number) =>
    list.length > 0 && (
      <View style={{ gap: 12 }}>
        <Reveal exit={exit} delay={entered ? 0 : delay}>
          <Text style={[type.label, { color: t.textSecondary, marginTop: 8 }]}>{title}</Text>
        </Reveal>
        {list.map(card)}
      </View>
    );
  const nothing = !groups.pinned && !groups.onNow.length && !groups.comingUp.length;

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        key={runKey}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 24,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 24,
          gap: 12,
        }}
      >
        <View style={{ marginBottom: 16, gap: 20 }}>
          <Reveal exit={exit} delay={60}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
            >
              <Feather name="arrow-left" size={28} color={t.text} />
              <Text style={{ fontFamily: fonts.bold, fontSize: 40, letterSpacing: -1.6, color: t.text }}>
                All events
              </Text>
            </Pressable>
          </Reveal>
          <Reveal exit={exit} delay={160}>
            <SearchField value={q} onChangeText={setQ} />
          </Reveal>
        </View>
        {groups.pinned && card(groups.pinned)}
        {group("On now", groups.onNow, 220)}
        {group("Coming up", groups.comingUp, 260)}
        {nothing && (
          <Text style={[type.body, { color: t.textSecondary }]}>
            {q.trim() ? `No events match “${q}”. Try a different name.` : "No events right now."}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
