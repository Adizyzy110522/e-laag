import { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, Pressable, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { fonts, motion, useTheme } from "../../theme/brand";

const SWIPE_DY = 40; // px
const SWIPE_VY = 0.5; // px per ms
const BOB_PX = 6;
const BOB_MS = 1400;

/** What a vertical swipe on the handle means, given whether the areas panel is open. */
export function swipeIntent(dy: number, vy: number, open: boolean): "open" | "close" | null {
  if (!open && (dy <= -SWIPE_DY || vy <= -SWIPE_VY)) return "open";
  if (open && (dy >= SWIPE_DY || vy >= SWIPE_VY)) return "close";
  return null;
}

/**
 * The bottom "SHOW AREAS" handle: a minimal chevron that bobs while closed.
 * Swipe up (or tap) opens the areas panel; swipe down (or tap) closes it. The
 * swipe is a trigger: past the threshold, `onToggle` runs the usual animation.
 */
export function AreasHandle({
  open,
  enabled,
  active = true,
  opacity,
  onToggle,
}: {
  open: boolean;
  enabled: boolean;
  /** false while Home isn't showing (another page is on top): no bob */
  active?: boolean;
  opacity: Animated.WithAnimatedValue<number>;
  onToggle: () => void;
}) {
  const t = useTheme();
  const bob = useRef(new Animated.Value(0)).current;
  const flip = useRef(new Animated.Value(open ? 1 : 0)).current;
  const latest = useRef({ open, onToggle });
  latest.current = { open, onToggle };

  // chevron points up when closed, down when open
  useEffect(() => {
    const a = Animated.timing(flip, { toValue: open ? 1 : 0, duration: motion.base, easing: motion.ease, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [open, flip]);

  // gentle bob, only while closed and usable
  useEffect(() => {
    let cancelled = false;
    let loop: Animated.CompositeAnimation | null = null;
    if (open || !enabled || !active) {
      bob.setValue(0);
      return;
    }
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled || reduced) return;
        const half = (toValue: number) =>
          Animated.timing(bob, { toValue, duration: BOB_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
        loop = Animated.loop(Animated.sequence([half(-BOB_PX), half(0)]));
        loop.start();
      });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [open, enabled, active, bob]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          const { open: isOpen, onToggle: toggle } = latest.current;
          const intent = swipeIntent(g.dy, g.vy, isOpen);
          if ((intent === "open" && !isOpen) || (intent === "close" && isOpen)) toggle();
        },
      }),
    [],
  );

  const rotate = flip.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });

  return (
    <Animated.View
      testID="areas-handle"
      pointerEvents={enabled ? "auto" : "none"}
      style={{ alignItems: "center", paddingHorizontal: 48, paddingTop: 12, opacity }}
      {...pan.panHandlers}
    >
      <Pressable
        onPress={onToggle}
        hitSlop={16}
        accessibilityRole="button"
        accessibilityLabel={open ? "Close areas" : "Show areas"}
        style={{ alignItems: "center", gap: 4 }}
      >
        <Animated.View style={{ transform: [{ translateY: bob }, { rotate }] }}>
          <Feather name="chevron-up" size={18} color={t.text} />
        </Animated.View>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, letterSpacing: 0.6, color: t.text }}>
          {open ? "CLOSE AREAS" : "SHOW AREAS"}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
