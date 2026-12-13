import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  AppState,
  BackHandler,
  Easing,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Image, ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Feather, MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, motion, radius, type, useTheme } from "../src/theme/brand";
import { Card, SearchField } from "../src/components/ui";
import { usePlaces } from "../src/data/places";
import { dateKey, homeEvents } from "../src/data/events";
import { Carousel, CAROUSEL, carouselItems } from "../src/components/home/Carousel";
import { AreasHandle } from "../src/components/home/AreasHandle";
import { SearchIndex } from "../src/components/home/SearchIndex";
import { EventsCard, EVENTS } from "../src/components/home/EventsCard";
import { Badges } from "../src/components/home/Badges";
import { townName } from "../src/data/towns";
import { popStyle, popTiming } from "../src/components/home/topPop";
import { UpdateIcon } from "../src/components/home/UpdateIcon";
import { DevOnlineBadge } from "../src/components/home/DevOnlineBadge";
import { useLiveDevStatus } from "../src/data/presence";

// Later these come from the admin panel. Add as many as you like.
const phrases = [
  "Asa ta ron?",
  "WTG Migo?",
  "Arat na!",
  "Uban ko bi?",
  "Laag ta bai!",
];
const pickOther = (cur: string) => {
  const o = phrases.filter((p) => p !== cur);
  return o[Math.floor(Math.random() * o.length)];
};

// Put your beach photo in assets/home-bg.jpg and use: require('../assets/home-bg.jpg')
const background: ImageSource | null = null;

const GREET_H = 46; // greeting line height
// Room kept at the bottom for the Show Areas handle, so the area cards never slide under it.
const AREAS_HANDLE_SPACE = 110;
const PAD = 20; // one side margin for everything on Home: badges, icons, search, banner, results
const GAP = 32; // the least space above and below the events banner
const inOut = Easing.bezier(0.65, 0, 0.35, 1); // "easy ease": slow start, slow end
const useVal = (v: number) => useRef(new Animated.Value(v)).current;

// true after the full intro has played once. Lives outside the component, so it
// survives navigating away and back, and resets only when the app restarts.
let introPlayed = false;

/** Search: idle (bar at rest, carousel) → list (bar up, live index) → grid (full results). */
type Mode = "idle" | "list" | "grid";

/** Keeps something mounted for `ms` after `on` turns false, so it can fade out first. */
function useLinger(on: boolean, ms: number) {
  const [mounted, setMounted] = useState(on);
  useEffect(() => {
    if (on) {
      setMounted(true);
      return;
    }
    const id = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(id);
  }, [on, ms]);
  return on || mounted;
}

