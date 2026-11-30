import { useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { motion, palette, radius, spacing, type, useTheme } from "../theme/brand";

const THUMB = 56; // thumbnail size
const THUMB_GAP = spacing.sm;

// Full-screen gallery for a place's photos: swipe between them, jump with the thumbnail strip,
// close with the back button (or Android's back). Open when `index` is a number, closed when null.
// The background stays dark in both themes, like a phone's gallery, so photos look the same either way.
export function ImageViewer({
  images,
  index,
  onClose,
}: {
  images: string[];
  index: number | null;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [current, setCurrent] = useState(index ?? 0);
  const photos = useRef<FlatList<string>>(null);
  const thumbs = useRef<FlatList<string>>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const open = index !== null;
  const last = Math.max(images.length - 1, 0);
  const start = index === null ? 0 : Math.min(Math.max(index, 0), last); // photo to open on

  // Each time the viewer opens, start at the tapped photo and fade in.
  useEffect(() => {
    if (index === null) return;
    setCurrent(Math.min(Math.max(index, 0), last));
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: motion.fast,
      easing: motion.ease,
      useNativeDriver: true,
    }).start();
  }, [index, last, fade]);

  // Keep the current thumbnail in the middle of the strip when possible.
  useEffect(() => {
    if (!open) return;
    try {
      thumbs.current?.scrollToIndex({ index: current, viewPosition: 0.5, animated: true });
    } catch {
      // The strip isn't laid out yet; it will catch up on the next change.
    }
  }, [current, open]);

  // Which photo the list settled on after a swipe (rounded, and kept inside the list).
  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    setCurrent(Math.min(Math.max(page, 0), last));
  };

  const jumpTo = (i: number) => {
    photos.current?.scrollToIndex({ index: i, animated: true });
    setCurrent(i);
  };

  return (
    <Modal
      testID="image-viewer"
      visible={open}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Animated.View style={{ flex: 1, backgroundColor: palette.carbon, opacity: fade }}>
        {/* Light clock and battery icons over the dark gallery, even in light mode. This only
            exists while the viewer is open, so the app's own status bar style returns on close. */}
        <StatusBar style="light" />
        <FlatList
          ref={photos}
          testID="image-viewer-list"
          data={images}
          keyExtractor={(uri, i) => `${i}-${uri}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={onSettle}
          renderItem={({ item }) => (
            <View style={{ width, flex: 1, justifyContent: "center" }}>
              <Image source={{ uri: item }} contentFit="contain" style={{ width, height: "100%" }} />
            </View>
          )}
        />

        {/* Top bar: back on the left, "3 / 7" on the right */}
        <View
          style={{
            position: "absolute",
            top: insets.top + spacing.md,
            left: spacing.lg,
            right: spacing.lg,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close gallery"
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
          <Text style={[type.label, { color: palette.parchment }]}>
            {`${current + 1} / ${images.length}`}
          </Text>
        </View>

        {/* Thumbnail strip: the current photo is outlined, tap one to jump to it */}
        <FlatList
          ref={thumbs}
          testID="image-viewer-thumbs"
          // Start the strip at the tapped photo, so its thumbnail is on screen from the first frame
          // (scrolling later can't happen before the strip has been laid out).
          initialScrollIndex={start}
          data={images}
          keyExtractor={(uri, i) => `t${i}-${uri}`}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginBottom: insets.bottom + spacing.md }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: THUMB_GAP }}
          getItemLayout={(_, i) => ({
            length: THUMB + THUMB_GAP,
            offset: spacing.lg + (THUMB + THUMB_GAP) * i,
            index: i,
          })}
          onScrollToIndexFailed={() => {}}
          renderItem={({ item, index: i }) => (
            <Pressable
              testID={`image-viewer-thumb-${i}`}
              onPress={() => jumpTo(i)}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${i + 1} of ${images.length}`}
              style={{
                width: THUMB,
                height: THUMB,
                borderRadius: radius.sm,
                borderWidth: 2,
                borderColor: i === current ? t.accent : "transparent",
                overflow: "hidden",
                opacity: i === current ? 1 : 0.6,
              }}
            >
              <Image source={{ uri: item }} contentFit="cover" style={{ flex: 1 }} />
            </Pressable>
          )}
        />
      </Animated.View>
    </Modal>
  );
}
