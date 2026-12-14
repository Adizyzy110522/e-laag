import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing, type, useTheme } from "../theme";

// The top of an inner screen: a Back button, a small label and the page title, with room on the
// right of the title for something small (`right`).
export function ScreenHeader({ label, title, right }: { label: string; title: string; right?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.lg }}>
      <Pressable testID="back" accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ paddingVertical: spacing.sm, alignSelf: "flex-start" }}>
        <Text style={[type.caption, { color: t.text }]}>← Back</Text>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: t.textSecondary, marginTop: spacing.sm }]}>{label}</Text>
          <Text style={[type.pageTitle, { color: t.text, marginTop: spacing.xs, marginBottom: spacing.md }]}>{title}</Text>
        </View>
        {right ? <View style={{ marginBottom: spacing.md }}>{right}</View> : null}
      </View>
    </View>
  );
}
