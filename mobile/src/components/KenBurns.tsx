import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { motion, palette } from "../theme/brand";
import { PlacePhoto } from "./PlacePhoto";

/** Tunables for the slideshow (tune on the device). */
export const KEN_BURNS = {
  zoom: 1.04, // how far each photo pushes in while it's shown (small, so the push is slow)
  fadeMs: 900, // the crossfade between two photos
} as const;

type Slot = "A" | "B";
const other = (s: Slot): Slot => (s === "A" ? "B" : "A");

/**
 * A photo slideshow that feels alive: each photo slowly zooms in a little while it's shown, and
 * the next one crossfades in on top, starting its own zoom. One photo just zooms once; no photos
 * shows the calm icon tile. It only runs while `active`, and new photos start again from the
 * cover.
 *
 * Two fixed slots take turns being "the one showing" and "the one arriving", so a photo never
 * reloads (or flickers) at the moment it takes over.
 */
export function KenBurns({
  images,
  photoMs,
  active,
  loop = true,
  icon,
  category,
  style,
  testID,
}: {
  images: string[];
  /** How long each photo shows before the next starts fading in. */
  photoMs: number;
  active: boolean;
  /** Off: stop on the last photo rather than going back to the cover (the Home banner). */
  loop?: boolean;
  icon?: string;
  category?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const v = useRef({
    A: { scale: new Animated.Value(1), opacity: new Animated.Value(1) },
    B: { scale: new Animated.Value(1), opacity: new Animated.Value(0) },
  }).current;
  const [shown, setShown] = useState<{ A: number | null; B: number | null }>({ A: 0, B: null });
  const [base, setBase] = useState<Slot>("A");
  const zooming = useRef(false); // the showing photo's zoom has started
  const count = images.length;
  const listKey = images.join("|");
  const baseIndex = shown[base] ?? 0;
  const incoming = shown[other(base)];

  // A photo pushes in at a steady pace for as long as it's on screen (its time plus the fade).
  const zoom = (slot: Slot) => {
    v[slot].scale.setValue(1);
    Animated.timing(v[slot].scale, {
      toValue: KEN_BURNS.zoom,
      duration: photoMs + KEN_BURNS.fadeMs,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  };

  // New photos (Dev edits arriving): start again from the cover.
  const firstList = useRef(true);
  useEffect(() => {
    if (firstList.current) {
      firstList.current = false;
      return;
    }
    for (const s of ["A", "B"] as const) {
      v[s].scale.stopAnimation();
      v[s].opacity.stopAnimation();
      v[s].scale.setValue(1);
    }
    v.A.opacity.setValue(1);
    v.B.opacity.setValue(0);
    zooming.current = false;
    setBase("A");
    setShown({ A: 0, B: null });
  }, [listKey, v]);

  // The slideshow: zoom the showing photo, wait, fade the next one in on top, then hand over.
  useEffect(() => {
    if (!active || !count) return;
    if (!zooming.current) {
      zooming.current = true;
      zoom(base);
    }
    if (count < 2) return;
    if (!loop && baseIndex >= count - 1) return; // the last photo stays
    const arriving = other(base);
    let fade: Animated.CompositeAnimation | null = null;
    const id = setTimeout(() => {
      const n = (baseIndex + 1) % count;
      v[arriving].opacity.setValue(0);
      setShown((s) => ({ ...s, [arriving]: n }));
      zoom(arriving);
      fade = Animated.timing(v[arriving].opacity, { toValue: 1, duration: KEN_BURNS.fadeMs, easing: motion.ease, useNativeDriver: true });
      fade.start(({ finished }) => {
        if (!finished) return;
        // The arriving photo is now the one showing (already zooming); the old one leaves.
        v[base].opacity.setValue(0);
        v[base].scale.stopAnimation();
        setBase(arriving);
        setShown((s) => ({ ...s, [base]: null }));
      });
    }, photoMs);
    return () => {
      clearTimeout(id);
      fade?.stop();
    };
    // `zoom` only reads refs and props that are in the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, count, base, baseIndex, photoMs, listKey, loop]);

  // A half-done fade that got stopped (hidden, or new photos) is dropped.
  useEffect(() => {
    if (!active && incoming !== null) setShown((s) => ({ ...s, [other(base)]: null }));
  }, [active, incoming, base]);

  const layer = (slot: Slot, role: "base" | "next") => {
    const i = shown[slot];
    if (i === null) return null;
    return (
      <Animated.View
        key={slot}
        testID={`kb-${role}`}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { opacity: v[slot].opacity, transform: [{ scale: v[slot].scale }] }]}
      >
        <PlacePhoto
          uri={images[i] ?? ""}
          icon={icon}
          category={category}
          testID={`kb-photo-${role}`}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    );
  };

  return (
    <View testID={testID} pointerEvents="none" style={[{ overflow: "hidden", backgroundColor: palette.inkSurface }, style]}>
      {layer(base, "base")}
      {layer(other(base), "next")}
    </View>
  );
}
