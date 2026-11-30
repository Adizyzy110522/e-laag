import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type, useTheme } from "../src/theme/brand";
import { PageHeader, PrimaryButton, ThemeSwitch } from "../src/components/brand";

export default function Settings() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="settings-screen"
      style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}
    >
      <PageHeader index="E-LAAG" title="Settings" />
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
