import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { motion, radius, type, useTheme } from "../../theme/brand";
import { useUpdates } from "../../data/updates";
import type { IconState } from "../../data/updatesLogic";

// Tunables for the update icon beside Report to Dev.
export const UPDATE_ICON = {
  size: 26,
  disc: 36, // the red circle behind the white arrow while it glows
  enterMs: 450, // popping in, with a little overshoot
  shakePx: 4,
  nudgeMs: 50, // one half-nudge of the shake (8 of them ≈ 400 ms)
  glowMs: 900, // red → white, then white → red
  dropMs: 600, // the downloading arrow's drop, then back
  exitMs: 300,
  bubbleMs: 4000, // the % bubble closes this long after its last change
  bubbleWidth: 320, // room for the tracked label; the bubble itself shrinks to fit its text
} as const;

const timing = (v: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(v, { toValue, duration, easing: motion.ease, useNativeDriver: true });

/**
 * Home's update icon. It shows only when there's something to say: an update waiting (red,
 * popping in and shaking, then glowing red and white), one downloading (a dropping arrow; tap
 * for the % bubble) or one just finished (a check). It waits for Home's top row to land
 * (`ready`) before popping in, so the launch choreography stays as it was.
 */
export function UpdateIcon({ ready }: { ready: boolean }) {
  const t = useTheme();
  const { icon, progress, tapIcon } = useUpdates();
  // What's drawn: the last state that wasn't hidden, kept while the icon fades away.
  const [shown, setShown] = useState<Exclude<IconState, "hidden"> | null>(icon === "hidden" ? null : icon);
  const [entered, setEntered] = useState(false);
  const [bubble, setBubble] = useState(false);

  const enter = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const drop = useRef(new Animated.Value(0)).current;

  // Follow the Updates layer; going hidden fades out first.
  useEffect(() => {
    if (icon !== "hidden") {
      out.setValue(1);
      setShown(icon);
      return;
    }
    const a = timing(out, 0, UPDATE_ICON.exitMs);
    a.start(({ finished }) => {
      if (!finished) return;
      setShown(null);
      setEntered(false);
      enter.setValue(0);
    });
    return () => a.stop();
  }, [icon, out, enter]);

  // Pop in once there's something to show and Home's top row has landed.
  const visible = shown !== null;
  useEffect(() => {
    if (!visible || !ready || entered) return;
    enter.setValue(0);
    const a = timing(enter, 1, UPDATE_ICON.enterMs);
    a.start(({ finished }) => finished && setEntered(true));
    return () => a.stop();
  }, [visible, ready, entered, enter]);

  // Each state's own motion, after the entrance.
  useEffect(() => {
    glow.setValue(0);
    drop.setValue(0);
    shake.setValue(0);
    if (!entered) return;
    let a: Animated.CompositeAnimation | null = null;
    if (shown === "available") {
      const n = UPDATE_ICON.nudgeMs;
      a = Animated.sequence([
        ...[1, -1, 1, -1, 1, -1, 1, 0].map((to) => timing(shake, to, n)),
        Animated.loop(Animated.sequence([timing(glow, 1, UPDATE_ICON.glowMs), timing(glow, 0, UPDATE_ICON.glowMs)])),
      ]);
    } else if (shown === "downloading") {
      a = Animated.loop(Animated.sequence([timing(drop, 1, UPDATE_ICON.dropMs), timing(drop, 0, UPDATE_ICON.dropMs)]));
    }
    a?.start();
    return () => a?.stop();
  }, [shown, entered, glow, drop, shake]);

  // The % bubble only belongs to a download; it closes a while after its last change.
  useEffect(() => {
    if (shown !== "downloading") setBubble(false);
  }, [shown]);
  const pct = Math.round(progress * 100);
  useEffect(() => {
    if (!bubble) return;
    const id = setTimeout(() => setBubble(false), UPDATE_ICON.bubbleMs);
    return () => clearTimeout(id);
  }, [bubble, pct]);

  if (!shown) return null;

  const waiting = shown === "available" || shown === "availableCalm";
  const label =
    shown === "downloading"
      ? `Downloading updates, ${pct} percent`
      : shown === "done"
        ? "Updates downloaded"
        : "Update available, tap to download";
  const onPress = () => {
    if (waiting) void tapIcon();
    else if (shown === "downloading") setBubble((b) => !b);
  };
  const { size, disc } = UPDATE_ICON;

  return (
    <Animated.View
      testID="update-icon"
      style={{
        opacity: out,
        transform: [{ scale: enter.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1.15, 1] }) }],
      }}
    >
      <Pressable testID="update-icon-button" onPress={onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={label}>
        <Animated.View
          style={{
            width: size,
            height: size,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-UPDATE_ICON.shakePx, UPDATE_ICON.shakePx] }) }],
          }}
        >
          {waiting && (
            <>
              <Feather name="download" size={size} color={t.accent} />
              {/* The "white" half of the glow: a white arrow on a red disc, so it shows in light mode too */}
              <Animated.View
                testID="update-glow"
                style={{
                  position: "absolute",
                  width: disc,
                  height: disc,
                  borderRadius: disc / 2,
                  backgroundColor: t.accent,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: glow,
                }}
              >
                <Feather name="download" size={size - 6} color={t.onAccent} />
              </Animated.View>
            </>
          )}
          {shown === "downloading" && (
            <Animated.View
              style={{
                opacity: drop.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }),
                transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }],
              }}
            >
              <Feather name="download" size={size} color={t.text} />
            </Animated.View>
          )}
          {shown === "done" && (
            <View testID="update-done">
              <Feather name="check" size={size} color={t.text} />
            </View>
          )}
        </Animated.View>
      </Pressable>
      {bubble && (
        // A speech bubble hanging below the icon, pointing up at it. It floats over Home and
        // never moves anything.
        // It gets its own width: left to itself it would shrink to the icon's and cut the text.
        <View
          testID="update-bubble"
          pointerEvents="none"
          style={{ position: "absolute", top: size + 14, right: -10, width: UPDATE_ICON.bubbleWidth, alignItems: "flex-end", zIndex: 10, elevation: 6 }}
        >
          <View
            style={{
              width: 10,
              height: 10,
              marginRight: 18,
              marginBottom: -5,
              backgroundColor: t.surface,
              borderColor: t.border,
              borderLeftWidth: 1,
              borderTopWidth: 1,
              transform: [{ rotate: "45deg" }],
            }}
          />
          <View
            style={{
              backgroundColor: t.surface,
              borderColor: t.border,
              borderWidth: 1,
              borderRadius: radius.md,
              paddingVertical: 8,
              paddingHorizontal: 12,
            }}
          >
            <Text numberOfLines={1} style={[type.label, { color: t.text }]}>
              {`DOWNLOADING UPDATES · ${pct}%`}
            </Text>
          </View>
        </View>
      )}
    </Animated.View>
  );
}
