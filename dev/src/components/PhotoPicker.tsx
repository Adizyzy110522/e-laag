import { useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { keepPhoto } from "../photos";
import { radius, spacing, type, useTheme } from "../theme";

// A place's photos: add from the gallery or the camera, remove one, or make one the cover
// (the cover is always the first photo). Cancelling or saying no to permission does nothing.
// With `max`, the add buttons switch off once that many photos are in.
export function PhotoPicker({ images, onChange, max }: { images: string[]; onChange: (v: string[]) => void; max?: number }) {
  const t = useTheme();
  const busy = useRef(false); // one picker at a time
  const latest = useRef(images); // the photos as they are now, not when the picker opened
  latest.current = images;
  const [problem, setProblem] = useState<string | null>(null);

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
  const remove = (i: number) => onChange(images.filter((_, j) => j !== i));

  return (
    <View style={{ gap: spacing.md }}>
      {images.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {images.map((uri, i) => (
            <View key={`${uri}-${i}`} testID={`photo-${i}`} style={{ width: 100 }}>
              <Image source={{ uri }} style={{ width: 100, height: 100, borderRadius: radius.md, backgroundColor: t.border }} />
              {i === 0 ? (
                <View style={{ position: "absolute", top: 6, left: 6, backgroundColor: t.accent, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 }}>
                  <Text style={[type.caption, { fontSize: 10, color: t.onAccent }]}>COVER</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                {i > 0 ? (
                  <Pressable testID={`photo-cover-${i}`} accessibilityRole="button" accessibilityLabel={`Make photo ${i + 1} the cover`} onPress={() => makeCover(i)} hitSlop={6}>
                    <Text style={[type.caption, { color: t.text }]}>Cover</Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                <Pressable testID={`photo-remove-${i}`} accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} onPress={() => remove(i)} hitSlop={6}>
                  <Text style={[type.caption, { color: t.accent }]}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}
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
