import { Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type, useTheme } from "../src/theme/brand";
import { PrimaryButton, Segmented, ThemeSwitch, Toggle } from "../src/components/brand";
import { useUpdates } from "../src/data/updates";
import type { NetworkRule } from "../src/data/updatesLogic";

const NETWORKS: { value: NetworkRule; label: string }[] = [
  { value: "wifi", label: "Wi-Fi only" },
  { value: "mobile", label: "Mobile data" },
  { value: "both", label: "Both" },
];

export default function Settings() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Back to where the user came from, or Home if the app was opened straight onto Settings.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
  // Downloads live in the Updates layer, so Home's update icon and this screen always agree.
  const { settings, setAuto, setNetwork, downloadAll, status } = useUpdates();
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
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {/* Light / dark mode. The choice is remembered on this phone. */}
        <View style={{ padding: 24, paddingBottom: 0, gap: 12 }}>
          <Text style={[type.label, { color: t.textSecondary }]}>APPEARANCE</Text>
          <ThemeSwitch />
        </View>
        {/* Downloads: whether updates come in by themselves, over which networks, and the
            button that saves everything for offline use right now. */}
        <View style={{ padding: 24, gap: 12 }}>
          <Text style={[type.label, { color: t.textSecondary }]}>DOWNLOADS</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { color: t.text }]}>Automatic downloads</Text>
              <Text style={[type.body, { color: t.textSecondary }]}>
                Get new places, events and photos as soon as they're published.
              </Text>
            </View>
            <Toggle label="Automatic downloads" value={settings.auto} onChange={setAuto} />
          </View>
          <Text style={[type.label, { color: t.textSecondary, marginTop: 8 }]}>DOWNLOAD USING</Text>
          <Segmented options={NETWORKS} value={settings.network} onChange={setNetwork} />
          <Text style={[type.body, { color: t.textSecondary, marginTop: 8 }]}>
            Download the latest places and photos to use the app without internet.
          </Text>
          <PrimaryButton label="DOWNLOAD FOR OFFLINE" onPress={() => void downloadAll()} />
          {status ? (
            <Text accessibilityLiveRegion="polite" style={[type.body, { color: t.textSecondary }]}>
              {status}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
