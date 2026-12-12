import { ReactElement, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  fonts,
  motion,
  palette,
  radius,
  type,
  useTheme,
} from "../../src/theme/brand";
import type { Place } from "../../src/data/mock";
import { usePlaces } from "../../src/data/places";
import { PrimaryButton } from "../../src/components/brand";
import { PlacePhoto } from "../../src/components/PlacePhoto";
import { PlaceMapModal } from "../../src/components/PlaceMapModal";
import { ImageViewer } from "../../src/components/ImageViewer";
import { swipeClaims, swipeTab, type PlaceTab } from "../../src/components/place/swipeTab";
import { breakAfterHyphens } from "../../src/components/place/breakAfterHyphens";
import { preloadMapData } from "../../src/map/preload";
import { warmUpLocation } from "../../src/map/useUserLocation";
import {
  amenityCatalog,
  knownAmenities,
  typeIcon,
  type IconName,
} from "../../src/data/catalog";

// ---- Layout knobs (shares of screen height) ----
const SPACER = 0.2; // photo above the title
const FADE = 0.14; // photo fades into the page here; the title sits in this band
const GAP = 6; // spacing between bento images

type Stops = readonly [string, string, ...string[]];
type Locs = readonly [number, number, ...number[]];

// Eased (smoothstep) alpha ramp: no visible edge where the photo meets the page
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

