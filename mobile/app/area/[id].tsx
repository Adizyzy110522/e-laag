import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, motion, type, useTheme } from "../../src/theme/brand";
import { Card, SearchField } from "../../src/components/ui";
import { areas } from "../../src/data/mock";
import { usePlaces } from "../../src/data/places";
import { areaEventLabel, areaEvents } from "../../src/data/events";
import { AreaEventCard } from "../../src/components/event/AreaEventCard";

const inOut = Easing.bezier(0.65, 0, 0.35, 1);

// Fades up when it appears, fades out (drifting slightly up) when the page is left.
// `index` staggers the exit so cards leave one after another.
function Reveal({
  delay = 0,
  index = 0,
  exit,
  children,
  style,
}: {
  delay?: number;
  index?: number;
  exit: Animated.Value;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: motion.base,
      delay,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = Math.min(index, 7) * 0.06;
  const out = exit.interpolate({
    inputRange: [s, s + 0.5],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: Animated.multiply(
            v,
            out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          ),
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
            {
              translateY: out.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -16],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export default function AreaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const router = useRouter();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState("");
  const [runKey, setRunKey] = useState(0); // bumped on return, so the fade-up plays again
  const [entered, setEntered] = useState(false); // after the intro, new cards (from filtering) appear without delay
  const exit = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);
  const firstFocus = useRef(true);
  const area = areas.find((a) => a.id === id);
  const { places, events } = usePlaces();
  const cardW = (width - 48 - 12) / 2;

  const list = useMemo(
    () =>
      places.filter(
        (p) =>
          p.areaId === id &&
          p.name.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [id, q, places],
  );

  // The town's events that haven't ended (on now first), above its places; search filters both
  const eventList = useMemo(
    () =>
      areaEvents(events, id, new Date()).filter((e) =>
        e.title.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [id, q, events],
  );

  const runExit = (then: () => void) => {
    leaving.current = true;
    Animated.timing(exit, {
      toValue: 1,
      duration: 550,
      easing: inOut,
      useNativeDriver: true,
    }).start(() => then());
  };

  // Tapping a card: fade out, then open the place
  const open = (placeId: string) => {
    if (leaving.current) return;
    runExit(() => router.push(`/place/${placeId}`));
  };

  // Tapping an event: fade out, then open the event
  const openEvent = (eventId: string) => {
    if (leaving.current) return;
    runExit(() => router.push(`/event/${eventId}`));
  };

  // A small section heading ("Events", "Places"), shown only when the town has events to list
  const heading = (text: string, delay: number) => (
    <Reveal exit={exit} delay={delay}>
      <Text style={[type.label, { color: t.textSecondary }]}>{text}</Text>
    </Reveal>
  );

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

  // Coming back from a place: reset and replay the fade-up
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

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <FlatList
        data={list}
        numColumns={2}
        keyExtractor={(p) => `${runKey}-${p.id}`}
        keyboardShouldPersistTaps="handled"
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{
          padding: 24,
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 24,
          gap: 12,
        }}
        ListHeaderComponent={
          <View key={runKey} style={{ marginBottom: 16, gap: 20 }}>
            <Reveal exit={exit} delay={60}>
              <Pressable
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace("/")
                }
                style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
              >
                <Feather name="arrow-left" size={28} color={t.text} />
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: 40,
                    letterSpacing: -1.6,
                    color: t.text,
                  }}
                >
                  {area?.name}
                </Text>
              </Pressable>
            </Reveal>
            <Reveal exit={exit} delay={160}>
              <SearchField value={q} onChangeText={setQ} />
            </Reveal>
            {eventList.length > 0 && (
              <>
                {heading("Events", 220)}
                <View style={{ gap: 12 }}>
                  {eventList.map((e, i) => (
                    <Reveal
                      key={e.id}
                      exit={exit}
                      index={i}
                      delay={entered ? 0 : 240 + i * 70}
                    >
                      <AreaEventCard
                        event={e}
                        label={areaEventLabel(e, new Date())}
                        onPress={() => openEvent(e.id)}
                      />
                    </Reveal>
                  ))}
                </View>
                {heading("Places", 260)}
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          <Text style={[type.body, { color: t.textSecondary }]}>
            No places match “{q}”. Try a different name.
          </Text>
        }
        renderItem={({ item, index }) => (
          <Reveal
            index={index}
            exit={exit}
            delay={entered ? 0 : 260 + index * 70}
            style={{ width: cardW }}
          >
            <Card
              style={{ width: "100%", aspectRatio: 1.29 }}
              title={item.name}
              images={item.images.slice(0, 4)}
              onPress={() => open(item.id)}
            />
          </Reveal>
        )}
      />
    </View>
  );
}