export default function Home() {
  const t = useTheme();
  // Home shows whether Dev is online, so it keeps the live line open while it's in view.
  useLiveDevStatus();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [phrase, setPhrase] = useState(phrases[0]);
  const [isOpen, setIsOpenState] = useState(false);
  const isOpenRef = useRef(false);
  const setIsOpen = useCallback((v: boolean) => {
    isOpenRef.current = v;
    setIsOpenState(v);
  }, []);
  const [q, setQState] = useState("");
  const qRef = useRef("");
  const setQ = useCallback((v: string) => {
    qRef.current = v;
    setQState(v);
  }, []);
  const [mode, setModeState] = useState<Mode>("idle");
  const modeRef = useRef<Mode>("idle");
  const setMode = useCallback((m: Mode) => {
    modeRef.current = m;
    setModeState(m);
  }, []);
  const [introSettled, setIntroSettled] = useState(false); // the search bar's own intro is done
  const { places, events, towns, areas } = usePlaces();
  // The town badges as the owner set them in Dev: order, hidden ones left out, logos.
  const badgeRow = areas; // the shown towns, in the owner's order
  // The top row jumping up into place at launch: each badge, then support, then settings
  const popCount = badgeRow.length + 2;
  const popN = useRef(popCount);
  popN.current = popCount;
  // The banner's events: on today, then coming up, then ended ones Dev kept there. The day is
  // looked at again whenever Home is shown, so a new day is picked up; fresh events from the
  // backend are picked up straight away.
  const [day, setDay] = useState(() => dateKey(new Date()));
  const today = useMemo(() => homeEvents(events, new Date()), [events, day]);
  // One photo per place, shuffled once when Home opens. It stays put even if fresh places
  // arrive meanwhile, so the carousel never jumps mid-drift; they show next time Home opens.
  const [carouselOrder] = useState(() => carouselItems(places));
  const leaving = useRef(false);
  const searchAnim = useRef<Animated.CompositeAnimation | null>(null);

  const gFade = useVal(0); // greeting fades in (launch only)
  const placesLabel = useVal(0); // the "Places to see" label, in and out with the carousel
  const mid = useVal(1); // 1 = greeting at screen middle, 0 = resting place (launch only)
  const grow = useVal(0); // search border grows from the middle (launch only)
  const inner = useVal(0); // search icon + text, after the border has finished
  const ctl = useVal(0); // gear + show-areas button
  const appear = useVal(1); // plain fade-in used when coming back to Home
  const exit = useVal(0); // out animation, 0 → 1
  const open = useVal(0); // areas panel
  const fade = useVal(1); // phrase swap fade
  const top = useVal(0); // 0 = greeting + search at rest, 1 = moved up to the top (results mode)
  const res = useVal(0); // results grid fade in
  const idx = useVal(0); // live search index fade in

  // Home's animations run one step at a time (bar, then carousel, then content).
  // Each new step stops the last and starts from the current values; a step's
  // follow-up runs only if nothing newer started meanwhile (the `seq` token).
  const seq = useRef(0);
  const run = useCallback((anims: Animated.CompositeAnimation[], then?: () => void) => {
    const my = ++seq.current;
    searchAnim.current?.stop();
    searchAnim.current = Animated.parallel(anims);
    searchAnim.current.start(({ finished }) => {
      if (finished && seq.current === my) then?.();
    });
    return my;
  }, []);
  const to = useCallback(
    (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = inOut) =>
      Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: true }),
    [],
  );

  // The carousel is shown or sent away by these steps, never by state alone.
  const [carouselOn, setCarouselOn] = useState(true);
  const carouselGone = useRef(true); // fully off-screen (not entered yet, or its exit finished)
  const afterExit = useRef<(() => void) | null>(null);
  // send the carousel away, then continue (at once if it's already gone)
  const carouselAwayThen = useCallback((then: () => void) => {
    const my = seq.current;
    setCarouselOn(false);
    if (carouselGone.current) return then();
    afterExit.current = () => seq.current === my && then();
  }, []);
  const onCarouselExited = useCallback(() => {
    carouselGone.current = true;
    const next = afterExit.current;
    afterExit.current = null;
    next?.();
  }, []);
  const carouselBack = useCallback(() => {
    afterExit.current = null;
    setCarouselOn(true);
  }, []);

  // the area cards close and fade down (the bar stays put: it already sits at the top)
  const closePanel = useCallback(() => {
    setIsOpen(false);
    return [to(open, 0, 650, 0, motion.ease)];
  }, [setIsOpen, to, open]);

  // idle → list: the bar glides to the top, then the carousel leaves, then the index fades in
  const toList = useCallback(() => {
    setMode("list");
    run([...closePanel(), to(top, 1, 750)], () =>
      carouselAwayThen(() => run([to(idx, 1, 400, 0, Easing.out(Easing.cubic))])),
    );
  }, [setMode, run, closePanel, to, top, idx, carouselAwayThen]);

  // list/grid → idle: the lists fade, then the bar glides back down, then the carousel returns
  const toIdle = useCallback(() => {
    Keyboard.dismiss();
    setQ("");
    setMode("idle");
    run([to(idx, 0, 300, 0, Easing.out(Easing.cubic)), to(res, 0, 300, 0, Easing.out(Easing.cubic))], () =>
      run([to(top, 0, 750)], carouselBack),
    );
  }, [setQ, setMode, run, to, idx, res, top, carouselBack]);

  // → grid (Enter): the full results replace the index (the carousel is already away)
  const toGrid = useCallback(() => {
    Keyboard.dismiss();
    setMode("grid");
    setCarouselOn(false);
    run([...closePanel(), to(top, 1, 750), to(idx, 0, 250), to(res, 1, 450, 200, Easing.out(Easing.cubic))]);
  }, [setMode, run, closePanel, to, top, idx, res]);

  // Areas: open = the carousel and banner leave, then the cards rise below the bar;
  // close = the cards go, then the carousel and banner come back. The greeting and bar stay
  // put throughout: they already sit at the top.
  const toggle = useCallback(() => {
    if (!isOpenRef.current) {
      setIsOpen(true);
      carouselAwayThen(() => run([to(open, 1, 650, 0, motion.ease)]));
    } else {
      setIsOpen(false);
      run([to(open, 0, 650, 0, motion.ease)], carouselBack);
    }
  }, [setIsOpen, run, to, open, carouselAwayThen, carouselBack]);

  // grid → list (back): one step back, the text is kept
  const gridToList = useCallback(() => {
    setMode("list");
    run([to(res, 0, 250), to(idx, 1, 350, 150, Easing.out(Easing.cubic))]);
  }, [setMode, run, to, res, idx]);

  // Back arrow and the phone's back button
  const goBack = useCallback(() => {
    if (modeRef.current === "grid") gridToList();
    else if (modeRef.current === "list") toIdle();
  }, [gridToList, toIdle]);

  useFocusEffect(
    useCallback(() => {
      const first = !introPlayed;
      introPlayed = true;
      // coming back to the list or grid after opening a place: keep it (keyboard down)
      const restoring = modeRef.current !== "idle";

      leaving.current = false;
      setIntroSettled(false);
      setDay(dateKey(new Date()));
      exit.setValue(0);
      fade.setValue(1);
      setPhrase(pickOther);
      searchAnim.current?.stop();
      seq.current++; // drop any follow-up still pending from before
      if (restoring) {
        setCarouselOn(false);
        top.setValue(1);
        idx.setValue(modeRef.current === "list" ? 1 : 0);
        res.setValue(modeRef.current === "grid" ? 1 : 0);
      } else {
        setQ("");
        setIsOpen(false);
        setMode("idle");
        carouselBack();
        open.setValue(0);
        top.setValue(0);
        res.setValue(0);
        idx.setValue(0);
      }

      let anim: Animated.CompositeAnimation;
      if (first) {
        // App launch: the full choreography
        appear.setValue(1);
        [gFade, grow, inner, ctl].forEach((v) => v.setValue(0));
        mid.setValue(1);
        anim = Animated.sequence([
          Animated.timing(gFade, {
            toValue: 1,
            duration: 700,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.delay(120),
          Animated.parallel([
            Animated.timing(mid, {
              toValue: 0,
              duration: 850,
              easing: inOut,
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.delay(550),
              Animated.timing(grow, {
                toValue: 1,
                duration: 750,
                easing: motion.ease,
                useNativeDriver: true,
              }),
            ]),
          ]),
          Animated.delay(60),
          // icon + text only appear once the border has finished growing
          Animated.timing(inner, {
            toValue: 1,
            duration: 450,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          // the badges and icons jump up into place one by one (see topPop.ts)
          Animated.timing(ctl, {
            toValue: 1,
            duration: popTiming(popN.current).totalMs,
            useNativeDriver: true,
          }),
        ]);
      } else {
        // Coming back from another page: everything is in place, it just fades in
        [gFade, grow, inner, ctl].forEach((v) => v.setValue(1));
        mid.setValue(0);
        appear.setValue(0);
        anim = Animated.timing(appear, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        });
      }
      // the carousel waits for the search bar to settle
      anim.start(({ finished }) => finished && setIntroSettled(true));

      // Greeting swaps every 5 seconds while Home is showing
      const id = setInterval(() => {
        Animated.timing(fade, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (!finished) return;
          setPhrase(pickOther);
          Animated.timing(fade, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }).start();
        });
      }, 5000);

      // Android back: grid → list → idle, and closes the areas panel
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (modeRef.current !== "idle") {
          goBack();
          return true;
        }
        if (isOpenRef.current) {
          toggleRef.current();
          return true;
        }
        return false;
      });

      // back in the app after a while (maybe a new day): check which events are on today
      const app = AppState.addEventListener("change", (s) => {
        if (s === "active") setDay(dateKey(new Date()));
      });

      // keyboard closed with nothing typed: back to idle
      const kb = Keyboard.addListener("keyboardDidHide", () => {
        if (modeRef.current === "list" && !qRef.current.trim()) toIdle();
      });

      return () => {
        anim.stop();
        clearInterval(id);
        sub.remove();
        kb.remove();
        app.remove();
        setIntroSettled(false);
      };
    }, [
      gFade,
      mid,
      grow,
      inner,
      ctl,
      appear,
      exit,
      open,
      fade,
      top,
      res,
      idx,
      goBack,
      toIdle,
      setQ,
      setIsOpen,
      setMode,
      carouselBack,
    ]),
  );

  // Out animation, then go (cards, gear, results)
  const leave = (go: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    Animated.timing(exit, {
      toValue: 1,
      duration: 650,
      easing: inOut,
      useNativeDriver: true,
    }).start(() => go());
  };

  // Typing: the first character raises the bar and shows the live index
  const onChangeText = (v: string) => {
    setQ(v);
    if (modeRef.current === "idle" && v.trim()) toList();
  };

  // Enter: the full results grid
  const submit = () => {
    if (!q.trim() || modeRef.current === "grid") return;
    toGrid();
  };

  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;

  // Matches place name, type (e.g. "resort") or area name
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const areaName = (id: string) => townName(towns, id);
    return places.filter((p) =>
      `${p.name} ${p.category} ${areaName(p.areaId)}`.toLowerCase().includes(s),
    );
  }, [q, places, towns]);

  // ---- positions ----
  // the greeting and search bar sit near the top, with some room under the badges and icons row
  const greetTop = insets.top + 16 + 28 + 44;
  const dy = height * 0.5 - (greetTop + GREET_H / 2); // resting place → screen middle
  const greetDy = insets.top + 29 - (greetTop + GREET_H / 2); // resting place → top row
  const searchDy = insets.top + 68 - (greetTop + GREET_H + 20); // resting place → under the greeting at the top
  const resultsTop = insets.top + 68 + 50 + 16;

  const outFade = exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const exitUp = exit.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -28],
  });
  const midY = mid.interpolate({ inputRange: [0, 1], outputRange: [0, dy] });
  const greetUp = top.interpolate({
    inputRange: [0, 1],
    outputRange: [0, greetDy],
  });
  const searchUp = top.interpolate({
    inputRange: [0, 1],
    outputRange: [0, searchDy],
  });
  const greetScale = top.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.82],
  });
  const idleOnly = top.interpolate({
    inputRange: [0, 0.6],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

  // Every element's opacity = its own intro value × out animation × the return fade-in
  const shown = Animated.multiply(outFade, appear);
  const greetOpacity = Animated.multiply(Animated.multiply(gFade, fade), shown);
  const frameOpacity = Animated.multiply(
    grow.interpolate({
      inputRange: [0, 0.25],
      outputRange: [0, 1],
      extrapolate: "clamp",
    }),
    shown,
  );
  const frameScale = Animated.multiply(
    grow,
    exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }),
  );
  const contentOpacity = Animated.multiply(inner, shown);
  const ctlOpacity = Animated.multiply(ctl, shown);
  const buttonOpacity = Animated.multiply(ctlOpacity, idleOnly);
  const backOpacity = Animated.multiply(top, shown);
  const resultsOpacity = Animated.multiply(res, outFade);
  const indexOpacity = Animated.multiply(idx, outFade);
  const searching = mode !== "idle";
  const showGrid = useLinger(mode === "grid", 300);
  const showList = useLinger(mode === "list", 350);
  const carouselVisible = introSettled && carouselOn;
  // the carousel's label fades in alongside it, and leaves as quickly as the banner does
  useEffect(() => {
    const a = Animated.timing(placesLabel, {
      toValue: carouselVisible ? 1 : 0,
      duration: carouselVisible ? EVENTS.inMs : EVENTS.outMs,
      easing: motion.ease,
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [carouselVisible, placesLabel]);
  useEffect(() => {
    if (carouselVisible) carouselGone.current = false; // on screen (or entering) again
  }, [carouselVisible]);
  const barBottom = greetTop + GREET_H + 20 + 50;
  const handleTop = height - insets.bottom - 28 - 56;
  // the carousel sits low, just above the areas handle, with its label on top
  const labelH = EVENTS.headingH;
  const carouselTop = Math.max(barBottom + GAP + labelH, handleTop - 24 - CAROUSEL.cardH);
  const carouselLabelTop = carouselTop - labelH;
  // the events banner (its label and card) is centred between the search bar and the carousel's
  // label; it grows into the room it has (up to its tallest) and keeps at least GAP above and
  // below. On a short screen it's left out
  const room = carouselLabelTop - barBottom;
  const eventsH = Math.min(EVENTS.cardH, room - 2 * GAP - labelH);
  const eventsTop = barBottom + (room - labelH - eventsH) / 2;
  const showEvents = today.length > 0 && eventsH >= EVENTS.minH;
  // it shows only while Home is at rest, and enters and leaves on the carousel's own cue
  // (after the intro, after the area cards go, after search closes)
  const eventsVisible = carouselVisible && mode === "idle" && !isOpen;
  const areaName = (id: string) => townName(towns, id);

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {background && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Animated.multiply(
                Animated.multiply(gFade, shown),
                idleOnly,
              ),
            },
          ]}
        >
          <Image
            source={background}
            contentFit="cover"
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: height * 0.55,
              opacity: 0.55,
            }}
          />
          <LinearGradient
            colors={[t.background, `${t.background}00`]}
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: height * 0.55,
            }}
          />
        </Animated.View>
      )}

      {/* Results (fade in below the search bar) */}
      <Animated.View
        pointerEvents={mode === "grid" ? "auto" : "none"}
        style={{
          position: "absolute",
          top: resultsTop,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: resultsOpacity,
        }}
      >
        {showGrid && (
          <FlatList
            data={results}
            numColumns={2}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            columnWrapperStyle={{ gap: 12 }}
            contentContainerStyle={{
              paddingHorizontal: PAD,
              paddingBottom: insets.bottom + 24,
              gap: 12,
            }}
            ListHeaderComponent={
              q.trim() ? (
                <Text
                  style={[
                    type.label,
                    { color: t.textTertiary, marginBottom: 4 },
                  ]}
                >
                  {results.length} {results.length === 1 ? "result" : "results"}
                </Text>
              ) : undefined
            }
            ListEmptyComponent={
              <Text style={[type.body, { color: t.textSecondary }]}>
                {q.trim()
                  ? `Nothing matches “${q.trim()}”. Try a place, an area, or a type like “resort”.`
                  : "Type a place, an area, or a type like “resort”."}
              </Text>
            }
            renderItem={({ item }) => (
              <Card
                style={{ flex: 1, aspectRatio: 1.29, borderRadius: 0 }}
                title={item.name}
                image={item.images[0]}
                onPress={() => leave(() => router.push(`/place/${item.id}`))}
              />
            )}
          />
        )}
      </Animated.View>

      {/* Live search index (list mode) */}
      <Animated.View
        testID="search-index-wrap"
        pointerEvents={mode === "list" ? "auto" : "none"}
        style={{
          position: "absolute",
          top: resultsTop,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: indexOpacity,
        }}
      >
        {showList && (
          <SearchIndex
            q={q}
            onPickArea={(id) => leave(() => router.push(`/area/${id}`))}
            onPickPlace={(id) => leave(() => router.push(`/place/${id}`))}
            onPickEvent={(id) => leave(() => router.push(`/event/${id}`))}
          />
        )}
      </Animated.View>

      {/* Back arrow: only while searching */}
      <Animated.View
        pointerEvents={searching ? "auto" : "none"}
        style={{
          position: "absolute",
          top: insets.top + 16,
          left: PAD,
          opacity: backOpacity,
        }}
      >
        <Pressable onPress={goBack} hitSlop={12} accessibilityLabel="Back">
          <Feather name="arrow-left" size={26} color={t.text} />
        </Pressable>
      </Animated.View>

      {/* The towns E-Laag covers, as badges in the top-left corner (display only). They fade in
          with the icons, and step aside while searching, when the back arrow takes this corner. */}
      <Animated.View
        testID="badges-wrap"
        pointerEvents="none"
        importantForAccessibility={searching ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={searching}
        style={{
          position: "absolute",
          top: insets.top + 16,
          left: PAD,
          // each badge brings its own launch fade (the pop), so the row only follows Home's fades
          opacity: Animated.multiply(shown, idleOnly),
        }}
      >
        <Badges areas={badgeRow} pop={(i) => popStyle(ctl, i, popCount)} />
      </Animated.View>

      <Animated.View
        testID="icons-wrap"
        style={{
          position: "absolute",
          top: insets.top + 16,
          right: PAD,
          opacity: shown,
          flexDirection: "row",
          alignItems: "center",
          gap: 20,
        }}
      >
        {/* The update icon: only there when an update is waiting, downloading or just done.
            It isn't part of the launch jump; it pops in by itself once the row has landed.
            Hidden in results mode, like Report to Dev. */}
        <Animated.View pointerEvents={searching ? "none" : "box-none"} style={{ opacity: idleOnly }}>
          <UpdateIcon ready={introSettled} />
        </Animated.View>
        {/* Report to Dev: hidden in results mode, where the back arrow takes the left side */}
        <Animated.View testID={`top-pop-${popCount - 2}`} style={popStyle(ctl, popCount - 2, popCount)}>
          <Animated.View
            pointerEvents={searching ? "none" : "auto"}
            style={{ opacity: idleOnly }}
          >
            <Pressable
              onPress={() => leave(() => router.push("/report"))}
              hitSlop={12}
              accessibilityLabel="Report to Dev"
            >
              <MaterialIcons name="support-agent" size={28} color={t.text} />
            </Pressable>
            {/* The green "Dev is online" dot and balloon, after the top row has landed */}
            <DevOnlineBadge ready={introSettled} />
          </Animated.View>
        </Animated.View>
        <Animated.View testID={`top-pop-${popCount - 1}`} style={popStyle(ctl, popCount - 1, popCount)}>
          <Pressable
            onPress={() => leave(() => router.push("/settings"))}
            hitSlop={12}
            accessibilityLabel="Settings"
          >
            <Feather name="settings" size={26} color={t.text} />
          </Pressable>
        </Animated.View>
      </Animated.View>

      {/* The events banner: today's, coming up, then any ended ones Dev kept */}
      {showEvents && (
        <View
          testID="events-wrap"
          pointerEvents="box-none"
          style={{ position: "absolute", top: eventsTop, left: PAD, right: PAD }}
        >
          <EventsCard
            events={today}
            areaName={areaName}
            visible={eventsVisible}
            height={eventsH}
            heading="What's on"
            opacity={shown}
            // opens All events, with the event the banner was showing at the top
            onPick={(e) => leave(() => router.push(`/events?first=${encodeURIComponent(e.id)}`))}
          />
        </View>
      )}

      {/* Greeting */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: greetTop,
          left: 0,
          right: 0,
          alignItems: "center",
          paddingHorizontal: 64,
          opacity: greetOpacity,
          transform: [
            { translateY: midY },
            { translateY: exitUp },
            { translateY: greetUp },
            { scale: greetScale },
          ],
        }}
      >
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: 38,
            lineHeight: GREET_H,
            letterSpacing: -1.2,
            color: t.text,
            textAlign: "center",
          }}
        >
          {phrase}
        </Text>
      </Animated.View>

      {/* Search: border grows first, then the icon and text fade in */}
      <Animated.View
        testID="home-search"
        style={{
          position: "absolute",
          top: greetTop + GREET_H + 20,
          left: 0,
          right: 0,
          paddingHorizontal: PAD,
          transform: [
            { translateY: exitUp },
            { translateY: searchUp },
          ],
        }}
      >
        <View style={{ height: 50 }}>
          <Animated.View
            pointerEvents="none"
            style={{
              ...StyleSheet.absoluteFill,
              borderWidth: 1,
              borderColor: t.text,
              borderRadius: radius.md,
              opacity: frameOpacity,
              transform: [{ scaleX: frameScale }],
            }}
          />
          <Animated.View style={{ flex: 1, opacity: contentOpacity }}>
            <SearchField bare value={q} onChangeText={onChangeText} onSubmit={submit} />
          </Animated.View>
        </View>
      </Animated.View>

      {/* Place photo carousel: enters after the search bar settles, leaves for areas or search */}
      {/* A small label over the carousel, so the page reads as sections */}
      <Animated.Text
        testID="carousel-label"
        pointerEvents="none"
        numberOfLines={1}
        style={[
          type.label,
          {
            position: "absolute",
            top: carouselLabelTop,
            left: PAD,
            color: t.textSecondary,
            opacity: Animated.multiply(placesLabel, shown),
          },
        ]}
      >
        Places to see
      </Animated.Text>
      <View testID="carousel-wrap" style={{ position: "absolute", top: carouselTop, left: 0, right: 0 }}>
        <Carousel
          items={carouselOrder}
          visible={carouselVisible}
          onExited={onCarouselExited}
          opacity={shown}
          onPick={(id) => leave(() => router.push(`/place/${id}`))}
        />
      </View>

      {/* Area cards (square corners): rise in, and drift up and out when leaving. The owner can
          show any number of towns, so the cards scroll, stopping above the Show Areas handle. */}
      <View
        testID="areas-panel"
        pointerEvents={isOpen ? "auto" : "none"}
        style={{
          position: "absolute",
          top: barBottom + 24, // just below the search bar, which stays at the top
          left: PAD,
          right: PAD,
          bottom: insets.bottom + AREAS_HANDLE_SPACE,
        }}
      >
        <ScrollView testID="areas-scroll" contentContainerStyle={{ gap: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        {areas.length === 0 ? (
          <Animated.Text testID="areas-empty" style={[type.body, { color: t.textSecondary, opacity: open }]}>
            No towns yet.
          </Animated.Text>
        ) : null}
        {areas.map((a, i) => {
          // Each card starts a little after the one above: 0.12 apart as tuned for a few towns,
          // closer together for many, so the last card still finishes fading in.
          const step = areas.length > 1 ? Math.min(0.12, 0.45 / (areas.length - 1)) : 0.12;
          const p = open.interpolate({
            inputRange: [i * step, i * step + 0.55],
            outputRange: [0, 1],
            extrapolate: "clamp",
          });
          const outStep = areas.length > 1 ? Math.min(0.12, 0.4 / (areas.length - 1)) : 0.12;
          const out = exit.interpolate({
            inputRange: [i * outStep, i * outStep + 0.6],
            outputRange: [0, 1],
            extrapolate: "clamp",
          });
          return (
            <Animated.View
              key={a.id}
              testID={`area-${a.id}`}
              style={{
                opacity: Animated.multiply(
                  p,
                  out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                ),
                transform: [
                  {
                    translateY: p.interpolate({
                      inputRange: [0, 1],
                      outputRange: [40, 0],
                    }),
                  },
                  {
                    translateY: out.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -30],
                    }),
                  },
                ],
              }}
            >
              <Card
                large
                title={a.name}
                image={a.image}
                style={{ height: height * 0.16, borderRadius: 0 }}
                onPress={() => leave(() => router.push(`/area/${a.id}`))}
              />
            </Animated.View>
          );
        })}
        </ScrollView>
      </View>

      {/* Swipe up (or tap) for the areas; the arrow bobs while closed */}
      <View style={{ position: "absolute", bottom: insets.bottom + 28, alignSelf: "center" }}>
        <AreasHandle open={isOpen} enabled={!searching} active={introSettled} opacity={buttonOpacity} onToggle={toggle} />
      </View>
    </View>
  );
}
