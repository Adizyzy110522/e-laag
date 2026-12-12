import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing, type, useTheme } from "../theme";

// The top of an inner screen: a Back button, a small label and the page title.
export function ScreenHeader({ label, title }: { label: string; title: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.lg }}>
      <Pressable testID="back" accessibilityRole="button" onPress={() => router.back()} hitSlop={12} style={{ paddingVertical: spacing.sm, alignSelf: "flex-start" }}>
        <Text style={[type.caption, { color: t.text }]}>← Back</Text>
      </Pressable>
      <Text style={[type.label, { color: t.textSecondary, marginTop: spacing.sm }]}>{label}</Text>
      <Text style={[type.pageTitle, { color: t.text, marginTop: spacing.xs, marginBottom: spacing.md }]}>{title}</Text>
    </View>
  );
}
