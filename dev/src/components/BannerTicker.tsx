import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import type { Event } from "../../../shared/events";
import { homeEvents } from "../../../shared/eventTime";
import { motion, radius, spacing, type, useTheme } from "../theme";

/** Tunables for the "On E-Laag now" card (tune on the device). */
export const BANNER_TICKER = {
  intervalMs: 7000, // the same pace as E-Laag's Home banner
  width: 150,
  rowH: 38, // the window one event's title and town show in
  outMs: 300, // the old event sliding away downward
  bounciness: 10, // how much the new one bounces as it lands
} as const;

/**
 * The little card at the top right of the Events page: what E-Laag's Home banner is showing right
 * now, one event at a time (title and town), in the banner's own order and at its pace. Each new
 * one drops in from above and lands with a small bounce while the old one slides away below. It
 * uses the same rule as the phones (shared/eventTime.ts), so it can't disagree with them.
 */
export function BannerTicker({ events, nameOf, paused = false }: {
  events: Event[];
  nameOf(areaId: string): string;
  /** Holds still while true (the owner is dragging the list). */
  paused?: boolean;
}) {
  const t = useTheme();
  const list = useMemo(() => homeEvents(events, new Date(Date.now())), [events]);
  const [at, setAt] = useState(0);
  const atNow = useRef(0); // the same as `at`, for the timer to read
  const [leaving, setLeaving] = useState<Event | null>(null);
  const enter = useRef(new Animated.Value(0)).current; // 0 in place, -1 above the window
  const exit = useRef(new Animated.Value(0)).current; // 0 in place, 1 below the window
  const current = list.length ? list[at % list.length] : null;

  // The next event every 7 s, while there's more than one and the card isn't paused.
  useEffect(() => {
    if (paused || list.length < 2) return;
    const timer = setInterval(() => {
      const i = atNow.current % list.length;
      const next = (i + 1) % list.length;
      atNow.current = next;
      // Set the starting places before the new event draws, so it never shows a frame early.
      enter.setValue(-1);
      exit.setValue(0);
      setLeaving(list[i]);
      setAt(next);
    }, BANNER_TICKER.intervalMs);
    return () => clearInterval(timer);
  }, [paused, list, enter, exit]);

  // Each change: the old one slides away downward, the new one drops in and bounces into place.
  useEffect(() => {
    if (!leaving) return;
    Animated.spring(enter, { toValue: 0, bounciness: BANNER_TICKER.bounciness, speed: 10, useNativeDriver: true }).start();
    Animated.timing(exit, { toValue: 1, duration: BANNER_TICKER.outMs, easing: motion.ease, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setLeaving(null);
    });
  }, [leaving, enter, exit]);

  const row = (e: Event, ids: boolean) => (
    <>
      <Text testID={ids ? "banner-ticker-title" : undefined} numberOfLines={1} style={[type.sectionTitle, { fontSize: 14, lineHeight: 18, color: t.text }]}>
        {e.title}
      </Text>
      <Text testID={ids ? "banner-ticker-town" : undefined} numberOfLines={1} style={[type.bodySmall, { fontSize: 12, lineHeight: 16, color: t.textSecondary }]}>
        {nameOf(e.areaId)}
      </Text>
    </>
  );
  const H = BANNER_TICKER.rowH;

  return (
    <Pressable
      testID="banner-ticker"
      accessibilityRole="button"
      accessibilityLabel={current ? `On E-Laag now: ${current.title}, ${nameOf(current.areaId)}` : "Nothing on E-Laag's banner"}
      disabled={!current}
      onPress={() => current && router.push(`/event/${current.id}`)}
      style={({ pressed }) => ({
        width: BANNER_TICKER.width,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        backgroundColor: t.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[type.label, { fontSize: 8, letterSpacing: 1, color: t.accent }]}>ON E-LAAG NOW</Text>
        <Text testID="banner-ticker-count" style={[type.label, { fontSize: 9, letterSpacing: 0, color: t.textSecondary }]}>
          {list.length}
        </Text>
      </View>
      <View style={{ height: H, marginTop: spacing.xs, overflow: "hidden", justifyContent: "center" }}>
        {current ? (
          <>
            {leaving ? (
              <Animated.View
                testID="banner-ticker-leaving"
                style={[StyleSheet.absoluteFill, { justifyContent: "center", opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: Animated.multiply(exit, H) }] }]}
              >
                {row(leaving, false)}
              </Animated.View>
            ) : null}
            <Animated.View style={{ transform: [{ translateY: Animated.multiply(enter, H) }] }}>{row(current, true)}</Animated.View>
          </>
        ) : (
          <Text style={[type.bodySmall, { fontSize: 12, color: t.textSecondary }]}>Nothing on the banner</Text>
        )}
      </View>
    </Pressable>
  );
}
