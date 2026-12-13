import { useEffect, useMemo, useRef } from "react";
import { Animated, Dimensions, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Place } from "../../../shared/places";
import type { Inquiry } from "../api";
import { Button } from "./ui";
import { motion, radius, spacing, type, useTheme } from "../theme";

// What each kind of inquiry is called, on the list and in the sheet.
export const INQUIRY_KIND_LABEL: Record<Inquiry["kind"], string> = {
  new_place: "New place",
  place_update: "Place update",
  app_bug: "App bug",
  establishment_update: "Establishment update",
};

// How far the sheet has to be pulled down before letting go closes it.
const CLOSE_DRAG = 120;

const fullDate = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

// One inquiry, opened like a letter: a sheet that slides up over the list, with who sent it, when,
// what it's about and the whole message. Tap outside, press back or pull it down to close it.
export function InquirySheet({
  inquiry,
  place,
  onClose,
  onArchive,
  onDelete,
  onOpenPlace,
}: {
  inquiry: Inquiry | null; // null: closed
  place?: Place; // the place it's about, when that place still exists
  onClose(): void;
  onArchive(i: Inquiry): void; // also "move to inbox"; the screen flips it
  onDelete(i: Inquiry): void; // the screen asks before deleting
  onOpenPlace(p: Place): void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const height = Dimensions.get("window").height;
  const slide = useRef(new Animated.Value(height)).current; // 0 = fully up
  const drag = useRef(new Animated.Value(0)).current; // how far a finger has pulled it down
  const backdrop = slide.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: "clamp" });
  const open = inquiry !== null;

  // Set while the sheet slides away, so a second tap in that moment can't fire another action.
  const leaving = useRef(false);

  // Slides up whenever a (new) inquiry opens.
  useEffect(() => {
    if (!open) return;
    leaving.current = false;
    slide.setValue(height);
    drag.setValue(0);
    const up = Animated.timing(slide, { toValue: 0, duration: motion.base, easing: motion.ease, useNativeDriver: true });
    up.start();
    return () => up.stop();
  }, [open, inquiry?.id, slide, drag, height]);

  // Slides away, then lets the screen know.
  const dismiss = useRef((then: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(slide, { toValue: height, duration: motion.base / 2, easing: motion.ease, useNativeDriver: true }).start(() =>
      then(),
    );
  });
  const close = useRef(onClose);
  close.current = onClose;

  const pull = useMemo(
    () =>
      PanResponder.create({
        // The handle has nothing to tap, so it takes the touch straight away. (Waiting to claim it
        // on the first move never fires inside an Android Modal.)
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > CLOSE_DRAG || g.vy > 1) dismiss.current(() => close.current());
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [drag],
  );

  if (!inquiry) return null;
  const from = inquiry.source === "overseer" ? "FROM OVERSEER" : "FROM E-LAAG";

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => dismiss.current(onClose)}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)", opacity: backdrop }]}>
        <Pressable testID="sheet-backdrop" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={() => dismiss.current(onClose)} />
      </Animated.View>
      <Animated.View
        testID="inquiry-sheet"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: height * 0.85,
          backgroundColor: t.background,
          borderTopLeftRadius: radius.md,
          borderTopRightRadius: radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.border,
          paddingBottom: insets.bottom + spacing.md,
          transform: [{ translateY: Animated.add(slide, drag) }],
        }}
      >
        {/* The grab handle: pull it down to close. */}
        <View testID="sheet-handle" {...pull.panHandlers} style={{ alignItems: "center", paddingVertical: spacing.md }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: t.border }} />
        </View>

        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
          <Text testID="sheet-label" style={[type.label, { color: inquiry.source === "overseer" ? t.accent : t.textSecondary }]}>
            {`${INQUIRY_KIND_LABEL[inquiry.kind].toUpperCase()} · ${from}`}
          </Text>
          <Text testID="sheet-sender" style={[type.sectionTitle, { color: t.text }]}>
            {inquiry.name.trim() || "Someone"}
          </Text>
          <Text testID="sheet-date" style={[type.caption, { color: t.textSecondary }]}>
            {fullDate(inquiry.sentAt)}
          </Text>
          {place ? (
            <Pressable
              testID="sheet-place"
              accessibilityRole="link"
              onPress={() => dismiss.current(() => onOpenPlace(place))}
              style={{ marginTop: spacing.xs }}
            >
              <Text style={[type.bodySmall, { color: t.accent }]}>{`About: ${place.name} →`}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border, marginHorizontal: spacing.lg, marginVertical: spacing.md }} />

        {/* Only the message scrolls, so the buttons stay in reach however long it is. */}
        <ScrollView testID="sheet-scroll" style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
          <Text testID="sheet-message" selectable style={[type.body, { color: t.text }]}>
            {inquiry.message}
          </Text>
        </ScrollView>

        <View style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button
              testID="sheet-archive"
              kind="outline"
              label={inquiry.done ? "MOVE TO INBOX" : "ARCHIVE"}
              onPress={() => dismiss.current(() => onArchive(inquiry))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button testID="sheet-delete" kind="danger" label="DELETE" onPress={() => !leaving.current && onDelete(inquiry)} />
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}
