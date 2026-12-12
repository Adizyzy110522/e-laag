import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, motion, palette, radius, type, useTheme } from "../../src/theme/brand";
import { areas } from "../../src/data/mock";
import { usePlaces } from "../../src/data/places";
import { dateKey, dayText, eventHasEnded, rangeText, startingDay } from "../../src/data/events";
import { PrimaryButton } from "../../src/components/brand";
import { PlacePhoto } from "../../src/components/PlacePhoto";
import { EventSchedule } from "../../src/components/event/EventSchedule";
import { EventActivities } from "../../src/components/event/EventActivities";
import { EventPartners } from "../../src/components/event/EventPartners";
import type { IconName } from "../../src/data/catalog";

const HEADER = 0.46; // share of the screen height for the photo header
const SLIDE_MS = 5000;
const NOW_CHECK_MS = 60_000; // how often the NOW tags are looked at again

type Stops = readonly [string, string, ...string[]];
type Locs = readonly [number, number, ...number[]];

// Eased (smoothstep) alpha ramp, as on the Place page: no visible edge where the photo meets the page.
const hex = (a: number) =>
  Math.round(a * 255)
    .toString(16)
    .padStart(2, "0");
const easedFade = (color: string, steps = 10) => {
  const alphas = Array.from({ length: steps }, (_, i) => {
    const x = i / (steps - 1);
    return x * x * (3 - 2 * x);
  });
  return {
    colors: alphas.map((a) => `${color}${hex(a)}`) as unknown as Stops,
    locations: alphas.map((_, i) => i / (steps - 1)) as unknown as Locs,
  };
};

// Fades in and rises, with an optional delay.
function Reveal({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: ViewStyle }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: motion.base, delay, easing: motion.ease, useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

// Icon + label on top, the content below (the same look as the Place page's details).
function Section({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.hairline }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <MaterialCommunityIcons name={icon} size={20} color={t.accentOnSurface} />
        <Text style={[type.label, { color: t.textTertiary }]}>{label}</Text>
      </View>
      <View style={{ marginTop: 14 }}>{children}</View>
    </View>
  );
}

