import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { motion, radius, type, useTheme } from "../../theme/brand";
import { useDevOnline } from "../../data/presence";

// Tunables for the "Dev is online" dot and balloon on the Report to Dev icon.
export const DEV_BADGE = {
  dot: 10,
  ring: 2, // the cut-out ring around the dot, in the page's colour
  balloonMs: 3000, // how long the balloon stays before it fades
  fadeMs: 250,
  iconSize: 28, // the headset icon it sits on
} as const;

const timing = (v: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(v, { toValue, duration, easing: motion.ease, useNativeDriver: true });

/**
 * The little green dot on Home's Report to Dev icon while the owner is online (Messenger-style),
 * and a "Dev is online!" balloon that pops out of the icon: once after Home's intro, again each
 * time Dev comes online while Home is open, and whenever the dot is tapped. It waits for Home's
 * top row to land (`ready`), so the launch choreography stays as it was. Offline or unknown,
 * it shows nothing.
 */
export function DevOnlineBadge({ ready }: { ready: boolean }) {
  const t = useTheme();
  const online = useDevOnline() === true;
  const showing = ready && online;
  const [balloon, setBalloon] = useState(false);
  const [pops, setPops] = useState(0); // each pop shows the balloon once more
  const wasShowing = useRef(false);
  const dotIn = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  // Coming online (or Home's intro landing while online) pops the dot and the balloon; another
  // check that still says online does nothing.
  useEffect(() => {
    if (showing && !wasShowing.current) {
      dotIn.setValue(0);
      Animated.spring(dotIn, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }).start();
      setPops((n) => n + 1);
    }
    if (!showing) setBalloon(false);
    wasShowing.current = showing;
  }, [showing, dotIn]);

  // One pop: fade in, stay a while, fade out.
  useEffect(() => {
    if (pops === 0) return;
    setBalloon(true);
    fade.setValue(0);
    let out: Animated.CompositeAnimation | undefined;
    const fadeIn = timing(fade, 1, DEV_BADGE.fadeMs);
    fadeIn.start();
    const hold = setTimeout(() => {
      out = timing(fade, 0, DEV_BADGE.fadeMs);
      out.start(({ finished }) => {
        if (finished) setBalloon(false);
      });
    }, DEV_BADGE.fadeMs + DEV_BADGE.balloonMs);
    return () => {
      clearTimeout(hold);
      fadeIn.stop();
      out?.stop();
    };
  }, [pops, fade]);

  if (!showing) return null;

  const lift = fade.interpolate({ inputRange: [0, 1], outputRange: [4, 0] });
  const size = DEV_BADGE.dot + DEV_BADGE.ring * 2;

  return (
    <>
      <Animated.View
        style={{ position: "absolute", right: -DEV_BADGE.ring, bottom: -DEV_BADGE.ring, transform: [{ scale: dotIn }] }}
      >
        <Pressable
          testID="dev-online-dot"
          accessibilityLabel="Dev is online"
          hitSlop={6}
          onPress={() => setPops((n) => n + 1)}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: t.online,
            borderWidth: DEV_BADGE.ring,
            borderColor: t.background,
          }}
        />
      </Animated.View>
      {balloon && (
        // A speech balloon hanging below the icon, pointing up at it. It floats over Home and
        // never moves anything.
        <Animated.View
          testID="dev-online-balloon"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: DEV_BADGE.iconSize + 10,
            right: -10,
            width: 200,
            alignItems: "flex-end",
            zIndex: 10,
            elevation: 6,
            opacity: fade,
            transform: [{ translateY: lift }],
          }}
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
              paddingVertical: 7,
              paddingHorizontal: 12,
            }}
          >
            <Text numberOfLines={1} style={[type.body, { fontSize: 13, color: t.text }]}>
              Dev is online!
            </Text>
          </View>
        </Animated.View>
      )}
    </>
  );
}
