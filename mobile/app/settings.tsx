import { Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type, useTheme } from "../src/theme/brand";
import { PrimaryButton, ThemeSwitch } from "../src/components/brand";

export default function Settings() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Back to where the user came from, or Home if the app was opened straight onto Settings.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <View
      testID="settings-screen"
      style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}
    >
      {/* Same "← Title" header as the Report and Area pages */}
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={8}
        style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 24, paddingTop: 16 }}
      >
        <Feather name="arrow-left" size={28} color={t.text} />
        <Text style={[type.pageTitle, { color: t.text }]}>Settings</Text>
      </Pressable>
      {/* Light / dark mode. The choice is remembered on this phone. */}
      <View style={{ padding: 24, paddingBottom: 0, gap: 12 }}>
        <Text style={[type.label, { color: t.textSecondary }]}>APPEARANCE</Text>
        <ThemeSwitch />
      </View>
      <View style={{ padding: 24, gap: 12 }}>
        <Text style={[type.body, { color: t.textSecondary }]}>
          Download the latest places and photos to use the app without internet.
        </Text>
        <PrimaryButton label="DOWNLOAD FOR OFFLINE" onPress={() => {}} />
      </View>
    </View>
  );
}
