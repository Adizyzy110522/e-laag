import { useEffect, useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { keepPhoto } from "../photos";
import { radius, spacing, type, useTheme } from "../theme";

const DOUBLE_TAP_MS = 300; // two taps on the same photo this close together count as a double-tap

// A place's photos: add from the gallery or the camera. Double-tap a photo to make it the cover
// (the cover is always the first photo). Hold a photo to select it; while any are selected, a tap
// selects or unselects more, and a bar above the grid offers Remove and Cancel.
// Cancelling or saying no to permission does nothing.
// With `max`, the add buttons switch off once that many photos are in.
export function PhotoPicker({ images, onChange, max }: { images: string[]; onChange: (v: string[]) => void; max?: number }) {
  const t = useTheme();
  const busy = useRef(false); // one picker at a time
  const latest = useRef(images); // the photos as they are now, not when the picker opened
  latest.current = images;
  const [problem, setProblem] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const lastTap = useRef<{ i: number; at: number } | null>(null);

  // Whenever the photos change (added, removed, form reset), start the selection afresh so a
  // remove can never hit a photo that moved into a selected spot.
  const listKey = images.join("|");
  useEffect(() => {
    setSelected(new Set());
    lastTap.current = null;
  }, [listKey]);

  const add = async (from: "gallery" | "camera") => {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    try {
      const allowed =
        from === "gallery"
          ? (await ImagePicker.requestMediaLibraryPermissionsAsync()).granted
          : (await ImagePicker.requestCameraPermissionsAsync()).granted;
      if (!allowed) return;
      const options = { mediaTypes: ["images"] as ImagePicker.MediaType[], quality: 0.8 };
      const result = from === "gallery" ? await ImagePicker.launchImageLibraryAsync(options) : await ImagePicker.launchCameraAsync(options);
      if (result.canceled || !result.assets?.length) return;
      const kept = await Promise.all(result.assets.map((a) => keepPhoto(a.uri)));
      const room = max === undefined ? kept.length : Math.max(0, max - latest.current.length);
      onChange([...latest.current, ...kept.slice(0, room)]);
    } catch {
      setProblem("Couldn't add that photo.");
    } finally {
      busy.current = false;
    }
  };

  const full = max !== undefined && images.length >= max;
  const makeCover = (i: number) => onChange([images[i], ...images.filter((_, j) => j !== i)]);
  const selecting = selected.size > 0;
  const toggle = (i: number) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const tap = (i: number) => {
    if (selecting) return toggle(i); // while selecting, every tap is a toggle (never a cover)
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && prev.i === i && now - prev.at <= DOUBLE_TAP_MS) {
      lastTap.current = null;
      if (i > 0) makeCover(i);
    } else {
      lastTap.current = { i, at: now };
    }
  };
  const removeSelected = () => onChange(images.filter((_, j) => !selected.has(j)));
  const hint = !images.length || selecting ? null : images.length > 1 ? "Double-tap for cover · hold to select" : "Hold to select";

  return (
    <View style={{ gap: spacing.md }}>
      {selecting ? (
        <View testID="photos-bar" style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Text testID="photos-count" style={[type.label, { color: t.text, flex: 1 }]}>{`${selected.size} SELECTED`}</Text>
          <Pressable testID="photos-cancel" accessibilityRole="button" onPress={() => setSelected(new Set())} hitSlop={8}>
            <Text style={[type.button, { color: t.text }]}>CANCEL</Text>
          </Pressable>
          <Pressable
            testID="photos-remove"
            accessibilityRole="button"
            onPress={removeSelected}
            style={{ backgroundColor: t.accent, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
          >
            <Text style={[type.button, { color: t.onAccent }]}>REMOVE</Text>
          </Pressable>
        </View>
      ) : null}
      {images.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {images.map((uri, i) => {
            const on = selected.has(i);
            return (
              <Pressable
                key={`${uri}-${i}`}
                testID={`photo-${i}`}
                onPress={() => tap(i)}
                onLongPress={() => (selecting ? toggle(i) : setSelected(new Set([i])))}
                delayLongPress={350}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Photo ${i + 1}${i === 0 ? ", cover" : ""}`}
                accessibilityState={{ selected: on }}
                accessibilityActions={[
                  { name: "cover", label: "Make cover" },
                  { name: "select", label: on ? "Unselect" : "Select" },
                ]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === "cover" && i > 0) makeCover(i);
                  if (e.nativeEvent.actionName === "select") toggle(i);
                }}
                style={{ width: 100 }}
              >
                <Image
                  source={{ uri }}
                  style={{ width: 100, height: 100, borderRadius: radius.md, backgroundColor: t.border, opacity: selecting && !on ? 0.6 : 1 }}
                />
                {i === 0 ? (
                  <View style={{ position: "absolute", top: 6, left: 6, backgroundColor: t.accent, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 }}>
                    <Text style={[type.caption, { fontSize: 10, color: t.onAccent }]}>COVER</Text>
                  </View>
                ) : null}
                {on ? (
                  <View
                    testID={`photo-check-${i}`}
                    style={{ position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: t.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: t.onAccent }}
                  >
                    <MaterialCommunityIcons name="check" size={14} color={t.onAccent} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {hint ? <Text testID="photos-hint" style={[type.caption, { color: t.textSecondary }]}>{hint}</Text> : null}
      {problem ? <Text style={[type.bodySmall, { color: t.accent }]}>{problem}</Text> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {(["gallery", "camera"] as const).map((from) => (
          <Pressable
            key={from}
            testID={`photo-add-${from}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: full }}
            disabled={full}
            onPress={() => void add(from)}
            style={{ opacity: full ? 0.45 : 1, flex: 1, flexDirection: "row", gap: spacing.sm, alignItems: "center", justifyContent: "center", height: 48, borderWidth: 1, borderColor: t.border, borderRadius: radius.md }}
          >
            <MaterialCommunityIcons name={from === "gallery" ? "image-multiple-outline" : "camera-outline"} size={20} color={t.text} />
            <Text style={[type.button, { color: t.text }]}>{from === "gallery" ? "Gallery" : "Camera"}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