// One event: its photos fading into the page with the name in the middle, then only the
// sections that have something in them.
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getEvent, places } = usePlaces();
  const event = getEvent(id);
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  // The clock the NOW tags read; moved on every minute while the page is open.
  const [now, setNow] = useState(() => new Date());
  const [day, setDay] = useState(() => (event ? startingDay(event, new Date()) : ""));
  const intro = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);

  useEffect(() => {
    Animated.timing(intro, { toValue: 1, duration: 1400, easing: motion.ease, useNativeDriver: true }).start();
  }, [intro]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), NOW_CHECK_MS);
    return () => clearInterval(timer);
  }, []);

  // Photo slideshow: expo-image cross-fades when the source changes.
  const photoCount = event?.images.length ?? 0;
  useEffect(() => {
    if (photoCount < 2) return;
    const timer = setInterval(() => setSlide((i) => (i + 1) % photoCount), SLIDE_MS);
    return () => clearInterval(timer);
  }, [photoCount]);

  // Back on this page after opening a partner place: undo the exit fade.
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
      exit.setValue(0);
    }, [exit]),
  );

  // The page fades out first, then moves on.
  const leave = (go: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(exit, { toValue: 1, duration: motion.fast, easing: motion.ease, useNativeDriver: true }).start(() => go());
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  // The owner removed this event (or the link is old): say so plainly and offer a way back.
  if (!event) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, justifyContent: "center", padding: 24, gap: 24 }}>
        <Text style={[type.body, { color: t.text, textAlign: "center" }]}>This event is no longer on E-Laag.</Text>
        <PrimaryButton label="BACK" onPress={goBack} />
      </View>
    );
  }

  const town = areas.find((a) => a.id === event.areaId)?.name ?? "";
  const ended = eventHasEnded(event, now);
  const today = dateKey(now);
  const partners = event.partnerPlaceIds.flatMap((pid) => places.filter((p) => p.id === pid));
  const colW = Math.min(width, 560); // keeps the layout tidy on wide web windows
  const inner = colW - 48;
  const headerH = height * HEADER;
  const hasPhotos = event.images.length > 0;
  const fade = easedFade(t.background);
  const scale = intro.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] });
  const shown = exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const onPhoto = hasPhotos ? palette.parchment : t.text; // text colour over the header

  const sections: { key: string; icon: IconName; label: string; body: ReactNode }[] = [];
  if (event.details)
    sections.push({
      key: "details",
      icon: "text-box-outline",
      label: "Event details",
      body: <Text style={[type.body, { color: t.text }]}>{event.details}</Text>,
    });
  // The calendar is for picking a day's activities, so it only shows when there are some; the
  // dates themselves are always under the title.
  if (event.activities.length)
    sections.push(
      {
        key: "schedule",
        icon: "calendar-month-outline",
        label: "Schedule",
        body: <EventSchedule start={event.start} end={event.end} today={today} selected={day} width={inner} onSelect={setDay} />,
      },
      {
        key: "activities",
        icon: "clock-outline",
        label: `Activities · ${dayText(day)}`,
        body: <EventActivities event={event} day={day} now={now} width={inner} />,
      },
    );
  if (partners.length)
    sections.push({
      key: "partners",
      icon: "storefront-outline",
      label: "Partnerships",
      body: <EventPartners places={partners} width={inner} onOpen={(pid) => leave(() => router.push(`/place/${pid}`))} />,
    });
  if (event.sponsors.length)
    sections.push({
      key: "sponsors",
      icon: "handshake-outline",
      label: "Sponsors",
      body: (
        <View style={{ gap: 10 }}>
          {event.sponsors.map((name, i) => (
            <View key={`${name}-${i}`} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <View style={{ width: 14, height: 1, backgroundColor: t.accent, marginTop: 11 }} />
              <Text style={[type.body, { flex: 1, color: t.text }]}>{name}</Text>
            </View>
          ))}
        </View>
      ),
    });

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Animated.View style={{ flex: 1, opacity: shown }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
          {/* Header: the photos fading into the page, or a plain theme tile with no photos. */}
          <View testID={hasPhotos ? "event-header" : "event-header-plain"} style={{ height: headerH, backgroundColor: hasPhotos ? palette.inkSurface : t.surface }}>
            {hasPhotos ? (
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden", opacity: intro }]}>
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
                  <PlacePhoto uri={event.images[slide % event.images.length]} icon="calendar-star" transition={900} style={StyleSheet.absoluteFill} />
                </Animated.View>
                <LinearGradient
                  colors={["rgba(23,23,23,0.5)", "rgba(23,23,23,0.35)", "rgba(23,23,23,0.45)", "rgba(23,23,23,0)"]}
                  locations={[0, 0.4, 0.7, 1]}
                  style={StyleSheet.absoluteFill}
                />
                <LinearGradient
                  colors={fade.colors}
                  locations={fade.locations}
                  style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: headerH * 0.3 }}
                />
              </Animated.View>
            ) : null}
            <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "center", alignItems: "center", paddingHorizontal: 28, paddingTop: insets.top }}>
              <Reveal delay={260} style={{ alignItems: "center", gap: 10 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 34, letterSpacing: -1.2, textAlign: "center", color: onPhoto }}>{event.title}</Text>
                <Text style={[type.label, { color: onPhoto, textAlign: "center" }]}>
                  {town ? `${town} · ` : ""}
                  {rangeText(event.start, event.end)}
                </Text>
                {ended ? (
                  <View style={{ borderWidth: 1, borderColor: onPhoto, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={[type.caption, { color: onPhoto }]}>This event has ended</Text>
                  </View>
                ) : null}
              </Reveal>
            </View>
          </View>

          <View style={{ width: colW, alignSelf: "center", paddingHorizontal: 24 }}>
            {sections.map((sec, i) => (
              <Reveal key={sec.key} delay={420 + i * 70}>
                <Section icon={sec.icon} label={sec.label}>
                  {sec.body}
                </Section>
              </Reveal>
            ))}
          </View>
        </ScrollView>
      </Animated.View>

      {/* Back button stays fixed. The dark chip keeps it visible over a light page. */}
      <Reveal delay={150} style={{ position: "absolute", top: insets.top + 12, left: 20 }}>
        <Pressable
          onPress={() => leave(goBack)}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: "rgba(23,23,23,0.45)", alignItems: "center", justifyContent: "center" }}
        >
          <Feather name="arrow-left" size={22} color={palette.parchment} />
        </Pressable>
      </Reveal>
    </View>
  );
}