// Intro animation: fades in and rises, with an optional delay
function Reveal({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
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
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [18, 0],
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

// One bento photo. Tapping it opens the full-screen gallery at this photo.
const Pic = ({
  uri,
  w,
  h,
  index,
  total,
  category,
  onOpen,
}: {
  uri: string;
  w: number;
  h: number;
  index: number;
  total: number;
  category: string;
  onOpen: (index: number) => void;
}) => (
  <Pressable
    testID={`place-photo-${index}`}
    onPress={() => onOpen(index)}
    accessibilityRole="imagebutton"
    accessibilityLabel={`Open photo ${index + 1} of ${total}`}
  >
    <PlacePhoto
      uri={uri}
      category={category}
      transition={250}
      style={{
        width: w,
        height: h,
        borderRadius: radius.sm,
        backgroundColor: palette.inkSurface,
      }}
    />
  </Pressable>
);

// Bento rows: [1 big + 2 stacked] → [2 side by side] → [1 wide]. The big row flips sides each cycle.
function Bento({
  images,
  category,
  width,
  baseDelay,
  onOpen,
}: {
  images: string[];
  category: string;
  width: number;
  baseDelay: number;
  onOpen: (index: number) => void;
}) {
  const rows: ReactElement[] = [];
  // Photo k of the place, sized for its slot in the grid
  const pic = (k: number, w: number, h: number) => (
    <Pic uri={images[k]} w={w} h={h} index={k} total={images.length} category={category} onOpen={onOpen} />
  );
  const order = ["hero", "pair", "wide"] as const;
  const add = (el: ReactElement) =>
    rows.push(
      <Reveal key={`r${rows.length}`} delay={baseDelay + rows.length * 80}>
        {el}
      </Reveal>,
    );
  let i = 0;
  let n = 0;

  while (i < images.length) {
    const left = images.length - i;
    let kind: "hero" | "pair" | "wide" = order[n % 3];
    const flip = Math.floor(n / 3) % 2 === 1;
    n++;
    if (kind === "hero" && left < 3) kind = left === 2 ? "pair" : "wide";
    if (kind === "pair" && left < 2) kind = "wide";

    if (kind === "hero") {
      const bigW = (width - GAP) * 0.62;
      const smallW = width - GAP - bigW;
      const bigH = bigW * 1.1;
      const smallH = (bigH - GAP) / 2;
      add(
        <View style={{ flexDirection: flip ? "row-reverse" : "row", gap: GAP }}>
          {pic(i, bigW, bigH)}
          <View style={{ gap: GAP }}>
            {pic(i + 1, smallW, smallH)}
            {pic(i + 2, smallW, smallH)}
          </View>
        </View>,
      );
      i += 3;
    } else if (kind === "pair") {
      const w = (width - GAP) / 2;
      add(
        <View style={{ flexDirection: "row", gap: GAP }}>
          {pic(i, w, w * 0.9)}
          {pic(i + 1, w, w * 0.9)}
        </View>,
      );
      i += 2;
    } else {
      add(pic(i, width, width * 0.52));
      i += 1;
    }
  }
  return <View style={{ gap: GAP }}>{rows}</View>;
}

const openUrl = (url: string) => Linking.openURL(url).catch(() => {});

// Icon + label on top, the value below
function Section({
  icon,
  label,
  children,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        paddingVertical: 20,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: t.hairline,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <MaterialCommunityIcons
          name={icon}
          size={20}
          color={t.accentOnSurface}
        />
        <Text style={[type.label, { color: t.textTertiary }]}>{label}</Text>
      </View>
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

// Carmine-dash list
function Bullets({ items }: { items: string[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {items.map((text) => (
        <View
          key={text}
          style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}
        >
          <View
            style={{
              width: 14,
              height: 1,
              backgroundColor: t.accent,
              marginTop: 11,
            }}
          />
          <Text style={[type.body, { flex: 1, color: t.text }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

// Tappable row with a filled icon square (phone numbers, Facebook)
function LinkRow({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        padding: 8,
        borderWidth: 1,
        borderColor: pressed ? t.accent : t.border,
        borderRadius: radius.md,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: t.accent,
          borderRadius: radius.sm,
        }}
      >
        <MaterialCommunityIcons name={icon} size={20} color={t.onAccent} />
      </View>
      <Text style={[type.body, { flex: 1, color: t.text }]}>{label}</Text>
      <Feather
        name="arrow-up-right"
        size={18}
        color={t.textTertiary}
        style={{ marginRight: 8 }}
      />
    </Pressable>
  );
}

const WEEK = [
  ["Mon", 1],
  ["Tue", 2],
  ["Wed", 3],
  ["Thu", 4],
  ["Fri", 5],
  ["Sat", 6],
  ["Sun", 0],
] as const;

// The detail sections, in order (Other facilities only when there are any)
function DetailsList({
  place,
  width,
  baseDelay,
}: {
  place: Place;
  width: number;
  baseDelay: number;
}) {
  const t = useTheme();
  const { location: loc, contact } = place;
  const [mapOpen, setMapOpen] = useState(false);
  const tile = (width - 3 * 8) / 4;

  const sections: {
    key: string;
    icon: IconName;
    label: string;
    body: ReactNode;
  }[] = [
    {
      key: "type",
      icon: typeIcon(place.category),
      label: "Type",
      body: (
        <Text
          style={{ fontFamily: fonts.semibold, fontSize: 16, color: t.text }}
        >
          {place.category}
        </Text>
      ),
    },
    {
      key: "location",
      icon: "map-marker-outline",
      label: "Location",
      body: (
        <View>
          <Text style={[type.body, { color: t.text }]}>{loc.address}</Text>
          <Text
            style={[type.bodySmall, { color: t.textSecondary, marginTop: 6 }]}
          >
            {loc.landmark}
          </Text>
          <Pressable
            onPress={() => setMapOpen(true)}
            accessibilityLabel="Open map with directions"
            hitSlop={8}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginTop: 12,
            }}
          >
            <Text
              style={[
                type.bodySmall,
                { fontFamily: fonts.semibold, color: t.accentOnSurface },
              ]}
            >
              {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
            </Text>
            <Feather name="map" size={16} color={t.accentOnSurface} />
          </Pressable>
          <PlaceMapModal
            visible={mapOpen}
            onClose={() => setMapOpen(false)}
            place={place}
          />
        </View>
      ),
    },
    {
      key: "hours",
      icon: "clock-outline",
      label: "Hours",
      body: (
        <View style={{ gap: 8 }}>
          {place.hours.map((h) => (
            <View
              key={h.label}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <Text style={[type.body, { color: t.textSecondary }]}>
                {h.label}
              </Text>
              <Text
                style={[
                  type.body,
                  { color: t.text, fontFamily: fonts.semibold },
                ]}
              >
                {h.time}
              </Text>
            </View>
          ))}
        </View>
      ),
    },
    {
      key: "availability",
      icon: "calendar-month-outline",
      label: "Availability",
      body: (
        <View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {WEEK.map(([name, day]) => {
              const isOpen = place.openDays.includes(day);
              return (
                <View
                  key={name}
                  style={{
                    flex: 1,
                    height: 38,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: radius.sm,
                    backgroundColor: isOpen ? t.accent : "transparent",
                    borderWidth: isOpen ? 0 : 1,
                    borderColor: t.border,
                  }}
                >
                  <Text
                    style={[
                      type.label,
                      {
                        fontSize: 9,
                        letterSpacing: 1,
                        color: isOpen ? t.onAccent : t.textDecor,
                      },
                    ]}
                  >
                    {name}
                  </Text>
                </View>
              );
            })}
          </View>
          {place.availabilityNote ? (
            <Text
              style={[
                type.bodySmall,
                { color: t.textSecondary, marginTop: 10 },
              ]}
            >
              {place.availabilityNote}
            </Text>
          ) : null}
        </View>
      ),
    },
    {
      key: "amenities",
      icon: "star-outline",
      label: "Amenities",
      body: (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {knownAmenities(place.amenities).map((key) => {
            const a = amenityCatalog[key];
            return (
              <View
                key={key}
                style={{
                  width: tile,
                  alignItems: "center",
                  gap: 6,
                  paddingVertical: 10,
                  paddingHorizontal: 4,
                  borderWidth: 1,
                  borderColor: t.border,
                  borderRadius: radius.md,
                }}
              >
                <MaterialCommunityIcons
                  testID={`amenity-icon-${key}`}
                  name={a.icon}
                  size={18}
                  color={t.text}
                />
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: 10.5,
                    lineHeight: 14,
                    letterSpacing: 0.3,
                    textAlign: "center",
                    color: t.textSecondary,
                  }}
                >
                  {breakAfterHyphens(a.label)}
                </Text>
              </View>
            );
          })}
        </View>
      ),
    },
    // Only what the amenity icons can't say (a boat rental, a viewing deck), so it's left
    // out entirely when there's nothing extra.
    ...(place.facilities.length
      ? [
          {
            key: "facilities",
            icon: "home-outline" as IconName,
            label: "Other facilities",
            body: <Bullets items={place.facilities} />,
          },
        ]
      : []),
    {
      key: "fees",
      icon: "currency-php",
      label: "Fees",
      body: (
        <View style={{ gap: 8 }}>
          {place.fees.map((f) => (
            <View
              key={f.label}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <Text style={[type.body, { color: t.textSecondary }]}>
                {f.label}
              </Text>
              <Text
                style={[
                  type.body,
                  { color: t.text, fontFamily: fonts.semibold },
                ]}
              >
                {f.amount}
              </Text>
            </View>
          ))}
        </View>
      ),
    },
    {
      key: "policies",
      icon: "file-document-outline",
      label: "Policies",
      body: <Bullets items={place.policies} />,
    },
    {
      key: "contact",
      icon: "phone-outline",
      label: "Contact",
      body: (
        <View style={{ gap: 8 }}>
          {contact.phones.map((n) => (
            <LinkRow
              key={n}
              icon="phone-outline"
              label={n}
              onPress={() => openUrl(`tel:${n.replace(/\s/g, "")}`)}
            />
          ))}
          {contact.facebook ? (
            <LinkRow
              icon="facebook"
              label="Facebook page"
              onPress={() => openUrl(contact.facebook!)}
            />
          ) : null}
        </View>
      ),
    },
    {
      key: "verified",
      icon: "check-decagram-outline",
      label: "Last verified",
      body: (
        <Text style={[type.body, { color: t.text }]}>{place.verified}</Text>
      ),
    },
  ];

  return (
    <View>
      {sections.map((sec, idx) => (
        <Reveal key={sec.key} delay={baseDelay + idx * 70}>
          <Section icon={sec.icon} label={sec.label}>
            {sec.body}
          </Section>
        </Reveal>
      ))}
    </View>
  );
}

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getPlace } = usePlaces();
  const place = getPlace(id);
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  const [tab, setTab] = useState<"images" | "details">("images");
  const [entered, setEntered] = useState(false); // false during the page intro, true afterwards
  const [viewer, setViewer] = useState<number | null>(null); // photo open in the gallery, if any
  // Swiping sideways on the content switches tabs. The handler is made once, so it reads the
  // current tab and the switch function through refs (kept up to date after each render).
  const tabRef = useRef(tab);
  const pickRef = useRef<(next: PlaceTab) => void>(() => {});
  const swipePan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => swipeClaims(g.dx, g.dy),
        onPanResponderRelease: (_, g) => {
          const next = swipeTab(tabRef.current, g.dx, g.vx);
          if (next !== tabRef.current) pickRef.current(next);
        },
      }),
    [],
  );
  const indicator = useRef(new Animated.Value(0)).current;
  const intro = useRef(new Animated.Value(0)).current;

  // Get the offline map ready before the user taps the location.
  useEffect(() => preloadMapData(), []);
  // Lock on to GPS early (only if already permitted) so the map opens located.
  useEffect(() => warmUpLocation(), []);

  useEffect(() => {
    Animated.timing(intro, {
      toValue: 1,
      duration: 1400,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => setEntered(true), 1400);
    return () => clearTimeout(timer);
  }, [intro]);

  // Hero slideshow: expo-image cross-fades when the source changes
  useEffect(() => {
    if (!place) return;
    const timer = setInterval(
      () => setSlide((i) => (i + 1) % place.images.length),
      5000,
    );
    return () => clearInterval(timer);
  }, [place]);

  const pick = (next: PlaceTab) => {
    setTab(next);
    Animated.timing(indicator, {
      toValue: next === "images" ? 0 : 1,
      duration: motion.fast,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
  };
  useLayoutEffect(() => {
    tabRef.current = tab;
    pickRef.current = pick;
  });

  // The owner removed this place (or the link is old): say so plainly and offer a way back.
  if (!place) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: t.background,
          justifyContent: "center",
          padding: 24,
          gap: 24,
        }}
      >
        <Text style={[type.body, { color: t.text, textAlign: "center" }]}>
          This place is no longer on E-Laag.
        </Text>
        <PrimaryButton
          label="BACK"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      </View>
    );
  }

  const spacerH = height * SPACER;
  const fadeH = height * FADE;
  const headerH = spacerH + fadeH; // fixed cover: photo above the name, fading into the page
  const colW = Math.min(width, 560); // keeps the layout tidy on wide web windows
  const inner = colW - 48;
  const fade = easedFade(t.background);
  const baseDelay = entered ? 40 : 520;

  // Photo: settles from a slight zoom during the page intro
  const scale = intro.interpolate({
    inputRange: [0, 1],
    outputRange: [1.12, 1],
  });


  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {/* Fixed header: the cover photo with the name over its faded bottom, then the tabs.
          Only the tab content below scrolls, so the cover is always in view. */}
      <View style={{ height: headerH }}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { overflow: "hidden", opacity: intro }]}
        >
          <Animated.View
            style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}
          >
            <PlacePhoto
              uri={place.images[slide]}
              category={place.category}
              transition={900}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <LinearGradient
            colors={[
              "rgba(23,23,23,0.55)",
              "rgba(23,23,23,0.28)",
              "rgba(23,23,23,0.08)",
              "rgba(23,23,23,0)",
            ]}
            locations={[0, 0.35, 0.7, 1]}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: headerH * 0.5,
            }}
          />
        </Animated.View>
        <View
          pointerEvents="none"
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: fadeH, justifyContent: "flex-end" }}
        >
          <LinearGradient
            colors={fade.colors}
            locations={fade.locations}
            style={StyleSheet.absoluteFill}
          />
          <Reveal
            delay={260}
            style={{ paddingHorizontal: 24, paddingBottom: 6 }}
          >
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 34,
                letterSpacing: -1.2,
                color: t.text,
              }}
            >
              {place.name}
            </Text>
          </Reveal>
        </View>
      </View>

      {/* Tabs, pinned under the cover */}
      <Reveal
        delay={420}
        style={{ width: colW, alignSelf: "center", paddingHorizontal: 24, backgroundColor: t.background }}
      >
        <View style={{ flexDirection: "row" }}>
          {(["images", "details"] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => pick(k)}
              style={{ flex: 1, paddingVertical: 14, alignItems: "center" }}
            >
              <Text
                style={[
                  type.button,
                  { color: tab === k ? t.text : t.textTertiary },
                ]}
              >
                {k === "images" ? "Images" : "Details"}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ height: 2, backgroundColor: t.hairline }}>
          <Animated.View
            style={{
              width: inner / 2,
              height: 2,
              backgroundColor: t.accent,
              transform: [
                {
                  translateX: indicator.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, inner / 2],
                  }),
                },
              ],
            }}
          />
        </View>
      </Reveal>

      {/* Tab content: the only part that scrolls. Each row animates in, and again on every tab switch.
          The whole area under the tabs takes sideways swipes, padding and margins included. */}
      <View testID="place-swipe-area" style={{ flex: 1 }} {...swipePan.panHandlers}>
      <Animated.ScrollView
        key={tab} // each tab gets its own scroll area, so switching always starts at the top
        testID="place-scroll"
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 40 }}
      >
        <View
          style={{
            width: colW,
            alignSelf: "center",
            paddingHorizontal: 24,
            paddingTop: 20,
          }}
        >
          {tab === "images" ? (
            <Bento
              images={place.images}
              category={place.category}
              width={inner}
              baseDelay={baseDelay}
              onOpen={setViewer}
            />
          ) : (
            <DetailsList place={place} width={inner} baseDelay={baseDelay} />
          )}
        </View>
      </Animated.ScrollView>
      </View>

      {/* Back button stays fixed. The dark chip keeps it visible over the light page. */}
      <Reveal
        delay={150}
        style={{ position: "absolute", top: insets.top + 12, left: 20 }}
      >
        <Pressable
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace(`/area/${place.areaId}`)
          }
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.md,
            backgroundColor: "rgba(23,23,23,0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Feather name="arrow-left" size={22} color={palette.parchment} />
        </Pressable>
      </Reveal>

      {/* Report changes: opens the Report screen already set to "Place update" for this place */}
      <Reveal
        delay={150}
        style={{ position: "absolute", top: insets.top + 12, right: 20 }}
      >
        <Pressable
          onPress={() =>
            router.push({
              pathname: "/report",
              params: { type: "place_update", placeId: place.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Report changes to this place"
          hitSlop={8}
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.md,
            backgroundColor: "rgba(23,23,23,0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialCommunityIcons name="flag-outline" size={20} color={palette.parchment} />
        </Pressable>
      </Reveal>

      {/* Full-screen gallery, opened by tapping a photo */}
      <ImageViewer images={place.images} index={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}
