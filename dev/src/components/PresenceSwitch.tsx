import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, ToastAndroid, View } from "react-native";
import { motion, type, useTheme } from "../theme";
import { useSession } from "../session";
import { ApiError } from "../api";

const TRACK_W = 128;
const TRACK_H = 30;
const PAD = 3;
const THUMB_W = (TRACK_W - PAD * 2) / 2;
const DOT = 6;
const BREATHE_MS = 1000; // one half of the online dot's slow breath

const timing = (v: Animated.Value, toValue: number, duration = motion.base) =>
  Animated.timing(v, { toValue, duration, easing: motion.ease, useNativeDriver: true });

// One side's word, twice: white on the tinted track, and tinted on the thumb when it's chosen.
// The two cross-fade as the thumb slides under them.
function Side({ word, chosen, tint, dot }: { word: string; chosen: Animated.AnimatedInterpolation<number> | Animated.Value; tint: string; dot?: Animated.AnimatedInterpolation<number> | Animated.Value }) {
  const off = (chosen as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const label = [type.label, { fontSize: 9, letterSpacing: 1.2 }];
  return (
    <View style={{ width: THUMB_W, height: "100%", alignItems: "center", justifyContent: "center" }}>
      <Animated.Text style={[label, { color: "#FFFFFF", opacity: off }]}>{word}</Animated.Text>
      <Animated.View style={[StyleSheet.absoluteFill, { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, opacity: chosen }]}>
        {dot ? <Animated.View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: tint, opacity: dot }} /> : null}
        <Text style={[label, { color: tint }]}>{word}</Text>
      </Animated.View>
    </View>
  );
}

// Says what actually stopped a flip from saving, in a few words.
function whyItFailed(e: unknown): string {
  if (e instanceof ApiError) {
    switch (e.kind) {
      case "offline":
        return "No connection. Try again.";
      case "not_found":
        return "The backend doesn't have the switch yet (not deployed).";
      case "unauthorized":
        return "Your sign-in expired. Sign in again.";
      case "rate_limited":
        return "Too many tries. Wait a moment.";
      default:
        return "The backend had a problem. Try again.";
    }
  }
  return `Something went wrong: ${e instanceof Error ? e.message : String(e)}`;
}

/**
 * The Online/Offline switch on Home's top bar, beside the day/night switch. Both words sit inside
 * the pill; a light thumb slides under the chosen one while the track turns Carmine (offline) or
 * a matte green (online). Online, a little dot on the thumb breathes slowly. A flip saves straight
 * away and slides back if it can't; until the saved state is known, the switch stays dimmed.
 */
export function PresenceSwitch() {
  const t = useTheme();
  const { api } = useSession();
  const [online, setOnline] = useState(false);
  const [known, setKnown] = useState(false);
  const saving = useRef(false);
  const alive = useRef(true);
  const pos = useRef(new Animated.Value(0)).current; // 0 offline, 1 online
  const breath = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    alive.current = true;
    api.getPresence().then(
      (v) => {
        if (!alive.current) return;
        setOnline(v);
        pos.setValue(v ? 1 : 0);
        setKnown(true);
      },
      () => {
        // Can't tell right now: stay dimmed rather than guess.
      },
    );
    return () => {
      alive.current = false;
    };
  }, [api, pos]);

  useEffect(() => {
    timing(pos, online ? 1 : 0).start();
  }, [online, pos]);

  // The slow breath, only while online.
  useEffect(() => {
    if (!online) return;
    const loop = Animated.loop(Animated.sequence([timing(breath, 0.35, BREATHE_MS), timing(breath, 1, BREATHE_MS)]));
    loop.start();
    return () => {
      loop.stop();
      breath.setValue(1);
    };
  }, [online, breath]);

  const flip = async () => {
    if (!known || saving.current) return;
    saving.current = true;
    const next = !online;
    setOnline(next);
    try {
      await api.setPresence(next);
    } catch (e) {
      if (alive.current) setOnline(!next);
      // Dev only runs on Android, so the reason goes in its own small toast, which fades by itself.
      ToastAndroid.show(whyItFailed(e), ToastAndroid.SHORT);
    } finally {
      saving.current = false;
    }
  };

  const offTint = pos.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const slide = pos.interpolate({ inputRange: [0, 1], outputRange: [0, THUMB_W] });

  return (
    <View style={{ alignItems: "flex-end" }}>
      <Pressable
        testID="presence-switch"
        accessibilityRole="switch"
        accessibilityLabel="Dev online"
        accessibilityState={{ checked: online, disabled: !known }}
        onPress={() => void flip()}
        hitSlop={8}
        style={{ width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, overflow: "hidden", opacity: known ? 1 : 0.45 }}
      >
        {/* The track's two tints, cross-fading. */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: t.accent }]} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.online, opacity: pos }]} />
        {/* The thumb under the chosen word. */}
        <Animated.View
          style={{
            position: "absolute",
            top: PAD,
            left: PAD,
            width: THUMB_W,
            height: TRACK_H - PAD * 2,
            borderRadius: (TRACK_H - PAD * 2) / 2,
            backgroundColor: t.surface,
            transform: [{ translateX: slide }],
          }}
        />
        <View style={{ flexDirection: "row", height: "100%", paddingHorizontal: PAD }}>
          <Side word="OFFLINE" chosen={offTint} tint={t.accentOnSurface} />
          <Side word="ONLINE" chosen={pos} tint={t.online} dot={breath} />
        </View>
      </Pressable>
    </View>
  );
}
